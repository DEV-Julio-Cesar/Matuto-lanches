import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createApp } from './app.js';
import { createSnapshot } from './replication.js';

test('API: fluxo financeiro, permissões, concorrência e recuperação', async (t) => {
  mkdirSync('artifacts', { recursive: true });
  const dir = mkdtempSync(path.resolve('artifacts/test-'));
  writeFileSync(path.join(dir, 'test.db'), '');
  const url = `file:${path.join(dir, 'test.db').replaceAll('\\', '/')}`;
  execFileSync(
    process.execPath,
    [
      '../node_modules/prisma/build/index.js',
      'db',
      'push',
      '--schema',
      'prisma/runtime.prisma',
      '--skip-generate',
    ],
    { cwd: path.resolve('backend'), env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' },
  );
  const db = new PrismaClient({ datasourceUrl: url });
  const hash = await bcrypt.hash('test-only-password-123', 4);
  const manager = await db.user.create({
    data: {
      name: 'Gerente teste',
      email: 'manager@test.local',
      passwordHash: hash,
      role: 'gerente',
    },
  });
  const waiter = await db.user.create({
    data: { name: 'Garçom teste', email: 'waiter@test.local', passwordHash: hash, role: 'garcom' },
  });
  const chef = await db.user.create({
    data: { name: 'Cozinha teste', email: 'chef@test.local', passwordHash: hash, role: 'cozinha' },
  });
  const p = await db.product.create({
    data: { name: 'Lanche', category: 'Lanches', price: 1000, stock: 30 },
  });
  const server = createApp(db, 'test-secret-with-more-than-32-characters').listen(0, '127.0.0.1');
  await new Promise<void>((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as any).port}/api`;
  async function call(
    route: string,
    body?: unknown,
    token?: string,
    method = body ? 'POST' : 'GET',
  ) {
    const r = await fetch(base + route, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    return { status: r.status, data: await r.json() };
  }
  async function login(email: string) {
    const r = await call('/auth/login', { email, password: 'test-only-password-123' });
    assert.equal(r.status, 200);
    return r.data.token as string;
  }
  const m = await login(manager.email),
    w = await login(waiter.email),
    k = await login(chef.email);
  const payload = {
    operationId: crypto.randomUUID(),
    type: 'mesa',
    tableNumber: 1,
    customerName: 'Ana',
    items: [
      {
        productId: p.id,
        quantity: 2,
        additions: [{ name: 'Bacon', price: 250 }],
        removals: ['Cebola'],
      },
    ],
  };
  let tab: any;
  try {
    await t.test('rotas protegidas e RBAC', async () => {
      assert.equal((await call('/state')).status, 401);
      assert.equal((await call('/products', { name: 'Fraude' }, w)).status, 403);
      assert.equal((await call('/orders', payload, k)).status, 403);
    });
    await t.test('pedido persiste com preço-base calculado pelo servidor', async () => {
      const r = await call(
        '/orders',
        { ...payload, items: payload.items.map((i) => ({ ...i, unitPrice: 1 })) },
        w,
      );
      assert.equal(r.status, 200);
      tab = r.data;
      assert.equal(tab.items[0].unitPrice, 1000);
      assert.equal((await db.product.findUniqueOrThrow({ where: { id: p.id } })).stock, 28);
    });
    await t.test(
      'reenvio após resposta perdida não duplica pedido ou baixa de estoque',
      async () => {
        const r = await call('/orders', payload, w);
        assert.equal(r.status, 200);
        assert.equal(r.data.id, tab.id);
        assert.equal(await db.orderItem.count(), 1);
        assert.equal((await db.product.findUniqueOrThrow({ where: { id: p.id } })).stock, 28);
        assert.equal((await call('/orders', { ...payload, customerName: 'Outro' }, w)).status, 409);
      },
    );
    await t.test('pagamento exige caixa aberto e saldo suficiente', async () => {
      assert.equal(
        (
          await call(
            `/tabs/${tab.id}/payments`,
            { operationId: crypto.randomUUID(), amount: 100, method: 'pix' },
            w,
          )
        ).status,
        409,
      );
      assert.equal((await call('/cash/open', { opening: 5000 }, m)).status, 200);
      assert.equal(
        (
          await call(
            `/tabs/${tab.id}/payments`,
            { operationId: crypto.randomUUID(), amount: 99999, method: 'pix' },
            w,
          )
        ).status,
        409,
      );
    });
    await t.test('serviço de 10%, pagamento parcial e fiado com autorização', async () => {
      assert.equal(
        (await call(`/tabs/${tab.id}/service`, { service: true }, w, 'PATCH')).status,
        200,
      );
      const first = { operationId: crypto.randomUUID(), amount: 1000, method: 'dinheiro' };
      assert.equal((await call(`/tabs/${tab.id}/payments`, first, w)).status, 200);
      assert.equal((await call(`/tabs/${tab.id}/payments`, first, w)).status, 200);
      assert.equal(await db.payment.count(), 1);
      const c = await call('/customers', { name: 'Ana', phone: '11999999999' }, m);
      assert.equal(c.status, 200);
      const fiado = {
        operationId: crypto.randomUUID(),
        amount: 1750,
        method: 'fiado',
        customerId: c.data.id,
      };
      assert.equal((await call(`/tabs/${tab.id}/payments`, fiado, w)).status, 403);
      assert.equal(
        (
          await call(
            `/tabs/${tab.id}/payments`,
            { ...fiado, managerEmail: manager.email, managerPassword: 'test-only-password-123' },
            w,
          )
        ).status,
        200,
      );
      const debt = await db.debt.findFirstOrThrow();
      assert.equal(debt.authorizedBy, manager.id);
      assert.equal(debt.dueAt, null);
      assert.equal((await call(`/tabs/${tab.id}/close`, {}, w)).status, 200);
    });
    await t.test(
      'quitacao parcial do fiado sem duplicar receita e fechamento do caixa',
      async () => {
        const debt = await db.debt.findFirstOrThrow(),
          partial = { operationId: crypto.randomUUID(), amount: 500, method: 'pix' };
        assert.equal((await call(`/debts/${debt.id}/settle`, partial, m)).status, 200);
        assert.equal((await call(`/debts/${debt.id}/settle`, partial, m)).status, 200);
        assert.equal((await db.debt.findUniqueOrThrow({ where: { id: debt.id } })).paid, 500);
        const cash = await call('/cash', undefined, m);
        assert.equal(cash.data.expected, 6000);
        assert.equal((await call('/cash/close', { closing: 5900 }, m)).data.expected, 6000);
      },
    );
    await t.test('cinco garçons simultâneos compartilham uma única conta', async () => {
      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          call(
            '/orders',
            {
              ...payload,
              operationId: crypto.randomUUID(),
              tableNumber: 5,
              items: [{ productId: p.id, quantity: 1 }],
            },
            w,
          ),
        ),
      );
      responses.forEach((r) => assert.equal(r.status, 200));
      assert.equal(new Set(responses.map((r) => r.data.id)).size, 1);
      assert.equal(await db.tab.count({ where: { tableNumber: 5, status: 'aberta' } }), 1);
    });
    await t.test('estoque não fica negativo sob concorrência', async () => {
      await db.product.update({ where: { id: p.id }, data: { stock: 1 } });
      const responses = await Promise.all(
        [1, 2].map((n) =>
          call(
            '/orders',
            {
              ...payload,
              operationId: crypto.randomUUID(),
              tableNumber: 10 + n,
              items: [{ productId: p.id, quantity: 1 }],
            },
            w,
          ),
        ),
      );
      assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
      assert.equal((await db.product.findUniqueOrThrow({ where: { id: p.id } })).stock, 0);
    });
    await t.test('pedido offline de conta já fechada gera conflito explícito', async () => {
      await db.product.update({ where: { id: p.id }, data: { stock: 10 } });
      const r = await call(
        '/orders',
        { ...payload, operationId: crypto.randomUUID(), expectedTabId: tab.id },
        w,
      );
      assert.equal(r.status, 409);
    });
    await t.test('preço offline desatualizado exige conferência', async () => {
      assert.equal(
        (
          await call(
            '/orders',
            {
              ...payload,
              operationId: crypto.randomUUID(),
              tableNumber: 20,
              items: [{ productId: p.id, quantity: 1, expectedUnitPrice: 999 }],
            },
            w,
          )
        ).status,
        409,
      );
    });
    await t.test(
      'relatório atribui venda ao autor dos itens, não ao gerente autorizador',
      async () => {
        const r = await call('/reports', undefined, m);
        assert.equal(r.status, 200);
        const seller = r.data.sellers.find((s: any) => s.name === waiter.name);
        assert.equal(seller.total, 2500);
        assert.equal(seller.items, 2);
        assert.equal((await call('/reports', undefined, w)).status, 403);
      },
    );
    await t.test('adicionar itens ao balcão preserva a conta existente', async () => {
      const first = await call(
        '/orders',
        {
          ...payload,
          operationId: crypto.randomUUID(),
          type: 'balcao',
          tableNumber: undefined,
          items: [{ productId: p.id, quantity: 1 }],
        },
        w,
      );
      assert.equal(first.status, 200);
      const second = await call(
        '/orders',
        {
          ...payload,
          operationId: crypto.randomUUID(),
          type: 'balcao',
          tableNumber: undefined,
          expectedTabId: first.data.id,
          items: [{ productId: p.id, quantity: 1 }],
        },
        w,
      );
      assert.equal(second.status, 200);
      assert.equal(second.data.id, first.data.id);
      assert.equal(second.data.items.length, 2);
    });
    await t.test('somente gerente concede desconto e reabre conta com motivo', async () => {
      const b = await db.tab.findFirstOrThrow({ where: { type: 'balcao', status: 'aberta' } });
      assert.equal(
        (await call(`/tabs/${b.id}/discount`, { discount: 100, reason: 'Cortesia' }, w, 'PATCH'))
          .status,
        403,
      );
      assert.equal(
        (await call(`/tabs/${b.id}/discount`, { discount: 100, reason: 'Cortesia' }, m, 'PATCH'))
          .data.discount,
        100,
      );
      assert.equal(
        (await call(`/tabs/${b.id}/discount`, { discount: 99999, reason: 'Inválido' }, m, 'PATCH'))
          .status,
        409,
      );
      assert.equal(
        (await call(`/tabs/${tab.id}/reopen`, { reason: 'Novo consumo' }, w)).status,
        403,
      );
      assert.equal(
        (await call(`/tabs/${tab.id}/reopen`, { reason: 'Novo consumo' }, m)).status,
        200,
      );
    });
    await t.test('edição de cadastro antigo não sobrescreve estoque após venda', async () => {
      const old = await db.product.findUniqueOrThrow({ where: { id: p.id } });
      const sale = await call(
        '/orders',
        {
          ...payload,
          operationId: crypto.randomUUID(),
          tableNumber: 98,
          items: [{ productId: p.id, quantity: 1 }],
        },
        w,
      );
      assert.equal(sale.status, 200);
      const changed = await call(
        `/products/${p.id}`,
        {
          name: old.name,
          category: old.category,
          description: old.description,
          price: old.price,
          stock: old.stock,
          available: old.available,
          expectedUpdatedAt: old.updatedAt.toISOString(),
        },
        m,
        'PUT',
      );
      assert.equal(changed.status, 409);
      assert.equal(
        (await db.product.findUniqueOrThrow({ where: { id: p.id } })).stock,
        old.stock - 1,
      );
    });
    await t.test(
      'réplica autentica sincronização, preserva versão e bloqueia escritas remotas',
      async () => {
        const replicaFile = path.join(dir, 'replica.db');
        writeFileSync(replicaFile, '');
        const replicaUrl = `file:${replicaFile.replaceAll('\\', '/')}`;
        execFileSync(process.execPath, ['scripts/migrate.mjs'], {
          cwd: path.resolve('backend'),
          env: { ...process.env, DATABASE_URL: replicaUrl, DB_PROVIDER: 'sqlite' },
          stdio: 'pipe',
        });
        const replicaDb = new PrismaClient({ datasourceUrl: replicaUrl }),
          syncToken = 'test-only-replication-token-32-characters';
        const replicaServer = createApp(
          replicaDb,
          'replica-test-secret-32-characters-long',
          () => {},
          { role: 'replica', storeId: 'test-store', token: syncToken },
        ).listen(0, '127.0.0.1');
        await new Promise<void>((r) => replicaServer.once('listening', r));
        const baseReplica = `http://127.0.0.1:${(replicaServer.address() as any).port}/api`;
        try {
          const snap = await createSnapshot(db, 'test-store');
          async function send(token: string, snapshot: unknown = snap) {
            const r = await fetch(baseReplica + '/sync/snapshot', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify(snapshot),
            });
            return { status: r.status, data: await r.json() };
          }
          assert.equal((await send('wrong')).status, 401);
          assert.equal((await send(syncToken, { ...snap, storeId: 'other' })).status, 409);
          assert.equal((await send(syncToken)).data.applied, true);
          assert.equal(await replicaDb.tab.count(), await db.tab.count());
          assert.equal((await send(syncToken)).data.applied, false);
          const loginResponse = await fetch(baseReplica + '/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: manager.email, password: 'test-only-password-123' }),
          });
          assert.equal(loginResponse.status, 200);
          const token = ((await loginResponse.json()) as any).token;
          const response = await fetch(baseReplica + '/cash/open', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ opening: 100 }),
          });
          assert.equal(response.status, 403);
        } finally {
          await new Promise<void>((r) => replicaServer.close(() => r()));
          await replicaDb.$disconnect();
        }
      },
    );
  } finally {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
    await db.$disconnect();
  }
});
