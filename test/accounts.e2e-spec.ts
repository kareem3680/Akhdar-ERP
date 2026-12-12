import request from 'supertest';
import { JournalEntry } from '../src/modules/accounting/journal-entries/journal-entry.entity.js';
import { JournalEntryLine } from '../src/modules/accounting/journal-entries/journal-entry-line.entity.js';
import { Journal } from '../src/modules/accounting/journals/journal.entity.js';
import { saveRow, tag } from './utils/catalog.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser } from './utils/users.js';

const code = () => `A${tag().toUpperCase()}`;

describe('Accounts (e2e)', () => {
  let testApp: TestApp;
  let token: string;
  const http = () => request(testApp.app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const create = (body: object) =>
    http().post('/api/v1/accounts').set(auth()).send(body);

  beforeAll(async () => {
    testApp = await createTestApp();
    token = (await createUser(testApp, { role: 'CEO' })).token;
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('creates accounts, refusing duplicate codes and unknown parents', async () => {
    const parentCode = code();
    const parent = await create({
      name: 'Assets',
      code: parentCode,
      type: 'asset',
    });
    expect(parent.status).toBe(201);
    expect(parent.body.message).toBe('Account created successfully');
    expect(parent.body.data).toEqual(
      expect.objectContaining({
        name: 'Assets',
        code: parentCode,
        amount: 0,
        currency: 'EGP',
        isActive: true,
      }),
    );

    const child = await create({
      name: 'Cash',
      code: code(),
      type: 'asset',
      parentAccount: parent.body.data.id,
      isActive: false,
    });
    expect(child.status).toBe(201);
    expect(child.body.data.isActive).toBe(true);
    expect(child.body.data.parentAccount).toBe(parent.body.data.id);

    const duplicate = await create({
      name: 'Again',
      code: parentCode,
      type: 'asset',
    });
    expect(duplicate.status).toBe(400);
    expect(duplicate.body.message).toBe('🛑 Account code already exists');

    const orphan = await create({
      name: 'Orphan',
      code: code(),
      type: 'asset',
      parentAccount: '507f1f77bcf86cd799439011',
    });
    expect(orphan.status).toBe(400);
    expect(orphan.body.errors[0].msg).toBe('Parent account not found');

    const invalid = await create({ name: 'x', code: 'lower', type: 'other' });
    expect(invalid.status).toBe(400);
    expect(
      (invalid.body.errors as { msg: string }[]).map((error) => error.msg),
    ).toEqual(
      expect.arrayContaining([
        'Account name must be between 2 and 100 characters',
        'Account code must contain only uppercase letters and numbers',
        'Invalid account type',
      ]),
    );

    const list = await http().get('/api/v1/accounts').set(auth());
    expect(list.status).toBe(200);
    const listed = (
      list.body.data as { id: string; parentAccount?: unknown }[]
    ).find((account) => account.id === child.body.data.id);
    expect(listed?.parentAccount).toEqual({
      _id: parent.body.data.id,
      name: 'Assets',
      code: parentCode,
    });
  });

  it('reports an account journal lines and balance, and keeps used accounts', async () => {
    const account = (
      await create({ name: 'Bank', code: code(), type: 'asset' })
    ).body.data;
    const journal = await saveRow(testApp, Journal, {
      name: 'General',
      journalType: 'general',
      code: `J-${tag()}`,
    });
    const entry = await saveRow(testApp, JournalEntry, {
      journalId: journal.id,
      reference: 'REF-1',
    });
    await saveRow(testApp, JournalEntryLine, {
      journalEntryId: entry.id,
      position: 0,
      accountId: account.id,
      description: 'deposit',
      debit: 100,
      credit: 0,
    });
    await saveRow(testApp, JournalEntryLine, {
      journalEntryId: entry.id,
      position: 1,
      accountId: account.id,
      debit: 0,
      credit: 30,
    });

    const entries = await http()
      .get(`/api/v1/accounts/journal-entries/${account.id}`)
      .set(auth());
    expect(entries.status).toBe(200);
    expect(entries.body).toEqual(
      expect.objectContaining({
        message: 'Account journal entries fetched successfully',
        totalDebit: 100,
        totalCredit: 30,
        balance: 70,
      }),
    );
    expect(entries.body.entries[0]).toEqual(
      expect.objectContaining({
        journalEntryId: entry.id,
        reference: 'REF-1',
        description: 'deposit',
        journalName: 'General',
      }),
    );

    const balance = await http()
      .get(`/api/v1/accounts/balance/${account.id}`)
      .set(auth());
    expect(balance.body.data).toEqual(
      expect.objectContaining({ balance: 70, lastUpdated: expect.any(String) }),
    );

    const used = await http()
      .delete(`/api/v1/accounts/${account.id}`)
      .set(auth());
    expect(used.status).toBe(400);
    expect(used.body.message).toBe(
      '🛑 Cannot delete account with existing journal entries',
    );

    const unused = (
      await create({ name: 'Spare', code: code(), type: 'equity' })
    ).body.data;
    expect(
      (await http().delete(`/api/v1/accounts/${unused.id}`).set(auth())).status,
    ).toBe(204);
    const gone = await http()
      .get(`/api/v1/accounts/balance/${unused.id}`)
      .set(auth());
    expect(gone.status).toBe(404);
    expect(gone.body.message).toBe(`🛑 No account found with ID: ${unused.id}`);
  });
});
