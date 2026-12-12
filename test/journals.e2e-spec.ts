import request from 'supertest';
import { Account } from '../src/modules/accounting/accounts/account.entity.js';
import { JournalEntryLine } from '../src/modules/accounting/journal-entries/journal-entry-line.entity.js';
import { JournalEntry } from '../src/modules/accounting/journal-entries/journal-entry.entity.js';
import { saveRow, tag } from './utils/catalog.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

describe('Journals (e2e)', () => {
  let testApp: TestApp;
  let token: string;
  const http = () => request(testApp.app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const create = (body: object) =>
    http().post('/api/v1/journals').set(auth()).send(body);

  beforeAll(async () => {
    testApp = await createTestApp();
    token = (await createUser(testApp, { role: 'admin' })).token;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('creates, lists and deletes journals, refusing duplicates and journals in use', async () => {
    const code = `J-${tag()}`;
    const created = await create({
      name: 'Sales',
      journalType: 'sales',
      code,
      createdAt: '2000-01-01',
    });
    expect(created.status).toBe(201);
    expect(created.body).toEqual({
      message: 'Journal created successfully',
      data: expect.objectContaining({
        name: 'Sales',
        journalType: 'sales',
        code,
      }),
    });
    expect(created.body.data.createdAt).not.toMatch(/^2000/);

    const duplicate = await create({
      name: 'Again',
      journalType: 'sales',
      code,
    });
    expect(duplicate.status).toBe(400);
    expect(duplicate.body.message).toBe('🛑 Journal code already exists');

    const invalid = await create({ name: 'S', journalType: 'other' });
    expect(
      (invalid.body.errors as { msg: string }[]).map((error) => error.msg),
    ).toEqual(
      expect.arrayContaining([
        'Journal name must be between 2 and 100 characters',
        'Invalid journal type',
        'Journal code is required',
      ]),
    );

    const list = await http().get('/api/v1/journals').set(auth());
    expect(list.status).toBe(200);
    expect(list.body.message).toBe('Journals fetched successfully');

    const id = created.body.data.id as string;
    const account = await saveRow(testApp, Account, {
      name: 'Cash',
      code: `A${tag().toUpperCase()}`,
      type: 'asset',
    });
    const entry = await saveRow(testApp, JournalEntry, { journalId: id });
    await saveRow(testApp, JournalEntryLine, {
      journalEntryId: entry.id,
      position: 0,
      accountId: account.id,
      debit: 40,
      credit: 0,
    });

    const entries = await http()
      .get(`/api/v1/journals/entries/${id}`)
      .set(auth());
    expect(entries.status).toBe(200);
    expect(entries.body.journal.id).toBe(id);
    expect(entries.body.results).toBe(1);
    expect(entries.body.entries[0]).toEqual(
      expect.objectContaining({
        id: entry.id,
        status: 'draft',
        totalDebit: 40,
        totalCredit: 0,
        lines: [
          {
            accountId: { _id: account.id, name: 'Cash', code: account.code },
            debit: 40,
            credit: 0,
          },
        ],
      }),
    );

    const used = await http().delete(`/api/v1/journals/${id}`).set(auth());
    expect(used.status).toBe(400);
    expect(used.body.message).toBe(
      '🛑 Cannot delete journal with existing entries',
    );

    const spare = (
      await create({
        name: 'Spare',
        journalType: 'general',
        code: `J-${tag()}`,
      })
    ).body.data;
    expect(
      (await http().delete(`/api/v1/journals/${spare.id}`).set(auth())).status,
    ).toBe(204);
    const gone = await http()
      .get(`/api/v1/journals/entries/${spare.id}`)
      .set(auth());
    expect(gone.status).toBe(404);
    expect(gone.body.message).toBe(`🛑 No journal found with ID: ${spare.id}`);
  });
});
