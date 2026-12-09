import { newObjectId } from '../../shared/database/object-id.js';
import {
  type MongoDoc,
  toArray,
  toBoolean,
  toDate,
  toInteger,
  toNumber,
  toObjectId,
  toRecord,
  toText,
} from './ejson.js';

/** Column name → value. `null` and `undefined` both insert the column default. */
export type Row = Record<string, unknown>;

export interface RefSpec {
  table: string;
  required?: boolean;
  /** Resolved after every table is loaded (self references and cycles). */
  deferred?: boolean;
}

export interface TableSpec {
  table: string;
  collection: string;
  rows: (doc: MongoDoc) => Row[];
  refs?: Record<string, RefSpec>;
  /** Primary-key columns of a join table; rows are de-duplicated on them. */
  key?: string[];
  /** Mongoose-sequence counter replaced by a PostgreSQL sequence. */
  sequence?: { column: string; name: string };
  /** Row-level rule a table CHECK enforces; returns the problem, if any. */
  check?: (row: Row) => string | null;
}

const base = (doc: MongoDoc): Row => ({
  id: toObjectId(doc._id),
  created_at: toDate(doc.createdAt),
  updated_at: toDate(doc.updatedAt),
});

const idOnly = (doc: MongoDoc): Row => ({ id: toObjectId(doc._id) });

/** Rows of an embedded array; subdocument `_id`s are kept as row ids. */
function embedded(
  doc: MongoDoc,
  field: string,
  map: (item: Record<string, unknown>) => Row,
): Row[] {
  return toArray(doc[field]).map((value, position) => {
    const item = toRecord(value);
    return {
      id: toObjectId(item._id) ?? newObjectId(),
      position,
      ...map(item),
    };
  });
}

function joinRows(
  doc: MongoDoc,
  field: string,
  ownerColumn: string,
  pick: (value: unknown) => unknown,
): Row[] {
  return toArray(doc[field]).map((value) => ({
    [ownerColumn]: toObjectId(doc._id),
    organization_id: toObjectId(pick(value)),
  }));
}

const strings = (value: unknown): string[] =>
  toArray(value).filter((item): item is string => typeof item === 'string');

const user = { table: 'users' };
const requiredUser = { table: 'users', required: true };

/** Ordered so that every referenced table is loaded before the tables that point at it. */
export const TABLE_SPECS: TableSpec[] = [
  {
    table: 'users',
    collection: 'users',
    sequence: { column: 'job_id', name: 'users_job_id_seq' },
    // Refresh tokens are not carried over: legacy stored a bcrypt hash that only covers
    // the first 72 bytes of the token, the new flow a SHA-256 of all of it.
    rows: (doc) => [
      {
        ...base(doc),
        name: toText(doc.name),
        email: toText(doc.email),
        phone: toText(doc.phone),
        password_hash: toText(doc.password),
        changed_password_at: toDate(doc.changedPasswordAt),
        password_reset_code: toText(doc.passwordResetCode),
        password_reset_code_expires_at: toDate(doc.passwordResetCodeExpiresAt),
        password_reset_code_verified: toBoolean(doc.passwordResetCodeVerified),
        last_reset_code_sent_at: toDate(doc.lastResetCodeSentAt),
        reset_code_requests: toArray(doc.resetCodeRequests)
          .map(toDate)
          .filter((date): date is Date => date !== null),
        active: toBoolean(doc.active),
        role: toText(doc.role),
        position: toText(doc.position),
        job_id: toInteger(doc.jobId),
        hire_date: toDate(doc.hireDate),
      },
    ],
  },
  {
    table: 'organizations',
    collection: 'organizations',
    refs: { user_id: requiredUser },
    rows: (doc) => [
      {
        ...base(doc),
        trade_name: toText(doc.tradeName),
        address: toText(doc.address),
        locations: strings(doc.locations),
        country: toText(doc.country),
        email: toText(doc.email),
        phone: toText(doc.phone),
        website: toText(doc.website),
        description: toText(doc.description),
        logo: toText(doc.logo),
        tax_id: toText(doc.taxId),
        industry: toText(doc.industry),
        status: toText(doc.status),
        user_id: toObjectId(doc.userId),
      },
    ],
  },
  {
    table: 'user_organizations',
    collection: 'users',
    key: ['user_id', 'organization_id'],
    refs: {
      user_id: requiredUser,
      organization_id: { table: 'organizations', required: true },
    },
    rows: (doc) =>
      joinRows(
        doc,
        'organizations',
        'user_id',
        (value) => toRecord(value).organization_id,
      ),
  },
  {
    table: 'departments',
    collection: 'departments',
    refs: {
      manager_id: { table: 'employees', deferred: true },
      created_by_id: user,
    },
    rows: (doc) => [
      {
        ...base(doc),
        name: toText(doc.name),
        code: toText(doc.code),
        description: toText(doc.description),
        active: toBoolean(doc.active),
        manager_id: toObjectId(doc.manager),
        budget: toNumber(doc.budget),
        location: toText(doc.location),
        color: toText(doc.color),
        created_by_id: toObjectId(doc.createdBy),
      },
    ],
  },
  {
    table: 'employees',
    collection: 'employees',
    sequence: { column: 'employee_id', name: 'employees_employee_id_seq' },
    refs: {
      department_id: { table: 'departments', required: true },
      manager_id: { table: 'employees', deferred: true },
    },
    rows: (doc) => {
      const shift = toRecord(doc.shift);
      return [
        {
          ...base(doc),
          name: toText(doc.name),
          avatar: toText(doc.avatar),
          job_title: toText(doc.jobTitle),
          national_id: toText(doc.nationalId),
          address: toText(doc.address),
          email: toText(doc.email),
          phone: toText(doc.phone),
          birth_date: toDate(doc.birthDate),
          alternative_phone: toText(doc.alternativePhone),
          department_id: toObjectId(doc.department),
          work_location: toText(doc.workLocation),
          shift_start: toDate(shift.start),
          shift_end: toDate(shift.end),
          bonus: toNumber(doc.bonus),
          role: toText(doc.role),
          level_of_experience: toText(doc.levelOfExperience),
          employment_type: toText(doc.employmentType),
          manager_id: toObjectId(doc.manager),
          salary: toNumber(doc.salary),
          employment_date: toDate(doc.employmentDate),
          active: toBoolean(doc.active),
          employee_id: toInteger(doc.employeeId),
          deleted_at: toDate(doc.deletedAt),
          documents: toArray(doc.documents).map((value) => {
            const document = toRecord(value);
            return Object.fromEntries(
              (['fileId', 'viewLink', 'downloadLink'] as const)
                .map((field) => [field, toText(document[field])] as const)
                .filter(([, text]) => text !== null),
            );
          }),
        },
      ];
    },
  },
  {
    table: 'attendances',
    collection: 'attendances',
    refs: { employee_id: { table: 'employees', required: true } },
    rows: (doc) => [
      {
        ...base(doc),
        employee_id: toObjectId(doc.employee),
        date: toDate(doc.date),
        check_in: toDate(doc.checkIn),
        check_out: toDate(doc.checkOut),
        total_hours: toNumber(doc.totalHours),
        overtime: toNumber(doc.overtime),
        deduction: toNumber(doc.deduction),
        status: toText(doc.status),
        notes: toText(doc.notes),
        is_active: toBoolean(doc.isActive),
      },
    ],
  },
  {
    table: 'representatives',
    collection: 'representatives',
    refs: { user_id: requiredUser, supervisor_id: user },
    rows: (doc) => [
      {
        ...base(doc),
        user_id: toObjectId(doc.user),
        region: toText(doc.region),
        territory: toText(doc.territory),
        supervisor_id: toObjectId(doc.supervisor),
        commission_rate: toNumber(doc.commissionRate),
        target_sales: toNumber(doc.targetSales),
        current_sales: toNumber(doc.currentSales),
        active: toBoolean(doc.active),
      },
    ],
  },
  {
    table: 'customers',
    collection: 'customers',
    rows: (doc) => [
      {
        ...base(doc),
        name: toText(doc.name),
        email: toText(doc.email),
        phone: toText(doc.phone),
        currency: toText(doc.currency),
        notes: toText(doc.notes),
        address: toText(doc.address),
        country: toText(doc.country),
        city: toText(doc.city),
        tax_number: toText(doc.taxNumber),
        status: toText(doc.status),
        is_deleted: toBoolean(doc.isDeleted),
      },
    ],
  },
  {
    table: 'customer_organizations',
    collection: 'customers',
    key: ['customer_id', 'organization_id'],
    refs: {
      customer_id: { table: 'customers', required: true },
      organization_id: { table: 'organizations', required: true },
    },
    rows: (doc) =>
      joinRows(doc, 'organizationId', 'customer_id', (value) => value),
  },
  {
    table: 'categories',
    collection: 'categories',
    rows: (doc) => [{ ...base(doc), category: toText(doc.category) }],
  },
  {
    table: 'products',
    collection: 'products',
    refs: { category_id: { table: 'categories', required: true } },
    rows: (doc) => [
      {
        ...base(doc),
        name: toText(doc.name),
        code: toText(doc.code),
        wholesale_price: toNumber(doc.wholesalePrice),
        retail_price: toNumber(doc.retailPrice),
        tax: toNumber(doc.tax),
        description: toText(doc.description),
        category_id: toObjectId(doc.category),
        unit: toNumber(doc.unit),
        img: strings(doc.img),
        total: toNumber(doc.total),
      },
    ],
  },
  {
    table: 'inventories',
    collection: 'inventories',
    refs: { organization_id: { table: 'organizations' }, manager_id: user },
    rows: (doc) => [
      {
        ...base(doc),
        name: toText(doc.name),
        avatar: toText(doc.avatar),
        location: toText(doc.location),
        capacity: toNumber(doc.capacity),
        organization_id: toObjectId(doc.organizationId),
        description: toText(doc.description),
        status: toText(doc.status),
        manager_id: toObjectId(doc.managerId),
        contact_phone: toText(doc.contactPhone),
        is_active: toBoolean(doc.isActive),
      },
    ],
  },
  {
    table: 'mobile_stocks',
    collection: 'mobilestocks',
    rows: (doc) => [
      {
        ...base(doc),
        representative: toText(doc.representative),
        capacity: toNumber(doc.capacity),
        year: toInteger(doc.year),
        name: toText(doc.name),
        brand: toText(doc.brand),
      },
    ],
  },
  {
    table: 'stocks',
    collection: 'stocks',
    refs: {
      product_id: { table: 'products', required: true },
      inventory_id: { table: 'inventories' },
      mobile_stock_id: { table: 'mobile_stocks' },
      last_updated_by_id: user,
    },
    check: (row) =>
      (row.inventory_id === null) === (row.mobile_stock_id === null)
        ? 'needs exactly one of inventory or mobile stock'
        : null,
    rows: (doc) => [
      {
        ...base(doc),
        product_id: toObjectId(doc.productId),
        inventory_id: toObjectId(doc.inventoryId),
        mobile_stock_id: toObjectId(doc.mobileStockId),
        quantity: toNumber(doc.quantity),
        min_quantity: toNumber(doc.minQuantity),
        max_quantity: toNumber(doc.maxQuantity),
        status: toText(doc.status),
        last_updated_by_id: toObjectId(doc.lastUpdatedBy),
        is_active: toBoolean(doc.isActive),
      },
    ],
  },
  {
    table: 'stock_transactions',
    collection: 'stocks',
    refs: {
      stock_id: { table: 'stocks', required: true },
      performed_by_id: user,
    },
    rows: (doc) =>
      embedded(doc, 'transactions', (item) => ({
        stock_id: toObjectId(doc._id),
        type: toText(item.type),
        quantity: toNumber(item.quantity),
        reference_id: toObjectId(item.referenceId),
        reference_type: toText(item.referenceType),
        notes: toText(item.notes),
        performed_by_id: toObjectId(item.performedBy),
        date: toDate(item.date),
      })),
  },
  {
    table: 'stock_transfers',
    collection: 'stocktransfers',
    refs: {
      from_id: { table: 'inventories', required: true },
      to_id: { table: 'inventories' },
      to_mobile_stock_id: { table: 'mobile_stocks' },
      created_by_id: user,
      approved_by_id: user,
    },
    rows: (doc) => [
      {
        ...base(doc),
        status: toText(doc.status),
        reference: toText(doc.reference),
        from_id: toObjectId(doc.from),
        to_id: toObjectId(doc.to),
        to_mobile_stock_id: toObjectId(doc.toMobileStock),
        shipping_cost: toNumber(doc.shippingCost),
        notes: toText(doc.notes),
        created_by_id: toObjectId(doc.createdBy),
        approved_by_id: toObjectId(doc.approvedBy),
      },
    ],
  },
  {
    table: 'stock_transfer_items',
    collection: 'stocktransfers',
    refs: {
      transfer_id: { table: 'stock_transfers', required: true },
      product_id: { table: 'products', required: true },
    },
    rows: (doc) =>
      embedded(doc, 'products', (item) => ({
        transfer_id: toObjectId(doc._id),
        product_id: toObjectId(item.productId),
        unit: toNumber(item.unit),
        name: toText(item.name),
        code: toText(item.code),
      })),
  },
  {
    table: 'suppliers',
    collection: 'suppliers',
    refs: { created_by_id: requiredUser },
    rows: (doc) => {
      const contact = toRecord(doc.contactPerson);
      return [
        {
          ...base(doc),
          name: toText(doc.name),
          email: toText(doc.email),
          address: toText(doc.address),
          phone: toText(doc.phone),
          tax_id: toText(doc.taxId),
          website: toText(doc.website),
          contact_person_name: toText(contact.name),
          contact_person_position: toText(contact.position),
          contact_person_phone: toText(contact.phone),
          contact_person_email: toText(contact.email),
          payment_terms: toText(doc.paymentTerms),
          currency: toText(doc.currency),
          rating: toNumber(doc.rating),
          notes: toText(doc.notes),
          status: toText(doc.status),
          created_by_id: toObjectId(doc.createdBy),
          is_deleted: toBoolean(doc.isDeleted),
        },
      ];
    },
  },
  {
    table: 'supplier_organizations',
    collection: 'suppliers',
    key: ['supplier_id', 'organization_id'],
    refs: {
      supplier_id: { table: 'suppliers', required: true },
      organization_id: { table: 'organizations', required: true },
    },
    rows: (doc) =>
      joinRows(doc, 'organizationId', 'supplier_id', (value) => value),
  },
  {
    table: 'purchase_orders',
    collection: 'purchaseorders',
    refs: {
      supplier_id: { table: 'suppliers', required: true },
      organization_id: { table: 'organizations', required: true },
      created_by_id: requiredUser,
    },
    rows: (doc) => [
      {
        ...base(doc),
        supplier_id: toObjectId(doc.supplierId),
        organization_id: toObjectId(doc.organizationId),
        invoice_number: toText(doc.invoiceNumber),
        expected_delivery_date: toDate(doc.expectedDeliveryDate),
        currency: toText(doc.currency),
        status: toText(doc.status),
        notes: toText(doc.notes),
        created_by_id: toObjectId(doc.createdBy),
        total_amount: toNumber(doc.totalAmount),
        is_active: toBoolean(doc.isActive),
      },
    ],
  },
  {
    table: 'purchase_order_items',
    collection: 'purchaseorders',
    refs: {
      purchase_order_id: { table: 'purchase_orders', required: true },
      product_id: { table: 'products', required: true },
      inventory_id: { table: 'inventories' },
    },
    rows: (doc) =>
      embedded(doc, 'products', (item) => ({
        purchase_order_id: toObjectId(doc._id),
        product_id: toObjectId(item.productId),
        name: toText(item.name),
        quantity: toNumber(item.quantity),
        delivered_quantity: toNumber(item.deliveredQuantity),
        remaining_quantity: toNumber(item.remainingQuantity),
        wholesale_price: toNumber(item.wholesalePrice),
        retail_price: toNumber(item.retailPrice),
        discount: toNumber(item.discount),
        total: toNumber(item.total),
        inventory_id: toObjectId(item.inventoryId),
      })),
  },
  {
    table: 'purchase_invoices',
    collection: 'purchaseinvoices',
    refs: {
      purchase_order_id: { table: 'purchase_orders', required: true },
      supplier_id: { table: 'suppliers', required: true },
      organization_id: { table: 'organizations', required: true },
    },
    rows: (doc) => [
      {
        ...base(doc),
        invoice_number: toText(doc.invoiceNumber),
        purchase_order_id: toObjectId(doc.purchaseOrderId),
        supplier_id: toObjectId(doc.supplier),
        organization_id: toObjectId(doc.organization),
        payment_status: toText(doc.paymentStatus),
        notes: toText(doc.notes),
        total_payment: toNumber(doc.totalPayment),
        due_date: toDate(doc.dueDate),
        status: toText(doc.status),
      },
    ],
  },
  {
    table: 'purchase_invoice_items',
    collection: 'purchaseinvoices',
    refs: {
      purchase_invoice_id: { table: 'purchase_invoices', required: true },
      product_id: { table: 'products', required: true },
      inventory_id: { table: 'inventories' },
    },
    rows: (doc) =>
      embedded(doc, 'products', (item) => ({
        purchase_invoice_id: toObjectId(doc._id),
        product_id: toObjectId(item.product),
        code: toText(item.code),
        delivered_quantity: toNumber(item.deliveredQuantity),
        quantity: toNumber(item.quantity),
        wholesale_price: toNumber(item.wholesalePrice),
        retail_price: toNumber(item.retailPrice),
        total: toNumber(item.total),
        tax: toNumber(item.tax),
        inventory_id: toObjectId(item.inventory),
      })),
  },
  {
    table: 'purchase_invoice_payments',
    collection: 'invoicepayments',
    refs: {
      supplier_id: { table: 'suppliers', required: true },
      invoice_id: { table: 'purchase_invoices', required: true },
    },
    rows: (doc) => [
      {
        ...base(doc),
        supplier_id: toObjectId(doc.supplier),
        invoice_id: toObjectId(doc.invoice),
        amount: toNumber(doc.amount),
        remaining_amount: toNumber(doc.remainingAmount),
        payment_method: toText(doc.paymentMethod),
        payment_date: toDate(doc.paymentDate),
        notes: toText(doc.notes),
      },
    ],
  },
  {
    table: 'sale_orders',
    collection: 'saleorders',
    refs: {
      customer_id: { table: 'customers', required: true },
      organization_id: { table: 'organizations', required: true },
      created_by_id: requiredUser,
    },
    rows: (doc) => [
      {
        ...base(doc),
        customer_id: toObjectId(doc.customerId),
        organization_id: toObjectId(doc.organizationId),
        invoice_number: toText(doc.invoiceNumber),
        expected_delivery_date: toDate(doc.expectedDeliveryDate),
        currency: toText(doc.currency),
        status: toText(doc.status),
        notes: toText(doc.notes),
        created_by_id: toObjectId(doc.createdBy),
        shipping_cost: toNumber(doc.shippingCost),
        total_amount: toNumber(doc.totalAmount),
        payment_status: toText(doc.paymentStatus),
        is_active: toBoolean(doc.isActive),
      },
    ],
  },
  {
    table: 'sale_order_items',
    collection: 'saleorders',
    refs: {
      sale_order_id: { table: 'sale_orders', required: true },
      product_id: { table: 'products', required: true },
      inventory_id: { table: 'inventories' },
    },
    rows: (doc) =>
      embedded(doc, 'products', (item) => ({
        sale_order_id: toObjectId(doc._id),
        product_id: toObjectId(item.productId),
        name: toText(item.name),
        code: toText(item.code),
        quantity: toNumber(item.quantity),
        wholesale_price: toNumber(item.wholesalePrice),
        retail_price: toNumber(item.retailPrice),
        discount: toNumber(item.discount),
        tax: toNumber(item.tax),
        total: toNumber(item.total),
        inventory_id: toObjectId(item.inventoryId),
      })),
  },
  {
    table: 'sale_invoices',
    collection: 'saleinvoices',
    refs: {
      sale_order_id: { table: 'sale_orders', required: true },
      customer_id: { table: 'customers', required: true },
      organization_id: { table: 'organizations', required: true },
      created_by_id: requiredUser,
    },
    rows: (doc) => [
      {
        ...base(doc),
        invoice_number: toText(doc.invoiceNumber),
        sale_order_id: toObjectId(doc.saleOrderId),
        customer_id: toObjectId(doc.customer),
        organization_id: toObjectId(doc.organization),
        payment_status: toText(doc.paymentStatus),
        notes: toText(doc.notes),
        total_payment: toNumber(doc.totalPayment),
        amount_paid: toNumber(doc.amountPaid),
        amount_due: toNumber(doc.amountDue),
        due_date: toDate(doc.dueDate),
        created_by_id: toObjectId(doc.createdBy),
        is_active: toBoolean(doc.isActive),
      },
    ],
  },
  {
    table: 'sale_invoice_items',
    collection: 'saleinvoices',
    refs: {
      sale_invoice_id: { table: 'sale_invoices', required: true },
      product_id: { table: 'products', required: true },
      inventory_id: { table: 'inventories' },
    },
    rows: (doc) =>
      embedded(doc, 'products', (item) => ({
        sale_invoice_id: toObjectId(doc._id),
        product_id: toObjectId(item.product),
        code: toText(item.code),
        quantity: toNumber(item.quantity),
        wholesale_price: toNumber(item.wholesalePrice),
        retail_price: toNumber(item.retailPrice),
        discount: toNumber(item.discount),
        tax: toNumber(item.tax),
        total: toNumber(item.total),
        inventory_id: toObjectId(item.inventory),
      })),
  },
  {
    table: 'sale_orders_in_trip',
    collection: 'saleorderintrips',
    refs: { customer_id: { table: 'customers', required: true } },
    rows: (doc) => [
      {
        ...idOnly(doc),
        customer_id: toObjectId(doc.customer),
        order_date: toDate(doc.orderDate),
        order_number: toInteger(doc.orderNumber),
        total: toNumber(doc.total),
      },
    ],
  },
  {
    table: 'sale_order_in_trip_goods',
    collection: 'saleorderintrips',
    refs: {
      sale_order_in_trip_id: { table: 'sale_orders_in_trip', required: true },
      product_id: { table: 'products', required: true },
    },
    rows: (doc) =>
      embedded(doc, 'goods', (item) => ({
        sale_order_in_trip_id: toObjectId(doc._id),
        product_id: toObjectId(item.product),
        code: toText(item.code),
        unit: toNumber(item.unit),
        wholesale_price: toNumber(item.wholesalePrice),
        discount: toNumber(item.discount),
        total: toNumber(item.total),
      })),
  },
  {
    table: 'accounts',
    collection: 'accounts',
    refs: { parent_account_id: { table: 'accounts', deferred: true } },
    rows: (doc) => [
      {
        ...base(doc),
        name: toText(doc.name),
        code: toText(doc.code),
        amount: toNumber(doc.amount),
        type: toText(doc.type),
        subtype: toText(doc.subtype),
        description: toText(doc.description),
        is_active: toBoolean(doc.isActive),
        parent_account_id: toObjectId(doc.parentAccount),
        currency: toText(doc.currency),
      },
    ],
  },
  {
    table: 'journals',
    collection: 'journals',
    rows: (doc) => [
      {
        ...base(doc),
        name: toText(doc.name),
        journal_type: toText(doc.journalType),
        code: toText(doc.code),
      },
    ],
  },
  {
    table: 'journal_entries',
    collection: 'journalentries',
    refs: { journal_id: { table: 'journals', required: true } },
    rows: (doc) => [
      {
        ...base(doc),
        journal_id: toObjectId(doc.journalId),
        date: toDate(doc.date),
        reference: toText(doc.reference),
        notes: toText(doc.notes),
        status: toText(doc.status),
      },
    ],
  },
  {
    table: 'journal_entry_lines',
    collection: 'journalentries',
    refs: {
      journal_entry_id: { table: 'journal_entries', required: true },
      account_id: { table: 'accounts', required: true },
    },
    rows: (doc) =>
      embedded(doc, 'lines', (item) => ({
        journal_entry_id: toObjectId(doc._id),
        account_id: toObjectId(item.accountId),
        description: toText(item.description),
        debit: toNumber(item.debit),
        credit: toNumber(item.credit),
      })),
  },
  {
    table: 'loans',
    collection: 'loans',
    refs: {
      borrower_user_id: user,
      borrower_organization_id: { table: 'organizations' },
      created_by_id: user,
      approved_by_id: user,
    },
    check: (row) => {
      const borrower =
        row.borrower_type === 'User'
          ? row.borrower_user_id
          : row.borrower_organization_id;
      return borrower === null ? 'borrower is missing or does not exist' : null;
    },
    rows: (doc) => {
      const borrowerType = toText(doc.borrowerType);
      const borrower = toObjectId(doc.borrower);
      return [
        {
          ...base(doc),
          borrower_type: borrowerType,
          borrower_user_id: borrowerType === 'User' ? borrower : null,
          borrower_organization_id:
            borrowerType === 'Organization' ? borrower : null,
          loan_amount: toNumber(doc.loanAmount),
          installment_number: toInteger(doc.installmentNumber),
          installment_amount: toNumber(doc.installmentAmount),
          interest_rate: toNumber(doc.interestRate),
          total_payable: toNumber(doc.totalPayable),
          status: toText(doc.status),
          start_date: toDate(doc.startDate),
          remaining_balance: toNumber(doc.remainingBalance),
          description: toText(doc.description),
          created_by_id: toObjectId(doc.createdBy),
          approved_by_id: toObjectId(doc.approvedBy),
        },
      ];
    },
  },
  {
    table: 'loan_installments',
    collection: 'loaninstallments',
    refs: { loan_id: { table: 'loans', required: true }, created_by_id: user },
    rows: (doc) => [
      {
        ...base(doc),
        loan_id: toObjectId(doc.loanId),
        amount: toNumber(doc.amount),
        due_date: toDate(doc.dueDate),
        status: toText(doc.status),
        payment_date: toDate(doc.paymentDate),
        payment_method: toText(doc.paymentMethod),
        notes: toText(doc.notes),
        created_by_id: toObjectId(doc.createdBy),
      },
    ],
  },
  {
    table: 'payrolls',
    collection: 'payrolls',
    refs: {
      employee_id: { table: 'employees', required: true },
      created_by_id: user,
    },
    rows: (doc) => {
      const deduction = toRecord(doc.deduction);
      const bonus = toRecord(doc.bonus);
      return [
        {
          ...base(doc),
          employee_id: toObjectId(doc.employee),
          overtime: toNumber(doc.overtime),
          deduction_amount: toNumber(deduction.amount),
          deduction_purpose: toText(deduction.purpose),
          bonus_amount: toNumber(bonus.amount),
          bonus_purpose: toText(bonus.purpose),
          salary: toNumber(doc.salary),
          total: toNumber(doc.total),
          date: toDate(doc.date),
          month: toInteger(doc.month),
          year: toInteger(doc.year),
          status: toText(doc.status),
          payment_date: toDate(doc.paymentDate),
          payment_method: toText(doc.paymentMethod),
          notes: toText(doc.notes),
          created_by_id: toObjectId(doc.createdBy),
          is_active: toBoolean(doc.isActive),
        },
      ];
    },
  },
  {
    table: 'trips',
    collection: 'trips',
    refs: {
      representative_id: { table: 'representatives', required: true },
      car_id: { table: 'mobile_stocks', required: true },
    },
    rows: (doc) => [
      {
        ...base(doc),
        representative_id: toObjectId(doc.representative),
        car_id: toObjectId(doc.car),
        driver: toText(doc.driver),
        location: toText(doc.location),
        date: toDate(doc.date),
        expenseses: toNumber(doc.expenseses),
        sales: toNumber(doc.sales),
        status: toText(doc.status),
        trip_number: toInteger(doc.tripNumber),
        total_products_value: toNumber(doc.totalProductsValue),
        loaded_at: toDate(doc.loadedAt),
        completed_at: toDate(doc.completedAt),
      },
    ],
  },
  {
    table: 'trip_products',
    collection: 'trips',
    refs: {
      trip_id: { table: 'trips', required: true },
      product_id: { table: 'products', required: true },
    },
    rows: (doc) =>
      embedded(doc, 'products', (item) => ({
        trip_id: toObjectId(doc._id),
        product_id: toObjectId(item.product),
        quantity: toNumber(item.quantity),
        price: toNumber(item.price),
        total: toNumber(item.total),
        notes: toText(item.notes),
        status: toText(item.status),
        returned_quantity: toNumber(item.returnedQuantity),
      })),
  },
  {
    table: 'trip_invoices',
    collection: 'tripinvoices',
    refs: { sale_order_id: { table: 'sale_orders_in_trip' } },
    rows: (doc) => [
      { ...idOnly(doc), sale_order_id: toObjectId(doc.saleOrderId) },
    ],
  },
  {
    table: 'stats_snapshots',
    collection: 'stats',
    rows: (doc) => [
      {
        ...base(doc),
        total_revenue: toNumber(doc.totalRevenue),
        total_expenses: toNumber(doc.totalExpenses),
        total_profit: toNumber(doc.totalProfit),
        total_bank: toNumber(doc.totalBank),
        total_receivable: toNumber(doc.totalReceivable),
        total_payable: toNumber(doc.totalPayable),
        total_gross_profit: toNumber(doc.totalGrossProfit),
        net_profit: toNumber(doc.netProfit),
        calculated_at: toDate(doc.calculatedAt),
      },
    ],
  },
];
