# ZETA Super-App

**English** · [Bahasa Indonesia](README.id.md)

### 🚀 Live demo → [zetaapp.my.id](https://zetaapp.my.id)

[![Live](https://img.shields.io/badge/live-zetaapp.my.id-brightgreen)](https://zetaapp.my.id)
[![Backend](https://img.shields.io/badge/backend-CodeIgniter%204-red)](https://codeigniter.com)
[![Frontend](https://img.shields.io/badge/frontend-React%20%2B%20TypeScript-61dafb)](https://react.dev)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

ZETA is a super-app that combines a multi-store marketplace, food delivery,
ride-hailing, courier delivery, and digital payments (ZetaPay) in a single
platform, built solo from scratch to production.

**Live demo:** https://zetaapp.my.id

> ZETA is a demo/portfolio project. Payments are simulated; no real money
> moves through the system.

## Screenshots

![ZETA home — marketplace, food, transportation, courier, and ZetaPay in one place](docs/screenshots/home.svg)

![ZETA store page — product bundles with multi-store checkout](docs/screenshots/store.svg)

## Features

- **Marketplace** — multi-store catalog with split checkout per store,
  product variants, vouchers, flash sales, wishlist, and product reviews
- **Food delivery** — restaurant menus, cart, and live order tracking
- **Transportation** — motorcycle and car ride booking with map-based
  pickup/destination selection
- **Courier** — package delivery with distance-based pricing
- **ZetaPay** — in-app wallet with a simulated escrow-style payment flow,
  merchant payouts, and withdrawal approval (automatic/manual modes)
- **Dashboards** — dedicated workspaces for buyers, merchants (stores),
  drivers, and admins, including order management and finance reports
- **Driver onboarding** — document verification (driver's license and
  vehicle registration) before a driver can accept orders
- **Communication** — in-app chat, notifications, and simulated voice calls
  between buyers and drivers
- **Maps** — MapLibre GL maps for store locations, delivery routes, and
  live driver tracking

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | PHP 8.3, CodeIgniter 4 |
| Frontend | React, TypeScript, Vite |
| Database | SQLite (PDO) |
| Maps | MapLibre GL |
| Tests | PHPUnit (backend), Node test runner via tsx (frontend) |

## Architecture

The system is designed around **43 use cases** and **27 data entities**
covering four actors: buyers, merchants, drivers, and admins. A single
CodeIgniter 4 application serves the REST-style JSON API and the compiled
React frontend; state is persisted in SQLite. The frontend is a
single-page application with client-side routing for each service section
(marketplace, food, transportation, courier, wallet, and dashboards).

## Running Locally

Requirements: PHP 8.2+ with Composer, and Node.js with npm.

```bash
# 1. Install backend dependencies
composer install

# 2. Configure the environment
cp .env.example .env
# then edit .env: set CI_ENVIRONMENT = development
# and app.baseURL to your local URL, e.g. http://localhost:8080/

# 3. Build the frontend
cd frontend
npm install
npm run build
cd ..

# 4. Start the development server
php spark serve
```

Then open the URL printed by `php spark serve` (by default
http://localhost:8080/).

For frontend development with hot reload, run `npm run dev` inside
`frontend/` instead of building.

### Tests

```bash
# Backend tests
vendor/bin/phpunit

# Frontend tests
cd frontend && npm test
```

## Project Structure

```text
.
├── app/              # CodeIgniter 4 application (controllers, models, config)
├── frontend/         # React + TypeScript source (Vite)
│   └── src/
│       ├── components/   # UI components and modals
│       ├── dashboard/    # Admin, merchant, and driver dashboards
│       └── utils/        # Shared utilities and frontend tests
├── public/           # Web root; compiled frontend assets land in public/build
├── tests/            # PHPUnit backend tests
├── design-system/    # Design tokens and theme sources
├── .env.example      # Example environment configuration
├── composer.json     # PHP dependencies
└── spark             # CodeIgniter CLI entry point
```

## Demo Data

Demo accounts and seed data are **not included** in this public repository.
The live demo at https://zetaapp.my.id runs with its own demo dataset;
this codebase ships without credentials or seed files, so a fresh local
install starts empty until you provide your own data.

## License

This project is released under the [MIT License](LICENSE).
