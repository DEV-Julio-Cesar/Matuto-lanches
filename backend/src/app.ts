import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { Prisma, type PrismaClient } from '@prisma/client';
import {
  orderInput,
  paymentInput,
  amountSchema,
  totals,
  roles,
  type Tab,
  type User,
} from '@matuto/core';
import { mountReplication, type ReplicaOptions } from './replication.js';

const include = {
  items: { orderBy: { createdAt: 'asc' as const } },
  payments: { orderBy: { createdAt: 'asc' as const } },
};
class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
function fail(message: string, status = 409): never {
  throw new HttpError(status, message);
}
const assertManager = (user: User) => {
  if (user.role !== 'gerente') fail('Apenas o gerente pode executar esta ação.', 403);
};
const safeUser = (u: { id: string; name: string; email: string; role: string }): User => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role as User['role'],
});
export function createApp(
  db: PrismaClient,
  secret: string,
  notify: () => void = () => {},
  replicaOptions?: ReplicaOptions,
) {
  if (secret.length < 32) throw Error('JWT_SECRET precisa ter pelo menos 32 caracteres.');
  const app = express();
  const replica: ReplicaOptions = replicaOptions || {
    role: process.env.INSTANCE_ROLE === 'replica' ? 'replica' : 'local',
    storeId: process.env.STORE_ID || 'matuto-principal',
    token: process.env.SYNC_TOKEN,
  };
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { upgradeInsecureRequests: replica.role === 'local' ? null : [] },
      },
    }),
  );
  app.use(cors({ origin: (process.env.WEB_ORIGIN || 'http://localhost:5173').split(',') }));
  mountReplication(app, db, replica, notify);
  app.use(express.json({ limit: '256kb' }));
  app.use(
    '/api',
    rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: 'draft-8', legacyHeaders: false }),
  );
  app.get('/api/health', async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      mode: process.env.DB_PROVIDER === 'postgresql' ? 'cloud' : 'local',
      time: new Date().toISOString(),
    });
  });
  app.post('/api/auth/login', rateLimit({ windowMs: 15 * 60_000, limit: 30 }), async (req, res) => {
    const input = z
      .object({ email: z.string().email(), password: z.string().min(1).max(200) })
      .parse(req.body);
    const user = await db.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (!user?.active || !(await bcrypt.compare(input.password, user.passwordHash)))
      return fail('E-mail ou senha inválidos.', 401);
    res.json({
      token: jwt.sign({ sub: user.id }, secret, { expiresIn: '12h', algorithm: 'HS256' }),
      user: safeUser(user),
    });
  });
  app.use('/api', async (req, res, next) => {
    try {
      const token = req.headers.authorization?.replace(/^Bearer /, '');
      if (!token) return fail('Entre para continuar.', 401);
      const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
      if (typeof payload === 'string' || !payload.sub) return fail('Sessão inválida.', 401);
      const user = await db.user.findUnique({ where: { id: payload.sub } });
      if (!user?.active) return fail('Usuário indisponível.', 401);
      res.locals.user = safeUser(user);
      next();
    } catch (e) {
      if (e instanceof HttpError) next(e);
      else next(new HttpError(401, 'Sessão expirada. Entre novamente.'));
    }
  });
  app.use('/api', (req, _res, next) => {
    if (replica.role === 'replica' && !['GET', 'HEAD'].includes(req.method))
      return next(
        new HttpError(403, 'A nuvem é somente consulta. Faça alterações pelo servidor da loja.'),
      );
    next();
  });
  // Serializa escritas no processo local; transações serializáveis também protegem o PostgreSQL.
  let queue: Promise<unknown> = Promise.resolve();
  async function write<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    const task = queue.then(async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const result = await db.$transaction(fn, {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
            timeout: 15_000,
          });
          notify();
          return result;
        } catch (e) {
          if (
            e instanceof Prisma.PrismaClientKnownRequestError &&
            e.code === 'P2034' &&
            attempt < 2
          )
            continue;
          throw e;
        }
      }
      throw Error('Transação não concluída.');
    });
    queue = task.catch(() => {});
    return task;
  }
  async function operation(
    tx: Prisma.TransactionClient,
    id: string,
    user: User,
    kind: string,
    body: unknown,
    fn: () => Promise<unknown>,
  ) {
    const fingerprint = createHash('sha256').update(JSON.stringify(body)).digest('hex');
    const previous = await tx.operation.findUnique({ where: { id } });
    if (previous) {
      if (
        previous.authorId !== user.id ||
        previous.kind !== kind ||
        previous.fingerprint !== fingerprint
      )
        fail('Identificador de operação já utilizado com outros dados.');
      return previous.result;
    }
    const result = await fn();
    await tx.operation.create({
      data: {
        id,
        authorId: user.id,
        kind,
        fingerprint,
        result: JSON.parse(JSON.stringify(result)),
      },
    });
    return result;
  }
  async function audit(
    tx: Prisma.TransactionClient,
    u: User,
    action: string,
    entityId: string,
    detail: unknown = {},
  ) {
    await tx.audit.create({
      data: { authorId: u.id, action, entityId, detail: JSON.parse(JSON.stringify(detail)) },
    });
  }
  async function openTab(tx: Prisma.TransactionClient, id: string) {
    const tab = await tx.tab.findUnique({ where: { id }, include });
    if (!tab) fail('Conta não encontrada.', 404);
    if (tab.status !== 'aberta') fail('Esta conta já está fechada.');
    return tab;
  }
  async function activeCash(tx: Prisma.TransactionClient) {
    const cash = await tx.cashSession.findFirst({ where: { closedAt: null } });
    if (!cash) fail('O gerente precisa abrir o caixa primeiro.');
    return cash;
  }
  app.get('/api/auth/me', (_req, res) => res.json(res.locals.user));
  app.get('/api/state', async (_req, res) => {
    const u: User = res.locals.user;
    const [products, tabs, customers, cash, users] = await Promise.all([
      db.product.findMany({ orderBy: [{ category: 'asc' }, { name: 'asc' }] }),
      db.tab.findMany({ where: { status: 'aberta' }, include, orderBy: { createdAt: 'desc' } }),
      u.role === 'gerente'
        ? db.customer.findMany({ include: { debts: true }, orderBy: { name: 'asc' } })
        : u.role === 'garcom'
          ? db.customer
              .findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } })
              .then((rows) => rows.map((c) => ({ ...c, phone: '', debts: [] })))
          : Promise.resolve([]),
      u.role === 'gerente'
        ? db.cashSession.findFirst({ where: { closedAt: null } })
        : Promise.resolve(null),
      u.role === 'gerente'
        ? db.user.findMany({
            select: { id: true, name: true, email: true, role: true, active: true },
            orderBy: { name: 'asc' },
          })
        : Promise.resolve([]),
    ]);
    const syncState =
      replica.role === 'replica'
        ? await db.replicaState.findUnique({ where: { id: replica.storeId } })
        : null;
    res.json({
      products,
      tabs,
      customers,
      cash,
      users,
      user: u,
      mode: replica.role,
      lastSyncAt: syncState?.updatedAt || null,
    });
  });
  app.post('/api/orders', async (req, res) => {
    const u: User = res.locals.user;
    if (u.role === 'cozinha') fail('Cozinha não lança pedidos.', 403);
    const input = orderInput.parse(req.body);
    res.json(
      await write((tx) =>
        operation(tx, input.operationId, u, 'order', input, async () => {
          let tab = input.expectedTabId
            ? await tx.tab.findFirst({ where: { id: input.expectedTabId, status: 'aberta' } })
            : input.type === 'mesa'
              ? await tx.tab.findFirst({
                  where: { type: 'mesa', tableNumber: input.tableNumber, status: 'aberta' },
                })
              : null;
          if (input.expectedTabId && tab?.id !== input.expectedTabId)
            fail(
              'A conta original foi fechada ou alterada. Confira o pedido offline com o gerente antes de lançar em outra conta.',
            );
          if (
            tab &&
            (tab.type !== input.type ||
              (input.type === 'mesa' && tab.tableNumber !== input.tableNumber))
          )
            fail('Tipo de atendimento ou mesa diferente da conta original.');
          if (!tab) {
            const last = await tx.tab.aggregate({ _max: { number: true } });
            tab = await tx.tab.create({
              data: {
                number: (last._max.number || 0) + 1,
                type: input.type,
                tableNumber: input.type === 'mesa' ? input.tableNumber : null,
                customerName: input.customerName,
              },
            });
          }
          for (const item of input.items) {
            const p = await tx.product.findUnique({ where: { id: item.productId } });
            if (!p || !p.available || p.stock < item.quantity)
              fail(
                `Estoque indisponível: ${p?.name || item.productId}. Revise o pedido antes de reenviar.`,
              );
            if (item.expectedUnitPrice !== undefined && item.expectedUnitPrice !== p.price)
              fail(`Preço alterado: ${p.name}. Confira o pedido com o gerente antes de reenviar.`);
            const changed = await tx.product.updateMany({
              where: { id: p.id, available: true, stock: { gte: item.quantity } },
              data: { stock: { decrement: item.quantity } },
            });
            if (changed.count !== 1) fail(`Estoque alterado: ${p.name}.`);
            await tx.orderItem.create({
              data: {
                tabId: tab.id,
                productId: p.id,
                name: p.name,
                quantity: item.quantity,
                unitPrice: p.price,
                additions: item.additions,
                removals: item.removals,
                note: item.note,
                authorId: u.id,
                authorName: u.name,
              },
            });
          }
          await audit(tx, u, 'pedido.criado', tab.id, { operationId: input.operationId });
          return tx.tab.findUniqueOrThrow({ where: { id: tab.id }, include });
        }),
      ),
    );
  });
  app.patch('/api/tabs/:id/service', async (req, res) => {
    const u: User = res.locals.user;
    if (u.role === 'cozinha') fail('Sem permissão.', 403);
    const { service } = z.object({ service: z.boolean() }).parse(req.body);
    res.json(
      await write(async (tx) => {
        const tab = await openTab(tx, String(req.params.id));
        const next = { ...tab, service } as unknown as Tab;
        if (totals(next).remaining < 0)
          fail('A alteração deixaria o valor pago maior que a conta.');
        await audit(tx, u, 'servico.alterado', tab.id, { service });
        return tx.tab.update({ where: { id: tab.id }, data: { service }, include });
      }),
    );
  });
  app.post(
    '/api/tabs/:id/payments',
    rateLimit({
      windowMs: 15 * 60_000,
      limit: 10,
      skipSuccessfulRequests: true,
      skip: (req) => req.body?.method !== 'fiado',
    }),
    async (req, res) => {
      const u: User = res.locals.user;
      if (u.role === 'cozinha') fail('Sem permissão.', 403);
      const input = paymentInput.parse(req.body),
        tabId = String(req.params.id);
      let approver: string | undefined;
      if (input.method === 'fiado') {
        if (u.role === 'gerente') approver = u.id;
        else {
          const manager = await db.user.findUnique({
            where: { email: input.managerEmail?.toLowerCase() || '' },
          });
          if (
            !manager?.active ||
            manager.role !== 'gerente' ||
            !(await bcrypt.compare(input.managerPassword || '', manager.passwordHash))
          )
            fail('Autorização do gerente inválida.', 403);
          approver = manager.id;
        }
      }
      const { managerPassword: _password, ...fingerprintInput } = input;
      res.json(
        await write((tx) =>
          operation(tx, input.operationId, u, `payment:${tabId}`, fingerprintInput, async () => {
            const tab = await openTab(tx, tabId),
              cash = await activeCash(tx);
            if (input.amount > totals(tab as unknown as Tab).remaining)
              fail('Pagamento maior que o saldo da conta.');
            if (
              input.method === 'fiado' &&
              (!input.customerId ||
                !(await tx.customer.findUnique({ where: { id: input.customerId } })))
            )
              fail('Selecione um cliente cadastrado para o fiado.');
            const p = await tx.payment.create({
              data: {
                tabId,
                amount: input.amount,
                method: input.method,
                authorId: u.id,
                authorName: u.name,
                cashSessionId: cash.id,
              },
            });
            if (input.method === 'fiado')
              await tx.debt.create({
                data: {
                  paymentId: p.id,
                  customerId: input.customerId!,
                  amount: input.amount,
                  authorizedBy: approver!,
                  dueAt: input.dueAt ? new Date(input.dueAt) : null,
                },
              });
            await audit(tx, u, 'pagamento.registrado', p.id, {
              tabId,
              method: input.method,
              amount: input.amount,
              approvedBy: approver,
            });
            return p;
          }),
        ),
      );
    },
  );
  app.post('/api/tabs/:id/close', async (req, res) => {
    const u: User = res.locals.user;
    if (u.role === 'cozinha') fail('Sem permissão.', 403);
    res.json(
      await write(async (tx) => {
        const tab = await openTab(tx, String(req.params.id));
        if (totals(tab as unknown as Tab).remaining !== 0)
          fail('Receba o saldo restante antes de fechar.');
        await audit(tx, u, 'conta.fechada', tab.id);
        return tx.tab.update({
          where: { id: tab.id },
          data: { status: 'fechada', closedAt: new Date() },
          include,
        });
      }),
    );
  });
  app.patch('/api/tabs/:id/discount', async (req, res) => {
    const u: User = res.locals.user;
    assertManager(u);
    const { discount, reason } = z
      .object({ discount: amountSchema, reason: z.string().trim().min(3).max(300) })
      .parse(req.body);
    res.json(
      await write(async (tx) => {
        const tab = await openTab(tx, String(req.params.id));
        if (tab.payments.length) fail('Desconto deve ser definido antes dos recebimentos.');
        if (discount > totals(tab as unknown as Tab).subtotal)
          fail('Desconto maior que os itens da conta.');
        await audit(tx, u, 'desconto.alterado', tab.id, { discount, reason });
        return tx.tab.update({
          where: { id: tab.id },
          data: { discount, discountReason: reason },
          include,
        });
      }),
    );
  });
  app.post('/api/tabs/:id/reopen', async (req, res) => {
    const u: User = res.locals.user;
    assertManager(u);
    const { reason } = z.object({ reason: z.string().trim().min(3).max(300) }).parse(req.body);
    res.json(
      await write(async (tx) => {
        const tab = await tx.tab.findUnique({ where: { id: String(req.params.id) } });
        if (!tab) fail('Conta não encontrada.', 404);
        if (tab.status !== 'fechada') fail('Conta já está aberta.');
        if (
          tab.type === 'mesa' &&
          (await tx.tab.findFirst({
            where: { type: 'mesa', tableNumber: tab.tableNumber, status: 'aberta' },
          }))
        )
          fail('A mesa já tem outra conta aberta.');
        await audit(tx, u, 'conta.reaberta', tab.id, { reason });
        return tx.tab.update({
          where: { id: tab.id },
          data: { status: 'aberta', closedAt: null },
          include,
        });
      }),
    );
  });
  app.post('/api/items/:id/transfer', async (req, res) => {
    const u: User = res.locals.user;
    if (u.role === 'cozinha') fail('Sem permissão.', 403);
    const input = z
      .object({ targetTabId: z.string(), quantity: z.number().int().positive() })
      .parse(req.body);
    res.json(
      await write(async (tx) => {
        const item = await tx.orderItem.findUnique({ where: { id: String(req.params.id) } });
        if (!item) fail('Item não encontrado.', 404);
        if (item.tabId === input.targetTabId) fail('Selecione outra conta.');
        const source = await openTab(tx, item.tabId);
        await openTab(tx, input.targetTabId);
        if (source.payments.length || source.discount)
          fail('Transferência bloqueada após recebimentos ou desconto na conta de origem.');
        if (input.quantity > item.quantity) fail('Quantidade inválida.');
        if (input.quantity === item.quantity)
          await tx.orderItem.update({ where: { id: item.id }, data: { tabId: input.targetTabId } });
        else {
          await tx.orderItem.update({
            where: { id: item.id },
            data: { quantity: { decrement: input.quantity } },
          });
          const { id: _id, createdAt: _date, ...copy } = item;
          await tx.orderItem.create({
            data: {
              ...copy,
              additions: copy.additions as Prisma.InputJsonValue,
              removals: copy.removals as Prisma.InputJsonValue,
              tabId: input.targetTabId,
              quantity: input.quantity,
            },
          });
        }
        await audit(tx, u, 'item.transferido', item.id, input);
        return { ok: true };
      }),
    );
  });
  app.delete('/api/items/:id', async (req, res) => {
    const u: User = res.locals.user;
    assertManager(u);
    const { reason } = z.object({ reason: z.string().trim().min(3).max(300) }).parse(req.body);
    res.json(
      await write(async (tx) => {
        const item = await tx.orderItem.findUnique({ where: { id: String(req.params.id) } });
        if (!item) fail('Item não encontrado.', 404);
        const tab = await openTab(tx, item.tabId);
        if (tab.payments.length || tab.discount)
          fail('Cancelamento bloqueado após recebimentos ou desconto.');
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
        });
        await tx.orderItem.delete({ where: { id: item.id } });
        await audit(tx, u, 'item.cancelado', item.id, { reason, item });
        return { ok: true };
      }),
    );
  });
  const productSchema = z.object({
    name: z.string().trim().min(1).max(100),
    category: z.string().trim().min(1).max(80),
    description: z.string().max(500).default(''),
    price: amountSchema,
    stock: z.number().int().min(0).max(1_000_000),
    available: z.boolean(),
  });
  app.post('/api/products', async (req, res) => {
    const u: User = res.locals.user;
    assertManager(u);
    const input = productSchema.parse(req.body);
    res.json(
      await write(async (tx) => {
        const p = await tx.product.create({ data: input });
        await audit(tx, u, 'produto.criado', p.id, input);
        return p;
      }),
    );
  });
  app.put('/api/products/:id', async (req, res) => {
    const u: User = res.locals.user;
    assertManager(u);
    const { expectedUpdatedAt, ...input } = productSchema
      .extend({ expectedUpdatedAt: z.string().datetime() })
      .parse(req.body);
    res.json(
      await write(async (tx) => {
        const changed = await tx.product.updateMany({
          where: { id: String(req.params.id), updatedAt: new Date(expectedUpdatedAt) },
          data: input,
        });
        if (changed.count !== 1)
          fail(
            'Produto ou estoque alterado por outra operação. Feche e reabra a edição para carregar os valores atuais.',
          );
        const p = await tx.product.findUniqueOrThrow({ where: { id: String(req.params.id) } });
        await audit(tx, u, 'produto.alterado', p.id, input);
        return p;
      }),
    );
  });
  app.post('/api/customers', async (req, res) => {
    const u: User = res.locals.user;
    assertManager(u);
    const input = z
      .object({ name: z.string().trim().min(2).max(100), phone: z.string().trim().min(8).max(25) })
      .parse(req.body);
    res.json(
      await write(async (tx) => {
        const c = await tx.customer.create({ data: input });
        await audit(tx, u, 'cliente.criado', c.id);
        return c;
      }),
    );
  });
  app.post('/api/debts/:id/settle', async (req, res) => {
    const u: User = res.locals.user;
    assertManager(u);
    const input = z
      .object({
        operationId: z.string().uuid(),
        amount: amountSchema.refine((v) => v > 0),
        method: z.enum(['dinheiro', 'pix', 'debito', 'credito']),
      })
      .parse(req.body);
    const id = String(req.params.id);
    res.json(
      await write((tx) =>
        operation(tx, input.operationId, u, `settle:${id}`, input, async () => {
          const cash = await activeCash(tx),
            debt = await tx.debt.findUnique({ where: { id } });
          if (!debt) fail('Dívida não encontrada.', 404);
          if (input.amount > debt.amount - debt.paid) fail('Valor maior que a dívida.');
          await tx.debt.update({ where: { id }, data: { paid: { increment: input.amount } } });
          const movement = await tx.cashMovement.create({
            data: {
              sessionId: cash.id,
              type: 'fiado',
              method: input.method,
              amount: input.amount,
              reason: `Quitação de fiado ${id}`,
              authorId: u.id,
              authorName: u.name,
            },
          });
          await audit(tx, u, 'fiado.recebido', id, {
            amount: input.amount,
            method: input.method,
            movementId: movement.id,
          });
          return { ok: true };
        }),
      ),
    );
  });
  app.post('/api/users', async (req, res) => {
    const u: User = res.locals.user;
    assertManager(u);
    const input = z
      .object({
        name: z.string().trim().min(2).max(100),
        email: z.string().email(),
        password: z.string().min(12).max(200),
        role: z.enum(roles),
      })
      .parse(req.body);
    const passwordHash = await bcrypt.hash(input.password, 12);
    res.json(
      await write(async (tx) => {
        const user = await tx.user.create({
          data: {
            name: input.name,
            email: input.email.toLowerCase(),
            role: input.role,
            passwordHash,
          },
        });
        await audit(tx, u, 'usuario.criado', user.id);
        return safeUser(user);
      }),
    );
  });
  app.get('/api/cash', async (_req, res) => {
    assertManager(res.locals.user);
    const session = await db.cashSession.findFirst({ where: { closedAt: null } });
    if (!session) return res.json({ session: null, movements: [], payments: [], expected: 0 });
    const [movements, payments] = await Promise.all([
      db.cashMovement.findMany({
        where: { sessionId: session.id },
        orderBy: { createdAt: 'desc' },
      }),
      db.payment.findMany({ where: { cashSessionId: session.id } }),
    ]);
    const expected =
      session.opening +
      payments.filter((p) => p.method === 'dinheiro').reduce((s, p) => s + p.amount, 0) +
      movements
        .filter((m) => m.method === 'dinheiro')
        .reduce((s, m) => s + (m.type === 'retirada' ? -m.amount : m.amount), 0);
    res.json({ session, movements, payments, expected });
  });
  app.post('/api/cash/open', async (req, res) => {
    const u: User = res.locals.user;
    assertManager(u);
    const { opening } = z.object({ opening: amountSchema }).parse(req.body);
    res.json(
      await write(async (tx) => {
        if (await tx.cashSession.findFirst({ where: { closedAt: null } }))
          fail('Já existe um caixa aberto.');
        const s = await tx.cashSession.create({ data: { opening, openedBy: u.id } });
        await audit(tx, u, 'caixa.aberto', s.id, { opening });
        return s;
      }),
    );
  });
  app.post('/api/cash/movements', async (req, res) => {
    const u: User = res.locals.user;
    assertManager(u);
    const input = z
      .object({
        operationId: z.string().uuid(),
        amount: amountSchema.refine((v) => v > 0),
        type: z.enum(['retirada', 'suprimento']),
        reason: z.string().trim().min(3).max(300),
      })
      .parse(req.body);
    res.json(
      await write((tx) =>
        operation(tx, input.operationId, u, 'cash.movement', input, async () => {
          const s = await activeCash(tx);
          const m = await tx.cashMovement.create({
            data: {
              sessionId: s.id,
              amount: input.amount,
              type: input.type,
              reason: input.reason,
              authorId: u.id,
              authorName: u.name,
            },
          });
          await audit(tx, u, 'caixa.movimento', m.id, input);
          return m;
        }),
      ),
    );
  });
  app.post('/api/cash/close', async (req, res) => {
    const u: User = res.locals.user;
    assertManager(u);
    const { closing } = z.object({ closing: amountSchema }).parse(req.body);
    res.json(
      await write(async (tx) => {
        const s = await activeCash(tx);
        const [payments, movements] = await Promise.all([
          tx.payment.findMany({ where: { cashSessionId: s.id, method: 'dinheiro' } }),
          tx.cashMovement.findMany({ where: { sessionId: s.id, method: 'dinheiro' } }),
        ]);
        const expected =
          s.opening +
          payments.reduce((sum, p) => sum + p.amount, 0) +
          movements.reduce((sum, m) => sum + (m.type === 'retirada' ? -m.amount : m.amount), 0);
        await audit(tx, u, 'caixa.fechado', s.id, {
          closing,
          expected,
          difference: closing - expected,
        });
        return tx.cashSession.update({
          where: { id: s.id },
          data: { closedAt: new Date(), closing, expected },
        });
      }),
    );
  });
  app.get('/api/reports', async (_req, res) => {
    assertManager(res.locals.user);
    const [tabs, items, cashHistory, audit] = await Promise.all([
      db.tab.findMany({ include, orderBy: { createdAt: 'desc' }, take: 500 }),
      db.orderItem.findMany({ where: { tab: { status: 'fechada' } } }),
      db.cashSession.findMany({ orderBy: { openedAt: 'desc' }, take: 30 }),
      db.audit.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
    ]);
    const sellers: Record<
      string,
      { name: string; items: number; total: number; tabs: Set<string> }
    > = {};
    for (const i of items) {
      const s = (sellers[i.authorId] ??= {
        name: i.authorName,
        items: 0,
        total: 0,
        tabs: new Set(),
      });
      s.items += i.quantity;
      s.total +=
        i.quantity *
        (i.unitPrice + (i.additions as { price: number }[]).reduce((sum, a) => sum + a.price, 0));
      s.tabs.add(i.tabId);
    }
    res.json({
      tabs,
      sellers: Object.values(sellers)
        .map((s) => ({ ...s, tabs: s.tabs.size }))
        .sort((a, b) => b.total - a.total),
      cashHistory,
      audit,
    });
  });
  app.patch('/api/items/:id/status', async (req, res) => {
    const u: User = res.locals.user;
    const { status } = z
      .object({ status: z.enum(['enviado', 'preparando', 'pronto', 'entregue']) })
      .parse(req.body);
    res.json(
      await write(async (tx) => {
        const i = await tx.orderItem.findUnique({ where: { id: String(req.params.id) } });
        if (!i) fail('Item não encontrado.', 404);
        await openTab(tx, i.tabId);
        await audit(tx, u, 'preparo.alterado', i.id, { status });
        return tx.orderItem.update({ where: { id: i.id }, data: { status } });
      }),
    );
  });
  app.use(
    (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      if (err instanceof z.ZodError)
        return res
          .status(400)
          .json({ error: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
      if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
      if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === 'P2002')
          return res.status(409).json({ error: 'Este registro já existe.' });
        if (err.code === 'P2025')
          return res.status(404).json({ error: 'Registro não encontrado.' });
      }
      if (err instanceof SyntaxError) return res.status(400).json({ error: 'JSON inválido.' });
      console.error('Falha interna:', err instanceof Error ? err.name : 'erro');
      res.status(500).json({ error: 'Não foi possível concluir. Tente novamente.' });
    },
  );
  return app;
}
