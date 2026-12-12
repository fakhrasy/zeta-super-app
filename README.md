# ZETA Super-App

ZETA is a super-app combining marketplace, food delivery, ride-hailing, courier delivery, and digital payments (ZetaPay) in one platform. Live at https://zetaapp.my.id

## Features

- Marketplace with multi-store checkout, vouchers, and flash sales
- Food delivery, ride/car, and courier services with live order tracking
- ZetaPay wallet with simulated escrow-style payment flow
- Seller, driver, and admin dashboards
- Driver document verification (license + vehicle registration)
- In-app chat, notifications, wishlist, and product reviews

## Tech Stack

- Backend: PHP, CodeIgniter 4, SQLite (PDO)
- Frontend: React, TypeScript, Vite
- Maps: MapLibre GL
- Tests: PHPUnit and frontend test suite

## Running Locally

Copy `.env.example` to `.env`, install PHP dependencies with Composer, then run the CodeIgniter development server with `php spark serve`. Frontend development uses the Vite setup in `frontend/`.

## Note

Demo accounts and seed data are not included in this public repository.
