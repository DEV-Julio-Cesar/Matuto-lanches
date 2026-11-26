import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import type { Express } from 'express';
import express from 'express';
import { rateLimit } from 'express-rate-limit';

// Fonte única na loja; a nuvem é uma réplica de consulta, nunca um segundo caixa.
const models = [
  'user',
  'product',
  'tab',
  'orderItem',
  'cashSession',
  'payment',
  'customer',
  'debt',
  'cashMovement',
  'operation',
  'audit',
] as const;
const deletion = [
  'debt',
  'payment',
  'orderItem',
  'tab',
  'customer',
  'cashMovement',
  'cashSession',
  'product',
  'user',
  'operation',
  'audit',
] as const;
const rows = z.array(z.record(z.string(), z.unknown())).max(100_000);
const snapshotSchema = z.object({
  schemaVersion: z.literal(1),
  storeId: z.string().min(1).max(80),
  version: z.number().int().positive(),
  tables: z.object({
    user: rows,
    product: rows,
    tab: rows,
    orderItem: rows,
    cashSession: rows,
    payment: rows,
    customer: rows,
    debt: rows,
    cashMovement: rows,
    operation: rows,
    audit: rows,
  }),
});
export type Snapshot = z.infer<typeof snapshotSchema>;
export type ReplicaOptions = { role: 'local' | 'replica'; storeId: string; token?: string };
function validToken(provided: string, expected: string) {
  const a = createHash('sha256').update(provided).digest(),
    b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}
export function mountReplication(
  app: Express,
  db: PrismaClient,
  options: ReplicaOptions,
  notify: () => void,
) {
  app.post(
    '/api/sync/snapshot',
    rateLimit({ windowMs: 60_000, limit: 10 }),
    express.json({ limit: '16mb' }),
    async (req, res) => {
      if (options.role !== 'replica' || !options.token || options.token.length < 32)
        return res.status(503).json({ error: 'Réplica não configurada.' });
      if (!validToken(req.headers.authorization?.replace(/^Bearer /, '') || '', options.token))
        return res.status(401).json({ error: 'Sincronização não autorizada.' });
      const snap = snapshotSchema.parse(req.body);
      if (snap.storeId !== options.storeId)
        return res.status(409).json({ error: 'Loja incorreta.' });
      const result = await db.$transaction(
        async (tx) => {
          const state = await tx.replicaState.findUnique({ where: { id: options.storeId } });
          if (state && state.version >= snap.version)
            return { applied: false, version: state.version };
          // Lista fechada de modelos: nenhuma instrução SQL ou nome de tabela vem da requisição.
          for (const name of deletion) await (tx[name] as any).deleteMany();
          for (const name of models) {
            const data = snap.tables[name];
            if (data.length) await (tx[name] as any).createMany({ data });
          }
          await tx.replicaState.upsert({
            where: { id: options.storeId },
            create: { id: options.storeId, version: snap.version },
            update: { version: snap.version },
          });
          return { applied: true, version: snap.version };
        },
        { isolationLevel: 'Serializable', timeout: 30000 },
      );
      notify();
      res.json(result);
    },
  );
}
export async function createSnapshot(db: PrismaClient, storeId: string): Promise<Snapshot> {
  return db.$transaction(
    async (tx) => {
      const state = await tx.replicaState.upsert({
        where: { id: storeId },
        create: { id: storeId, version: 1 },
        update: { version: { increment: 1 } },
      });
      const tables = {} as Snapshot['tables'];
      for (const name of models)
        tables[name] = JSON.parse(
          JSON.stringify(await (tx[name] as any).findMany({ orderBy: { id: 'asc' } })),
        );
      return { schemaVersion: 1, storeId, version: state.version, tables };
    },
    { isolationLevel: 'Serializable', timeout: 30000 },
  );
}
export function startReplication(db: PrismaClient) {
  const url = process.env.CLOUD_SYNC_URL,
    token = process.env.SYNC_TOKEN,
    storeId = process.env.STORE_ID || 'matuto-principal';
  if (process.env.INSTANCE_ROLE === 'replica' || !url) return () => {};
  if (!url.startsWith('https://') || !token || token.length < 32)
    throw Error(
      'Sincronização exige CLOUD_SYNC_URL HTTPS e SYNC_TOKEN com pelo menos 32 caracteres.',
    );
  let busy = false,
    lastDigest = '',
    lastSuccess = 0;
  async function send() {
    if (busy) return;
    busy = true;
    try {
      const snapshot = await createSnapshot(db, storeId),
        digest = createHash('sha256').update(JSON.stringify(snapshot.tables)).digest('hex');
      if (digest === lastDigest && Date.now() - lastSuccess < 300000) return;
      const response = await fetch(`${url!.replace(/\/$/, '')}/api/sync/snapshot`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(snapshot),
        signal: AbortSignal.timeout(60000),
      });
      if (!response.ok) throw Error(`HTTP ${response.status}`);
      const result = (await response.json()) as { applied: boolean; version: number };
      if (!result.applied && result.version > snapshot.version)
        throw Error(
          'A réplica está à frente da loja. Recuperação exige conferência; não restaurar banco antigo sobre réplica nova.',
        );
      lastDigest = digest;
      lastSuccess = Date.now();
      console.log('Réplica atualizada.');
    } catch (e) {
      console.warn('Sincronização pendente:', e instanceof Error ? e.message : 'falha de rede');
    } finally {
      busy = false;
    }
  }
  const timer = setInterval(() => void send(), 30000);
  void send();
  return () => clearInterval(timer);
}
