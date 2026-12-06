const { pool } = require('../config/db');
const env = require('../config/env');
const { emitTransactionEvent } = require('../socket/io');

function publishGateOpen() {
  require('../mqtt/client').publishGateOpen();
}

const cooldowns = new Map();
const inFlight = new Set();

function calculateFee(durationMinutes) {
  const hours = Math.max(1, Math.ceil(durationMinutes / 60));
  return hours * env.feePerHour;
}

async function handleRfidTap(uid) {
  const cleanUid = String(uid || '').trim().toUpperCase();
  if (!cleanUid) return;

  const now = Date.now();
  const last = cooldowns.get(cleanUid);
  if (last && now - last < env.rfidCooldownMs) {
    console.log(`[RFID] Cooldown aktif untuk ${cleanUid}, tap diabaikan`);
    return;
  }
  if (inFlight.has(cleanUid)) {
    console.log(`[RFID] Transaksi ${cleanUid} masih diproses, tap diabaikan`);
    return;
  }

  cooldowns.set(cleanUid, now);
  inFlight.add(cleanUid);

  try {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT id, entry_time FROM parking_transactions
         WHERE rfid_uid = ? AND status = 'PARKING'
         ORDER BY id DESC LIMIT 1
         FOR UPDATE`,
        [cleanUid]
      );

      if (rows.length === 0) {
        const [result] = await conn.execute(
          `INSERT INTO parking_transactions (rfid_uid, entry_time, status)
           VALUES (?, NOW(), 'PARKING')`,
          [cleanUid]
        );

        await conn.commit();

        console.log(`[RFID] KENDARAAN MASUK | UID=${cleanUid} | id=${result.insertId}`);
        emitTransactionEvent('transaction:new', {
          id: result.insertId,
          rfid_uid: cleanUid,
          status: 'PARKING',
        });
        publishGateOpen();
      } else {
        const tx = rows[0];
        const [updateRows] = await conn.execute(
          `UPDATE parking_transactions
           SET exit_time = NOW(),
               duration_minutes = TIMESTAMPDIFF(MINUTE, entry_time, NOW()),
               status = 'COMPLETED'
           WHERE id = ? AND status = 'PARKING'`,
          [tx.id]
        );

        if (updateRows.affectedRows === 0) {
          await conn.rollback();
          console.log(`[RFID] Transaksi ${tx.id} sudah diproses lain, rollback`);
          return;
        }

        const [detail] = await conn.execute(
          `SELECT id, rfid_uid, entry_time, exit_time, duration_minutes, status
           FROM parking_transactions WHERE id = ?`,
          [tx.id]
        );
        await conn.commit();

        const completed = detail[0];
        const fee = calculateFee(completed.duration_minutes || 0);

        await pool.execute(
          `UPDATE parking_transactions SET fee = ? WHERE id = ?`,
          [fee, completed.id]
        );
        completed.fee = fee;

        console.log(
          `[RFID] KENDARAAN KELUAR | UID=${cleanUid} | durasi=${completed.duration_minutes} menit | biaya=Rp${fee}`
        );
        emitTransactionEvent('transaction:completed', completed);
        publishGateOpen();
      }
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error('[RFID] Error memproses tap:', err.message);
    cooldowns.delete(cleanUid);
  } finally {
    inFlight.delete(cleanUid);
  }
}

async function getHistory() {
  const [rows] = await pool.execute(
    `SELECT id, rfid_uid, entry_time, exit_time, duration_minutes, fee, status
     FROM parking_transactions
     ORDER BY id DESC
     LIMIT 200`
  );
  return rows;
}

module.exports = { handleRfidTap, getHistory, calculateFee };
