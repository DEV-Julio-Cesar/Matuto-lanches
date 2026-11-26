import 'dotenv/config';
import { DatabaseSync, backup } from 'node:sqlite';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import path from 'node:path';
const key = process.env.BACKUP_KEY || '';
if (!/^[a-f0-9]{64}$/i.test(key))
  throw Error(
    'Configure BACKUP_KEY com 64 caracteres hexadecimais. Guarde uma cópia da chave fora do computador.',
  );
if (process.argv[2] === 'restore') {
  const [source, target] = process.argv.slice(3);
  if (!source || !target)
    throw Error('Uso: node scripts/backup.mjs restore ARQUIVO.matuto NOVO_ARQUIVO.db');
  const resolved = path.resolve(target);
  if (existsSync(resolved))
    throw Error('Restauração exige arquivo de destino novo. Nunca sobrescrever banco ativo.');
  const content = readFileSync(source);
  if (content.subarray(0, 7).toString() !== 'MATUTO1') throw Error('Backup inválido.');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    Buffer.from(key, 'hex'),
    content.subarray(7, 19),
  );
  decipher.setAuthTag(content.subarray(19, 35));
  const plain = Buffer.concat([decipher.update(content.subarray(35)), decipher.final()]);
  writeFileSync(resolved, plain, { flag: 'wx' });
  const restored = new DatabaseSync(resolved, { readOnly: true });
  try {
    const row = restored.prepare('PRAGMA integrity_check').get();
    if (!row || Object.values(row)[0] !== 'ok')
      throw Error('Integridade do banco restaurado inválida.');
  } finally {
    restored.close();
  }
  console.log(
    'Backup restaurado em arquivo novo. Conferir dados e versão da réplica antes de usar.',
  );
} else {
  const url = process.env.DATABASE_URL;
  if (!url?.startsWith('file:') || process.env.DB_PROVIDER === 'postgresql')
    throw Error(
      'Este backup é exclusivo do SQLite local. Use os recursos de backup do PostgreSQL para a nuvem.',
    );
  const dir = path.resolve('../backups');
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replaceAll(':', '-'),
    temp = path.join(dir, `${stamp}.tmp.db`),
    target = path.join(dir, `${stamp}.matuto`);
  const source = new DatabaseSync(path.resolve('prisma', url.slice(5)), { readOnly: true });
  try {
    await backup(source, temp);
    const plain = readFileSync(temp),
      iv = randomBytes(12),
      cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv);
    const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
    writeFileSync(
      target,
      Buffer.concat([Buffer.from('MATUTO1'), iv, cipher.getAuthTag(), encrypted]),
      { flag: 'wx' },
    );
    console.log(`Backup criptografado criado: ${target}`);
  } finally {
    source.close();
    if (existsSync(temp)) unlinkSync(temp);
  }
}
