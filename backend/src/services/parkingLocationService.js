const { pool } = require('../config/db');
const { getSlots, isSlotStable } = require('./slotService');
const { emitSlotUpdate } = require('../socket/io');
const { sendParkingNotification } = require('./whatsappService');

const SLOT_NUMBERS = { H01: 1, H02: 2, H03: 3 };

async function getPublicSlots() {
  const [active] = await pool.execute("SELECT slot_code FROM parking_locations WHERE status = 'ACTIVE'");
  const activeCodes = new Set(active.map((row) => row.slot_code));
  return getSlots().map((slot) => {
    const hasSession = activeCodes.has(slot.slot);
    return {
      ...slot,
      slot_code: slot.slot,
      has_session: hasSession,
      available: slot.status === 'EMPTY' && isSlotStable(slot.number, 'EMPTY') && !hasSession,
      awaiting_confirmation: slot.status === 'OCCUPIED' && isSlotStable(slot.number, 'OCCUPIED') && !hasSession,
    };
  });
}

function validateWhatsApp(value) {
  let normalized = String(value || '').replace(/[\s()-]/g, '');
  if (normalized.startsWith('+')) normalized = normalized.slice(1);
  if (normalized.startsWith('0')) normalized = `62${normalized.slice(1)}`;
  if (!/^62\d{8,13}$/.test(normalized)) throw new Error('Nomor WhatsApp tidak valid');
  return normalized;
}

async function confirmParking(slotCode, whatsappNumber) {
  const code = String(slotCode || '').toUpperCase();
  const number = SLOT_NUMBERS[code];
  if (!number) throw new Error('Slot parkir tidak valid');
  if (!isSlotStable(number, 'OCCUPIED')) throw new Error('Slot belum terverifikasi terisi oleh sensor. Coba lagi setelah kendaraan terdeteksi.');

  const phone = validateWhatsApp(whatsappNumber);
  const conn = await pool.getConnection();
  let id;
  try {
    await conn.beginTransaction();
    const [existing] = await conn.execute("SELECT id FROM parking_locations WHERE slot_code = ? AND status = 'ACTIVE' FOR UPDATE", [code]);
    if (existing.length) throw new Error('Slot sudah dikonfirmasi pengunjung lain');
    const [result] = await conn.execute(
      "INSERT INTO parking_locations (slot_code, whatsapp_number, parked_at, occupied_at, status) VALUES (?, ?, NOW(), NOW(), 'ACTIVE')",
      [code, phone]
    );
    id = result.insertId;
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') throw new Error('Slot sudah dikonfirmasi pengunjung lain');
    throw err;
  } finally { conn.release(); }

  let sent = false;
  try {
    const result = await sendParkingNotification(code, phone);
    sent = Boolean(result && result.sent);
    if (sent) await pool.execute("UPDATE parking_locations SET notified_at = NOW() WHERE id = ?", [id]);
  } catch (err) {
    console.error('[WHATSAPP] Notifikasi gagal:', err.message);
  }

  emitSlotUpdate({ number, slot: code, slot_code: code, status: 'OCCUPIED', available: false, has_session: true, awaiting_confirmation: false });
  return { id, slot_code: code, whatsapp_number: phone, status: 'ACTIVE', notified: sent };
}

async function releaseStableSessions() {
  const [rows] = await pool.execute("SELECT id, slot_code FROM parking_locations WHERE status = 'ACTIVE' AND occupied_at IS NOT NULL");
  for (const row of rows) {
    const number = SLOT_NUMBERS[row.slot_code];
    if (!isSlotStable(number, 'EMPTY')) continue;
    await pool.execute("UPDATE parking_locations SET status = 'RELEASED', released_at = NOW(), whatsapp_number = NULL WHERE id = ? AND status = 'ACTIVE'", [row.id]);
    emitSlotUpdate({ number, slot: row.slot_code, slot_code: row.slot_code, status: 'EMPTY', available: true, has_session: false, awaiting_confirmation: false });
  }
}

module.exports = { getPublicSlots, confirmParking, releaseStableSessions };
