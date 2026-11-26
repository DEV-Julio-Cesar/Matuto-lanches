import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
export type Pending = {
  id: string;
  ownerId: string;
  payload: any;
  receipt: string;
  printStatus: string;
  syncStatus: string;
  error: string | null;
  createdAt: string;
};
let database: Promise<SQLite.SQLiteDatabase> | undefined;
export async function db() {
  if (!database)
    database = (async () => {
      const d = await SQLite.openDatabaseAsync('matuto.db');
      await d.execAsync(
        `PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS pending (id TEXT PRIMARY KEY, ownerId TEXT NOT NULL, payload TEXT NOT NULL, receipt TEXT NOT NULL, printStatus TEXT NOT NULL DEFAULT 'pendente', syncStatus TEXT NOT NULL DEFAULT 'pendente', error TEXT, createdAt TEXT NOT NULL);`,
      );
      return d;
    })();
  return database;
}
export async function cache(key: string, value: unknown) {
  await (
    await db()
  ).runAsync('INSERT OR REPLACE INTO cache (key,value) VALUES (?,?)', key, JSON.stringify(value));
}
export async function cached<T>(key: string): Promise<T | null> {
  const r = await (
    await db()
  ).getFirstAsync<{ value: string }>('SELECT value FROM cache WHERE key=?', key);
  return r ? JSON.parse(r.value) : null;
}
export async function saveOrder(
  order: Omit<Pending, 'printStatus' | 'syncStatus' | 'error' | 'createdAt'>,
) {
  await (
    await db()
  ).runAsync(
    'INSERT INTO pending (id,ownerId,payload,receipt,createdAt) VALUES (?,?,?,?,?)',
    order.id,
    order.ownerId,
    JSON.stringify(order.payload),
    order.receipt,
    new Date().toISOString(),
  );
}
export async function pending(ownerId: string): Promise<Pending[]> {
  const rows = await (
    await db()
  ).getAllAsync<any>('SELECT * FROM pending WHERE ownerId=? ORDER BY createdAt', ownerId);
  return rows.map((r) => ({ ...r, payload: JSON.parse(r.payload) }));
}
export async function updateOrder(
  id: string,
  field: 'printStatus' | 'syncStatus',
  value: string,
  error: string | null = null,
) {
  const d = await db();
  if (field === 'printStatus')
    await d.runAsync('UPDATE pending SET printStatus=?,error=? WHERE id=?', value, error, id);
  else await d.runAsync('UPDATE pending SET syncStatus=?,error=? WHERE id=?', value, error, id);
}
export const credential = {
  get: () => SecureStore.getItemAsync('matuto.session'),
  save: (v: unknown) => SecureStore.setItemAsync('matuto.session', JSON.stringify(v)),
  clear: () => SecureStore.deleteItemAsync('matuto.session'),
};
