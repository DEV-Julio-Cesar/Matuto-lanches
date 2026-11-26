import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { parse } from 'dotenv';
const env = parse(readFileSync('backend/.env'));
const child = spawn(process.execPath, ['dist/backend/src/server.js'], {
  cwd: 'backend',
  env: { ...process.env, ...env, PORT: '3344' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
child.stdout.on('data', (v) => (output += v));
child.stderr.on('data', (v) => (output += v));
try {
  let ready = false;
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch('http://127.0.0.1:3344/api/health');
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {
      /* Servidor ainda iniciando; próxima tentativa limitada. */
    }
    await delay(200);
  }
  if (!ready) throw Error('Servidor não iniciou: ' + output);
  const page = await fetch('http://127.0.0.1:3344/');
  if (!page.ok || !(await page.text()).includes('Matuto-Lanches'))
    throw Error('Painel de produção indisponível.');
  const login = await fetch('http://127.0.0.1:3344/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD }),
  });
  if (!login.ok) throw Error('Login de produção falhou.');
  const token = (await login.json()).token;
  const state = await fetch('http://127.0.0.1:3344/api/state', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!state.ok) throw Error('Estado autenticado indisponível.');
  const data = await state.json();
  console.log(
    `Smoke de produção OK: painel, saúde, login e estado (${data.products.length} produtos, papel ${data.user.role}). Nenhuma venda de teste criada.`,
  );
} finally {
  child.kill('SIGTERM');
}
