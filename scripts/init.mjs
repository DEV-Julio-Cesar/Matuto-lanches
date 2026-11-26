import { existsSync, writeFileSync, readFileSync, appendFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
if (!existsSync('backend/.env')) {
  const password = randomBytes(18).toString('base64url');
  writeFileSync(
    'backend/.env',
    `DATABASE_URL=file:./matuto.db\nDB_PROVIDER=sqlite\nPORT=3333\nHOST=0.0.0.0\nWEB_ORIGIN=http://localhost:5173,http://localhost:3333\nJWT_SECRET=${randomBytes(48).toString('hex')}\nADMIN_NAME=Gerente\nADMIN_EMAIL=gerente@matuto.local\nADMIN_PASSWORD=${password}\n`,
    { flag: 'wx' },
  );
  console.log(
    'Configuração local criada em backend/.env. Consulte ADMIN_EMAIL e ADMIN_PASSWORD nesse arquivo para entrar. Não compartilhe esse arquivo.',
  );
} else console.log('Configuração existente preservada.');
if (!/^BACKUP_KEY=.+$/m.test(readFileSync('backend/.env', 'utf8'))) {
  appendFileSync('backend/.env', `\nBACKUP_KEY=${randomBytes(32).toString('hex')}\n`);
  console.log(
    'Chave de backup local adicionada. Guarde uma cópia externa do arquivo de configuração em local seguro.',
  );
}
