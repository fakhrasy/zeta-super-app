<?php
use CodeIgniter\Router\RouteCollection;
/** @var RouteCollection $routes */
$routes->get('/', 'Zeta::index');
// ITEM 5 (8 Des 2026): alias /belanja -> shell SPA yang sama (Zeta::index),
// supaya deep link / refresh / tautan eksternal ke /belanja tidak 404.
// R-2 (8 Des 2026): deep linking tiga seksi atas — klik tab Belanja /
// Makanan / Transportasi di aplikasi kini MENGUBAH URL (pushState) ke
// /belanja, /makanan, /transportasi (lihat App.tsx MODULE_URLS), jadi
// refresh, back/forward, share dan bookmark bekerja. Sub-mode
// transportasi (Motor/Mobil/Kirim) tetap di /transportasi.
$routes->get('belanja', 'Zeta::index');
$routes->get('makanan', 'Zeta::index');
$routes->get('transportasi', 'Zeta::index');
// R-1 (revisi /akun, 16 Nov 2026): route akun pembeli + guard server di
// Zeta::akun()/akunSub() — meniru pola dashboard/(:any) di bawah. JANGAN
// pakai route polos ke Zeta::index: tamu -> 302 /, non-buyer -> 302 ke
// dashboard perannya, slug di luar whitelist -> 404.
$routes->get('akun', 'Zeta::akun');
$routes->get('akun/(:any)', 'Zeta::akunSub/$1');
$routes->get('dashboard/admin','Zeta::dashboardAdmin');
$routes->get('dashboard/toko','Zeta::dashboardToko');
$routes->get('dashboard/toko-makanan','Zeta::dashboardTokoMakanan');
$routes->get('dashboard/driver','Zeta::dashboardDriver');
// FIX2 BUG-1: catch-all sub-halaman dashboard (deep link / refresh).
// (:any) = semua segmen setelah /dashboard/; slug peran diambil dari
// segmen pertama dan role-guard server yang sama (dashboard()) tetap
// berlaku: tamu -> 302 ke /, peran salah -> 403. Rute /api/* dan /
// tidak tersentuh (prefix berbeda, didefinisikan terpisah).
$routes->get('dashboard/(:any)','Zeta::dashboardSub/$1');
$routes->get('api/dashboard/bootstrap','Zeta::dashboardBootstrap');
$routes->get('api/dashboard/aggregates','Zeta::driverAggregates');
$routes->post('api/broadcast','Zeta::broadcast');
$routes->get('api/health','Zeta::health');
$routes->get('api/settings','Zeta::settings');
$routes->post('api/settings','Zeta::saveSettings');
$routes->post('api/backup','Zeta::backup');
$routes->post('api/upload','Zeta::upload');
$routes->get('uploads/(:segment)','Zeta::file/$1');
$routes->post('api/search-log','Zeta::searchLog');
$routes->get('api/bootstrap','Zeta::bootstrap');
$routes->post('api/login','Zeta::login');
$routes->post('api/reset-password','Zeta::resetPassword');
$routes->post('api/register','Zeta::register');
$routes->post('api/logout','Zeta::logout');
$routes->post('api/demo-switch','Zeta::switchDemo');
$routes->post('api/account','Zeta::account');
$routes->post('api/topup','Zeta::topup');
$routes->post('api/pay','Zeta::pay');
$routes->post('api/payout-manual','Zeta::manualPayout');
$routes->post('api/patch','Zeta::patch');
$routes->get('api/audit','Zeta::audit');
$routes->get('api/geocode','Zeta::geocode');
