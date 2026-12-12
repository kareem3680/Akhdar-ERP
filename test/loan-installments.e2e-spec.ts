import request from 'supertest';
import { Account } from '../src/modules/accounting/accounts/account.entity.js';
import { Journal } from '../src/modules/accounting/journals/journal.entity.js';
import { LoanInstallment } from '../src/modules/accounting/loan-installments/loan-installment.entity.js';
import { Loan } from '../src/modules/accounting/loans/loan.entity.js';
import { LoanScheduler } from '../src/modules/accounting/loans/loan.scheduler.js';
import type { User } from '../src/modules/identity/users/user.entity.js';
import { saveRow, tag } from './utils/catalog.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

const DAY = 864e5;

describe('Loan installments (e2e)', () => {
  let testApp: TestApp;
  let ceo: { user: User; token: string };
  const http = () => request(testApp.app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${ceo.token}` });

  /** An active loan of 200 in two installments of 100, the first due `firstDue`. */
  const activeLoan = async (firstDue: Date) => {
    const loan = await saveRow(testApp, Loan, {
      borrowerType: 'User',
      borrowerUserId: ceo.user.id,
      loanAmount: 200,
      installmentNumber: 2,
      interestRate: 0,
      totalPayable: 200,
      installmentAmount: 100,
      remainingBalance: 200,
      startDate: firstDue,
      status: 'active',
    });
    const installments = [];
    for (const offset of [0, 30]) {
      installments.push(
        await saveRow(testApp, LoanInstallment, {
          loanId: loan.id,
          amount: 100,
          dueDate: new Date(firstDue.getTime() + offset * DAY),
        }),
      );
    }
    return { loan, installments };
  };
  const pay = (id: string, body: object = {}) =>
    http().post(`/api/v1/loan-installments/pay/${id}`).set(auth()).send(body);
  const amountOf = async (id: string) =>
    (await testApp.dataSource.getRepository(Account).findOneByOrFail({ id }))
      .amount;

  beforeAll(async () => {
    testApp = await createTestApp();
    ceo = await createUser(testApp, { role: 'CEO' });
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('pays installments, completing the loan and posting the payment entry', async () => {
    await saveRow(testApp, Journal, {
      name: 'Loan payments',
      journalType: 'loan/payment',
      code: `J-${tag()}`,
    });
    const cash = await saveRow(testApp, Account, {
      name: 'cash/bank',
      code: `A${tag().toUpperCase()}`,
      type: 'asset',
      amount: 1000,
    });
    const payable = await saveRow(testApp, Account, {
      name: 'Loan Payable',
      code: `A${tag().toUpperCase()}`,
      type: 'liability',
      amount: 1000,
    });
    const { loan, installments } = await activeLoan(
      new Date(Date.now() + 5 * DAY),
    );

    const first = await pay(installments[0]!.id, {
      paymentMethod: 'cash',
      notes: 'on time',
    });
    expect(first.status).toBe(200);
    expect(first.body.message).toBe('Installment paid successfully');
    expect(first.body.data).toEqual(
      expect.objectContaining({
        installment: expect.objectContaining({
          status: 'paid',
          paymentMethod: 'cash',
          notes: 'on time',
          borrowerName: ceo.user.name,
        }),
        loan: expect.objectContaining({
          remainingBalance: 100,
          status: 'active',
        }),
        journalEntryCreated: true,
      }),
    );
    expect(await amountOf(cash.id)).toBe(900);
    expect(await amountOf(payable.id)).toBe(900);

    const again = await pay(installments[0]!.id);
    expect(again.status).toBe(400);
    expect(again.body.message).toBe('🛑 Installment has already been paid');

    const last = await pay(installments[1]!.id);
    expect(last.body.data.loan).toEqual(
      expect.objectContaining({ remainingBalance: 0, status: 'completed' }),
    );
    expect(last.body.data.loan.summary.installmentProgress).toBe('0/2');

    const paidDelete = await http()
      .delete(`/api/v1/loan-installments/${installments[0]!.id}`)
      .set(auth());
    expect(paidDelete.status).toBe(400);
    expect(paidDelete.body.message).toBe('🛑 Cannot delete paid installment');
    expect(loan.id).toBeTruthy();
  });

  it('reads, lists by due date, reports overdue ones and deletes unpaid ones', async () => {
    const { loan, installments } = await activeLoan(
      new Date(Date.now() - 10 * DAY),
    );
    const read = await http()
      .get(`/api/v1/loan-installments/${installments[0]!.id}`)
      .set(auth());
    expect(read.status).toBe(200);
    expect(read.body.data).toEqual(
      expect.objectContaining({
        status: 'overdue',
        daysOverdue: 11,
        loanStatus: 'active',
      }),
    );

    const ranged = await http()
      .get(
        `/api/v1/loan-installments?loanId=${loan.id}&from=${new Date(Date.now() - 20 * DAY).toISOString()}&to=${new Date().toISOString()}`,
      )
      .set(auth());
    expect(ranged.body.results).toBe(1);

    const overdue = await http()
      .get('/api/v1/loan-installments/overdue')
      .set(auth());
    expect(overdue.status).toBe(200);
    expect(overdue.body.totalOverdue).toBeGreaterThanOrEqual(100);

    const removed = await http()
      .delete(`/api/v1/loan-installments/${installments[1]!.id}`)
      .set(auth());
    expect(removed.status).toBe(204);
    const gone = await pay(installments[1]!.id);
    expect(gone.status).toBe(404);
    expect(gone.body.message).toBe(
      `🛑 No installment found with ID: ${installments[1]!.id}`,
    );
  });

  it('marks overdue installments and defaults long-overdue loans on schedule', async () => {
    const { loan, installments } = await activeLoan(
      new Date(Date.now() - 40 * DAY),
    );
    const scheduler = testApp.app.get(LoanScheduler);
    expect(await scheduler.markOverdueInstallments()).toBeGreaterThanOrEqual(1);
    const marked = await testApp.dataSource
      .getRepository(LoanInstallment)
      .findOneByOrFail({ id: installments[0]!.id });
    expect(marked.status).toBe('overdue');
    expect(await scheduler.markOverdueInstallments()).toBe(0);

    expect(await scheduler.checkDefaultedLoans()).toBeGreaterThanOrEqual(1);
    const defaulted = await testApp.dataSource
      .getRepository(Loan)
      .findOneByOrFail({ id: loan.id });
    expect(defaulted.status).toBe('defaulted');
    expect(await scheduler.checkDefaultedLoans()).toBe(0);
  });
});
