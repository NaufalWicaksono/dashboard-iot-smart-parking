# Smart Parking System

Sistem parkir pintar berbasis ESP32 dengan backend Node.js, database MySQL, dan dashboard Vue.js real-time.

## Struktur Project

```
Dashboard/
├── backend/               # Node.js + Express + MQTT + Socket.IO
│   ├── src/
│   │   ├── index.js       # Entry point
│   │   ├── config/        # Env & koneksi MySQL
│   │   ├── mqtt/          # Klien MQTT (Mosquitto)
│   │   ├── services/      # Logika transaksi RFID & status slot
│   │   ├── routes/        # REST API
│   │   └── socket/        # Socket.IO
│   ├── .env.example
│   └── package.json
├── frontend/              # Vue.js 3 + Vite
│   ├── src/
│   │   ├── App.vue
│   │   ├── components/    # SlotMonitoring & ParkingHistory
│   │   └── services/      # REST & Socket.IO client
│   └── package.json
├── database/
│   └── schema.sql         # Skema MySQL smart_parking_db
├── firmware/
│   ├── esp32_1_pintu/     # 3x HC-SR04 + Servo SG90 (palang)
│   └── esp32_2_rfid/      # RFID RC522 + 3x LED KY-016
└── README.md
```

## Prasyarat

- Node.js 18+
- MySQL / XAMPP (MariaDB)
- Mosquitto MQTT Broker
- Arduino IDE (untuk flash ESP32)

## Instalasi

### 1. Database MySQL

Jalankan skema berikut (via phpMyAdmin atau CLI):

```bat
C:\xampp\mysql\bin\mysql.exe -u root < database\schema.sql
```

### 2. Backend

```bat
cd backend
copy .env.example .env
npm install
npm start
```

Backend berjalan di `http://localhost:3000`.

### 3. Frontend

```bat
cd frontend
npm install
npm run dev
```

Dashboard berjalan di `http://localhost:5183`.

### 4. MQTT Broker (Mosquitto)

Pastikan Mosquitto berjalan di port 1883:

```bat
net start mosquitto
```

## Konfigurasi MQTT

Topik yang digunakan (kompatibel dengan firmware yang sudah ada):

| Topik | Arah | Payload | Keterangan |
|---|---|---|---|
| `smartparking/slot/1` | ESP32 #1 → Broker | `EMPTY` / `OCCUPIED` | Status Slot A |
| `smartparking/slot/2` | ESP32 #1 → Broker | `EMPTY` / `OCCUPIED` | Status Slot B |
| `smartparking/slot/3` | ESP32 #1 → Broker | `EMPTY` / `OCCUPIED` | Status Slot C |
| `smartparking/slot/{n}/distance` | ESP32 #1 → Broker | `12.34` (cm) | Jarak HC-SR04 |
| `smartparking/rfid` | ESP32 #2 → Broker | UID hex | UID kartu RFID |
| `smartparking/palang` | Backend → ESP32 #1 | `OPEN` | Buka palang |

## Alur Transaksi RFID

**Tap Pertama (Masuk):**
1. ESP32 #2 membaca UID → publish ke `smartparking/rfid`
2. Backend cek transaksi aktif — belum ada → buat transaksi `PARKING`
3. Simpan UID + waktu masuk ke MySQL
4. Backend publish `OPEN` ke `smartparking/palang`
5. Dashboard update real-time via Socket.IO

**Tap Kedua (Keluar):**
1. ESP32 #2 publish UID yang sama
2. Backend temukan transaksi `PARKING` → catat waktu keluar
3. Hitung durasi & biaya (Rp2.000/jam, pembulatan ke atas per jam)
4. Update status `COMPLETED` di MySQL
5. Backend publish `OPEN` ke `smartparking/palang`
6. Dashboard update real-time

**Anti-duplikasi:**
- Cooldown 5 detik per UID di backend (konfigurasi `RFID_COOLDOWN_MS`)
- Cooldown 3 detik di firmware ESP32 #2
- Lock in-flight per UID agar satu tap tidak diproses dua kali
- Unique constraint di database: satu UID hanya boleh punya satu transaksi `PARKING`

## Tarif Parkir

| Durasi | Biaya |
|---|---|
| 30 menit | Rp2.000 |
| 1 jam | Rp2.000 |
| 1 jam 30 menit | Rp4.000 |
| 2 jam | Rp4.000 |
| 2 jam 30 menit | Rp6.000 |

Rumus: `ceil(durasi_menit / 60) × Rp2.000`

## REST API

| Method | Endpoint | Deskripsi |
|---|---|---|
| GET | `/api/transactions` | Riwayat transaksi (terbaru di atas) |
| GET | `/api/slots` | Status 3 slot parkir |
| GET | `/health` | Status backend & database |

## Socket.IO Events

| Event | Deskripsi |
|---|---|
| `slot:update` | Perubahan status/jarak slot |
| `transaction:new` | Transaksi parkir baru (masuk) |
| `transaction:completed` | Transaksi selesai (keluar) |

## Firmware

### ESP32 #1 (`firmware/esp32_1_pintu`)

- 3x HC-SR04 (TRIG/ECHO: 4/18, 13/34, 14/35)
- Servo SG90 di GPIO 23
- Subscribe `smartparking/palang` → buka palang saat `OPEN`
- Publish status slot & jarak ke broker

### ESP32 #2 (`firmware/esp32_2_rfid`)

- RFID RC522 (SS=5, RST=22, SPI: 21/19/23/5)
- 3x LED KY-016 (R/G: 25/26, 14/27, 33/32)
- Subscribe `smartparking/slot/1|2|3` → indikator LED
- Baca UID → publish ke `smartparking/rfid`
- Cooldown 3 detik anti double-tap

### Perubahan dari firmware lama

| Bagian | Lama | Baru |
|---|---|---|
| ESP32 #2 tap RFID | Publish `smartparking/palang` = `OPEN` langsung | Publish UID ke `smartparking/rfid`, backend yang putuskan buka palang |
| ESP32 #1 sensor | Hanya publish status `EMPTY`/`OCCUPIED` | Ditambah publish jarak ke `smartparking/slot/{n}/distance` |
| GPIO & wiring | — | Tidak berubah |
| Topik lama | — | Tetap dipertahankan |

Ubah `ssid`, `password`, dan `mqtt_server` di kedua firmware sesuai jaringan Anda sebelum flash.

## Waktu

Semua waktu disimpan dalam timezone Asia/Jakarta (UTC+7).
