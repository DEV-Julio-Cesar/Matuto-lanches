import type { Product, Tab, User } from '@matuto/core';
export type Customer = {
  id: string;
  name: string;
  phone: string;
  debts: { id: string; amount: number; paid: number; dueAt: string | null }[];
};
export type State = {
  products: Product[];
  tabs: Tab[];
  customers: Customer[];
  cash: any;
  users: (User & { active: boolean })[];
  user: User;
  mode: 'local' | 'replica';
  lastSyncAt: string | null;
};
export const API = import.meta.env.VITE_API_URL || '';
let token = sessionStorage.getItem('matuto.token') || '';
export const getToken = () => token;
export function setToken(value: string) {
  token = value;
  if (value) sessionStorage.setItem('matuto.token', value);
  else sessionStorage.removeItem('matuto.token');
}
export async function api<T = any>(
  path: string,
  body?: unknown,
  method = body ? 'POST' : 'GET',
): Promise<T> {
  const response = await fetch(`${API}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Não foi possível conectar.');
  return data;
}
