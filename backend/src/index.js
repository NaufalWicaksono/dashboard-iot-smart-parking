const http = require('http');
const express = require('express');
const cors = require('cors');
const env = require('./config/env');
const { ping } = require('./config/db');
const { connectMqtt } = require('./mqtt/client');
const { initSocket } = require('./socket/io');
const apiRouter = require('./routes/api');

const app = express();
app.use(cors({ origin: env.corsOrigin }));
app.use(express.json());
app.use('/api', apiRouter);

app.get('/health', async (req, res) => {
  let db = false;
  try {
    db = await ping();
  } catch (err) {
    db = false;
  }
  res.json({ status: 'ok', db, timestamp: new Date().toISOString() });
});

const server = http.createServer(app);
initSocket(server, env.corsOrigin);

async function start() {
  try {
    await ping();
    console.log('[DB] MySQL terhubung');
  } catch (err) {
    console.error('[DB] Gagal terhubung ke MySQL:', err.message);
    console.error('[DB] Pastikan MySQL berjalan dan database smart_parking_db sudah dibuat (database/schema.sql)');
  }

  connectMqtt();

  server.listen(env.port, () => {
    console.log(`[SERVER] Backend berjalan di http://localhost:${env.port}`);
  });
}

start();
