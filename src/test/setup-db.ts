import { randomUUID } from 'node:crypto';
import { copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { inject } from 'vitest';

// Each test file gets an independent schema before importing the Prisma
// singleton. Integration suites seed their own fixtures; pure tests need none.
const template = inject('databaseTemplate');
const database = join(dirname(template), `${randomUUID()}.db`);
copyFileSync(template, database);
process.env.DATABASE_URL = `file:${database.replaceAll('\\', '/')}`;
