// Geração inicial; não reescrever uma migration após aplicação em ambiente real.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
for (const provider of ['sqlite', 'postgresql']) {
  const dir = `prisma/${provider}`,
    migration = `${dir}/migrations/202611150001_initial`;
  if (existsSync(`${migration}/migration.sql`) && !process.argv.includes('--refresh-unpublished'))
    throw Error('Migration já existe; crie nova versão para mudanças posteriores.');
  mkdirSync(migration, { recursive: true });
  writeFileSync(
    `${dir}/schema.prisma`,
    readFileSync('prisma/schema.prisma', 'utf8').replace(
      'provider = "sqlite"',
      `provider = "${provider}"`,
    ),
  );
  const sql = execFileSync(
    process.execPath,
    [
      '../node_modules/prisma/build/index.js',
      'migrate',
      'diff',
      '--from-empty',
      '--to-schema-datamodel',
      `${dir}/schema.prisma`,
      '--script',
    ],
    {
      env: {
        ...process.env,
        DATABASE_URL:
          provider === 'sqlite'
            ? 'file:./matuto.db'
            : 'postgresql://placeholder:placeholder@localhost:5432/placeholder',
      },
      encoding: 'utf8',
    },
  );
  writeFileSync(`${migration}/migration.sql`, sql);
  writeFileSync(`${dir}/migrations/migration_lock.toml`, `provider = "${provider}"\n`);
}
console.log('Migrations iniciais geradas para SQLite e PostgreSQL.');
