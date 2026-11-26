import 'dotenv/config';
import { readFileSync, writeFileSync, mkdirSync, existsSync, closeSync, openSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
const provider = process.env.DB_PROVIDER || 'sqlite';
if (!['sqlite', 'postgresql'].includes(provider)) throw Error('DB_PROVIDER inválido.');
const folder = `prisma/${provider}`;
mkdirSync(folder, { recursive: true });
writeFileSync(
  `${folder}/schema.prisma`,
  readFileSync('prisma/schema.prisma', 'utf8').replace(
    'provider = "sqlite"',
    `provider = "${provider}"`,
  ),
);
const env = { ...process.env };
if (provider === 'sqlite' && env.DATABASE_URL?.startsWith('file:')) {
  const file = path.resolve('prisma', env.DATABASE_URL.slice(5));
  if (!existsSync(file)) closeSync(openSync(file, 'wx'));
  env.DATABASE_URL = `file:${file.replaceAll('\\', '/')}`;
}
execFileSync(
  process.execPath,
  [
    '../node_modules/prisma/build/index.js',
    'migrate',
    'deploy',
    '--schema',
    `${folder}/schema.prisma`,
  ],
  { env, stdio: 'inherit' },
);
