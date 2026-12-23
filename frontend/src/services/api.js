const BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export async function fetchTransactions() {
  const res = await fetch(`${BASE}/api/transactions`);
  if (!res.ok) throw new Error('Gagal mengambil riwayat');
  return res.json();
}

export async function fetchSlots() {
  const res = await fetch(`${BASE}/api/slots`);
  if (!res.ok) throw new Error('Gagal mengambil status slot');
  return res.json();
}

export async function fetchParkingSlots() {
  const res = await fetch(`${BASE}/api/parking/slots`);
  if (!res.ok) throw new Error('Gagal mengambil status parkir');
  return res.json();
}

export async function confirmParking(slotCode, whatsappNumber) {
  const res = await fetch(`${BASE}/api/parking/confirm`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot_code: slotCode, whatsapp_number: whatsappNumber }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'Konfirmasi parkir gagal');
  return body;
}
