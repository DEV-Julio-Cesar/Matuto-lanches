import { z } from 'zod';

export const roles = ['gerente', 'garcom', 'cozinha'] as const;
export type Role = (typeof roles)[number];
export const paymentMethods = ['dinheiro', 'pix', 'debito', 'credito', 'fiado'] as const;
export const money = (cents: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
export const centsInput = (value: string) => {
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value.trim()))
    throw new Error('Informe um valor válido com até duas casas decimais.');
  const [whole, decimal = ''] = value.trim().replace(',', '.').split('.');
  const result = Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
  if (!Number.isSafeInteger(result)) throw new Error('Valor fora do limite.');
  return result;
};
export const amountSchema = z.number().int().min(0).max(100_000_000);
export const orderInput = z
  .object({
    operationId: z.string().uuid(),
    type: z.enum(['mesa', 'balcao', 'retirada']),
    tableNumber: z.number().int().min(1).max(100).optional(),
    expectedTabId: z.string().uuid().optional(),
    customerName: z.string().trim().min(1).max(100),
    items: z
      .array(
        z.object({
          productId: z.string().min(1),
          quantity: z.number().int().min(1).max(100),
          expectedUnitPrice: amountSchema.optional(),
          additions: z
            .array(z.object({ name: z.string().trim().min(1).max(80), price: amountSchema }))
            .max(20)
            .default([]),
          removals: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
          note: z.string().max(500).default(''),
        }),
      )
      .min(1)
      .max(100),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'mesa' && !data.tableNumber)
      ctx.addIssue({ code: 'custom', message: 'Informe a mesa.', path: ['tableNumber'] });
  });
export type OrderInput = z.infer<typeof orderInput>;
export const paymentInput = z.object({
  operationId: z.string().uuid(),
  amount: amountSchema.refine((v) => v > 0),
  method: z.enum(paymentMethods),
  customerId: z.string().optional(),
  dueAt: z.string().datetime().nullable().optional(),
  managerEmail: z.string().email().optional(),
  managerPassword: z.string().max(200).optional(),
});
export type Product = {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  stock: number;
  available: boolean;
  updatedAt?: string;
};
export type User = { id: string; name: string; email: string; role: Role };
export type Item = {
  id: string;
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  additions: { name: string; price: number }[];
  removals: string[];
  note: string;
  authorName: string;
  authorId: string;
};
export type Payment = {
  id: string;
  amount: number;
  method: string;
  authorName: string;
  createdAt: string;
};
export type Tab = {
  id: string;
  number: number;
  type: 'mesa' | 'balcao' | 'retirada';
  tableNumber: number | null;
  customerName: string;
  status: string;
  service: boolean;
  discount?: number;
  discountReason?: string;
  createdAt: string;
  items: Item[];
  payments: Payment[];
};
export function totals(tab: Pick<Tab, 'items' | 'payments' | 'service' | 'discount'>) {
  const subtotal = tab.items.reduce(
    (s, i) => s + i.quantity * (i.unitPrice + i.additions.reduce((a, m) => a + m.price, 0)),
    0,
  );
  const discount = tab.discount || 0;
  const service = tab.service ? Math.round((subtotal - discount) / 10) : 0;
  const paid = tab.payments.reduce((s, p) => s + p.amount, 0);
  return {
    subtotal,
    discount,
    service,
    total: subtotal - discount + service,
    paid,
    remaining: subtotal - discount + service - paid,
  };
}
export function receipt(tab: Tab, width: 32 | 48 = 32): string {
  const line = '-'.repeat(width),
    t = totals(tab);
  const wrap = (text: string) => text.match(new RegExp(`.{1,${width}}`, 'g'))?.join('\n') ?? '';
  return [
    'MATUTO-LANCHES',
    'COMANDA - SEM VALOR FISCAL',
    line,
    `Pedido #${tab.number}`,
    tab.tableNumber ? `Mesa ${tab.tableNumber}` : tab.type.toUpperCase(),
    wrap(tab.customerName),
    line,
    ...tab.items.flatMap((i) => [
      wrap(`${i.quantity}x ${i.name}`),
      ...i.additions.map((a) => wrap(`+ ${a.name} ${money(a.price)}`)),
      ...i.removals.map((r) => wrap(`SEM ${r}`)),
      ...(i.note ? [wrap(`OBS: ${i.note}`)] : []),
      wrap(`Atendente: ${i.authorName}`),
    ]),
    line,
    `Subtotal: ${money(t.subtotal)}`,
    `Desconto: ${money(t.discount)}`,
    `Servico: ${money(t.service)}`,
    `Total: ${money(t.total)}`,
    line,
    '',
  ].join('\n');
}
