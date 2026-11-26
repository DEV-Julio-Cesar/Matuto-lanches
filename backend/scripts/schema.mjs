import 'dotenv/config';
import { readFileSync, writeFileSync, existsSync, closeSync, openSync } from 'node:fs';
import path from 'node:path';
const provider = process.env.DB_PROVIDER || 'sqlite';
if (!['sqlite', 'postgresql'].includes(provider)) throw Error('DB_PROVIDER inválido');
writeFileSync(
  'prisma/runtime.prisma',
  readFileSync('prisma/schema.prisma', 'utf8').replace(
    'provider = "sqlite"',
    `provider = "${provider}"`,
  ),
);
if (provider === 'sqlite' && process.env.DATABASE_URL?.startsWith('file:')) {
  const filename = path.resolve('prisma', process.env.DATABASE_URL.slice(5));
  if (!existsSync(filename)) closeSync(openSync(filename, 'wx'));
}
