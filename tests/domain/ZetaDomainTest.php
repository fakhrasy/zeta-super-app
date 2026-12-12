<?php

/**
 * Tes domain ZETA (aturan bisnis server) — untuk Tabel 4 jurnal Innotech.
 *
 * Lingkup jurnal: hash kata sandi, isolasi toko, hak admin, harga, stok,
 * rollback, voucher (masa berlaku, minimum transaksi, cakupan toko,
 * batas pemakaian).
 *
 * Setiap tes memakai SALINAN sekali-pakai dari database seed (template di
 * /tmp), bukan database live. Template dibuat sekali dari seed
 * app/Database/zeta-seed.json; bila template belum ada, dibuat otomatis
 * di setUpBeforeClass. Kode aplikasi TIDAK diubah.
 *
 * Dijalankan terhadap ZETA v2.6.24 (jurnal direvisi terhadap v2.6.16;
 * aturan bisnis yang diuji sama).
 */

use App\Models\ZetaStore;
use PHPUnit\Framework\TestCase;

final class ZetaDomainTest extends TestCase
{
    private const TEMPLATE = '/tmp/zeta-domain-template.sqlite';

    private ZetaStore $store;
    private string $dbFile;
    private array $buyer;
    private array $merchant;
    private array $merchant2;
    private array $seller1;
    private array $driver;
    private array $admin;

    public static function setUpBeforeClass(): void
    {
        if (!is_file(self::TEMPLATE)) {
            $s = new ZetaStore(self::TEMPLATE);
            $s->install();
        }
    }

    protected function setUp(): void
    {
        $base = tempnam(sys_get_temp_dir(), 'zeta-dom-');
        unlink($base); // tempnam membuat file kosong; yang dipakai hanya salinan .sqlite
        $this->dbFile = $base . '.sqlite';
        copy(self::TEMPLATE, $this->dbFile);
        $this->store = new ZetaStore($this->dbFile);
        $this->store->install();

        $users = $this->store->users();
        $this->buyer = $users[0];      // user-buyer-1, Fakhri Rasyid
        $this->merchant = $users[1];   // user-merchant-1, resto-1
        $this->driver = $users[2];     // user-driver-1
        $this->admin = $users[3];      // user-admin-1
        $this->merchant2 = $this->findUserByStore('resto-2');
        $this->seller1 = $this->findUserByStore('seller-1');
    }

    protected function tearDown(): void
    {
        unset($this->store);
        @unlink($this->dbFile);
        @unlink($this->dbFile . '-wal');
        @unlink($this->dbFile . '-shm');
    }

    // ---------- helpers ----------

    private function findUserByStore(string $storeId): array
    {
        foreach ($this->store->users() as $u) {
            if (($u['storeId'] ?? '') === $storeId) {
                return $u;
            }
        }
        $this->fail('Seed tidak punya merchant toko ' . $storeId);
    }

    private function change(string $key, string $id, mixed $before, mixed $after): array
    {
        return ['key' => $key, 'id' => $id, 'before' => $before, 'after' => $after];
    }

    /** Menegaskan patch/payOrder ditolak dengan kode HTTP yang diharapkan. */
    private function assertRejects(callable $fn, int $code): void
    {
        try {
            $fn();
        } catch (\RuntimeException $e) {
            $this->assertSame($code, $e->getCode(), 'Pesan: ' . $e->getMessage());
            return;
        }
        $this->fail('Seharusnya ditolak dengan kode ' . $code . ', tapi lolos.');
    }

    private function foodOrderData(string $id, int $qty = 1, array $overrides = []): array
    {
        $food = $this->store->get('zeta-food-v2', 'food-1');
        $base = [
            'id' => $id, 'code' => 'TEST-' . $id, 'type' => 'food',
            'title' => 'Uji makanan', 'customerId' => $this->buyer['id'],
            'storeIds' => ['resto-1'],
            'foodDetails' => ['restaurantName' => 'Dapur Zeta Spesial', 'items' => [
                ['productId' => 'food-1', 'name' => $food['name'], 'quantity' => $qty, 'price' => 1],
            ]],
            'destinationCoordinates' => ['lat' => -6.2, 'lng' => 106.84],
            'pickupCoordinates' => ['lat' => -6.2, 'lng' => 106.84],
            'fare' => 1, 'status' => 'pending', 'paymentState' => 'pending',
            'paymentMethod' => 'qris',
        ];
        return array_merge($base, $overrides);
    }

    private function marketOrderData(string $id, int $qty = 1): array
    {
        $prod = $this->store->get('zeta-products-v2', 'prod-1');
        return [
            'id' => $id, 'code' => 'MKT-' . $id, 'type' => 'market',
            'title' => 'Uji market', 'customerId' => $this->buyer['id'],
            'storeIds' => ['seller-1'],
            'marketDetails' => ['sellerName' => 'Kopi Nusantara Official Store', 'items' => [
                ['productId' => 'prod-1', 'name' => $prod['name'], 'quantity' => $qty, 'price' => 1],
            ]],
            'pickupCoordinates' => ['lat' => -6.2, 'lng' => 106.84],
            'destinationCoordinates' => ['lat' => -6.2, 'lng' => 106.84],
            'fare' => 1, 'status' => 'pending', 'paymentState' => 'pending',
            'paymentMethod' => 'qris',
        ];
    }

    private function createOrder(array $actor, array $order): array
    {
        $this->store->patch($actor, [$this->change('zeta-orders-v2', $order['id'], null, $order)]);
        $stored = $this->store->get('zeta-orders-v2', $order['id']);
        $this->assertNotNull($stored, 'Order harus tersimpan: ' . $order['id']);
        return $stored;
    }

    private function createVoucher(array $actor, array $attrs): array
    {
        $v = array_merge([
            'id' => 'v-test', 'code' => 'UJI', 'amount' => 5000,
            'minimum' => 1000, 'expires' => '2099-12-31',
            'savedBy' => [], 'usedBy' => [],
        ], $attrs);
        $this->store->patch($actor, [$this->change('zeta-vouchers-v2', $v['id'], null, $v)]);
        $stored = $this->store->get('zeta-vouchers-v2', $v['id']);
        $this->assertNotNull($stored, 'Voucher harus tersimpan: ' . $v['id']);
        return $stored;
    }

    private function saveVoucherForBuyer(array $voucher): array
    {
        $after = $voucher;
        $after['savedBy'] = [$this->buyer['id']];
        $this->store->patch($this->buyer, [$this->change('zeta-vouchers-v2', $voucher['id'], $voucher, $after)]);
        return $this->store->get('zeta-vouchers-v2', $voucher['id']);
    }

    // ---------- 1. hash kata sandi ----------

    public function testPasswordStoredAsHash(): void
    {
        $row = $this->store->user('user-buyer-1');
        $this->assertNotEmpty($row['password_hash']);
        $this->assertNotSame('CHANGE_ME_DEMO_PASSWORD', $row['password_hash']);
        $this->assertTrue(password_verify('CHANGE_ME_DEMO_PASSWORD', $row['password_hash']));
        $this->assertNotSame(0, password_get_info($row['password_hash'])['algo']);
    }

    public function testWrongPasswordDoesNotVerify(): void
    {
        $hash = $this->store->user('user-buyer-1')['password_hash'];
        $this->assertFalse(password_verify('salah', $hash));
        $this->assertFalse(password_verify('', $hash));
        $this->assertFalse(password_verify('password124', $hash));
    }

    public function testSnapshotDoesNotLeakPassword(): void
    {
        $snap = $this->store->snapshot($this->buyer);
        $this->assertStringNotContainsString('password', json_encode($snap));
        $this->assertArrayNotHasKey('password_hash', $snap['user']);
        $this->assertArrayNotHasKey('password', $snap['user']);
    }

    // ---------- 2. isolasi toko ----------

    public function testMerchantCatalogOnlyOwnStore(): void
    {
        $snap = $this->store->snapshot($this->merchant);
        $items = $snap['data']['zeta-food-v2'];
        $this->assertNotEmpty($items);
        foreach ($items as $it) {
            $this->assertSame('resto-1', $it['restaurantId']);
        }
        $expected = count(array_filter(
            $this->store->all('zeta-food-v2'),
            fn ($f) => ($f['restaurantId'] ?? '') === 'resto-1'
        ));
        $this->assertSame($expected, count($items));
    }

    public function testMerchantCannotEditOtherStoreItem(): void
    {
        $foreign = array_values(array_filter(
            $this->store->all('zeta-food-v2'),
            fn ($f) => ($f['restaurantId'] ?? '') === 'resto-2'
        ))[0];
        $this->assertRejects(function () use ($foreign) {
            $this->store->patch($this->merchant, [$this->change(
                'zeta-food-v2', $foreign['id'], $foreign,
                [...$foreign, 'price' => 100]
            )]);
        }, 403);
    }

    public function testBuyerCannotChangePrice(): void
    {
        $own = $this->store->get('zeta-food-v2', 'food-1');
        $this->assertRejects(function () use ($own) {
            $this->store->patch($this->buyer, [$this->change(
                'zeta-food-v2', $own['id'], $own, [...$own, 'price' => 1]
            )]);
        }, 403);
        $this->assertSame(32000, $this->store->get('zeta-food-v2', 'food-1')['price']);
    }

    public function testMerchantCannotMoveItemToOwnStore(): void
    {
        $foreign = array_values(array_filter(
            $this->store->all('zeta-food-v2'),
            fn ($f) => ($f['restaurantId'] ?? '') === 'resto-2'
        ))[0];
        $this->assertRejects(function () use ($foreign) {
            $this->store->patch($this->merchant, [$this->change(
                'zeta-food-v2', $foreign['id'], $foreign,
                [...$foreign, 'restaurantId' => 'resto-1']
            )]);
        }, 403);
    }

    // ---------- 3. hak admin ----------

    public function testAdminCanEditOtherStoreItem(): void
    {
        $foreign = array_values(array_filter(
            $this->store->all('zeta-food-v2'),
            fn ($f) => ($f['restaurantId'] ?? '') === 'resto-2'
        ))[0];
        $this->store->patch($this->admin, [$this->change(
            'zeta-food-v2', $foreign['id'], $foreign, [...$foreign, 'price' => 25000]
        )]);
        $this->assertSame(25000, $this->store->get('zeta-food-v2', $foreign['id'])['price']);
    }

    public function testOnlyAdminCanChangeSettings(): void
    {
        $this->assertRejects(function () {
            $this->store->saveSettings($this->buyer, ['slaPrepareMinutes' => 45]);
        }, 403);
        $this->store->saveSettings($this->admin, ['slaPrepareMinutes' => 45]);
        $this->assertSame(45, $this->store->setting('slaPrepareMinutes'));
    }

    public function testAdminCanUpdateAnyOrderStatus(): void
    {
        $order = $this->createOrder($this->buyer, $this->foodOrderData('ord-adm-1'));
        // Aturan server: order yang belum dibayar hanya bisa dibatalkan,
        // tidak bisa dimajukan — jadi bayar dulu, baru admin ubah status.
        $paid = $this->store->payOrder($this->buyer, $order['id'], 'qris');
        $this->store->patch($this->admin, [$this->change(
            'zeta-orders-v2', $paid['id'], $paid,
            [...$paid, 'status' => 'kitchen_preparing']
        )]);
        $this->assertSame(
            'kitchen_preparing',
            $this->store->get('zeta-orders-v2', $order['id'])['status']
        );
        // Merchant toko lain tidak boleh menyentuh order ini.
        $current = $this->store->get('zeta-orders-v2', $order['id']);
        $this->assertRejects(function () use ($current) {
            $this->store->patch($this->merchant2, [$this->change(
                'zeta-orders-v2', $current['id'], $current,
                [...$current, 'status' => 'cancelled']
            )]);
        }, 403);
    }

    // ---------- 4. harga ----------

    public function testFoodOrderPriceRecalculatedByServer(): void
    {
        $order = $this->createOrder($this->buyer, $this->foodOrderData('ord-hrg-1'));
        // food-1 Rp32.000 + ongkir food jarak ~1,6 km Rp8.000 = Rp40.000.
        $this->assertSame(32000, $order['subtotal']);
        $this->assertSame(40000, $order['fare']);
        $this->assertSame('pending', $order['status']);
        $this->assertSame('pending', $order['paymentState']);
        $this->assertSame(32000, $order['foodDetails']['items'][0]['price']);
    }

    public function testBrowserCannotCreatePaidOrder(): void
    {
        $order = $this->createOrder($this->buyer, $this->foodOrderData('ord-hrg-2', 1, [
            'status' => 'completed', 'paymentState' => 'paid', 'fare' => 1,
        ]));
        $this->assertSame('pending', $order['status']);
        $this->assertSame('pending', $order['paymentState']);
        $this->assertSame(40000, $order['fare']);
    }

    public function testMarketOrderPriceFromCatalog(): void
    {
        $order = $this->createOrder($this->buyer, $this->marketOrderData('ord-hrg-3'));
        // prod-1 Rp78.000; subtotal >= Rp30.000 sehingga ongkir reguler gratis.
        $this->assertSame(78000, $order['marketDetails']['items'][0]['price']);
        $this->assertSame(78000, $order['subtotal']);
        $this->assertSame(78000, $order['fare']);
    }

    public function testFareTable(): void
    {
        $this->assertSame(8000.0, ZetaStore::fare('food', 1.0));
        $this->assertSame(12000.0, ZetaStore::fare('food', 5.0));
        $this->assertSame(9000.0, ZetaStore::fare('ride', 1.0));
        $this->assertSame(16500.0, ZetaStore::fare('ride', 5.0));
        $this->assertSame(10000.0, ZetaStore::fare('send', 1.0, 1));
        $this->assertEqualsWithDelta(
            1.58,
            ZetaStore::distance(['lat' => -6.1923, 'lng' => 106.8322], ['lat' => -6.2, 'lng' => 106.84]),
            0.05
        );
    }

    // ---------- 5. stok ----------

    public function testFoodOrderDecrementsStock(): void
    {
        $this->assertSame(25, $this->store->get('zeta-food-v2', 'food-1')['stock']);
        $this->createOrder($this->buyer, $this->foodOrderData('ord-stk-1'));
        $this->assertSame(24, $this->store->get('zeta-food-v2', 'food-1')['stock']);
    }

    public function testOrderExceedingStockRejected(): void
    {
        $this->assertRejects(function () {
            $this->createOrder($this->buyer, $this->foodOrderData('ord-stk-2', 26));
        }, 422);
        $this->assertSame(25, $this->store->get('zeta-food-v2', 'food-1')['stock']);
        $this->assertNull($this->store->get('zeta-orders-v2', 'ord-stk-2'));
    }

    public function testMarketOrderDecrementsStock(): void
    {
        $this->assertSame(35, $this->store->get('zeta-products-v2', 'prod-1')['stock']);
        $this->createOrder($this->buyer, $this->marketOrderData('ord-stk-3', 2));
        $this->assertSame(33, $this->store->get('zeta-products-v2', 'prod-1')['stock']);
    }

    // ---------- 6. rollback ----------

    public function testFarOrderRejectedAndStockRestored(): void
    {
        $this->assertRejects(function () {
            $this->createOrder($this->buyer, $this->foodOrderData('ord-rb-1', 1, [
                'destinationCoordinates' => ['lat' => -6.91, 'lng' => 107.61], // ~152 km
            ]));
        }, 422);
        $this->assertSame(25, $this->store->get('zeta-food-v2', 'food-1')['stock']);
        $this->assertNull($this->store->get('zeta-orders-v2', 'ord-rb-1'));
    }

    public function testFailedPatchRollsBackAllChanges(): void
    {
        $food1 = $this->store->get('zeta-food-v2', 'food-1');
        $food2 = $this->store->get('zeta-food-v2', 'food-2');
        $this->assertRejects(function () use ($food1, $food2) {
            $this->store->patch($this->admin, [
                $this->change('zeta-food-v2', 'food-1', $food1, [...$food1, 'price' => 33000]),
                $this->change('zeta-food-v2', 'food-2', $food2, [...$food2, 'price' => -5]),
            ]);
        }, 422);
        $this->assertSame(32000, $this->store->get('zeta-food-v2', 'food-1')['price']);
        $this->assertSame(38000, $this->store->get('zeta-food-v2', 'food-2')['price']);
    }

    public function testCancelPaidOrderRestoresStock(): void
    {
        $order = $this->createOrder($this->buyer, $this->foodOrderData('ord-rb-2'));
        $this->assertSame(24, $this->store->get('zeta-food-v2', 'food-1')['stock']);
        $paid = $this->store->payOrder($this->buyer, $order['id'], 'qris');
        $this->assertSame('paid', $paid['paymentState']);
        $balanceBefore = $this->buyerBalance();
        $this->store->patch($this->buyer, [$this->change(
            'zeta-orders-v2', $paid['id'], $paid, [...$paid, 'status' => 'cancelled']
        )]);
        $cancelled = $this->store->get('zeta-orders-v2', $order['id']);
        $this->assertSame('cancelled', $cancelled['status']);
        $this->assertSame(25, $this->store->get('zeta-food-v2', 'food-1')['stock']);
        $this->assertSame($balanceBefore + 40000, $this->buyerBalance());
        $refunds = array_filter(
            $this->store->all('zeta-wallet-tx-v2'),
            fn ($t) => ($t['kind'] ?? '') === 'refund' && ($t['orderId'] ?? '') === $order['id']
        );
        $this->assertCount(1, $refunds);
    }

    private function buyerBalance(): int
    {
        $users = $this->store->users();
        foreach ($users as $u) {
            if ($u['id'] === $this->buyer['id']) {
                return (int) ($u['zetaPayBalance'] ?? 0);
            }
        }
        $this->fail('Pembeli tidak ditemukan');
    }

    // ---------- 7. voucher ----------

    public function testVoucherDiscountAppliedOnce(): void
    {
        $voucher = $this->saveVoucherForBuyer($this->createVoucher($this->admin, [
            'id' => 'v-disc-1', 'code' => 'UJI5000',
        ]));
        $this->assertContains($this->buyer['id'], $voucher['savedBy']);
        $order = $this->createOrder($this->buyer, $this->foodOrderData('ord-vc-1'));
        $paid = $this->store->payOrder($this->buyer, $order['id'], 'qris', 'v-disc-1');
        $this->assertSame(5000, $paid['discount']);
        $this->assertSame(35000, $paid['fare']);
        $used = $this->store->get('zeta-vouchers-v2', 'v-disc-1');
        $this->assertSame([$this->buyer['id']], $used['usedBy']);
    }

    public function testExpiredVoucherRejected(): void
    {
        $this->saveVoucherForBuyer($this->createVoucher($this->admin, [
            'id' => 'v-exp-1', 'code' => 'KADALUWARSA', 'expires' => '2020-01-01',
        ]));
        $order = $this->createOrder($this->buyer, $this->foodOrderData('ord-vc-2'));
        $this->assertRejects(function () use ($order) {
            $this->store->payOrder($this->buyer, $order['id'], 'qris', 'v-exp-1');
        }, 422);
        $this->assertSame('pending', $this->store->get('zeta-orders-v2', $order['id'])['paymentState']);
    }

    public function testVoucherMinimumNotMet(): void
    {
        $this->saveVoucherForBuyer($this->createVoucher($this->admin, [
            'id' => 'v-min-1', 'code' => 'MIN50RB', 'minimum' => 50000,
        ]));
        $order = $this->createOrder($this->buyer, $this->foodOrderData('ord-vc-3'));
        $this->assertSame(40000, $order['fare']); // di bawah minimum Rp50.000
        $this->assertRejects(function () use ($order) {
            $this->store->payOrder($this->buyer, $order['id'], 'qris', 'v-min-1');
        }, 422);
    }

    public function testVoucherStoreScope(): void
    {
        $this->saveVoucherForBuyer($this->createVoucher($this->admin, [
            'id' => 'v-toko-ok', 'code' => 'RESTO1', 'storeId' => 'resto-1', 'merchantId' => 'resto-1',
        ]));
        $this->saveVoucherForBuyer($this->createVoucher($this->admin, [
            'id' => 'v-toko-no', 'code' => 'RESTO1B', 'storeId' => 'resto-1', 'merchantId' => 'resto-1',
        ]));
        // Voucher resto-1 berlaku untuk pesanan resto-1.
        $food = $this->createOrder($this->buyer, $this->foodOrderData('ord-vc-4'));
        $paid = $this->store->payOrder($this->buyer, $food['id'], 'qris', 'v-toko-ok');
        $this->assertSame(35000, $paid['fare']);
        // Voucher resto-1 TIDAK berlaku untuk pesanan toko lain (seller-1).
        $market = $this->createOrder($this->buyer, $this->marketOrderData('ord-vc-5'));
        $this->assertRejects(function () use ($market) {
            $this->store->payOrder($this->buyer, $market['id'], 'qris', 'v-toko-no');
        }, 422);
    }

    public function testPlatformVoucherWorksForAnyStore(): void
    {
        $this->saveVoucherForBuyer($this->createVoucher($this->admin, [
            'id' => 'v-plat-1', 'code' => 'SEMUA', 'amount' => 10000,
        ]));
        $market = $this->createOrder($this->buyer, $this->marketOrderData('ord-vc-6'));
        $paid = $this->store->payOrder($this->buyer, $market['id'], 'qris', 'v-plat-1');
        $this->assertSame(10000, $paid['discount']);
        $this->assertSame(68000, $paid['fare']);
    }

    public function testVoucherSingleUse(): void
    {
        $this->saveVoucherForBuyer($this->createVoucher($this->admin, [
            'id' => 'v-sekali-1', 'code' => 'SEKALI',
        ]));
        $order1 = $this->createOrder($this->buyer, $this->foodOrderData('ord-vc-7'));
        $this->store->payOrder($this->buyer, $order1['id'], 'qris', 'v-sekali-1');
        $this->assertSame([$this->buyer['id']], $this->store->get('zeta-vouchers-v2', 'v-sekali-1')['usedBy']);
        $order2 = $this->createOrder($this->buyer, $this->foodOrderData('ord-vc-8'));
        $this->assertRejects(function () use ($order2) {
            $this->store->payOrder($this->buyer, $order2['id'], 'qris', 'v-sekali-1');
        }, 422);
        $this->assertCount(1, $this->store->get('zeta-vouchers-v2', 'v-sekali-1')['usedBy']);
    }

    public function testVoucherRulesImmutable(): void
    {
        $voucher = $this->createVoucher($this->admin, ['id' => 'v-kunci-1', 'code' => 'KUNCI']);
        $this->assertRejects(function () use ($voucher) {
            $this->store->patch($this->admin, [$this->change(
                'zeta-vouchers-v2', 'v-kunci-1', $voucher, [...$voucher, 'amount' => 9999]
            )]);
        }, 422);
        $this->assertSame(5000, $this->store->get('zeta-vouchers-v2', 'v-kunci-1')['amount']);
    }

    public function testVoucherCreationValidation(): void
    {
        $this->assertRejects(function () {
            $this->createVoucher($this->admin, ['id' => 'v-bad-1', 'amount' => 0]);
        }, 422);
        $this->assertRejects(function () {
            $this->createVoucher($this->admin, ['id' => 'v-bad-2', 'minimum' => -1]);
        }, 422);
        $this->assertRejects(function () {
            $this->createVoucher($this->admin, ['id' => 'v-bad-3', 'expires' => 'bukan-tanggal']);
        }, 422);
        // Merchant resto-2 tidak boleh membuat voucher untuk resto-1.
        $this->assertRejects(function () {
            $this->createVoucher($this->merchant2, [
                'id' => 'v-bad-4', 'storeId' => 'resto-1', 'merchantId' => 'resto-1',
            ]);
        }, 403);
        // Merchant resto-1 BOLEH membuat voucher tokonya sendiri.
        $own = $this->createVoucher($this->merchant, [
            'id' => 'v-ok-1', 'storeId' => 'resto-1', 'merchantId' => 'resto-1',
        ]);
        $this->assertSame('resto-1', $own['merchantId']);
    }

    // ---------- 8. voucher nonaktif darurat (8 Des 2026) ----------

    public function testVoucherNonaktifTidakMemberiDiskon(): void
    {
        $voucher = $this->saveVoucherForBuyer($this->createVoucher($this->admin, [
            'id' => 'v-off-1', 'code' => 'MATI',
        ]));
        $this->store->patch($this->admin, [$this->change(
            'zeta-vouchers-v2', 'v-off-1', $voucher, [...$voucher, 'disabled' => true]
        )]);
        $this->assertTrue($this->store->get('zeta-vouchers-v2', 'v-off-1')['disabled']);
        $order = $this->createOrder($this->buyer, $this->foodOrderData('ord-vc-off-1'));
        $this->assertRejects(function () use ($order) {
            $this->store->payOrder($this->buyer, $order['id'], 'qris', 'v-off-1');
        }, 422);
        $this->assertSame('pending', $this->store->get('zeta-orders-v2', $order['id'])['paymentState']);
    }

    public function testVoucherNonaktifHanyaAdmin(): void
    {
        $voucher = $this->createVoucher($this->admin, ['id' => 'v-off-2', 'code' => 'MATI2']);
        $this->assertRejects(function () use ($voucher) {
            $this->store->patch($this->buyer, [$this->change(
                'zeta-vouchers-v2', 'v-off-2', $voucher, [...$voucher, 'disabled' => true]
            )]);
        }, 403);
        $this->assertFalse($this->store->get('zeta-vouchers-v2', 'v-off-2')['disabled'] ?? false);
    }

    public function testVoucherNonaktifBisaDiaktifkanLagi(): void
    {
        $voucher = $this->saveVoucherForBuyer($this->createVoucher($this->admin, [
            'id' => 'v-off-3', 'code' => 'HIDUP',
        ]));
        $this->store->patch($this->admin, [$this->change(
            'zeta-vouchers-v2', 'v-off-3', $voucher, [...$voucher, 'disabled' => true]
        )]);
        $off = $this->store->get('zeta-vouchers-v2', 'v-off-3');
        $this->store->patch($this->admin, [$this->change(
            'zeta-vouchers-v2', 'v-off-3', $off, [...$off, 'disabled' => false]
        )]);
        $order = $this->createOrder($this->buyer, $this->foodOrderData('ord-vc-off-3'));
        $paid = $this->store->payOrder($this->buyer, $order['id'], 'qris', 'v-off-3');
        $this->assertSame(5000, $paid['discount']);
    }

    // ---------- 9. payout manual admin (8 Des 2026) ----------

    private function saldoAkun(string $userId): int
    {
        $row = $this->store->user($userId);
        $p = json_decode($row['profile'], true);
        return (int)($p['zetaPayBalance'] ?? 0);
    }

    private function rideOrderData(string $id): array
    {
        return [
            'id' => $id, 'code' => 'RIDE-' . $id, 'type' => 'ride',
            'title' => 'Uji ride', 'customerId' => $this->buyer['id'],
            'storeIds' => [],
            'pickupCoordinates' => ['lat' => -6.2, 'lng' => 106.84],
            'destinationCoordinates' => ['lat' => -6.21, 'lng' => 106.85],
            'fare' => 1, 'status' => 'pending', 'paymentState' => 'pending',
            'paymentMethod' => 'qris',
        ];
    }

    /** Pesanan selesai + lunas yang payout-nya macet (flag kredit false) —
     * keadaan data lama pra-flag payout; dibuat lewat put() langsung karena
     * alur normal selalu mengkredit saat pesanan selesai. */
    private function pesananMacet(string $id, string $kind): array
    {
        $order = $this->createOrder($this->buyer, $this->foodOrderData($id));
        $paid = $this->store->payOrder($this->buyer, $order['id'], 'qris');
        $stuck = $paid;
        $stuck['status'] = 'completed';
        $stuck['payoutMerchantCredited'] = false;
        $stuck['payoutMerchantAmount'] = 0;
        $stuck['payoutDriverCredited'] = false;
        $stuck['payoutDriverAmount'] = 0;
        if ($kind === 'driver') $stuck['driverId'] = $this->driver['id'];
        $this->store->put('zeta-orders-v2', $id, $stuck);
        return $this->store->get('zeta-orders-v2', $id);
    }

    public function testPayoutManualMerchant(): void
    {
        $this->pesananMacet('ord-pm-1', 'merchant');
        $saldoSebelum = $this->saldoAkun($this->merchant['id']);
        // food: fare Rp40.000, ongkir Rp8.000 → merchant Rp32.000.
        $hasil = $this->store->manualPayout($this->admin, 'ord-pm-1', 'merchant');
        $this->assertSame(32000, $hasil['amount']);
        $this->assertSame($saldoSebelum + 32000, $this->saldoAkun($this->merchant['id']));
        $after = $this->store->get('zeta-orders-v2', 'ord-pm-1');
        $this->assertTrue($after['payoutMerchantCredited']);
        $this->assertSame(32000, $after['payoutMerchantAmount']);
        // Jejak audit tercatat.
        $jejak = array_values(array_filter(
            $this->store->auditLog(100),
            fn ($e) => ($e['action'] ?? '') === 'payout-manual:merchant' && ($e['target'] ?? '') === 'ord-pm-1'
        ));
        $this->assertCount(1, $jejak);
        // Idempotent: kedua kali ditolak, saldo tidak berubah.
        $this->assertRejects(function () {
            $this->store->manualPayout($this->admin, 'ord-pm-1', 'merchant');
        }, 409);
        $this->assertSame($saldoSebelum + 32000, $this->saldoAkun($this->merchant['id']));
    }

    public function testPayoutManualDriver(): void
    {
        $this->pesananMacet('ord-pm-2', 'driver');
        $saldoSebelum = $this->saldoAkun($this->driver['id']);
        // Driver menerima ongkir Rp8.000 dari pesanan food yang sama.
        $hasil = $this->store->manualPayout($this->admin, 'ord-pm-2', 'driver');
        $this->assertSame(8000, $hasil['amount']);
        $this->assertSame($saldoSebelum + 8000, $this->saldoAkun($this->driver['id']));
        $after = $this->store->get('zeta-orders-v2', 'ord-pm-2');
        $this->assertTrue($after['payoutDriverCredited']);
        $this->assertSame(8000, $after['payoutDriverAmount']);
        $this->assertRejects(function () {
            $this->store->manualPayout($this->admin, 'ord-pm-2', 'driver');
        }, 409);
        $this->assertSame($saldoSebelum + 8000, $this->saldoAkun($this->driver['id']));
    }

    public function testPayoutManualHanyaAdmin(): void
    {
        $this->pesananMacet('ord-pm-3', 'merchant');
        $this->assertRejects(function () {
            $this->store->manualPayout($this->buyer, 'ord-pm-3', 'merchant');
        }, 403);
        $this->assertRejects(function () {
            $this->store->manualPayout($this->merchant, 'ord-pm-3', 'merchant');
        }, 403);
    }

    public function testPayoutManualHanyaPesananSelesai(): void
    {
        $order = $this->createOrder($this->buyer, $this->foodOrderData('ord-pm-4'));
        $this->store->payOrder($this->buyer, $order['id'], 'cod');
        $this->assertFalse($this->store->get('zeta-orders-v2', 'ord-pm-4')['payoutMerchantCredited']);
        $this->assertRejects(function () {
            $this->store->manualPayout($this->admin, 'ord-pm-4', 'merchant');
        }, 422);
    }

    public function testPayoutManualTanpaNominalDitolak(): void
    {
        $order = $this->createOrder($this->buyer, $this->rideOrderData('ord-pm-5'));
        $this->store->payOrder($this->buyer, $order['id'], 'qris');
        $stuck = $this->store->get('zeta-orders-v2', 'ord-pm-5');
        $stuck['status'] = 'completed';
        $stuck['payoutMerchantCredited'] = false;
        $stuck['payoutMerchantAmount'] = 0;
        $this->store->put('zeta-orders-v2', 'ord-pm-5', $stuck);
        // Ride tidak punya merchant: bagi payout merchant = Rp0.
        $this->assertRejects(function () {
            $this->store->manualPayout($this->admin, 'ord-pm-5', 'merchant');
        }, 422);
    }

    // ---------- 10. mode pencairan penarikan (8 Des 2026) ----------

    private function siapkanProfilPenarikan(array $actor, int $saldo, array $over = []): array
    {
        $p = array_merge($actor, [
            'bankName' => 'BCA',
            'bankAccountNumber' => '1234567890',
            'bankAccountHolder' => $actor['name'],
            'zetaPayBalance' => $saldo,
        ], $over);
        $this->store->saveUser($p);
        return $p;
    }

    private function buatPenarikan(array $actor, string $id, int $amount): array
    {
        $this->store->patch($actor, [$this->change('zeta-withdrawals-v1', $id, null, [
            'id' => $id, 'userId' => $actor['id'], 'amount' => $amount,
        ])]);
        $stored = $this->store->get('zeta-withdrawals-v1', $id);
        $this->assertNotNull($stored, 'Penarikan harus tersimpan: ' . $id);
        return $stored;
    }

    public function testPenarikanOtomatisDisetujuiLangsung(): void
    {
        $this->store->saveSettings($this->admin, ['withdrawalMode' => 'auto']);
        $m = $this->siapkanProfilPenarikan($this->merchant, 5000000);
        $w = $this->buatPenarikan($m, 'wd-auto-1', 100000);
        $this->assertSame('approved', $w['status']);
        $this->assertTrue($w['deducted']);
        $this->assertSame('auto', $w['approvedBy']);
        $this->assertSame(4900000, $this->saldoAkun($m['id']));
        $tx = array_values(array_filter(
            $this->store->all('zeta-wallet-tx-v2'),
            fn ($t) => ($t['orderId'] ?? '') === 'wd-auto-1'
        ));
        $this->assertCount(1, $tx);
        $this->assertSame(-100000, $tx[0]['amount']);
        $this->assertSame('withdrawal', $tx[0]['kind']);
    }

    public function testPenarikanManualTetapPending(): void
    {
        // Mode default = manual (tidak diubah).
        $m = $this->siapkanProfilPenarikan($this->merchant, 5000000);
        $w = $this->buatPenarikan($m, 'wd-man-1', 100000);
        $this->assertSame('pending', $w['status']);
        $this->assertFalse($w['deducted']);
        $this->assertSame(5000000, $this->saldoAkun($m['id']));
    }

    public function testPenarikanOtomatisDiAtasBatasTetapPending(): void
    {
        $this->store->saveSettings($this->admin, ['withdrawalMode' => 'auto']);
        $m = $this->siapkanProfilPenarikan($this->merchant, 5000000);
        $w = $this->buatPenarikan($m, 'wd-atas-1', 3000001);
        $this->assertSame('pending', $w['status']);
        $this->assertFalse($w['deducted']);
        // Tepat di batas masih otomatis.
        $w2 = $this->buatPenarikan($m, 'wd-atas-2', 3000000);
        $this->assertSame('approved', $w2['status']);
        $this->assertSame(2000000, $this->saldoAkun($m['id']));
    }

    public function testPenarikanOtomatisAkunDitangguhkanTetapPending(): void
    {
        $this->store->saveSettings($this->admin, ['withdrawalMode' => 'auto']);
        $m = $this->siapkanProfilPenarikan($this->merchant, 5000000, ['accountStatus' => 'ditangguhkan']);
        $w = $this->buatPenarikan($m, 'wd-tangguh-1', 100000);
        $this->assertSame('pending', $w['status']);
        $this->assertSame(5000000, $this->saldoAkun($m['id']));
    }

    public function testPenarikanOtomatisNamaRekeningBedaTetapPending(): void
    {
        $this->store->saveSettings($this->admin, ['withdrawalMode' => 'auto']);
        $m = $this->siapkanProfilPenarikan($this->merchant, 5000000, ['bankAccountHolder' => 'Nama Orang Lain']);
        $w = $this->buatPenarikan($m, 'wd-beda-1', 100000);
        $this->assertSame('pending', $w['status']);
        $this->assertSame(5000000, $this->saldoAkun($m['id']));
    }

    public function testPenarikanOtomatisTidakPotongGanda(): void
    {
        $this->store->saveSettings($this->admin, ['withdrawalMode' => 'auto']);
        $m = $this->siapkanProfilPenarikan($this->merchant, 5000000);
        $w = $this->buatPenarikan($m, 'wd-ganda-1', 100000);
        $this->assertSame('approved', $w['status']);
        $this->assertSame(4900000, $this->saldoAkun($m['id']));
        // Admin mencoba menyetujui lagi → ditolak, saldo tidak berubah.
        $current = $this->store->get('zeta-withdrawals-v1', 'wd-ganda-1');
        $this->assertRejects(function () use ($current) {
            $this->store->patch($this->admin, [$this->change(
                'zeta-withdrawals-v1', 'wd-ganda-1', $current,
                [...$current, 'status' => 'approved']
            )]);
        }, 422);
        $this->assertSame(4900000, $this->saldoAkun($m['id']));
    }

    public function testPengecualianOtomatisBisaDisetujuiManual(): void
    {
        $this->store->saveSettings($this->admin, ['withdrawalMode' => 'auto']);
        $m = $this->siapkanProfilPenarikan($this->merchant, 5000000);
        $w = $this->buatPenarikan($m, 'wd-kec-1', 4000000);
        $this->assertSame('pending', $w['status']);
        $current = $this->store->get('zeta-withdrawals-v1', 'wd-kec-1');
        $this->store->patch($this->admin, [$this->change(
            'zeta-withdrawals-v1', 'wd-kec-1', $current,
            [...$current, 'status' => 'approved']
        )]);
        $after = $this->store->get('zeta-withdrawals-v1', 'wd-kec-1');
        $this->assertSame('approved', $after['status']);
        $this->assertTrue($after['deducted']);
        $this->assertSame('manual', $after['approvedBy']);
        $this->assertSame(1000000, $this->saldoAkun($m['id']));
    }

    public function testModePencairanBisaDiubah(): void
    {
        $m = $this->siapkanProfilPenarikan($this->merchant, 5000000);
        $w1 = $this->buatPenarikan($m, 'wd-mode-1', 100000);
        $this->assertSame('pending', $w1['status']);
        $this->store->saveSettings($this->admin, ['withdrawalMode' => 'auto']);
        $w2 = $this->buatPenarikan($m, 'wd-mode-2', 100000);
        $this->assertSame('approved', $w2['status']);
        $this->store->saveSettings($this->admin, ['withdrawalMode' => 'manual']);
        $w3 = $this->buatPenarikan($m, 'wd-mode-3', 100000);
        $this->assertSame('pending', $w3['status']);
        $this->assertSame(4900000, $this->saldoAkun($m['id']));
    }

    public function testModePencairanTidakValidDitolak(): void
    {
        $this->assertRejects(function () {
            $this->store->saveSettings($this->admin, ['withdrawalMode' => 'cepat']);
        }, 422);
        $this->assertRejects(function () {
            $this->store->saveSettings($this->buyer, ['withdrawalMode' => 'auto']);
        }, 403);
    }

    // ---------- 11. retur terlihat pembeli + tiket bantuan (8 Des 2026) ----------

    /** Pesanan food selesai + lunas untuk uji retur/ulasan. */
    private function pesananSelesai(string $id): array
    {
        $order = $this->createOrder($this->buyer, $this->foodOrderData($id));
        $paid = $this->store->payOrder($this->buyer, $order['id'], 'qris');
        $paid['status'] = 'completed';
        $this->store->put('zeta-orders-v2', $id, $paid);
        return $this->store->get('zeta-orders-v2', $id);
    }

    private function ajukanRetur(string $id, string $orderId): array
    {
        $this->store->patch($this->buyer, [$this->change('zeta-returns-v2', $id, null, [
            'id' => $id, 'orderId' => $orderId,
            'reason' => 'Barang rusak/cacat', 'description' => 'Pecah saat sampai',
        ])]);
        $stored = $this->store->get('zeta-returns-v2', $id);
        $this->assertNotNull($stored, 'Retur harus tersimpan: ' . $id);
        return $stored;
    }

    /** snapshot() mengembalikan koleksi sebagai array_values (kunci
     * numerik), jadi cari record berdasarkan id di dalam nilainya. */
    private function cariDiSnapshot(array $snap, string $koleksi, string $id): ?array
    {
        foreach ($snap['data'][$koleksi] as $item) {
            if (($item['id'] ?? '') === $id) return $item;
        }
        return null;
    }

    public function testReturPembeliTerlihatDiSnapshot(): void
    {
        $order = $this->pesananSelesai('ord-ret-1');
        $ret = $this->ajukanRetur('ret-11', $order['id']);
        $this->assertSame($this->buyer['id'], $ret['buyerId']);
        $this->assertSame('resto-1', $ret['sellerId']);
        $this->assertSame('open', $ret['status']);
        $this->assertSame((int)$order['fare'], $ret['refundAmount']);
        // FIX 6: snapshot pembeli kini menyertakan retur yang ia ajukan.
        $this->assertNotNull($this->cariDiSnapshot($this->store->snapshot($this->buyer), 'zeta-returns-v2', 'ret-11'));
        // Merchant toko yang sama melihatnya; merchant toko lain tidak.
        $this->assertNotNull($this->cariDiSnapshot($this->store->snapshot($this->merchant), 'zeta-returns-v2', 'ret-11'));
        $this->assertNull($this->cariDiSnapshot($this->store->snapshot($this->merchant2), 'zeta-returns-v2', 'ret-11'));
        // Retur pembeli lain tidak bocor ke snapshot pembeli ini.
        $this->store->put('zeta-returns-v2', 'ret-lain', [
            'id' => 'ret-lain', 'orderId' => 'order-lain', 'buyerId' => 'user-buyer-lain',
            'sellerId' => 'resto-1', 'reason' => 'Barang rusak/cacat', 'description' => 'x',
            'status' => 'open', 'refundAmount' => 1000, 'createdAt' => gmdate('c'),
        ]);
        $this->assertNull($this->cariDiSnapshot($this->store->snapshot($this->buyer), 'zeta-returns-v2', 'ret-lain'));
    }

    public function testReturHanyaPemilikPesanan(): void
    {
        $order = $this->pesananSelesai('ord-ret-2');
        $this->assertRejects(function () use ($order) {
            $this->store->patch($this->merchant, [$this->change('zeta-returns-v2', 'ret-12', null, [
                'id' => 'ret-12', 'orderId' => $order['id'],
                'reason' => 'Barang rusak/cacat', 'description' => 'Bukan pesanan saya',
            ])]);
        }, 403);
    }

    public function testReturKeduaSaatMasihTerbukaDitolak(): void
    {
        $order = $this->pesananSelesai('ord-ret-3');
        $this->ajukanRetur('ret-13', $order['id']);
        $this->assertRejects(function () use ($order) {
            $this->store->patch($this->buyer, [$this->change('zeta-returns-v2', 'ret-14', null, [
                'id' => 'ret-14', 'orderId' => $order['id'],
                'reason' => 'Berubah pikiran', 'description' => 'Mau retur lagi',
            ])]);
        }, 422);
    }

    public function testTiketHanyaMilikSendiri(): void
    {
        $this->store->patch($this->buyer, [$this->change('zeta-tickets-v2', 'tkt-11', null, [
            'id' => 'tkt-11', 'userId' => $this->buyer['id'],
            'userName' => $this->buyer['name'], 'userEmail' => $this->buyer['email'] ?? '',
            'category' => 'layanan', 'subject' => 'Pesanan belum sampai',
            'message' => 'Sudah 2 jam.', 'status' => 'open',
        ])]);
        $this->assertNotNull($this->cariDiSnapshot($this->store->snapshot($this->buyer), 'zeta-tickets-v2', 'tkt-11'));
        $this->assertNull($this->cariDiSnapshot($this->store->snapshot($this->merchant), 'zeta-tickets-v2', 'tkt-11'));
        // Tiket atas nama orang lain ditolak.
        $this->assertRejects(function () {
            $this->store->patch($this->buyer, [$this->change('zeta-tickets-v2', 'tkt-12', null, [
                'id' => 'tkt-12', 'userId' => $this->merchant['id'],
                'userName' => 'Orang lain', 'userEmail' => '', 'category' => 'layanan',
                'subject' => 'x', 'message' => 'y', 'status' => 'open',
            ])]);
        }, 403);
    }

    public function testTiketValidasiDitolak(): void
    {
        $dasar = [
            'id' => 'tkt-val', 'userId' => $this->buyer['id'],
            'userName' => $this->buyer['name'], 'userEmail' => $this->buyer['email'] ?? '',
            'category' => 'layanan', 'subject' => 'Pesanan belum sampai',
            'message' => 'Sudah 2 jam menunggu.', 'status' => 'open',
        ];
        $buat = function (array $over) use ($dasar) {
            $this->store->patch($this->buyer, [$this->change(
                'zeta-tickets-v2', $over['id'], null, array_merge($dasar, $over)
            )]);
        };
        // Subjek kosong / terlalu pendek ditolak.
        $this->assertRejects(function () use ($buat) {
            $buat(['id' => 'tkt-v1', 'subject' => '']);
        }, 422);
        $this->assertRejects(function () use ($buat) {
            $buat(['id' => 'tkt-v2', 'subject' => 'Hi']);
        }, 422);
        // Pesan kosong / terlalu pendek ditolak.
        $this->assertRejects(function () use ($buat) {
            $buat(['id' => 'tkt-v3', 'message' => '  ']);
        }, 422);
        $this->assertRejects(function () use ($buat) {
            $buat(['id' => 'tkt-v4', 'message' => 'x']);
        }, 422);
        // Kategori di luar yang dipakai aplikasi ditolak.
        $this->assertRejects(function () use ($buat) {
            $buat(['id' => 'tkt-v5', 'category' => 'komplain']);
        }, 422);
        $this->assertRejects(function () use ($buat) {
            $buat(['id' => 'tkt-v6', 'category' => '']);
        }, 422);
        // Tiket valid tetap dibuat normal.
        $buat(['id' => 'tkt-v7']);
        $this->assertNotNull($this->store->get('zeta-tickets-v2', 'tkt-v7'));
    }

    // ---------- 12. stempel pengiriman ulasan (8 Des 2026) ----------

    private function kirimUlasan(array $order, array $review): array
    {
        $after = $order;
        $after['review'] = $review;
        $this->store->patch($this->buyer, [$this->change('zeta-orders-v2', $order['id'], $order, $after)]);
        return $this->store->get('zeta-orders-v2', $order['id']);
    }

    public function testUlasanPertamaDistempelServer(): void
    {
        $order = $this->pesananSelesai('ord-rev-1');
        $after = $this->kirimUlasan($order, ['rating' => 5, 'comment' => 'Mantap']);
        $this->assertSame(5, $after['review']['rating']);
        $this->assertSame('Mantap', $after['review']['comment']);
        // Stempel ada, baru (bukan tanggal lama), dan pengirimnya pembeli.
        $this->assertNotEmpty($after['review']['submittedAt']);
        $this->assertSame($this->buyer['id'], $after['review']['submittedBy']);
        $this->assertGreaterThanOrEqual(time() - 60, strtotime($after['review']['submittedAt']));
    }

    public function testUlasanPalsuTidakBisaDipalsukan(): void
    {
        $order = $this->pesananSelesai('ord-rev-2');
        $after = $this->kirimUlasan($order, [
            'rating' => 5, 'comment' => '',
            'submittedAt' => '2020-01-01T00:00:00Z', 'submittedBy' => 'user-lain',
        ]);
        // Server menimpa stempel klien dengan stempelnya sendiri.
        $this->assertNotSame('2020-01-01T00:00:00Z', $after['review']['submittedAt']);
        $this->assertSame($this->buyer['id'], $after['review']['submittedBy']);
    }

    public function testUlasanEditMempertahankanStempel(): void
    {
        $order = $this->pesananSelesai('ord-rev-3');
        $after = $this->kirimUlasan($order, ['rating' => 5, 'comment' => 'Mantap']);
        $stempel = $after['review']['submittedAt'];
        $after2 = $this->kirimUlasan($after, ['rating' => 4, 'comment' => 'Lumayan', 'submittedAt' => $stempel, 'submittedBy' => $this->buyer['id']]);
        $this->assertSame(4, $after2['review']['rating']);
        $this->assertSame($stempel, $after2['review']['submittedAt']);
        // Balasan penjual tidak mengubah stempel pengiriman.
        $merchant = $after2;
        $merchant['review']['reply'] = ['text' => 'Terima kasih.', 'by' => 'Toko', 'at' => '2026-12-08T00:00:00Z'];
        $this->store->patch($this->merchant, [$this->change('zeta-orders-v2', $order['id'], $after2, $merchant)]);
        $after3 = $this->store->get('zeta-orders-v2', $order['id']);
        $this->assertSame($stempel, $after3['review']['submittedAt']);
        $this->assertSame('Terima kasih.', $after3['review']['reply']['text']);
    }

    public function testUlasanHantuLamaTanpaStempel(): void
    {
        // Spesimen hantu (seperti FOOD-QA-DLG1 di DB lokal): rating 5 tanpa
        // submittedAt. Server tidak menambal stempel ke data lama — panel
        // yang mengharuskan submittedAt-lah yang menyembunyikannya.
        $order = $this->pesananSelesai('ord-rev-4');
        $order['review'] = ['rating' => 5, 'comment' => '', 'restaurantId' => 'resto-1'];
        $this->store->put('zeta-orders-v2', $order['id'], $order);
        $stored = $this->store->get('zeta-orders-v2', $order['id']);
        $this->assertSame(5, $stored['review']['rating']);
        $this->assertArrayNotHasKey('submittedAt', $stored['review']);
    }

    // ---------- 13. ongkir minimum driver Rp8.000 (8 Des 2026) ----------

    /** Majukan pesanan (sudah dibayar) sampai selesai lewat patch admin. */
    private function selesaikanPesanan(array $order, ?string $driverId = null): array
    {
        // Ambil ulang record segar dulu: payOrder mengubah record, jadi
        // $order yang diterima sudah basi sebagai `before` patch.
        $cur = $this->store->get('zeta-orders-v2', $order['id']);
        foreach (['driver_assigned', 'driver_arrived', 'in_transit', 'completed'] as $status) {
            $next = $cur;
            $next['status'] = $status;
            if ($status === 'driver_assigned' && $driverId !== null) $next['driverId'] = $driverId;
            $this->store->patch($this->admin, [$this->change('zeta-orders-v2', $cur['id'], $cur, $next)]);
            $cur = $this->store->get('zeta-orders-v2', $cur['id']);
            $this->assertSame($status, $cur['status'], 'Gagal maju ke ' . $status);
        }
        return $cur;
    }

    private function marketOrderProduk(string $id, string $productId, string $sellerId): array
    {
        $prod = $this->store->get('zeta-products-v2', $productId);
        return [
            'id' => $id, 'code' => 'MKT-' . $id, 'type' => 'market',
            'title' => 'Uji market', 'customerId' => $this->buyer['id'],
            'storeIds' => [$sellerId],
            'marketDetails' => ['sellerName' => $prod['sellerName'], 'items' => [
                ['productId' => $productId, 'name' => $prod['name'], 'quantity' => 1, 'price' => 1],
            ]],
            'pickupCoordinates' => ['lat' => -6.2, 'lng' => 106.84],
            'destinationCoordinates' => ['lat' => -6.2, 'lng' => 106.84],
            'fare' => 1, 'status' => 'pending', 'paymentState' => 'pending',
            'paymentMethod' => 'qris',
        ];
    }

    public function testOngkirMinimumDriverMarketGratisOngkir(): void
    {
        // prod-1 Rp78.000, subtotal >= 30000 -> ongkir 0 -> fare 78000.
        $saldoDriver = $this->saldoAkun($this->driver['id']);
        $saldoMerchant = $this->saldoAkun($this->seller1['id']);
        $order = $this->createOrder($this->buyer, $this->marketOrderData('ord-min-1'));
        $this->assertSame(78000, $order['subtotal']);
        $this->assertSame(78000, $order['fare']);
        $this->store->payOrder($this->buyer, $order['id'], 'qris');
        // FIX 11: merchant dikredit saat bayar dengan reservasi minimum
        // (70000, bukan 78000) — driver 8000 nanti tidak menciptakan uang.
        $this->assertSame($saldoMerchant + 70000, $this->saldoAkun($this->seller1['id']));
        $done = $this->selesaikanPesanan($order, $this->driver['id']);
        // Driver dapat minimal Rp8.000, merchant berkurang tepat Rp8.000.
        $this->assertTrue($done['payoutDriverCredited']);
        $this->assertSame(8000, $done['payoutDriverAmount']);
        $this->assertTrue($done['payoutMerchantCredited']);
        $this->assertSame(70000, $done['payoutMerchantAmount']);
        $this->assertSame(78000, $done['payoutDriverAmount'] + $done['payoutMerchantAmount']);
        $this->assertSame($saldoDriver + 8000, $this->saldoAkun($this->driver['id']));
        $this->assertSame($saldoMerchant + 70000, $this->saldoAkun($this->seller1['id']));
        // Idempotent: payout manual untuk yang sudah dikredit ditolak.
        $this->assertRejects(function () {
            $this->store->manualPayout($this->admin, 'ord-min-1', 'driver');
        }, 409);
    }

    public function testOngkirNormalDiAtasMinimumTidakBerubah(): void
    {
        // prod-15 Rp18.000 < 30000 -> ongkir 12000 -> fare 30000.
        $order = $this->createOrder($this->buyer, $this->marketOrderProduk('ord-min-2', 'prod-15', 'seller-3'));
        $this->assertSame(18000, $order['subtotal']);
        $this->assertSame(30000, $order['fare']);
        $this->store->payOrder($this->buyer, $order['id'], 'qris');
        $done = $this->selesaikanPesanan($order, $this->driver['id']);
        $this->assertSame(12000, $done['payoutDriverAmount']);
        $this->assertSame(18000, $done['payoutMerchantAmount']);
    }

    public function testOngkirMinimumFoodTidakBerubah(): void
    {
        // Food: fare 40000 (32000 + ongkir 8000) — driver sudah 8000.
        $order = $this->createOrder($this->buyer, $this->foodOrderData('ord-min-3'));
        $this->store->payOrder($this->buyer, $order['id'], 'qris');
        $done = $this->selesaikanPesanan($order, $this->driver['id']);
        $this->assertSame(8000, $done['payoutDriverAmount']);
        $this->assertSame(32000, $done['payoutMerchantAmount']);
    }

    public function testOngkirMinimumTidakMembuatMerchantNegatif(): void
    {
        // Ride DISKON50: tarif dasar 9096 (jarak ~2,04 km) -> fare 4548
        // (< 8000). Driver mendapat seluruh fare, bukan 8000 — tidak ada
        // uang baru yang diciptakan.
        $data = $this->rideOrderData('ord-min-4');
        $data['promoCode'] = 'DISKON50';
        $order = $this->createOrder($this->buyer, $data);
        $fare = (int)$order['fare'];
        $this->assertLessThan(8000, $fare);
        $this->store->payOrder($this->buyer, $order['id'], 'qris');
        $saldoDriver = $this->saldoAkun($this->driver['id']);
        $done = $this->selesaikanPesanan($order, $this->driver['id']);
        $this->assertSame($fare, $done['payoutDriverAmount']);
        $this->assertSame($saldoDriver + $fare, $this->saldoAkun($this->driver['id']));
    }

    public function testOngkirMinimumTanpaDriverTidakBerubah(): void
    {
        // Market gratis ongkir TANPA driver: merchant dikredit 70000 saat
        // bayar (reservasi minimum), lalu reservasi 8000 dikembalikan saat
        // pesanan selesai tanpa driver — merchant tetap 78000, driver 0.
        $saldoMerchant = $this->saldoAkun($this->seller1['id']);
        $order = $this->createOrder($this->buyer, $this->marketOrderData('ord-min-5'));
        $this->store->payOrder($this->buyer, $order['id'], 'qris');
        $this->assertSame($saldoMerchant + 70000, $this->saldoAkun($this->seller1['id']));
        $done = $this->selesaikanPesanan($order, null);
        $this->assertSame(0, $done['payoutDriverAmount']);
        $this->assertSame(78000, $done['payoutMerchantAmount']);
        $this->assertSame($saldoMerchant + 78000, $this->saldoAkun($this->seller1['id']));
    }

    public function testOngkirMinimumDiikutiSetting(): void
    {
        $this->store->saveSettings($this->admin, ['driverMinFee' => 10000]);
        $order = $this->createOrder($this->buyer, $this->marketOrderData('ord-min-6'));
        $this->store->payOrder($this->buyer, $order['id'], 'qris');
        $done = $this->selesaikanPesanan($order, $this->driver['id']);
        $this->assertSame(10000, $done['payoutDriverAmount']);
        $this->assertSame(68000, $done['payoutMerchantAmount']);
        $this->assertRejects(function () {
            $this->store->saveSettings($this->admin, ['driverMinFee' => -1]);
        }, 422);
        $this->assertRejects(function () {
            $this->store->saveSettings($this->buyer, ['driverMinFee' => 9000]);
        }, 403);
    }

    public function testReversalSetelahOngkirMinimumSeimbang(): void
    {
        // Kredit lalu balikkan (retur disetujui): kedua saldo kembali
        // persis ke nilai sebelum pesanan dibuat.
        $saldoDriver = $this->saldoAkun($this->driver['id']);
        $saldoMerchant = $this->saldoAkun($this->seller1['id']);
        $saldoBuyer = $this->saldoAkun($this->buyer['id']);
        $order = $this->createOrder($this->buyer, $this->marketOrderData('ord-min-7'));
        // Bayar via zetapay (satu-satunya metode yang memotong saldo) supaya
        // refund retur mengembalikan saldo pembeli ke nilai awal persis.
        $this->store->payOrder($this->buyer, $order['id'], 'zetapay');
        $done = $this->selesaikanPesanan($order, $this->driver['id']);
        $this->assertSame(8000, $done['payoutDriverAmount']);
        $this->assertSame(70000, $done['payoutMerchantAmount']);
        $ret = $this->ajukanRetur('ret-min-7', $order['id']);
        $after = $ret;
        $after['status'] = 'approved';
        $after['decisionNote'] = 'Barang rusak, refund disetujui.';
        $this->store->patch($this->seller1, [$this->change('zeta-returns-v2', 'ret-min-7', $ret, $after)]);
        $this->assertSame($saldoDriver, $this->saldoAkun($this->driver['id']));
        $this->assertSame($saldoMerchant, $this->saldoAkun($this->seller1['id']));
        $this->assertSame($saldoBuyer, $this->saldoAkun($this->buyer['id']));
    }
}
