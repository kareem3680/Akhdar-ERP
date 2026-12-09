import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1796819706963 implements MigrationInterface {
  name = 'InitialSchema1796819706963';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE SEQUENCE "users_job_id_seq" AS integer START WITH 100`,
    );
    await queryRunner.query(
      `CREATE SEQUENCE "employees_employee_id_seq" AS integer START WITH 1000`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."account_type" AS ENUM('asset', 'liability', 'equity', 'revenue', 'expense')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."account_currency" AS ENUM('EGP', 'USD', 'EUR')`,
    );
    await queryRunner.query(
      `CREATE TABLE "accounts" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying NOT NULL, "code" character varying NOT NULL, "amount" numeric NOT NULL DEFAULT '0', "type" "public"."account_type" NOT NULL, "subtype" character varying, "description" text, "is_active" boolean NOT NULL DEFAULT true, "parent_account_id" character(24), "currency" "public"."account_currency" NOT NULL DEFAULT 'EGP', CONSTRAINT "PK_5a7a02c20412299d198e097a8fe" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_accounts_code" ON "accounts"  ("code") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_accounts_type" ON "accounts"  ("type") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_accounts_is_active" ON "accounts"  ("is_active") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_accounts_parent_account_id" ON "accounts"  ("parent_account_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "journals" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying NOT NULL, "journal_type" character varying NOT NULL, "code" character varying NOT NULL, CONSTRAINT "PK_157a30136385dd81cdd19111380" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_journals_code" ON "journals"  ("code") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."journal_entry_status" AS ENUM('draft', 'posted', 'void')`,
    );
    await queryRunner.query(
      `CREATE TABLE "journal_entries" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "journal_id" character(24) NOT NULL, "date" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "reference" character varying, "notes" text, "status" "public"."journal_entry_status" NOT NULL DEFAULT 'draft', CONSTRAINT "PK_a70368e64230434457c8d007ab3" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_journal_entries_journal_id" ON "journal_entries"  ("journal_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "journal_entry_lines" ("id" character(24) NOT NULL, "journal_entry_id" character(24) NOT NULL, "position" integer NOT NULL, "account_id" character(24) NOT NULL, "description" character varying, "debit" numeric NOT NULL DEFAULT '0', "credit" numeric NOT NULL DEFAULT '0', CONSTRAINT "PK_b2f60e3664cd9803a829fb61aa4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_journal_entry_lines_account_id" ON "journal_entry_lines"  ("account_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_journal_entry_lines_journal_entry_id" ON "journal_entry_lines"  ("journal_entry_id", "position") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."user_role" AS ENUM('CEO', 'admin', 'employee', 'customer', 'supplier')`,
    );
    await queryRunner.query(
      `CREATE TABLE "users" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying NOT NULL, "email" character varying NOT NULL, "phone" character varying, "password_hash" character varying, "changed_password_at" TIMESTAMP WITH TIME ZONE, "password_reset_code" character varying, "password_reset_code_expires_at" TIMESTAMP WITH TIME ZONE, "password_reset_code_verified" boolean, "password_reset_attempts" integer NOT NULL DEFAULT '0', "last_reset_code_sent_at" TIMESTAMP WITH TIME ZONE, "reset_code_requests" TIMESTAMP WITH TIME ZONE array NOT NULL DEFAULT '{}', "active" boolean NOT NULL DEFAULT true, "role" "public"."user_role" NOT NULL DEFAULT 'employee', "position" character varying, "job_id" integer NOT NULL DEFAULT nextval('users_job_id_seq'), "hire_date" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "refresh_token_hash" character varying, "refresh_token_expires" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_users_email" ON "users"  ("email") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_users_job_id" ON "users"  ("job_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."organization_status" AS ENUM('active', 'inactive', 'suspended')`,
    );
    await queryRunner.query(
      `CREATE TABLE "organizations" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "trade_name" character varying NOT NULL, "address" character varying NOT NULL, "locations" character varying array NOT NULL DEFAULT '{}', "country" character varying NOT NULL, "email" character varying NOT NULL, "phone" character varying, "website" character varying, "description" text, "status" "public"."organization_status" NOT NULL DEFAULT 'active', "user_id" character(24) NOT NULL, "logo" character varying NOT NULL DEFAULT '', "tax_id" character varying, "industry" character varying, CONSTRAINT "PK_6b031fcd0863e3f6b44230163f9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_organizations_email" ON "organizations"  ("email") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_organizations_user_id" ON "organizations"  ("user_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."loan_borrower_type" AS ENUM('Organization', 'User')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."loan_status" AS ENUM('pending', 'approved', 'active', 'rejected', 'completed', 'defaulted')`,
    );
    await queryRunner.query(`CREATE TABLE "loans" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "borrower_type" "public"."loan_borrower_type" NOT NULL, "borrower_user_id" character(24), "borrower_organization_id" character(24), "loan_amount" numeric NOT NULL, "installment_number" integer NOT NULL, "installment_amount" numeric, "interest_rate" numeric NOT NULL, "total_payable" numeric, "status" "public"."loan_status" NOT NULL DEFAULT 'pending', "start_date" TIMESTAMP WITH TIME ZONE NOT NULL, "remaining_balance" numeric NOT NULL DEFAULT '0', "description" text, "created_by_id" character(24), "approved_by_id" character(24), CONSTRAINT "chk_loans_borrower" CHECK ((borrower_type = 'User' AND borrower_user_id IS NOT NULL AND borrower_organization_id IS NULL)
    OR (borrower_type = 'Organization' AND borrower_organization_id IS NOT NULL AND borrower_user_id IS NULL)), CONSTRAINT "PK_5c6942c1e13e4de135c5203ee61" PRIMARY KEY ("id"))`);
    await queryRunner.query(
      `CREATE INDEX "idx_loans_borrower_user_id" ON "loans"  ("borrower_user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_loans_borrower_organization_id" ON "loans"  ("borrower_organization_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_loans_status" ON "loans"  ("status") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."loan_installment_status" AS ENUM('pending', 'paid', 'overdue', 'cancelled')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."payment_method" AS ENUM('cash', 'bank_transfer', 'check', 'online')`,
    );
    await queryRunner.query(
      `CREATE TABLE "loan_installments" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "loan_id" character(24) NOT NULL, "amount" numeric NOT NULL, "due_date" TIMESTAMP WITH TIME ZONE NOT NULL, "status" "public"."loan_installment_status" NOT NULL DEFAULT 'pending', "payment_date" TIMESTAMP WITH TIME ZONE, "payment_method" "public"."payment_method", "notes" text, "created_by_id" character(24), CONSTRAINT "PK_d69494e8c24dd3a2131f4d10168" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_loan_installments_due_date" ON "loan_installments"  ("due_date") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_loan_installments_status" ON "loan_installments"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_loan_installments_loan_due_date" ON "loan_installments"  ("loan_id", "due_date") `,
    );
    await queryRunner.query(
      `CREATE TABLE "departments" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying NOT NULL, "code" character varying, "description" text, "active" boolean NOT NULL DEFAULT true, "manager_id" character(24), "budget" numeric, "location" character varying, "color" character varying NOT NULL DEFAULT '#3498db', "created_by_id" character(24), CONSTRAINT "PK_839517a681a86bb84cbcc6a1e9d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_departments_name" ON "departments"  ("name") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_departments_manager_id" ON "departments"  ("manager_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."employee_role" AS ENUM('admin', 'manager', 'HR', 'employee', 'CEO', 'accountant')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."experience_level" AS ENUM('junior', 'mid', 'senior', 'expert')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."employment_type" AS ENUM('full_time', 'part_time', 'contractor', 'intern', 'temporary', 'casual', 'freelancer', 'probation')`,
    );
    await queryRunner.query(
      `CREATE TABLE "employees" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying NOT NULL, "avatar" character varying, "job_title" character varying NOT NULL, "national_id" character varying NOT NULL, "address" character varying, "email" character varying NOT NULL, "phone" character varying NOT NULL, "birth_date" TIMESTAMP WITH TIME ZONE, "alternative_phone" character varying, "department_id" character(24) NOT NULL, "work_location" character varying NOT NULL, "bonus" numeric NOT NULL DEFAULT '0', "role" "public"."employee_role" NOT NULL DEFAULT 'employee', "level_of_experience" "public"."experience_level" NOT NULL, "employment_type" "public"."employment_type" NOT NULL, "manager_id" character(24), "salary" numeric NOT NULL, "employment_date" TIMESTAMP WITH TIME ZONE NOT NULL, "active" boolean NOT NULL DEFAULT true, "employee_id" integer NOT NULL DEFAULT nextval('employees_employee_id_seq'), "deleted_at" TIMESTAMP WITH TIME ZONE, "documents" jsonb NOT NULL DEFAULT '[]', "shift_start" TIMESTAMP WITH TIME ZONE, "shift_end" TIMESTAMP WITH TIME ZONE, CONSTRAINT "chk_employees_not_own_manager" CHECK (manager_id IS NULL OR manager_id <> id), CONSTRAINT "PK_b9535a98350d5b26e7eb0c26af4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_employees_national_id" ON "employees"  ("national_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_employees_email" ON "employees"  ("email") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_employees_role" ON "employees"  ("role") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_employees_manager_id" ON "employees"  ("manager_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_employees_employee_id" ON "employees"  ("employee_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_employees_department_active" ON "employees"  ("department_id", "active") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."payroll_status" AS ENUM('draft', 'pending', 'paid', 'cancelled')`,
    );
    await queryRunner.query(
      `CREATE TABLE "payrolls" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "employee_id" character(24) NOT NULL, "overtime" numeric NOT NULL DEFAULT '0', "salary" numeric NOT NULL, "total" numeric, "date" TIMESTAMP WITH TIME ZONE NOT NULL, "month" integer, "year" integer, "status" "public"."payroll_status" NOT NULL DEFAULT 'draft', "payment_date" TIMESTAMP WITH TIME ZONE, "payment_method" "public"."payment_method", "notes" text, "created_by_id" character(24), "is_active" boolean NOT NULL DEFAULT true, "deduction_amount" numeric NOT NULL DEFAULT '0', "deduction_purpose" character varying, "bonus_amount" numeric NOT NULL DEFAULT '0', "bonus_purpose" character varying, CONSTRAINT "PK_4fc19dcf3522661435565b5ecf3" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_payrolls_status" ON "payrolls"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_payrolls_month_year" ON "payrolls"  ("month", "year") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_payrolls_employee_date" ON "payrolls"  ("employee_id", "date") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."currency" AS ENUM('EGP', 'SAR', 'AED', 'QAR', 'EUR', 'USD')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."customer_status" AS ENUM('active', 'inactive')`,
    );
    await queryRunner.query(
      `CREATE TABLE "customers" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying NOT NULL, "email" character varying, "phone" character varying, "currency" "public"."currency" NOT NULL, "notes" text, "address" character varying, "country" character varying, "city" character varying, "tax_number" character varying, "status" "public"."customer_status" NOT NULL DEFAULT 'active', "is_deleted" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_133ec679a801fab5e070f73d3ea" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "categories" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "category" character varying NOT NULL, CONSTRAINT "PK_24dbc6126a28ff948da33e97d3b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_categories_category" ON "categories"  ("category") `,
    );
    await queryRunner.query(
      `CREATE TABLE "products" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying NOT NULL, "code" character varying NOT NULL, "wholesale_price" numeric NOT NULL, "retail_price" numeric NOT NULL, "tax" numeric NOT NULL, "description" character varying, "category_id" character(24) NOT NULL, "unit" numeric NOT NULL DEFAULT '0', "img" character varying array NOT NULL DEFAULT '{}', "total" numeric NOT NULL DEFAULT '0', CONSTRAINT "PK_0806c755e0aca124e67c0cf6d7d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_products_code" ON "products"  ("code") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_products_category_id" ON "products"  ("category_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "sale_order_in_trip_goods" ("id" character(24) NOT NULL, "sale_order_in_trip_id" character(24) NOT NULL, "position" integer NOT NULL, "product_id" character(24) NOT NULL, "code" character varying, "unit" numeric, "wholesale_price" numeric, "discount" numeric, "total" numeric, CONSTRAINT "PK_c2b9334c11729f4c8f9131841dd" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sale_order_in_trip_goods_product_id" ON "sale_order_in_trip_goods"  ("product_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sale_order_in_trip_goods_order_id" ON "sale_order_in_trip_goods"  ("sale_order_in_trip_id", "position") `,
    );
    await queryRunner.query(
      `CREATE TABLE "sale_orders_in_trip" ("id" character(24) NOT NULL, "customer_id" character(24) NOT NULL, "order_date" TIMESTAMP WITH TIME ZONE, "order_number" integer, "total" numeric, CONSTRAINT "PK_806af49c63bd1267ea836934c2d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sale_orders_in_trip_customer_id" ON "sale_orders_in_trip"  ("customer_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "trip_invoices" ("id" character(24) NOT NULL, "sale_order_id" character(24), CONSTRAINT "PK_e3ba8c0eaa499ed3e2698df8bec" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_trip_invoices_sale_order_id" ON "trip_invoices"  ("sale_order_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "mobile_stocks" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "representative" character varying NOT NULL, "capacity" numeric NOT NULL, "year" integer NOT NULL, "name" character varying NOT NULL, "brand" character varying NOT NULL, CONSTRAINT "PK_788609b7be567e067bcae48cf6c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "representatives" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "user_id" character(24) NOT NULL, "region" character varying NOT NULL, "territory" character varying NOT NULL, "supervisor_id" character(24), "commission_rate" numeric NOT NULL DEFAULT '0', "target_sales" numeric NOT NULL DEFAULT '0', "current_sales" numeric NOT NULL DEFAULT '0', "active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_80e9af53802d5e0376d1ae8f68c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_representatives_user_id" ON "representatives"  ("user_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "trips" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "representative_id" character(24) NOT NULL, "car_id" character(24) NOT NULL, "driver" character varying, "location" character varying, "date" TIMESTAMP WITH TIME ZONE, "expenseses" numeric, "sales" numeric, "status" character varying NOT NULL DEFAULT 'inprogress', "trip_number" integer, "total_products_value" numeric NOT NULL DEFAULT '0', "loaded_at" TIMESTAMP WITH TIME ZONE, "completed_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_f71c231dee9c05a9522f9e840f5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_trips_representative_id" ON "trips"  ("representative_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_trips_car_id" ON "trips"  ("car_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_trips_status" ON "trips"  ("status") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."trip_product_status" AS ENUM('pending', 'loaded', 'sold', 'returned')`,
    );
    await queryRunner.query(
      `CREATE TABLE "trip_products" ("id" character(24) NOT NULL, "trip_id" character(24) NOT NULL, "position" integer NOT NULL, "product_id" character(24) NOT NULL, "quantity" numeric NOT NULL, "price" numeric NOT NULL, "total" numeric NOT NULL DEFAULT '0', "notes" text, "status" "public"."trip_product_status" NOT NULL DEFAULT 'pending', "returned_quantity" numeric NOT NULL DEFAULT '0', CONSTRAINT "PK_a1be88fe0cfc2a76afcddb5fe75" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_trip_products_product_id" ON "trip_products"  ("product_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_trip_products_trip_id" ON "trip_products"  ("trip_id", "position") `,
    );
    await queryRunner.query(
      `CREATE TABLE "customer_organizations" ("customer_id" character(24) NOT NULL, "organization_id" character(24) NOT NULL, CONSTRAINT "PK_3e6eb6eb2fd7aff615a43c3a259" PRIMARY KEY ("customer_id", "organization_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_customer_organizations_organization_id" ON "customer_organizations"  ("organization_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."inventory_status" AS ENUM('active', 'inactive', 'maintenance')`,
    );
    await queryRunner.query(
      `CREATE TABLE "inventories" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying NOT NULL, "avatar" character varying NOT NULL DEFAULT '', "location" character varying NOT NULL, "capacity" numeric NOT NULL DEFAULT '1000', "organization_id" character(24), "description" character varying NOT NULL DEFAULT '', "status" "public"."inventory_status" NOT NULL DEFAULT 'active', "manager_id" character(24), "contact_phone" character varying, "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_7b1946392ffdcb50cfc6ac78c0e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_inventories_name" ON "inventories"  ("name") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_inventories_organization_id" ON "inventories"  ("organization_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_inventories_status" ON "inventories"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_inventories_manager_id" ON "inventories"  ("manager_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."stock_transfer_status" AS ENUM('draft', 'shipping', 'delivered', 'cancelled')`,
    );
    await queryRunner.query(
      `CREATE TABLE "stock_transfers" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "status" "public"."stock_transfer_status" NOT NULL DEFAULT 'delivered', "reference" character varying NOT NULL, "from_id" character(24) NOT NULL, "to_id" character(24), "to_mobile_stock_id" character(24), "shipping_cost" numeric NOT NULL DEFAULT '0', "notes" text, "created_by_id" character(24), "approved_by_id" character(24), CONSTRAINT "PK_ef738a3a4a578c7f1802c1bb50a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_stock_transfers_reference" ON "stock_transfers"  ("reference") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_stock_transfers_from_id" ON "stock_transfers"  ("from_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_stock_transfers_to_id" ON "stock_transfers"  ("to_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_stock_transfers_to_mobile_stock_id" ON "stock_transfers"  ("to_mobile_stock_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "stock_transfer_items" ("id" character(24) NOT NULL, "transfer_id" character(24) NOT NULL, "position" integer NOT NULL, "product_id" character(24) NOT NULL, "unit" numeric NOT NULL, "name" character varying, "code" character varying, CONSTRAINT "PK_8acee6121ab8a5135dc84495588" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_stock_transfer_items_product_id" ON "stock_transfer_items"  ("product_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_stock_transfer_items_transfer_id" ON "stock_transfer_items"  ("transfer_id", "position") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."stock_transaction_type" AS ENUM('purchase', 'sale', 'adjustment', 'transfer', 'return')`,
    );
    await queryRunner.query(
      `CREATE TABLE "stock_transactions" ("id" character(24) NOT NULL, "stock_id" character(24) NOT NULL, "position" integer NOT NULL, "type" "public"."stock_transaction_type", "quantity" numeric, "reference_id" character(24), "reference_type" character varying, "notes" text, "performed_by_id" character(24), "date" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1aa2430f5ac950c26da6e1ff222" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_stock_transactions_stock_id" ON "stock_transactions"  ("stock_id", "position") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."stock_status" AS ENUM('in-stock', 'low-stock', 'out-of-stock', 'overstock')`,
    );
    await queryRunner.query(
      `CREATE TABLE "stocks" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "product_id" character(24) NOT NULL, "inventory_id" character(24), "mobile_stock_id" character(24), "quantity" numeric NOT NULL DEFAULT '0', "min_quantity" numeric NOT NULL DEFAULT '10', "max_quantity" numeric NOT NULL DEFAULT '1000', "status" "public"."stock_status" NOT NULL DEFAULT 'in-stock', "last_updated_by_id" character(24), "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "chk_stocks_one_location" CHECK ((inventory_id IS NULL) <> (mobile_stock_id IS NULL)), CONSTRAINT "PK_b5b1ee4ac914767229337974575" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_stocks_inventory_id" ON "stocks"  ("inventory_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_stocks_mobile_stock_id" ON "stocks"  ("mobile_stock_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_stocks_product_mobile_stock" ON "stocks"  ("product_id", "mobile_stock_id") WHERE mobile_stock_id IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_stocks_product_inventory" ON "stocks"  ("product_id", "inventory_id") WHERE inventory_id IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."payment_terms" AS ENUM('net-30', 'net-60', 'net-90', 'prepaid', 'cod')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."supplier_status" AS ENUM('active', 'inactive', 'suspended')`,
    );
    await queryRunner.query(
      `CREATE TABLE "suppliers" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying NOT NULL, "email" character varying, "address" character varying NOT NULL, "phone" character varying NOT NULL, "tax_id" character varying, "website" character varying, "payment_terms" "public"."payment_terms" NOT NULL DEFAULT 'net-30', "currency" "public"."currency" NOT NULL DEFAULT 'EGP', "rating" numeric NOT NULL DEFAULT '3', "notes" text, "status" "public"."supplier_status" NOT NULL DEFAULT 'active', "created_by_id" character(24) NOT NULL, "is_deleted" boolean NOT NULL DEFAULT false, "contact_person_name" character varying, "contact_person_position" character varying, "contact_person_phone" character varying, "contact_person_email" character varying, CONSTRAINT "PK_b70ac51766a9e3144f778cfe81e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_suppliers_name" ON "suppliers"  ("name") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_suppliers_email" ON "suppliers"  ("email") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_suppliers_phone" ON "suppliers"  ("phone") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_suppliers_created_by_id" ON "suppliers"  ("created_by_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "supplier_organizations" ("supplier_id" character(24) NOT NULL, "organization_id" character(24) NOT NULL, CONSTRAINT "PK_cfaee74992a31c9cb07d2039549" PRIMARY KEY ("supplier_id", "organization_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_supplier_organizations_organization_id" ON "supplier_organizations"  ("organization_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."attendance_status" AS ENUM('absent', 'present', 'checked-out', 'late', 'leave', 'holiday')`,
    );
    await queryRunner.query(
      `CREATE TABLE "attendances" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "employee_id" character(24) NOT NULL, "date" TIMESTAMP WITH TIME ZONE NOT NULL, "check_in" TIMESTAMP WITH TIME ZONE, "check_out" TIMESTAMP WITH TIME ZONE, "total_hours" numeric NOT NULL DEFAULT '0', "overtime" numeric NOT NULL DEFAULT '0', "deduction" numeric NOT NULL DEFAULT '0', "status" "public"."attendance_status" NOT NULL DEFAULT 'absent', "notes" text, "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_483ed97cd4cd43ab4a117516b69" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_attendances_date" ON "attendances"  ("date") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_attendances_status" ON "attendances"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_attendances_created_at" ON "attendances"  ("created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_attendances_employee_status" ON "attendances"  ("employee_id", "status") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_attendances_employee_date" ON "attendances"  ("employee_id", "date") `,
    );
    await queryRunner.query(
      `CREATE TABLE "user_organizations" ("user_id" character(24) NOT NULL, "organization_id" character(24) NOT NULL, CONSTRAINT "PK_f143fa57706c0fb840301ad7049" PRIMARY KEY ("user_id", "organization_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_user_organizations_organization_id" ON "user_organizations"  ("organization_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "purchase_order_items" ("id" character(24) NOT NULL, "purchase_order_id" character(24) NOT NULL, "position" integer NOT NULL, "product_id" character(24) NOT NULL, "name" character varying NOT NULL, "quantity" numeric NOT NULL, "delivered_quantity" numeric NOT NULL DEFAULT '0', "remaining_quantity" numeric, "wholesale_price" numeric NOT NULL, "retail_price" numeric NOT NULL, "discount" numeric NOT NULL DEFAULT '0', "total" numeric, "inventory_id" character(24), CONSTRAINT "PK_e8b7568d25c41e3290db596b312" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_purchase_order_items_product_id" ON "purchase_order_items"  ("product_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_purchase_order_items_purchase_order_id" ON "purchase_order_items"  ("purchase_order_id", "position") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."purchase_order_status" AS ENUM('draft', 'approved', 'shipped', 'delivered', 'canceled', 'invoiced')`,
    );
    await queryRunner.query(
      `CREATE TABLE "purchase_orders" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "supplier_id" character(24) NOT NULL, "organization_id" character(24) NOT NULL, "invoice_number" character varying, "expected_delivery_date" TIMESTAMP WITH TIME ZONE NOT NULL, "currency" "public"."currency" NOT NULL, "status" "public"."purchase_order_status" NOT NULL DEFAULT 'draft', "notes" text, "created_by_id" character(24) NOT NULL, "total_amount" numeric, "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_05148947415204a897e8beb2553" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_purchase_orders_supplier_id" ON "purchase_orders"  ("supplier_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_purchase_orders_organization_id" ON "purchase_orders"  ("organization_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_purchase_orders_invoice_number" ON "purchase_orders"  ("invoice_number") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_purchase_orders_status" ON "purchase_orders"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_purchase_orders_created_by_id" ON "purchase_orders"  ("created_by_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "purchase_invoice_items" ("id" character(24) NOT NULL, "purchase_invoice_id" character(24) NOT NULL, "position" integer NOT NULL, "product_id" character(24) NOT NULL, "code" character varying NOT NULL, "delivered_quantity" numeric NOT NULL DEFAULT '0', "quantity" numeric NOT NULL, "wholesale_price" numeric NOT NULL, "retail_price" numeric NOT NULL, "total" numeric, "tax" numeric NOT NULL DEFAULT '0', "inventory_id" character(24), CONSTRAINT "PK_58ee6edea797913186eb5f3b329" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_purchase_invoice_items_product_id" ON "purchase_invoice_items"  ("product_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_purchase_invoice_items_purchase_invoice_id" ON "purchase_invoice_items"  ("purchase_invoice_id", "position") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."invoice_payment_status" AS ENUM('paid', 'unpaid', 'partial')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."purchase_invoice_status" AS ENUM('pending', 'approved', 'rejected', 'completed')`,
    );
    await queryRunner.query(
      `CREATE TABLE "purchase_invoices" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "invoice_number" character varying NOT NULL, "purchase_order_id" character(24) NOT NULL, "supplier_id" character(24) NOT NULL, "organization_id" character(24) NOT NULL, "payment_status" "public"."invoice_payment_status" NOT NULL DEFAULT 'unpaid', "notes" text, "total_payment" numeric NOT NULL DEFAULT '0', "due_date" TIMESTAMP WITH TIME ZONE NOT NULL, "status" "public"."purchase_invoice_status" NOT NULL DEFAULT 'pending', CONSTRAINT "PK_efa8a22a9bf7685952deba65c30" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_purchase_invoices_invoice_number" ON "purchase_invoices"  ("invoice_number") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_purchase_invoices_purchase_order_id" ON "purchase_invoices"  ("purchase_order_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_purchase_invoices_supplier_id" ON "purchase_invoices"  ("supplier_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_purchase_invoices_organization_id" ON "purchase_invoices"  ("organization_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."purchase_payment_method" AS ENUM('cash', 'bank', 'credit')`,
    );
    await queryRunner.query(
      `CREATE TABLE "purchase_invoice_payments" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "supplier_id" character(24) NOT NULL, "invoice_id" character(24) NOT NULL, "amount" numeric NOT NULL, "remaining_amount" numeric NOT NULL DEFAULT '0', "payment_method" "public"."purchase_payment_method" NOT NULL DEFAULT 'cash', "payment_date" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "notes" text, CONSTRAINT "PK_abc6cc5c43abd765fa954f294ed" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_purchase_invoice_payments_supplier_id" ON "purchase_invoice_payments"  ("supplier_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_purchase_invoice_payments_invoice_id" ON "purchase_invoice_payments"  ("invoice_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "sale_order_items" ("id" character(24) NOT NULL, "sale_order_id" character(24) NOT NULL, "position" integer NOT NULL, "product_id" character(24) NOT NULL, "name" character varying NOT NULL, "code" character varying NOT NULL, "quantity" numeric NOT NULL, "wholesale_price" numeric NOT NULL, "retail_price" numeric NOT NULL, "discount" numeric NOT NULL DEFAULT '0', "tax" numeric NOT NULL DEFAULT '0', "total" numeric, "inventory_id" character(24), CONSTRAINT "PK_6c46724b3d93b4c233ca288871a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sale_order_items_product_id" ON "sale_order_items"  ("product_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sale_order_items_sale_order_id" ON "sale_order_items"  ("sale_order_id", "position") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."sale_order_status" AS ENUM('draft', 'approved', 'shipped', 'delivered', 'canceled', 'invoiced', 'pending')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."sale_order_payment_status" AS ENUM('pending', 'partial', 'paid')`,
    );
    await queryRunner.query(
      `CREATE TABLE "sale_orders" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "customer_id" character(24) NOT NULL, "organization_id" character(24) NOT NULL, "invoice_number" character varying, "expected_delivery_date" TIMESTAMP WITH TIME ZONE NOT NULL, "currency" "public"."currency" NOT NULL, "status" "public"."sale_order_status" NOT NULL DEFAULT 'draft', "notes" text, "created_by_id" character(24) NOT NULL, "shipping_cost" numeric NOT NULL DEFAULT '0', "total_amount" numeric, "payment_status" "public"."sale_order_payment_status" NOT NULL DEFAULT 'pending', "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_ba301b7939d3333e8821ff92637" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sale_orders_customer_id" ON "sale_orders"  ("customer_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sale_orders_organization_id" ON "sale_orders"  ("organization_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_sale_orders_invoice_number" ON "sale_orders"  ("invoice_number") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sale_orders_status" ON "sale_orders"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sale_orders_created_by_id" ON "sale_orders"  ("created_by_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "sale_invoices" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "invoice_number" character varying NOT NULL, "sale_order_id" character(24) NOT NULL, "customer_id" character(24) NOT NULL, "organization_id" character(24) NOT NULL, "payment_status" "public"."invoice_payment_status" NOT NULL DEFAULT 'unpaid', "notes" text, "total_payment" numeric NOT NULL, "amount_paid" numeric NOT NULL DEFAULT '0', "amount_due" numeric, "due_date" TIMESTAMP WITH TIME ZONE, "created_by_id" character(24) NOT NULL, "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_60e00db29772a98d544fe50f7b1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_sale_invoices_invoice_number" ON "sale_invoices"  ("invoice_number") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sale_invoices_sale_order_id" ON "sale_invoices"  ("sale_order_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sale_invoices_customer_id" ON "sale_invoices"  ("customer_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sale_invoices_organization_id" ON "sale_invoices"  ("organization_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sale_invoices_created_by_id" ON "sale_invoices"  ("created_by_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "sale_invoice_items" ("id" character(24) NOT NULL, "sale_invoice_id" character(24) NOT NULL, "position" integer NOT NULL, "product_id" character(24) NOT NULL, "code" character varying NOT NULL, "quantity" numeric NOT NULL, "wholesale_price" numeric NOT NULL, "retail_price" numeric NOT NULL, "discount" numeric NOT NULL DEFAULT '0', "tax" numeric NOT NULL DEFAULT '0', "total" numeric NOT NULL, "inventory_id" character(24), CONSTRAINT "PK_f6ee1370c1e9511ec59ca68118f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sale_invoice_items_product_id" ON "sale_invoice_items"  ("product_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_sale_invoice_items_sale_invoice_id" ON "sale_invoice_items"  ("sale_invoice_id", "position") `,
    );
    await queryRunner.query(
      `CREATE TABLE "stats_snapshots" ("id" character(24) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "total_revenue" numeric NOT NULL DEFAULT '0', "total_expenses" numeric NOT NULL DEFAULT '0', "total_profit" numeric NOT NULL DEFAULT '0', "total_bank" numeric NOT NULL DEFAULT '0', "total_receivable" numeric NOT NULL DEFAULT '0', "total_payable" numeric NOT NULL DEFAULT '0', "total_gross_profit" numeric NOT NULL DEFAULT '0', "net_profit" numeric NOT NULL DEFAULT '0', "calculated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_fe6f6036988ac2083c7907d7a84" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_stats_snapshots_calculated_at" ON "stats_snapshots"  ("calculated_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "accounts" ADD CONSTRAINT "FK_82655922433e50df4fd451d5240" FOREIGN KEY ("parent_account_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "journal_entries" ADD CONSTRAINT "FK_2b4f095a070c9eb5f6174485962" FOREIGN KEY ("journal_id") REFERENCES "journals"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "journal_entry_lines" ADD CONSTRAINT "FK_9a54f62140d93c608634baad589" FOREIGN KEY ("journal_entry_id") REFERENCES "journal_entries"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "journal_entry_lines" ADD CONSTRAINT "FK_4a4fcd732e7b109880444ebc9c1" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "organizations" ADD CONSTRAINT "FK_245468c5a2914202a3081b1494e" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "loans" ADD CONSTRAINT "FK_ff30c3d51bb2413f150614ecf47" FOREIGN KEY ("borrower_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "loans" ADD CONSTRAINT "FK_aedd3f4caefaed714df4a3a64d5" FOREIGN KEY ("borrower_organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "loans" ADD CONSTRAINT "FK_eaf20bfa98c325636b41a2f9513" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "loans" ADD CONSTRAINT "FK_0fa1b4aafe228e09f4e1ecf6da8" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "loan_installments" ADD CONSTRAINT "FK_f6145c74d39af652c08d787d20a" FOREIGN KEY ("loan_id") REFERENCES "loans"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "loan_installments" ADD CONSTRAINT "FK_7ebb2ab0a095bc1f0fa7c4d691c" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "departments" ADD CONSTRAINT "FK_ef8a4fb89ff96bbe98f1798798c" FOREIGN KEY ("manager_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "departments" ADD CONSTRAINT "FK_c92e8cfee06c8e18abd172ea9e1" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "employees" ADD CONSTRAINT "FK_678a3540f843823784b0fe4a4f2" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "employees" ADD CONSTRAINT "FK_bcdf921072a19dd2758a628c5c0" FOREIGN KEY ("manager_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payrolls" ADD CONSTRAINT "FK_5145d894f823722a43ec3e1955e" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payrolls" ADD CONSTRAINT "FK_fcca9ece3fb39cbfdc13241802c" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "FK_9a5f6868c96e0069e699f33e124" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_order_in_trip_goods" ADD CONSTRAINT "FK_938cc751e593b635949f09d5b39" FOREIGN KEY ("sale_order_in_trip_id") REFERENCES "sale_orders_in_trip"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_order_in_trip_goods" ADD CONSTRAINT "FK_9654041e2337ee049ddf06b7a7a" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_orders_in_trip" ADD CONSTRAINT "FK_1cd500f35c2d492262d7aa7abb9" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "trip_invoices" ADD CONSTRAINT "FK_998ce2a9382ed75459a220c363d" FOREIGN KEY ("sale_order_id") REFERENCES "sale_orders_in_trip"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "representatives" ADD CONSTRAINT "FK_aa54fd2a73d2fc37da5746c74e1" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "representatives" ADD CONSTRAINT "FK_a8c1cec48b79939f82a268fd644" FOREIGN KEY ("supervisor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "trips" ADD CONSTRAINT "FK_fed8c788c854f7cfa8045523aef" FOREIGN KEY ("representative_id") REFERENCES "representatives"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "trips" ADD CONSTRAINT "FK_dfea9f5c01666a915e9eb1aca5b" FOREIGN KEY ("car_id") REFERENCES "mobile_stocks"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "trip_products" ADD CONSTRAINT "FK_4f4f11f3b4bb9ff1945ddbbe033" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "trip_products" ADD CONSTRAINT "FK_cb453b474e48cc5c12356e932a8" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_organizations" ADD CONSTRAINT "FK_acf7e0b5bbbb061103ee8f499b3" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_organizations" ADD CONSTRAINT "FK_e48606520d5b47343cf006b8f30" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "inventories" ADD CONSTRAINT "FK_9662abc41c8b7a1386f69614d26" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "inventories" ADD CONSTRAINT "FK_6bc429a16dbbfbe72d75ce635b6" FOREIGN KEY ("manager_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfers" ADD CONSTRAINT "FK_b12221d5b289f70864c5ef78c19" FOREIGN KEY ("from_id") REFERENCES "inventories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfers" ADD CONSTRAINT "FK_7522f6388d0a334e8ab32575beb" FOREIGN KEY ("to_id") REFERENCES "inventories"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfers" ADD CONSTRAINT "FK_ca68dc3a8ac425896ce9f5baa70" FOREIGN KEY ("to_mobile_stock_id") REFERENCES "mobile_stocks"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfers" ADD CONSTRAINT "FK_efe11b31d123f1c1cee35af9a9c" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfers" ADD CONSTRAINT "FK_b1da27bfa576e23508308a06cc5" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfer_items" ADD CONSTRAINT "FK_6a0f024e84c92b964c516aa7b79" FOREIGN KEY ("transfer_id") REFERENCES "stock_transfers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfer_items" ADD CONSTRAINT "FK_cb5cee89889c9acfd70cd519810" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transactions" ADD CONSTRAINT "FK_4dbf317b2227e136b7faf7aac1d" FOREIGN KEY ("stock_id") REFERENCES "stocks"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transactions" ADD CONSTRAINT "FK_a243ae36b579ef7f7edf1b1a05e" FOREIGN KEY ("performed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stocks" ADD CONSTRAINT "FK_cdcdc9a4b531cbd24c06bc4f9e7" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stocks" ADD CONSTRAINT "FK_23087e54b47049aa7dc66c7456f" FOREIGN KEY ("inventory_id") REFERENCES "inventories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stocks" ADD CONSTRAINT "FK_0dbfdc3a259941e43c148124c65" FOREIGN KEY ("mobile_stock_id") REFERENCES "mobile_stocks"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stocks" ADD CONSTRAINT "FK_196ddccd406c79a67205835987c" FOREIGN KEY ("last_updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "suppliers" ADD CONSTRAINT "FK_07837b276a6cef18a41c33b5ffb" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_organizations" ADD CONSTRAINT "FK_a55e75a3e8f42044f2525806fd1" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_organizations" ADD CONSTRAINT "FK_39b578e2403660f64041408d697" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendances" ADD CONSTRAINT "FK_43dca8b4751d7449a38b583991c" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_organizations" ADD CONSTRAINT "FK_6881b23cd1a8924e4bf61515fbb" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_organizations" ADD CONSTRAINT "FK_9dae16cdea66aeba1eb6f6ddf29" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_order_items" ADD CONSTRAINT "FK_3f92bb44026cedfe235c8b91244" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_order_items" ADD CONSTRAINT "FK_d5089517fc19b1b9fb04454740c" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_order_items" ADD CONSTRAINT "FK_2c3850d70ce0111d8f5d7815da5" FOREIGN KEY ("inventory_id") REFERENCES "inventories"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_orders" ADD CONSTRAINT "FK_d16a885aa88447ccfd010e739b0" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_orders" ADD CONSTRAINT "FK_ae7f7b1d42c24b9ef3eb6d8d966" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_orders" ADD CONSTRAINT "FK_1fdd0d65d22a9a9b3d43d7392d1" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoice_items" ADD CONSTRAINT "FK_e555a45474b9885415a7e56ff95" FOREIGN KEY ("purchase_invoice_id") REFERENCES "purchase_invoices"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoice_items" ADD CONSTRAINT "FK_d467c7387aab6757316054575f4" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoice_items" ADD CONSTRAINT "FK_0bfeef7da087bff585e36c12982" FOREIGN KEY ("inventory_id") REFERENCES "inventories"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoices" ADD CONSTRAINT "FK_fac428e903bb34d2ee97826bc97" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoices" ADD CONSTRAINT "FK_630ee361e2d29027088cf136b3a" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoices" ADD CONSTRAINT "FK_1adbecc9e483f49c31a4b82a12b" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoice_payments" ADD CONSTRAINT "FK_f65d6d02e5dbd57b7b537d42362" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoice_payments" ADD CONSTRAINT "FK_e5a2574a7b4eb77c374b615fbd4" FOREIGN KEY ("invoice_id") REFERENCES "purchase_invoices"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_order_items" ADD CONSTRAINT "FK_0daefdde353da7e339bee1c4536" FOREIGN KEY ("sale_order_id") REFERENCES "sale_orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_order_items" ADD CONSTRAINT "FK_b9f385f53bd1122a01a70752efd" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_order_items" ADD CONSTRAINT "FK_b941165524e5f29b71c5a64234d" FOREIGN KEY ("inventory_id") REFERENCES "inventories"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_orders" ADD CONSTRAINT "FK_9e9acd38e926ac6f9bf11b655fe" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_orders" ADD CONSTRAINT "FK_13c73cca98f3703940b8e056879" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_orders" ADD CONSTRAINT "FK_3c96dde2d5932aec302f3cbc028" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_invoices" ADD CONSTRAINT "FK_30aff40355a6901dfa831ffac79" FOREIGN KEY ("sale_order_id") REFERENCES "sale_orders"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_invoices" ADD CONSTRAINT "FK_8c3462752862a21c031e3e13d94" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_invoices" ADD CONSTRAINT "FK_3f0fb563924f5b5d53026bb3fff" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_invoices" ADD CONSTRAINT "FK_a2c5dba0f26ce6b55af50ad9528" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_invoice_items" ADD CONSTRAINT "FK_113ad8da385a388b41fce3642db" FOREIGN KEY ("sale_invoice_id") REFERENCES "sale_invoices"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_invoice_items" ADD CONSTRAINT "FK_415c20a0a88cd6dc5f998303c34" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_invoice_items" ADD CONSTRAINT "FK_83043ec1497e42ed650a08fbd33" FOREIGN KEY ("inventory_id") REFERENCES "inventories"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER SEQUENCE "users_job_id_seq" OWNED BY "users"."job_id"`,
    );
    await queryRunner.query(
      `ALTER SEQUENCE "employees_employee_id_seq" OWNED BY "employees"."employee_id"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "sale_invoice_items" DROP CONSTRAINT "FK_83043ec1497e42ed650a08fbd33"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_invoice_items" DROP CONSTRAINT "FK_415c20a0a88cd6dc5f998303c34"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_invoice_items" DROP CONSTRAINT "FK_113ad8da385a388b41fce3642db"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_invoices" DROP CONSTRAINT "FK_a2c5dba0f26ce6b55af50ad9528"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_invoices" DROP CONSTRAINT "FK_3f0fb563924f5b5d53026bb3fff"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_invoices" DROP CONSTRAINT "FK_8c3462752862a21c031e3e13d94"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_invoices" DROP CONSTRAINT "FK_30aff40355a6901dfa831ffac79"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_orders" DROP CONSTRAINT "FK_3c96dde2d5932aec302f3cbc028"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_orders" DROP CONSTRAINT "FK_13c73cca98f3703940b8e056879"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_orders" DROP CONSTRAINT "FK_9e9acd38e926ac6f9bf11b655fe"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_order_items" DROP CONSTRAINT "FK_b941165524e5f29b71c5a64234d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_order_items" DROP CONSTRAINT "FK_b9f385f53bd1122a01a70752efd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_order_items" DROP CONSTRAINT "FK_0daefdde353da7e339bee1c4536"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoice_payments" DROP CONSTRAINT "FK_e5a2574a7b4eb77c374b615fbd4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoice_payments" DROP CONSTRAINT "FK_f65d6d02e5dbd57b7b537d42362"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoices" DROP CONSTRAINT "FK_1adbecc9e483f49c31a4b82a12b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoices" DROP CONSTRAINT "FK_630ee361e2d29027088cf136b3a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoices" DROP CONSTRAINT "FK_fac428e903bb34d2ee97826bc97"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoice_items" DROP CONSTRAINT "FK_0bfeef7da087bff585e36c12982"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoice_items" DROP CONSTRAINT "FK_d467c7387aab6757316054575f4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoice_items" DROP CONSTRAINT "FK_e555a45474b9885415a7e56ff95"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_orders" DROP CONSTRAINT "FK_1fdd0d65d22a9a9b3d43d7392d1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_orders" DROP CONSTRAINT "FK_ae7f7b1d42c24b9ef3eb6d8d966"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_orders" DROP CONSTRAINT "FK_d16a885aa88447ccfd010e739b0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_order_items" DROP CONSTRAINT "FK_2c3850d70ce0111d8f5d7815da5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_order_items" DROP CONSTRAINT "FK_d5089517fc19b1b9fb04454740c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_order_items" DROP CONSTRAINT "FK_3f92bb44026cedfe235c8b91244"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_organizations" DROP CONSTRAINT "FK_9dae16cdea66aeba1eb6f6ddf29"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_organizations" DROP CONSTRAINT "FK_6881b23cd1a8924e4bf61515fbb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendances" DROP CONSTRAINT "FK_43dca8b4751d7449a38b583991c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_organizations" DROP CONSTRAINT "FK_39b578e2403660f64041408d697"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_organizations" DROP CONSTRAINT "FK_a55e75a3e8f42044f2525806fd1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "suppliers" DROP CONSTRAINT "FK_07837b276a6cef18a41c33b5ffb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stocks" DROP CONSTRAINT "FK_196ddccd406c79a67205835987c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stocks" DROP CONSTRAINT "FK_0dbfdc3a259941e43c148124c65"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stocks" DROP CONSTRAINT "FK_23087e54b47049aa7dc66c7456f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stocks" DROP CONSTRAINT "FK_cdcdc9a4b531cbd24c06bc4f9e7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transactions" DROP CONSTRAINT "FK_a243ae36b579ef7f7edf1b1a05e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transactions" DROP CONSTRAINT "FK_4dbf317b2227e136b7faf7aac1d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfer_items" DROP CONSTRAINT "FK_cb5cee89889c9acfd70cd519810"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfer_items" DROP CONSTRAINT "FK_6a0f024e84c92b964c516aa7b79"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfers" DROP CONSTRAINT "FK_b1da27bfa576e23508308a06cc5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfers" DROP CONSTRAINT "FK_efe11b31d123f1c1cee35af9a9c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfers" DROP CONSTRAINT "FK_ca68dc3a8ac425896ce9f5baa70"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfers" DROP CONSTRAINT "FK_7522f6388d0a334e8ab32575beb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfers" DROP CONSTRAINT "FK_b12221d5b289f70864c5ef78c19"`,
    );
    await queryRunner.query(
      `ALTER TABLE "inventories" DROP CONSTRAINT "FK_6bc429a16dbbfbe72d75ce635b6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "inventories" DROP CONSTRAINT "FK_9662abc41c8b7a1386f69614d26"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_organizations" DROP CONSTRAINT "FK_e48606520d5b47343cf006b8f30"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_organizations" DROP CONSTRAINT "FK_acf7e0b5bbbb061103ee8f499b3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "trip_products" DROP CONSTRAINT "FK_cb453b474e48cc5c12356e932a8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "trip_products" DROP CONSTRAINT "FK_4f4f11f3b4bb9ff1945ddbbe033"`,
    );
    await queryRunner.query(
      `ALTER TABLE "trips" DROP CONSTRAINT "FK_dfea9f5c01666a915e9eb1aca5b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "trips" DROP CONSTRAINT "FK_fed8c788c854f7cfa8045523aef"`,
    );
    await queryRunner.query(
      `ALTER TABLE "representatives" DROP CONSTRAINT "FK_a8c1cec48b79939f82a268fd644"`,
    );
    await queryRunner.query(
      `ALTER TABLE "representatives" DROP CONSTRAINT "FK_aa54fd2a73d2fc37da5746c74e1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "trip_invoices" DROP CONSTRAINT "FK_998ce2a9382ed75459a220c363d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_orders_in_trip" DROP CONSTRAINT "FK_1cd500f35c2d492262d7aa7abb9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_order_in_trip_goods" DROP CONSTRAINT "FK_9654041e2337ee049ddf06b7a7a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_order_in_trip_goods" DROP CONSTRAINT "FK_938cc751e593b635949f09d5b39"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT "FK_9a5f6868c96e0069e699f33e124"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payrolls" DROP CONSTRAINT "FK_fcca9ece3fb39cbfdc13241802c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payrolls" DROP CONSTRAINT "FK_5145d894f823722a43ec3e1955e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "employees" DROP CONSTRAINT "FK_bcdf921072a19dd2758a628c5c0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "employees" DROP CONSTRAINT "FK_678a3540f843823784b0fe4a4f2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "departments" DROP CONSTRAINT "FK_c92e8cfee06c8e18abd172ea9e1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "departments" DROP CONSTRAINT "FK_ef8a4fb89ff96bbe98f1798798c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "loan_installments" DROP CONSTRAINT "FK_7ebb2ab0a095bc1f0fa7c4d691c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "loan_installments" DROP CONSTRAINT "FK_f6145c74d39af652c08d787d20a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "loans" DROP CONSTRAINT "FK_0fa1b4aafe228e09f4e1ecf6da8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "loans" DROP CONSTRAINT "FK_eaf20bfa98c325636b41a2f9513"`,
    );
    await queryRunner.query(
      `ALTER TABLE "loans" DROP CONSTRAINT "FK_aedd3f4caefaed714df4a3a64d5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "loans" DROP CONSTRAINT "FK_ff30c3d51bb2413f150614ecf47"`,
    );
    await queryRunner.query(
      `ALTER TABLE "organizations" DROP CONSTRAINT "FK_245468c5a2914202a3081b1494e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "journal_entry_lines" DROP CONSTRAINT "FK_4a4fcd732e7b109880444ebc9c1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "journal_entry_lines" DROP CONSTRAINT "FK_9a54f62140d93c608634baad589"`,
    );
    await queryRunner.query(
      `ALTER TABLE "journal_entries" DROP CONSTRAINT "FK_2b4f095a070c9eb5f6174485962"`,
    );
    await queryRunner.query(
      `ALTER TABLE "accounts" DROP CONSTRAINT "FK_82655922433e50df4fd451d5240"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_stats_snapshots_calculated_at"`,
    );
    await queryRunner.query(`DROP TABLE "stats_snapshots"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_sale_invoice_items_sale_invoice_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_sale_invoice_items_product_id"`,
    );
    await queryRunner.query(`DROP TABLE "sale_invoice_items"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_sale_invoices_created_by_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_sale_invoices_organization_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_sale_invoices_customer_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_sale_invoices_sale_order_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."uq_sale_invoices_invoice_number"`,
    );
    await queryRunner.query(`DROP TABLE "sale_invoices"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_sale_orders_created_by_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_sale_orders_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."uq_sale_orders_invoice_number"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_sale_orders_organization_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_sale_orders_customer_id"`,
    );
    await queryRunner.query(`DROP TABLE "sale_orders"`);
    await queryRunner.query(`DROP TYPE "public"."sale_order_payment_status"`);
    await queryRunner.query(`DROP TYPE "public"."sale_order_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_sale_order_items_sale_order_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_sale_order_items_product_id"`,
    );
    await queryRunner.query(`DROP TABLE "sale_order_items"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_purchase_invoice_payments_invoice_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_purchase_invoice_payments_supplier_id"`,
    );
    await queryRunner.query(`DROP TABLE "purchase_invoice_payments"`);
    await queryRunner.query(`DROP TYPE "public"."purchase_payment_method"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_purchase_invoices_organization_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_purchase_invoices_supplier_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_purchase_invoices_purchase_order_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."uq_purchase_invoices_invoice_number"`,
    );
    await queryRunner.query(`DROP TABLE "purchase_invoices"`);
    await queryRunner.query(`DROP TYPE "public"."purchase_invoice_status"`);
    await queryRunner.query(`DROP TYPE "public"."invoice_payment_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_purchase_invoice_items_purchase_invoice_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_purchase_invoice_items_product_id"`,
    );
    await queryRunner.query(`DROP TABLE "purchase_invoice_items"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_purchase_orders_created_by_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_purchase_orders_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."uq_purchase_orders_invoice_number"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_purchase_orders_organization_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_purchase_orders_supplier_id"`,
    );
    await queryRunner.query(`DROP TABLE "purchase_orders"`);
    await queryRunner.query(`DROP TYPE "public"."purchase_order_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_purchase_order_items_purchase_order_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_purchase_order_items_product_id"`,
    );
    await queryRunner.query(`DROP TABLE "purchase_order_items"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_user_organizations_organization_id"`,
    );
    await queryRunner.query(`DROP TABLE "user_organizations"`);
    await queryRunner.query(
      `DROP INDEX "public"."uq_attendances_employee_date"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_attendances_employee_status"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_attendances_created_at"`);
    await queryRunner.query(`DROP INDEX "public"."idx_attendances_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_attendances_date"`);
    await queryRunner.query(`DROP TABLE "attendances"`);
    await queryRunner.query(`DROP TYPE "public"."attendance_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_supplier_organizations_organization_id"`,
    );
    await queryRunner.query(`DROP TABLE "supplier_organizations"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_suppliers_created_by_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."uq_suppliers_phone"`);
    await queryRunner.query(`DROP INDEX "public"."uq_suppliers_email"`);
    await queryRunner.query(`DROP INDEX "public"."idx_suppliers_name"`);
    await queryRunner.query(`DROP TABLE "suppliers"`);
    await queryRunner.query(`DROP TYPE "public"."supplier_status"`);
    await queryRunner.query(`DROP TYPE "public"."payment_terms"`);
    await queryRunner.query(
      `DROP INDEX "public"."uq_stocks_product_inventory"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."uq_stocks_product_mobile_stock"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_stocks_mobile_stock_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_stocks_inventory_id"`);
    await queryRunner.query(`DROP TABLE "stocks"`);
    await queryRunner.query(`DROP TYPE "public"."stock_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_stock_transactions_stock_id"`,
    );
    await queryRunner.query(`DROP TABLE "stock_transactions"`);
    await queryRunner.query(`DROP TYPE "public"."stock_transaction_type"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_stock_transfer_items_transfer_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_stock_transfer_items_product_id"`,
    );
    await queryRunner.query(`DROP TABLE "stock_transfer_items"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_stock_transfers_to_mobile_stock_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_stock_transfers_to_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_stock_transfers_from_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."uq_stock_transfers_reference"`,
    );
    await queryRunner.query(`DROP TABLE "stock_transfers"`);
    await queryRunner.query(`DROP TYPE "public"."stock_transfer_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_inventories_manager_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_inventories_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_inventories_organization_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_inventories_name"`);
    await queryRunner.query(`DROP TABLE "inventories"`);
    await queryRunner.query(`DROP TYPE "public"."inventory_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_customer_organizations_organization_id"`,
    );
    await queryRunner.query(`DROP TABLE "customer_organizations"`);
    await queryRunner.query(`DROP INDEX "public"."idx_trip_products_trip_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_trip_products_product_id"`,
    );
    await queryRunner.query(`DROP TABLE "trip_products"`);
    await queryRunner.query(`DROP TYPE "public"."trip_product_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_trips_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_trips_car_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_trips_representative_id"`,
    );
    await queryRunner.query(`DROP TABLE "trips"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_representatives_user_id"`,
    );
    await queryRunner.query(`DROP TABLE "representatives"`);
    await queryRunner.query(`DROP TABLE "mobile_stocks"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_trip_invoices_sale_order_id"`,
    );
    await queryRunner.query(`DROP TABLE "trip_invoices"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_sale_orders_in_trip_customer_id"`,
    );
    await queryRunner.query(`DROP TABLE "sale_orders_in_trip"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_sale_order_in_trip_goods_order_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_sale_order_in_trip_goods_product_id"`,
    );
    await queryRunner.query(`DROP TABLE "sale_order_in_trip_goods"`);
    await queryRunner.query(`DROP INDEX "public"."idx_products_category_id"`);
    await queryRunner.query(`DROP INDEX "public"."uq_products_code"`);
    await queryRunner.query(`DROP TABLE "products"`);
    await queryRunner.query(`DROP INDEX "public"."uq_categories_category"`);
    await queryRunner.query(`DROP TABLE "categories"`);
    await queryRunner.query(`DROP TABLE "customers"`);
    await queryRunner.query(`DROP TYPE "public"."customer_status"`);
    await queryRunner.query(`DROP TYPE "public"."currency"`);
    await queryRunner.query(`DROP INDEX "public"."uq_payrolls_employee_date"`);
    await queryRunner.query(`DROP INDEX "public"."idx_payrolls_month_year"`);
    await queryRunner.query(`DROP INDEX "public"."idx_payrolls_status"`);
    await queryRunner.query(`DROP TABLE "payrolls"`);
    await queryRunner.query(`DROP TYPE "public"."payroll_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_employees_department_active"`,
    );
    await queryRunner.query(`DROP INDEX "public"."uq_employees_employee_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_employees_manager_id"`);
    await queryRunner.query(`DROP INDEX "public"."idx_employees_role"`);
    await queryRunner.query(`DROP INDEX "public"."uq_employees_email"`);
    await queryRunner.query(`DROP INDEX "public"."uq_employees_national_id"`);
    await queryRunner.query(`DROP TABLE "employees"`);
    await queryRunner.query(`DROP TYPE "public"."employment_type"`);
    await queryRunner.query(`DROP TYPE "public"."experience_level"`);
    await queryRunner.query(`DROP TYPE "public"."employee_role"`);
    await queryRunner.query(`DROP INDEX "public"."idx_departments_manager_id"`);
    await queryRunner.query(`DROP INDEX "public"."uq_departments_name"`);
    await queryRunner.query(`DROP TABLE "departments"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_loan_installments_loan_due_date"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_loan_installments_status"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_loan_installments_due_date"`,
    );
    await queryRunner.query(`DROP TABLE "loan_installments"`);
    await queryRunner.query(`DROP TYPE "public"."payment_method"`);
    await queryRunner.query(`DROP TYPE "public"."loan_installment_status"`);
    await queryRunner.query(`DROP INDEX "public"."idx_loans_status"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_loans_borrower_organization_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_loans_borrower_user_id"`);
    await queryRunner.query(`DROP TABLE "loans"`);
    await queryRunner.query(`DROP TYPE "public"."loan_status"`);
    await queryRunner.query(`DROP TYPE "public"."loan_borrower_type"`);
    await queryRunner.query(`DROP INDEX "public"."idx_organizations_user_id"`);
    await queryRunner.query(`DROP INDEX "public"."uq_organizations_email"`);
    await queryRunner.query(`DROP TABLE "organizations"`);
    await queryRunner.query(`DROP TYPE "public"."organization_status"`);
    await queryRunner.query(`DROP INDEX "public"."uq_users_job_id"`);
    await queryRunner.query(`DROP INDEX "public"."uq_users_email"`);
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP TYPE "public"."user_role"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_journal_entry_lines_journal_entry_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."idx_journal_entry_lines_account_id"`,
    );
    await queryRunner.query(`DROP TABLE "journal_entry_lines"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_journal_entries_journal_id"`,
    );
    await queryRunner.query(`DROP TABLE "journal_entries"`);
    await queryRunner.query(`DROP TYPE "public"."journal_entry_status"`);
    await queryRunner.query(`DROP INDEX "public"."uq_journals_code"`);
    await queryRunner.query(`DROP TABLE "journals"`);
    await queryRunner.query(
      `DROP INDEX "public"."idx_accounts_parent_account_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."idx_accounts_is_active"`);
    await queryRunner.query(`DROP INDEX "public"."idx_accounts_type"`);
    await queryRunner.query(`DROP INDEX "public"."uq_accounts_code"`);
    await queryRunner.query(`DROP TABLE "accounts"`);
    await queryRunner.query(`DROP TYPE "public"."account_currency"`);
    await queryRunner.query(`DROP TYPE "public"."account_type"`);
  }
}
