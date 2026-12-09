import { parseArgs } from 'node:util';
import { DataSource } from 'typeorm';
import { envSchema } from '../../config/env.validation.js';
import { buildDataSourceOptions } from '../../shared/database/typeorm.options.js';
import { runDataMigration } from './data-migration.js';

// Usage: npm run data:migrate -- --input <dump dir> [--commit] [--allow-skips] [--sample 25]
const { values } = parseArgs({
  options: {
    input: { type: 'string' },
    commit: { type: 'boolean', default: false },
    'allow-skips': { type: 'boolean', default: false },
    sample: { type: 'string', default: '25' },
  },
});

if (!values.input) {
  console.error('--input <directory of mongoexport JSON files> is required');
  process.exit(1);
}

const env = envSchema.parse(process.env);
const options = buildDataSourceOptions(env);
const dataSource = new DataSource({ ...options, migrationsRun: false });
const target = env.DATABASE_URL
  ? 'DATABASE_URL'
  : `${env.DB_HOST}:${env.DB_PORT}/${env.DB_DATABASE}`;
console.log(
  `Target: ${target} (${values.commit ? 'commit' : 'dry run, rolled back'})`,
);

await dataSource.initialize();
try {
  const report = await runDataMigration(dataSource, {
    inputDir: values.input,
    commit: values.commit,
    allowSkips: values['allow-skips'],
    sampleSize: Number(values.sample),
  });
  if (report.missingDumps.length > 0)
    console.log(`No dump for: ${report.missingDumps.join(', ')}`);
  console.table(report.tables);
  for (const issue of report.issues)
    console.log(`${issue.table} ${issue.id ?? '-'}: ${issue.problem}`);
  if (report.failure) console.error(`FAILED: ${report.failure}`);
  console.log(
    report.committed ? 'Committed.' : 'Rolled back; nothing was written.',
  );
  process.exitCode = report.failure ? 1 : 0;
} finally {
  await dataSource.destroy();
}
