const { randomUUID } = require('crypto');
const { pool } = require('../config/db');
const env = require('../config/env');
const { emitTransactionEvent, emitDeviceEvent } = require('../socket/io');

const cooldowns = new Map();
const inFlight = new Set();

function cleanUid(uid) {
  return String(uid || '').replace(/\s+/g, '').trim().toUpperCase();
}

function calculateFee(durationMinutes) {
  return Math.max(1, Math.ceil(Number(durationMinutes || 0) / 60)) * env.feePerHour;
}

function publishOutResult(correlationId, result) {
  const { publishMqtt } = require('../mqtt/client');
  publishMqtt('smartparking/rfid/out/result', JSON.stringify({ correlation_id: correlationId, result }));
}

function markTap(uid) {
  const now = Date.now();
  const last = cooldowns.get(uid);
  if ((last && now - last < env.rfidCooldownMs) || inFlight.has(uid)) return false;
  cooldowns.set(uid, now);
  inFlight.add(uid);
  return true;
}

async function handleRfidIn(uid) {
  const clean = cleanUid(uid);
  if (!clean || !markTap(clean)) return { result: 'DUPLICATE' };
  try {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [active] = await conn.execute("SELECT id FROM parking_transactions WHERE rfid_uid = ? AND status IN ('PARKING', 'ACTIVE') FOR UPDATE", [clean]);
      if (active.length) {
        await conn.execute("INSERT INTO parking_transactions_log (rfid_uid, transaction_type, transaction_time, result) VALUES (?, 'IN', NOW(), 'REJECTED')", [clean]);
        await conn.commit();
        emitTransactionEvent('transaction:rejected', { rfid_uid: clean, transaction_type: 'IN', reason: 'ACTIVE_SESSION' });
        return { result: 'DENIED', reason: 'ACTIVE_SESSION' };
      }
      const [insert] = await conn.execute("INSERT INTO parking_transactions (rfid_uid, entry_time, status) VALUES (?, NOW(), 'PARKING')", [clean]);
      await conn.execute("INSERT INTO parking_transactions_log (session_id, rfid_uid, transaction_type, transaction_time, result) VALUES (?, ?, 'IN', NOW(), 'SUCCESS')", [insert.insertId, clean]);
      await conn.commit();
      emitDeviceEvent('rfid:update', clean);
      emitTransactionEvent('transaction:new', { id: insert.insertId, rfid_uid: clean, status: 'PARKING' });
      return { result: 'AUTHORIZED', id: insert.insertId };
    } catch (err) { await conn.rollback(); throw err; } finally { conn.release(); }
  } finally { inFlight.delete(clean); }
}

async function handleRfidOut(uid, correlationId = randomUUID()) {
  const clean = cleanUid(uid);
  if (!clean) return { correlationId, result: 'DENIED', reason: 'INVALID_UID' };
  if (!markTap(`${clean}:OUT`)) return { correlationId, result: 'DENIED', reason: 'DUPLICATE' };
  try {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.execute("SELECT id, entry_time FROM parking_transactions WHERE rfid_uid = ? AND status IN ('PARKING', 'ACTIVE') ORDER BY id DESC LIMIT 1 FOR UPDATE", [clean]);
      if (!rows.length) {
        await conn.execute("INSERT INTO parking_transactions_log (rfid_uid, transaction_type, transaction_time, result) VALUES (?, 'OUT', NOW(), 'REJECTED')", [clean]);
        await conn.commit();
        return { correlationId, result: 'DENIED', reason: 'NO_ACTIVE_SESSION' };
      }
      const session = rows[0];
      const duration = Math.max(0, Math.floor((Date.now() - new Date(session.entry_time).getTime()) / 60000));
      const fee = calculateFee(duration);
      await conn.execute("UPDATE parking_transactions SET exit_time = NOW(), duration_minutes = ?, fee = ?, status = 'COMPLETED' WHERE id = ? AND status IN ('PARKING', 'ACTIVE')", [duration, fee, session.id]);
      await conn.execute("INSERT INTO parking_transactions_log (session_id, rfid_uid, transaction_type, transaction_time, result) VALUES (?, ?, 'OUT', NOW(), 'SUCCESS')", [session.id, clean]);
      await conn.commit();
      const completed = { id: session.id, rfid_uid: clean, entry_time: session.entry_time, duration_minutes: duration, fee, status: 'COMPLETED' };
      emitDeviceEvent('rfid:update', clean);
      emitTransactionEvent('transaction:completed', completed);
      return { correlationId, result: 'AUTHORIZED', session: completed };
    } catch (err) { await conn.rollback(); throw err; } finally { conn.release(); }
  } finally { inFlight.delete(`${clean}:OUT`); }
}

async function handleRfidTap(uid) { return handleRfidIn(uid); }

async function processRfidOut(uid, correlationId) {
  try {
    const result = await handleRfidOut(uid, correlationId);
    publishOutResult(result.correlationId, result.result);
    return result;
  } catch (err) {
    console.error('[RFID] OUT error:', err.message);
    publishOutResult(correlationId, 'DENIED');
    return { correlationId, result: 'DENIED', reason: 'BACKEND_ERROR' };
  }
}

async function getHistory() {
  const [rows] = await pool.execute("SELECT id, rfid_uid, entry_time, exit_time, duration_minutes, fee, status FROM parking_transactions ORDER BY id DESC LIMIT 200");
  return rows;
}

module.exports = { handleRfidTap, handleRfidIn, handleRfidOut, processRfidOut, getHistory, calculateFee };
