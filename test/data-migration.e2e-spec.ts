import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runDataMigration } from '../src/database/data-migration/data-migration.js';
import { createTestApp, type TestApp } from './utils/test-app.js';

const oid = (n: number) => ({ $oid: n.toString(16).padStart(24, '0') });
const id = (n: number) => n.toString(16).padStart(24, '0');
const at = (iso: string) => ({ $date: iso });

const dump: Record<string, object[]> = {
  users: [
    {
      _id: oid(1),
      name: 'Owner',
      email: 'owner@example.com',
      password: '$2a$08$legacyhashlegacyhashlegacyhashlegacyhashlegacyhashle',
      role: 'admin',
      jobId: 100,
      organizations: [{ _id: oid(900), organization_id: oid(11) }],
      resetCodeRequests: [at('2024-01-02T00:00:00.000Z')],
      refreshToken: '$2a$08$refresh',
      createdAt: at('2024-01-01T00:00:00.000Z'),
      updatedAt: at('2024-01-01T00:00:00.000Z'),
    },
    {
      _id: oid(2),
      name: 'Clerk',
      email: 'clerk@example.com',
      role: 'employee',
    },
  ],
  organizations: [
    {
      _id: oid(11),
      tradeName: 'Akhdar',
      address: 'Street 1',
      locations: ['Cairo'],
      country: 'EG',
      email: 'org@example.com',
      userId: oid(1),
    },
    {
      _id: oid(12),
      tradeName: 'Orphan',
      address: 'Street 2',
      country: 'EG',
      email: 'orphan@example.com',
      userId: oid(99),
    },
  ],
  departments: [
    { _id: oid(21), name: 'sales', manager: oid(31), createdBy: oid(1) },
  ],
  employees: [
    {
      _id: oid(31),
      name: 'Manager',
      jobTitle: 'Head',
      nationalId: '12345678901234',
      email: 'manager@example.com',
      phone: '0100',
      department: oid(21),
      workLocation: 'HQ',
      levelOfExperience: 'senior',
      employmentType: 'full_time',
      manager: oid(31),
      salary: { $numberInt: '9000' },
      employmentDate: at('2023-05-01T00:00:00.000Z'),
      employeeId: 1000,
      documents: [{ _id: oid(901), fileId: 'f1', viewLink: 'https://drive/v' }],
    },
    {
      _id: oid(32),
      name: 'Staff',
      jobTitle: 'Rep',
      nationalId: '12345678901235',
      email: 'staff@example.com',
      phone: '0101',
      department: oid(21),
      workLocation: 'HQ',
      levelOfExperience: 'junior',
      employmentType: 'part_time',
      manager: oid(31),
      salary: 4000,
      employmentDate: at('2024-02-01T00:00:00.000Z'),
    },
  ],
  categories: [{ _id: oid(41), category: 'Seeds' }],
  products: [
    {
      _id: oid(51),
      name: 'Seed',
      code: 'S-1',
      wholesalePrice: { $numberDouble: '10.5' },
      retailPrice: 12,
      tax: 0,
      category: oid(41),
    },
  ],
  customers: [
    {
      _id: oid(61),
      name: 'Buyer',
      currency: 'EGP',
      organizationId: [oid(11), oid(12)],
    },
  ],
  mobilestocks: [
    {
      _id: oid(71),
      representative: 'Ali',
      capacity: 100,
      year: 2020,
      name: 'Van',
      brand: 'X',
    },
  ],
  stocks: [
    {
      _id: oid(81),
      productId: oid(51),
      mobileStockId: oid(71),
      quantity: 5,
      transactions: [
        {
          _id: oid(902),
          type: 'sale',
          quantity: 1,
          performedBy: oid(1),
          date: at('2024-03-01T00:00:00.000Z'),
        },
      ],
    },
    { _id: oid(82), productId: oid(51), quantity: 1 },
  ],
  saleorders: [
    {
      _id: oid(91),
      customerId: oid(61),
      organizationId: oid(11),
      createdBy: oid(1),
      currency: 'EGP',
      status: 'pending',
      expectedDeliveryDate: at('2024-04-01T00:00:00.000Z'),
      products: [
        {
          _id: oid(903),
          productId: oid(51),
          name: 'Seed',
          code: 'S-1',
          quantity: 2,
          wholesalePrice: 10.5,
          retailPrice: 12,
        },
      ],
    },
  ],
  accounts: [
    { _id: oid(101), name: 'Assets', code: 'A', type: 'asset' },
    {
      _id: oid(102),
      name: 'Cash',
      code: 'A1',
      type: 'asset',
      parentAccount: oid(101),
    },
  ],
  loans: [
    {
      _id: oid(111),
      borrowerType: 'User',
      borrower: oid(2),
      loanAmount: 1000,
      installmentNumber: 2,
      interestRate: 0,
      startDate: at('2024-01-01T00:00:00.000Z'),
    },
  ],
};

describe('Mongo → PostgreSQL data migration (e2e)', () => {
  let testApp: TestApp;
  let inputDir: string;

  beforeAll(async () => {
    testApp = await createTestApp();
    inputDir = await mkdtemp(join(tmpdir(), 'mongo-dump-'));
    for (const [collection, docs] of Object.entries(dump)) {
      const lines = docs.map((doc) => JSON.stringify(doc)).join('\n');
      await writeFile(join(inputDir, `${collection}.json`), lines);
    }
  });

  afterAll(async () => {
    await testApp.close();
  });

  const count = async (table: string) => {
    const [row] = (await testApp.dataSource.query(
      `SELECT count(*)::int AS n FROM "${table}"`,
    )) as { n: number }[];
    return row?.n;
  };

  it('rolls back a dry run and refuses to commit skipped rows without --allow-skips', async () => {
    const report = await runDataMigration(testApp.dataSource, {
      inputDir,
      commit: true,
      allowSkips: false,
      sampleSize: 25,
    });
    expect(report.committed).toBe(false);
    expect(report.failure).toMatch(/skipped/);
    expect(await count('users')).toBe(0);
  });

  it('copies every valid row, reports every dropped reference and passes the sampled diff', async () => {
    const report = await runDataMigration(testApp.dataSource, {
      inputDir,
      commit: true,
      allowSkips: true,
      sampleSize: 25,
    });
    expect(report.failure).toBeNull();
    expect(report.committed).toBe(true);
    for (const table of report.tables)
      expect(table.counted).toBe(table.inserted);
    expect(report.tables.every((table) => table.mismatches === 0)).toBe(true);

    const problems = report.issues.map(
      (issue) => `${issue.table} ${issue.id}: ${issue.problem}`,
    );
    expect(problems).toEqual(
      expect.arrayContaining([
        `organizations ${id(12)}: skipped: user_id references a missing users row`,
        `customer_organizations ${id(61)}:${id(12)}: skipped: organization_id references a missing organizations row`,
        `stocks ${id(82)}: skipped: needs exactly one of inventory or mobile stock`,
        `employees ${id(31)}: manager_id cleared: references itself`,
      ]),
    );

    expect(await count('users')).toBe(2);
    expect(await count('organizations')).toBe(1);
    expect(await count('user_organizations')).toBe(1);
    expect(await count('customer_organizations')).toBe(1);
    expect(await count('stock_transactions')).toBe(1);
    expect(await count('sale_order_items')).toBe(1);

    const db = testApp.dataSource;
    const users = (await db.query(
      'SELECT id, job_id, password_hash, refresh_token_hash FROM users ORDER BY id',
    )) as {
      job_id: number;
      password_hash: string | null;
      refresh_token_hash: string | null;
    }[];
    expect(users.map((user) => user.job_id)).toEqual([100, 101]);
    expect(users[0]?.password_hash).toMatch(/^\$2a\$08\$/);
    expect(users[0]?.refresh_token_hash).toBeNull();

    const employees = (await db.query(
      'SELECT id, employee_id, manager_id, documents FROM employees ORDER BY id',
    )) as {
      employee_id: number;
      manager_id: string | null;
      documents: unknown;
    }[];
    expect(
      employees.map((employee) => [employee.employee_id, employee.manager_id]),
    ).toEqual([
      [1000, null],
      [1001, id(31)],
    ]);
    expect(employees[0]?.documents).toEqual([
      { fileId: 'f1', viewLink: 'https://drive/v' },
    ]);

    const [department] = (await db.query(
      'SELECT manager_id FROM departments',
    )) as { manager_id: string }[];
    expect(department?.manager_id).toBe(id(31));
    const [account] = (await db.query(
      'SELECT parent_account_id FROM accounts WHERE id = $1',
      [id(102)],
    )) as {
      parent_account_id: string;
    }[];
    expect(account?.parent_account_id).toBe(id(101));
    const [order] = (await db.query('SELECT status FROM sale_orders')) as {
      status: string;
    }[];
    expect(order?.status).toBe('pending');
    const [item] = (await db.query(
      'SELECT id, wholesale_price FROM sale_order_items',
    )) as {
      id: string;
      wholesale_price: string;
    }[];
    expect(item?.id).toBe(id(903));
    expect(Number(item?.wholesale_price)).toBe(10.5);

    const [sequences] = (await db.query(
      "SELECT nextval('users_job_id_seq')::int AS job, nextval('employees_employee_id_seq')::int AS employee",
    )) as { job: number; employee: number }[];
    expect(sequences).toEqual({ job: 102, employee: 1002 });
  });

  it('refuses to run against a database that already holds data', async () => {
    await expect(
      runDataMigration(testApp.dataSource, {
        inputDir,
        commit: false,
        allowSkips: true,
        sampleSize: 1,
      }),
    ).rejects.toThrow(/already holds data/);
  });
});
