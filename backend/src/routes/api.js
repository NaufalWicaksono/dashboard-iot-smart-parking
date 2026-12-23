const express = require('express');
const { getHistory } = require('../services/parkingService');
const { getSlots } = require('../services/slotService');
const { getPublicSlots, confirmParking } = require('../services/parkingLocationService');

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

router.get('/parking/slots', async (req, res) => {
  try { res.json(await getPublicSlots()); }
  catch (err) { res.status(500).json({ error: 'Gagal mengambil status parkir' }); }
});

router.post('/parking/confirm', async (req, res) => {
  try {
    const result = await confirmParking(req.body.slot_code, req.body.whatsapp_number);
    res.status(201).json(result);
  } catch (err) {
    const status = /valid|kosong|dipilih/.test(err.message) ? 409 : 500;
    res.status(status).json({ error: err.message });
  }
});

module.exports = router;
