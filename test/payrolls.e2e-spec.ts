import request from 'supertest';
import { Account } from '../src/modules/accounting/accounts/account.entity.js';
import { Journal } from '../src/modules/accounting/journals/journal.entity.js';
import { Payroll } from '../src/modules/accounting/payrolls/payroll.entity.js';
import { saveRow, tag } from './utils/catalog.js';
import { createDepartmentRow, createEmployee } from './utils/organization.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

describe('Payrolls (e2e)', () => {
  let testApp: TestApp;
  let token: string;
  let departmentId: string;
  const http = () => request(testApp.app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });

  const payroll = async (date = '2026-03-01') => {
    const employee = await createEmployee(testApp, departmentId);
    return saveRow(testApp, Payroll, {
      employeeId: employee.id,
      date: new Date(date),
      salary: 1000,
      overtime: 0,
      bonus: { amount: 100, purpose: null },
      deduction: { amount: 0, purpose: null },
      total: 1100,
      month: 3,
      year: 2026,
    });
  };
  const account = (name: string) =>
    saveRow(testApp, Account, {
      name,
      code: `A${tag().toUpperCase()}`,
      type: 'asset',
      amount: 5000,
    });
  const amountOf = async (id: string) =>
    (await testApp.dataSource.getRepository(Account).findOneByOrFail({ id }))
      .amount;
  const pay = (id: string, body: object = {}) =>
    http().post(`/api/v1/payrolls/pay/${id}`).set(auth()).send(body);

  beforeAll(async () => {
    testApp = await createTestApp();
    token = (await createUser(testApp, { role: 'CEO' })).token;
    departmentId = (await createDepartmentRow(testApp)).id;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('refuses to pay without the accounts or journal, then pays once with a posted entry', async () => {
    const unpaid = await payroll();
    const noAccounts = await pay(unpaid.id);
    expect(noAccounts.status).toBe(404);
    expect(noAccounts.body.message).toBe(
      '🛑 Required accounting accounts not found',
    );

    const bank = await account('cash/bank');
    const salaries = await account('HR Salaries');
    const noJournal = await pay(unpaid.id);
    expect(noJournal.status).toBe(404);
    expect(noJournal.body.message).toBe('🛑 Payroll journal not found');

    await saveRow(testApp, Journal, {
      name: 'Payroll',
      journalType: 'payroll',
      code: `J-${tag()}`,
    });
    const paid = await pay(unpaid.id, { paymentMethod: 'cash' });
    expect(paid.status).toBe(200);
    expect(paid.body.message).toBe('Payroll paid successfully');
    expect(paid.body.data.payroll).toEqual(
      expect.objectContaining({
        id: unpaid.id,
        status: 'paid',
        paymentMethod: 'cash',
        paymentDate: expect.any(String),
      }),
    );
    expect(paid.body.data.journalEntry).toEqual(
      expect.objectContaining({
        status: 'posted',
        reference: expect.stringMatching(/^PAY-\d+$/),
        totalDebit: 1100,
        totalCredit: 1100,
      }),
    );
    expect(await amountOf(bank.id)).toBe(3900);
    expect(await amountOf(salaries.id)).toBe(6100);

    const again = await pay(unpaid.id);
    expect(again.status).toBe(400);
    expect(again.body.message).toBe('🛑 Payroll has already been paid');
    expect(await amountOf(bank.id)).toBe(3900);

    const update = await http()
      .patch(`/api/v1/payrolls/${unpaid.id}`)
      .set(auth())
      .send({ salary: 1 });
    expect(update.status).toBe(400);
    expect(update.body.message).toBe('🛑 Cannot update paid payroll');
  });

  it('updates the payroll fields and recomputes the total', async () => {
    const draft = await payroll('2026-04-01');
    const patch = (body: object) =>
      http().patch(`/api/v1/payrolls/${draft.id}`).set(auth()).send(body);

    const updated = await patch({
      salary: '1200',
      overtime: 50,
      deduction: { amount: 30, purpose: 'late' },
      status: 'pending',
      total: 1,
      employee: '507f1f77bcf86cd799439011',
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toEqual(
      expect.objectContaining({
        salary: 1200,
        overtime: 50,
        bonus: { amount: 100 },
        deduction: { amount: 30, purpose: 'late' },
        total: 1320,
        status: 'pending',
        month: 4,
        year: 2026,
      }),
    );
    expect(updated.body.data.employee._id).toBe(draft.employeeId);

    const negative = await patch({ deduction: { amount: 5000 } });
    expect(negative.status).toBe(400);
    expect(negative.body.message).toBe('Total cannot be negative');

    const paidStatus = await patch({ status: 'paid' });
    expect(paidStatus.status).toBe(400);

    const cancelled = await patch({ status: 'cancelled' });
    expect(cancelled.status).toBe(200);
    const refused = await pay(draft.id);
    expect(refused.status).toBe(400);
    expect(refused.body.message).toBe('🛑 Cannot pay a cancelled payroll');
  });

  it('lists payrolls and summarises an employee history', async () => {
    const first = await payroll('2026-05-01');
    const list = await http().get('/api/v1/payrolls').set(auth());
    expect(list.status).toBe(200);
    expect(list.body.message).toBe('Payrolls fetched successfully');

    const history = await http()
      .get(`/api/v1/payrolls/employee/${first.employeeId}`)
      .set(auth());
    expect(history.status).toBe(200);
    expect(history.body).toEqual(
      expect.objectContaining({
        message: 'Employee payroll history fetched successfully',
        employeeId: first.employeeId,
        summary: {
          totalPayrolls: 1,
          paidCount: 0,
          pendingCount: 1,
          totalPaid: 0,
          pendingAmount: 1100,
        },
      }),
    );
    expect(history.body.payrolls[0].employee).toEqual(
      expect.objectContaining({ _id: first.employeeId }),
    );

    const missing = await pay('507f1f77bcf86cd799439011');
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe(
      '🛑 No payroll found with ID: 507f1f77bcf86cd799439011',
    );
  });
});
