import request from 'supertest';
import { Account } from '../src/modules/accounting/accounts/account.entity.js';
import { Journal } from '../src/modules/accounting/journals/journal.entity.js';
import { saveRow, tag } from './utils/catalog.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

describe('Journal entries (e2e)', () => {
  let testApp: TestApp;
  let token: string;
  let journalId: string;
  const http = () => request(testApp.app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });

  const account = (amount = 0) =>
    saveRow(testApp, Account, {
      name: `Account ${tag()}`,
      code: `A${tag().toUpperCase()}`,
      type: 'asset',
      amount,
    });
  const amountOf = async (id: string) =>
    (await testApp.dataSource.getRepository(Account).findOneByOrFail({ id }))
      .amount;
  const create = (body: object) =>
    http().post('/api/v1/journal-entries').set(auth()).send(body);
  const balanced = (debitId: string, creditId: string, amount = 50) => ({
    journalId,
    lines: [
      { accountId: debitId, description: ' in ', debit: amount },
      { accountId: creditId, credit: String(amount) },
    ],
  });

  beforeAll(async () => {
    testApp = await createTestApp();
    token = (await createUser(testApp, { role: 'admin' })).token;
    journalId = (
      await saveRow(testApp, Journal, {
        name: 'General',
        journalType: 'general',
        code: `J-${tag()}`,
      })
    ).id;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('creates a balanced draft entry with a generated reference', async () => {
    const [cash, sales] = [await account(), await account()];
    const response = await create({
      ...balanced(cash.id, sales.id),
      status: 'posted',
    });
    expect(response.status).toBe(201);
    expect(response.body.message).toBe('Journal entry created successfully');
    expect(response.body.data).toEqual(
      expect.objectContaining({
        journalId,
        status: 'draft',
        reference: expect.stringMatching(/^JE-\d+-\d+$/),
        totalDebit: 50,
        totalCredit: 50,
        lines: [
          { accountId: cash.id, description: 'in', debit: 50, credit: 0 },
          { accountId: sales.id, debit: 0, credit: 50 },
        ],
      }),
    );
  });

  it('refuses unbalanced entries, unknown journals and accounts, and single lines', async () => {
    const [cash, sales] = [await account(), await account()];
    const unbalanced = await create({
      journalId,
      lines: [
        { accountId: cash.id, debit: 50 },
        { accountId: sales.id, credit: 40 },
      ],
    });
    expect(unbalanced.status).toBe(400);
    expect(unbalanced.body.message).toBe(
      'Total debits must equal total credits',
    );

    const journal = await create({
      ...balanced(cash.id, sales.id),
      journalId: '507f1f77bcf86cd799439011',
    });
    expect(journal.status).toBe(404);
    expect(journal.body.message).toBe(
      '🛑 No journal found with ID: 507f1f77bcf86cd799439011',
    );

    const unknown = await create(balanced(cash.id, '507f1f77bcf86cd799439012'));
    expect(unknown.status).toBe(404);
    expect(unknown.body.message).toBe(
      '🛑 No account found with ID: 507f1f77bcf86cd799439012',
    );

    const single = await create({
      journalId,
      lines: [{ accountId: cash.id, debit: 0 }],
    });
    expect(single.status).toBe(400);
    expect(single.body.errors[0].msg).toBe('At least 2 lines are required');
  });

  it('posts once, moving each account by debit minus credit', async () => {
    const [cash, sales] = [await account(10), await account(10)];
    const id = (
      await create({
        journalId,
        lines: [
          { accountId: cash.id, debit: 30, credit: 5 },
          { accountId: sales.id, credit: 25 },
        ],
      })
    ).body.data.id as string;

    const posted = await http()
      .post(`/api/v1/journal-entries/post/${id}`)
      .set(auth());
    expect(posted.status).toBe(200);
    expect(posted.body.message).toBe('Journal entry posted successfully');
    expect(posted.body.data.status).toBe('posted');
    expect(await amountOf(cash.id)).toBe(35);
    expect(await amountOf(sales.id)).toBe(-15);

    const again = await http()
      .post(`/api/v1/journal-entries/post/${id}`)
      .set(auth());
    expect(again.status).toBe(400);
    expect(again.body.message).toBe('🛑 Journal entry already posted');
    expect(await amountOf(cash.id)).toBe(35);

    const update = await http()
      .patch(`/api/v1/journal-entries/${id}`)
      .set(auth())
      .send({ notes: 'late' });
    expect(update.status).toBe(400);
    expect(update.body.message).toBe('🛑 Cannot update posted journal entry');
    const remove = await http()
      .delete(`/api/v1/journal-entries/${id}`)
      .set(auth());
    expect(remove.status).toBe(400);
    expect(remove.body.message).toBe('🛑 Cannot delete posted journal entry');
  });

  it('updates and deletes drafts, keeping them balanced and unposted', async () => {
    const [cash, sales] = [await account(), await account()];
    const id = (await create(balanced(cash.id, sales.id))).body.data
      .id as string;
    const patch = (body: object) =>
      http().patch(`/api/v1/journal-entries/${id}`).set(auth()).send(body);

    const updated = await patch({
      notes: 'fixed',
      lines: [
        { accountId: cash.id, debit: 70 },
        { accountId: sales.id, credit: 70 },
      ],
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toEqual(
      expect.objectContaining({ notes: 'fixed', totalDebit: 70 }),
    );

    const unbalanced = await patch({
      lines: [
        { accountId: cash.id, debit: 70 },
        { accountId: sales.id, credit: 1 },
      ],
    });
    expect(unbalanced.status).toBe(400);
    expect((await patch({ status: 'posted' })).status).toBe(400);

    const read = await http().get(`/api/v1/journal-entries/${id}`).set(auth());
    expect(read.status).toBe(200);
    expect(read.body.data.journalId).toEqual(
      expect.objectContaining({ _id: journalId, journalType: 'general' }),
    );
    expect(read.body.data.lines[0].accountId).toEqual(
      expect.objectContaining({ _id: cash.id, type: 'asset' }),
    );

    const removed = await http()
      .delete(`/api/v1/journal-entries/${id}`)
      .set(auth());
    expect(removed.status).toBe(204);
    const gone = await http().get(`/api/v1/journal-entries/${id}`).set(auth());
    expect(gone.status).toBe(404);
    expect(gone.body.message).toBe(`🛑 No document for this ID: ${id}`);

    const list = await http().get('/api/v1/journal-entries').set(auth());
    expect(list.status).toBe(200);
  });
});
