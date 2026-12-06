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
