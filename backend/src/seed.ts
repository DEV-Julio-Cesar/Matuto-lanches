import { db } from './db.js';
import bcrypt from 'bcryptjs';
const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12)
  throw Error('Configure ADMIN_EMAIL e ADMIN_PASSWORD (mínimo 12 caracteres) no backend/.env.');
await db.user.upsert({
  where: { email: ADMIN_EMAIL.toLowerCase() },
  update: {},
  create: {
    email: ADMIN_EMAIL.toLowerCase(),
    name: ADMIN_NAME || 'Gerente',
    role: 'gerente',
    passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12),
  },
});
// Produtos demonstrativos são inseridos somente em banco vazio. Revise antes de operar.
if (!(await db.product.count()))
  await db.product.createMany({
    data: [
      {
        name: 'Matuto da casa',
        category: 'Hambúrgueres',
        description: 'Pão, carne, queijo, salada e molho da casa',
        price: 2400,
        stock: 30,
      },
      {
        name: 'X-bacon',
        category: 'Hambúrgueres',
        description: 'Carne, queijo e bacon crocante',
        price: 2800,
        stock: 25,
      },
      {
        name: 'X-salada',
        category: 'Hambúrgueres',
        description: 'Carne, queijo, alface e tomate',
        price: 2000,
        stock: 30,
      },
      {
        name: 'Batata frita',
        category: 'Porções',
        description: 'Porção individual de batata crocante',
        price: 1500,
        stock: 20,
      },
      {
        name: 'Batata com cheddar',
        category: 'Porções',
        description: 'Batata frita com cobertura de cheddar',
        price: 2200,
        stock: 15,
      },
      {
        name: 'Refrigerante lata',
        category: 'Bebidas',
        description: 'Lata de 350 ml',
        price: 600,
        stock: 50,
      },
      {
        name: 'Suco natural',
        category: 'Bebidas',
        description: 'Copo de 400 ml',
        price: 900,
        stock: 20,
      },
      {
        name: 'Água mineral',
        category: 'Bebidas',
        description: 'Garrafa de 500 ml',
        price: 400,
        stock: 40,
      },
    ],
  });
console.log('Banco preparado. Produtos iniciais são demonstrativos.');
await db.$disconnect();
