import request from 'supertest';
import { Account } from '../src/modules/accounting/accounts/account.entity.js';
import { Journal } from '../src/modules/accounting/journals/journal.entity.js';
import type { User } from '../src/modules/identity/users/user.entity.js';
import { saveRow, tag } from './utils/catalog.js';
import { createOrganizationRow } from './utils/organization.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

const nextMonth = () => new Date(Date.now() + 30 * 864e5).toISOString();

describe('Loans (e2e)', () => {
  let testApp: TestApp;
  let ceo: { user: User; token: string };
  let organizationId: string;
  const http = () => request(testApp.app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${ceo.token}` });
  const create = (body: object = {}) =>
    http()
      .post('/api/v1/loans')
      .set(auth())
      .send({
        borrowerType: 'Organization',
        borrower: organizationId,
        loanAmount: 1000,
        installmentNumber: 3,
        interestRate: 10,
        startDate: nextMonth(),
        ...body,
      });
  const amountOf = async (id: string) =>
    (await testApp.dataSource.getRepository(Account).findOneByOrFail({ id }))
      .amount;

  beforeAll(async () => {
    testApp = await createTestApp();
    ceo = await createUser(testApp, { role: 'CEO' });
    organizationId = (await createOrganizationRow(testApp, ceo.user.id)).id;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('creates a pending loan with its computed terms', async () => {
    const response = await create({ status: 'active', remainingBalance: 1 });
    expect(response.status).toBe(201);
    expect(response.body.message).toBe('Loan created successfully');
    expect(response.body.data).toEqual(
      expect.objectContaining({
        borrowerType: 'Organization',
        borrowerId: organizationId,
        borrowerName: expect.stringMatching(/^Org /),
        totalPayable: 1100,
        installmentAmount: 366.67,
        remainingBalance: 1100,
        status: 'pending',
        createdById: ceo.user.id,
        createdByName: ceo.user.name,
        summary: {
          totalAmount: 1100,
          remainingAmount: 1100,
          paidAmount: 0,
          progressPercentage: '0.00',
          installmentProgress: '0/3',
        },
      }),
    );

    const unknown = await create({ borrower: '507f1f77bcf86cd799439011' });
    expect(unknown.status).toBe(400);
    expect(unknown.body.errors[0].msg).toBe('Borrower not found');

    const past = await create({ startDate: '2020-01-01' });
    expect(past.status).toBe(400);
    expect(past.body.errors[0].msg).toBe('Start date cannot be in the past');
  });

  it('updates pending loans only, recomputing their terms', async () => {
    const id = (await create()).body.data.id as string;
    const patch = (body: object) =>
      http().patch(`/api/v1/loans/${id}`).set(auth()).send(body);

    const updated = await patch({ interestRate: 20, installmentNumber: 4 });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toEqual(
      expect.objectContaining({
        totalPayable: 1200,
        installmentAmount: 300,
        remainingBalance: 1200,
      }),
    );
    expect((await patch({ status: 'active' })).status).toBe(400);

    const rejected = await patch({ status: 'rejected' });
    expect(rejected.body.data.status).toBe('rejected');
    const late = await patch({ interestRate: 1 });
    expect(late.status).toBe(400);
    expect(late.body.message).toBe('🛑 Can only update pending loans');
  });

  it('approves once: installments, the loan entry and balances, then a summary', async () => {
    await saveRow(testApp, Journal, {
      name: 'Loans',
      journalType: 'loan',
      code: `J-${tag()}`,
    });
    const payable = await saveRow(testApp, Account, {
      name: 'Loan Payable',
      code: `A${tag().toUpperCase()}`,
      type: 'liability',
    });
    const cash = await saveRow(testApp, Account, {
      name: 'cash/bank',
      code: `A${tag().toUpperCase()}`,
      type: 'asset',
    });
    const loan = (await create()).body.data;

    const approved = await http()
      .post(`/api/v1/loans/approve/${loan.id}`)
      .set(auth());
    expect(approved.status).toBe(200);
    expect(approved.body.message).toBe('Loan approved successfully');
    expect(approved.body.data.loan).toEqual(
      expect.objectContaining({
        status: 'active',
        approvedById: ceo.user.id,
      }),
    );
    expect(approved.body.data.journalEntryCreated).toBe(true);
    const installments = approved.body.data.installments as {
      dueDate: string;
      status: string;
    }[];
    expect(installments).toHaveLength(3);
    expect(
      new Date(installments[1]!.dueDate).getMonth() -
        new Date(installments[0]!.dueDate).getMonth(),
    ).toBeOneOf([1, -11]);
    expect(await amountOf(payable.id)).toBe(1100);
    expect(await amountOf(cash.id)).toBe(1100);

    const again = await http()
      .post(`/api/v1/loans/approve/${loan.id}`)
      .set(auth());
    expect(again.status).toBe(400);
    expect(again.body.message).toBe('🛑 Only pending loans can be approved');

    const summary = await http()
      .get(`/api/v1/loans/summary/${loan.id}`)
      .set(auth());
    expect(summary.status).toBe(200);
    expect(summary.body.data.summary).toEqual(
      expect.objectContaining({
        totalInstallments: 3,
        pendingInstallments: 3,
        totalPending: 1100,
        nextDueDate: installments[0]!.dueDate,
      }),
    );
    expect(summary.body.data.loan.installments).toHaveLength(3);

    const removed = await http().delete(`/api/v1/loans/${loan.id}`).set(auth());
    expect(removed.status).toBe(400);
    expect(removed.body.message).toBe(
      '🛑 Cannot delete loan with existing installments',
    );
  });

  it('lists, filters by borrower, and deletes loans without installments', async () => {
    const id = (await create()).body.data.id as string;
    const list = await http()
      .get(`/api/v1/loans?borrower=${organizationId}&status=pending`)
      .set(auth());
    expect(list.status).toBe(200);
    expect(
      (list.body.data as { id: string }[]).map((loan) => loan.id),
    ).toContain(id);

    expect(
      (await http().delete(`/api/v1/loans/${id}`).set(auth())).status,
    ).toBe(204);
    const gone = await http().get(`/api/v1/loans/${id}`).set(auth());
    expect(gone.status).toBe(404);
    const missing = await http()
      .post(`/api/v1/loans/approve/${id}`)
      .set(auth());
    expect(missing.body.message).toBe(`🛑 No loan found with ID: ${id}`);
  });
});
