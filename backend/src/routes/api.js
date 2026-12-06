const express = require('express');
const { getHistory } = require('../services/parkingService');
const { getSlots } = require('../services/slotService');

const router = express.Router();

router.get('/transactions', async (req, res) => {
  try {
    const rows = await getHistory();
    res.json(rows);
  } catch (err) {
    console.error('[API] Gagal ambil riwayat:', err.message);
    res.status(500).json({ error: 'Gagal mengambil riwayat transaksi' });
  }
});

router.get('/slots', (req, res) => {
  res.json(getSlots());
});

module.exports = router;
