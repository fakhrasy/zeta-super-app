# ZETA Super-App

[English](README.md) · **Bahasa Indonesia**

### 🚀 Demo live → [zetaapp.my.id](https://zetaapp.my.id)

[![Live](https://img.shields.io/badge/live-zetaapp.my.id-brightgreen)](https://zetaapp.my.id)
[![Backend](https://img.shields.io/badge/backend-CodeIgniter%204-red)](https://codeigniter.com)
[![Frontend](https://img.shields.io/badge/frontend-React%20%2B%20TypeScript-61dafb)](https://react.dev)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

ZETA adalah super-app yang menggabungkan marketplace multi-toko, pesan antar makanan, transportasi motor dan mobil, kurir, dan pembayaran digital (ZetaPay) dalam satu platform. Dibangun sendiri dari awal sampai live.

> ZETA adalah proyek demo/portofolio. Pembayaran bersifat simulasi, tidak ada uang asli yang bergerak di sistem ini.

## Screenshot

![Beranda ZETA](docs/screenshots/home.svg)

![Halaman toko ZETA](docs/screenshots/store.svg)

## Fitur

- **Marketplace** — katalog multi-toko, checkout terpisah per toko, varian produk, voucher, flash sale, wishlist, ulasan produk
- **Pesan antar makanan** — menu restoran, keranjang, pelacakan pesanan
- **Transportasi** — pesan motor dan mobil dengan peta titik jemput dan tujuan
- **Kurir** — kirim paket dengan tarif berdasarkan jarak
- **ZetaPay** — dompet dalam aplikasi dengan alur pembayaran simulasi escrow, payout merchant, dan persetujuan penarikan
- **Dashboard** — ruang kerja pembeli, merchant, driver, dan admin, termasuk pengelolaan pesanan dan laporan keuangan
- **Onboarding driver** — verifikasi dokumen SIM dan STNK sebelum driver bisa menerima pesanan
- **Komunikasi** — chat dalam aplikasi, notifikasi, dan panggilan suara simulasi
- **Peta** — MapLibre GL untuk lokasi toko, rute pengantaran, dan pelacakan driver

## Teknologi

| Lapisan | Teknologi |
|---|---|
| Backend | PHP 8.3, CodeIgniter 4 |
| Frontend | React, TypeScript, Vite |
| Database | SQLite (PDO) |
| Peta | MapLibre GL |
| Tes | PHPUnit (backend), Node test runner via tsx (frontend) |

Sistem ini dirancang dengan **43 use case** dan **27 entitas data** untuk empat aktor: pembeli, merchant, driver, dan admin.

## Menjalankan Secara Lokal

Kebutuhan: PHP 8.2+ dengan Composer, dan Node.js dengan npm.

```bash
composer install
cp .env.example .env
# edit .env: CI_ENVIRONMENT = development
# dan app.baseURL ke URL lokalmu, misalnya http://localhost:8080/

cd frontend
npm install
npm run build
cd ..

php spark serve
```

Lalu buka URL yang ditampilkan `php spark serve` (biasanya http://localhost:8080/).

Tes:

```bash
vendor/bin/phpunit
cd frontend && npm test
```

## Data Demo

Akun demo dan data seed **tidak disertakan** di repositori publik ini. Demo live di https://zetaapp.my.id memakai dataset demonya sendiri; kode ini tidak membawa kredensial atau file seed, jadi instalasi lokal baru mulai kosong sampai kamu mengisi datamu sendiri.

## Lisensi

Proyek ini dirilis dengan [Lisensi MIT](LICENSE).
