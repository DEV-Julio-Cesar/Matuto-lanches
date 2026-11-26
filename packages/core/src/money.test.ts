import { test } from 'node:test';
import assert from 'node:assert/strict';
import { centsInput, totals, orderInput } from './index.js';
test('conversão monetária não usa ponto flutuante para centavos', () => {
  assert.equal(centsInput('12,35'), 1235);
  assert.equal(centsInput('0.10'), 10);
  assert.throws(() => centsInput('1,999'));
  assert.throws(() => centsInput('-2'));
});
test('adicionais por unidade, serviço arredondado e pagamentos parciais', () => {
  assert.deepEqual(
    totals({
      items: [{ quantity: 3, unitPrice: 1001, additions: [{ price: 250 }] } as any],
      payments: [{ amount: 1000 } as any],
      service: true,
    }),
    { subtotal: 3753, discount: 0, service: 375, total: 4128, paid: 1000, remaining: 3128 },
  );
});
test('desconto autorizado reduz a base da taxa de serviço', () => {
  assert.equal(
    totals({
      items: [{ quantity: 1, unitPrice: 1000, additions: [] } as any],
      payments: [],
      service: true,
      discount: 100,
    }).total,
    990,
  );
});
test('mesa é obrigatória no atendimento em mesa', () => {
  assert.equal(
    orderInput.safeParse({
      operationId: crypto.randomUUID(),
      type: 'mesa',
      customerName: 'Ana',
      items: [{ productId: '1', quantity: 1 }],
    }).success,
    false,
  );
});
