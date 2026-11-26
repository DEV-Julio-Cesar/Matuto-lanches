import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { db } from './db.js';
import { createApp } from './app.js';
import { startReplication } from './replication.js';
const secret = process.env.JWT_SECRET || '';
const app = createApp(db, secret, () => io?.emit('state:changed'));
const publicDir = path.resolve(process.cwd(), '../web/dist');
if (existsSync(publicDir)) {
  app.use(express.static(publicDir));
  app.get('/{*path}', (req, res) =>
    req.path.startsWith('/api/')
      ? res.status(404).json({ error: 'Rota não encontrada.' })
      : res.sendFile(path.join(publicDir, 'index.html')),
  );
}
const server = createServer(app);
const io = new Server(server, {
  cors: { origin: (process.env.WEB_ORIGIN || 'http://localhost:5173').split(',') },
});
io.use(async (socket, next) => {
  try {
    const p = jwt.verify(socket.handshake.auth.token, secret, { algorithms: ['HS256'] });
    if (typeof p === 'string' || !p.sub) throw Error();
    const user = await db.user.findUnique({ where: { id: p.sub } });
    if (!user?.active) throw Error();
    socket.data.expiresAt = typeof p === 'object' ? p.exp : 0;
    next();
  } catch {
    next(Error('Não autorizado'));
  }
});
io.on('connection', (socket) => {
  const ms = Math.max(0, (socket.data.expiresAt || 0) * 1000 - Date.now());
  const timer = setTimeout(() => socket.disconnect(true), ms);
  socket.on('disconnect', () => clearTimeout(timer));
});
const port = Number(process.env.PORT || 3333);
const stopReplication = startReplication(db);
server.listen(port, process.env.HOST || '0.0.0.0', () =>
  console.log(`Matuto API em http://localhost:${port} · ${process.env.DB_PROVIDER || 'sqlite'}`),
);
async function shutdown() {
  stopReplication();
  io.close();
  server.close();
  await db.$disconnect();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
