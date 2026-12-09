import { DataSource } from 'typeorm';
import { envSchema } from '../../config/env.validation.js';
import { buildDataSourceOptions, entitiesGlob } from './typeorm.options.js';

// Used by the TypeORM CLI only (npm run migration:*), after `npm run build`.
// Run it with `node --env-file=.env` so the same variables as the app apply.
const env = envSchema.parse(process.env);

export default new DataSource({
  ...buildDataSourceOptions(env),
  entities: [entitiesGlob],
});
