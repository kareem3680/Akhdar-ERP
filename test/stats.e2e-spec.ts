import request from 'supertest';
import { Account } from '../src/modules/accounting/accounts/account.entity.js';
import { JournalEntryLine } from '../src/modules/accounting/journal-entries/journal-entry-line.entity.js';
import { JournalEntry } from '../src/modules/accounting/journal-entries/journal-entry.entity.js';
import { Journal } from '../src/modules/accounting/journals/journal.entity.js';
import { Payroll } from '../src/modules/accounting/payrolls/payroll.entity.js';
import type { User } from '../src/modules/identity/users/user.entity.js';
import { SaleOrderItem } from '../src/modules/sales/sale-orders/sale-order-item.entity.js';
import { saveRow } from './utils/catalog.js';
import {
  createDepartmentRow,
  createEmployee,
  createOrganizationRow,
} from './utils/organization.js';
import { createCustomerRow, createSaleOrder } from './utils/sales.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

describe('Stats (e2e)', () => {
  let testApp: TestApp;
  let admin: { user: User; token: string };
  const http = () => request(testApp.app.getHttpServer());
  const as = (token = admin.token) => ({ Authorization: `Bearer ${token}` });

  const account = (id: string, name: string, amount = 0) =>
    saveRow(testApp, Account, {
      id,
      name,
      code: name.toUpperCase(),
      type: 'asset',
      amount,
    });

  beforeAll(async () => {
    testApp = await createTestApp();
    admin = await createUser(testApp, { role: 'admin' });
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('computes the dashboard figures and stores a snapshot', async () => {
    const revenue = await account('68f7aa37ca9c11d20f73e216', 'revenue');
    const salaries = await account('691dd0dad78aa8ff882ce606', 'salaries');
    await account('68efb30d10ece820d2f077dc', 'bank', 1000);
    const journal = await saveRow(testApp, Journal, {
      name: 'General',
      journalType: 'general',
      code: 'GEN',
    });
    const entry = await saveRow(testApp, JournalEntry, {
      journalId: journal.id,
    });
    for (const [position, line] of [
      { accountId: revenue.id, debit: 0, credit: 500 },
      { accountId: salaries.id, debit: 200, credit: 0 },
    ].entries()) {
      await saveRow(testApp, JournalEntryLine, {
        ...line,
        journalEntryId: entry.id,
        position,
        description: 'line',
      });
    }

    const department = await createDepartmentRow(testApp);
    for (const status of ['draft', 'paid'] as const) {
      const employee = await createEmployee(testApp, department.id);
      await saveRow(testApp, Payroll, {
        employeeId: employee.id,
        date: new Date(),
        salary: 1000,
        overtime: 0,
        bonus: { amount: 100, purpose: null },
        deduction: { amount: 0, purpose: null },
        total: 1100,
        month: 3,
        year: 2026,
        status,
      });
    }

    const { order } = await createSaleOrder(testApp, admin.token, {
      customerId: (await createCustomerRow(testApp)).id,
      organizationId: (await createOrganizationRow(testApp, admin.user.id)).id,
    });
    const [item] = await testApp.dataSource
      .getRepository(SaleOrderItem)
      .findBy({ saleOrderId: order.id });
    const sales = item?.total ?? 0;

    const response = await http().get('/api/v1/stats').set(as());

    expect(response.status).toBe(200);
    expect(response.body.message).toBe('Statistics retrieved successfully');
    expect(response.body.data).toEqual({
      totalRevenue: 500,
      totalExpenses: 200,
      totalProfit: 300,
      totalBank: 1300,
      totalReceivable: 0,
      totalPayable: 1100,
      totalGrossProfit: sales - 20,
      netProfit: 300,
      totalUsers: 1,
      totalProducts: 1,
      monthlySales: sales,
      revenuePercentage: '+20.1',
      userPercentage: '+12.5',
      productPercentage: '+8.2',
      monthlySalesPercentage: '-3.4',
      conversionRate: ((1 / 1001) * 100).toFixed(2),
      avgOrderValue: sales.toFixed(2),
      activeSessions: 1429,
      recentActivities: [
        { title: 'New order received', time: '0 minutes ago' },
        { title: 'Product stock updated', time: '0 minutes ago' },
        { title: 'New user registered', time: '0 minutes ago' },
        { title: 'Payment received', time: '2 hours ago' },
      ],
    });

    const history = await http().get('/api/v1/stats/history').set(as());
    expect(history.status).toBe(200);
    expect(history.body.message).toBe(
      'Statistics history retrieved successfully',
    );
    expect(history.body.results).toBe(1);
    expect(history.body.data[0]).toEqual(
      expect.objectContaining({
        _id: expect.any(String),
        totalRevenue: 500,
        totalPayable: 1100,
        netProfit: 300,
        calculatedAt: expect.any(String),
      }),
    );

    const past = await http()
      .get('/api/v1/stats/history')
      .query({ from: '2020-01-01', to: '2020-12-31' })
      .set(as());
    expect(past.body.results).toBe(0);
  });

  it('validates the query and is for admins and the CEO only', async () => {
    const invalid = await http()
      .get('/api/v1/stats/history')
      .query({ type: 'hourly', from: 'soon' })
      .set(as());
    expect(invalid.status).toBe(400);
    expect(invalid.body.errors).toEqual([
      expect.objectContaining({
        msg: 'Start date must be in valid format',
        location: 'query',
      }),
      expect.objectContaining({ msg: 'Invalid report type', path: 'type' }),
    ]);

    const employee = await createUser(testApp, { role: 'employee' });
    const refused = await http().get('/api/v1/stats').set(as(employee.token));
    expect(refused.status).toBe(403);
  });
});
