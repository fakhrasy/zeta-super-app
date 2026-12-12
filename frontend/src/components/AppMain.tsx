import React, { lazy, Suspense } from "react";
import { LogIn } from "lucide-react";
import type { DriverPartner, FlashSaleItem, MarketProduct, MenuItem, ServiceModule, SupportTicket, UnifiedOrder, UserProfile } from "../types";
import type { FoodCartItem } from "../utils/foodCart";
import { ZetaHome, ZetaFoodPreview } from "./ZetaHome";
import { ZetaCatalog } from "./ZetaCatalog";

import { ZetaBoot } from "./ZetaBoot";
const TransportService = lazy(() => import("./services/TransportService").then((m) => ({ default: m.TransportService })));
const FoodService = lazy(() => import("./services/FoodService").then((m) => ({ default: m.FoodService })));
const StorePage = lazy(() => import("./StorePage").then((m) => ({ default: m.StorePage })));

export interface AppMainProps {
  activity: string;
  activeModule: ServiceModule;
  navigateModule: (m: ServiceModule) => void;
  currentUser: UserProfile | null;
  handleOpenLogin: () => void;
  onOpenTopUp: () => void;
  marketCategory: string;
  setMarketCategory: (c: string) => void;
  /** Kota katalog turunan dari lokasi layanan header (App.tsx) — memilih
   * lokasi di header memfilter katalog ke kota itu. */
  catalogCity: string;
  catalogFood: MenuItem[];
  catalogProducts: MarketProduct[];
  searchQuery: string;
  handleAddToCart: (p: MarketProduct, q?: number, flashSaleId?: string, variant?: string) => void;
  handleDirectBuy: (p: MarketProduct, q: number, variant?: string) => void;
  handleFlashBuy: (p: MarketProduct, flashSaleId: string) => void;
  flashSaleItems: FlashSaleItem[];
  addFood: (item: MenuItem, q: number) => void;
  /** Isi keranjang makanan (untuk stepper jumlah di kartu hidangan). */
  foodCart: FoodCartItem[];
  onUpdateFoodQuantity: (id: string, q: number) => void;
  handleCreateOrder: (o: UnifiedOrder) => Promise<boolean | undefined>;
  accounts: UserProfile[];
  drivers: DriverPartner[];
  visibleOrders: UnifiedOrder[];
  tickets: SupportTicket[];
  handleVerifyDriver: (id: string, approved: boolean) => void;
  handleReplyTicket: (id: string, reply: string) => void;
  orders: UnifiedOrder[];
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onOpenStore: (sellerId: string) => void;
  storeSellerId: string | null;
  onCloseStore: () => void;
  onOpenRestaurant: (restaurantId: string) => void;
  restaurantId: string | null;
  onCloseRestaurant: () => void;
  onReplyReview: (orderId: string, text: string) => void;
  /** Jumlah per produk di keranjang (tanpa item flash sale). */
  cartQuantities: Record<string, number>;
  onUpdateCartQuantity: (productId: string, quantity: number) => void;
}

export function AppMain(p: AppMainProps) {
  const { activity, activeModule, navigateModule, currentUser, handleOpenLogin, onOpenTopUp, marketCategory, setMarketCategory, catalogCity, catalogFood, catalogProducts, searchQuery, handleAddToCart, handleDirectBuy, handleFlashBuy, addFood, foodCart, onUpdateFoodQuantity, handleCreateOrder, accounts, drivers, visibleOrders, tickets, handleVerifyDriver, handleReplyTicket, orders, favorites, onToggleFavorite, onOpenStore, storeSellerId, onCloseStore, onOpenRestaurant, restaurantId, onCloseRestaurant, onReplyReview, flashSaleItems, cartQuantities, onUpdateCartQuantity } = p;
  return (
<main id="main-content" className="flex-1 pb-[max(6rem,calc(env(safe-area-inset-bottom)+5rem))]">
  {/* S9: padding bawah (Tailwind, termasuk safe-area) agar konten/CTA di
      ujung halaman bisa digulir ke atas pill Chat mengambang yang fixed. */}
  {["home", "shop", "food", "transport", "send"].includes(activity) && (
    <div>
      {storeSellerId && (
        <div className="max-w-[1440px] w-full mx-auto px-4 py-8">
          <Suspense fallback={<ZetaBoot />}>
          <StorePage
            sellerId={storeSellerId}
            products={catalogProducts}
            orders={orders}
            accounts={accounts}
            currentUser={currentUser}
            favorites={favorites}
            onToggleFavorite={onToggleFavorite}
            onReplyReview={onReplyReview}
            onAddToCart={handleAddToCart}
            onDirectBuy={handleDirectBuy}
            onClose={onCloseStore}
            onOpenLogin={handleOpenLogin}
            cartQuantities={cartQuantities}
            onUpdateCartQuantity={onUpdateCartQuantity}
          />
          </Suspense>
        </div>
      )}
      {restaurantId && (
        <div className="max-w-[1440px] w-full mx-auto px-4 py-8">
          <Suspense fallback={<ZetaBoot />}>
          <StorePage
            sellerId=""
            products={catalogProducts}
            orders={orders}
            accounts={accounts}
            currentUser={currentUser}
            favorites={favorites}
            onToggleFavorite={onToggleFavorite}
            onReplyReview={onReplyReview}
            onAddToCart={handleAddToCart}
            onDirectBuy={handleDirectBuy}
            onClose={onCloseRestaurant}
            onOpenLogin={handleOpenLogin}
            restaurantId={restaurantId}
            menuItems={catalogFood}
          />
          </Suspense>
        </div>
      )}
      {activeModule === "all" && !storeSellerId && (
        <>
          <ZetaHome
            onModuleChange={navigateModule}
            currentUser={currentUser}
            onOpenLogin={handleOpenLogin}
            onOpenTopUp={onOpenTopUp}
            categories={[...new Set(catalogProducts.map((p) => p.category))]}
            activeCategory={marketCategory}
            onSelectCategory={setMarketCategory}
            flashSaleItems={flashSaleItems}
            products={catalogProducts}
            onAddToCart={handleAddToCart}
            onFlashBuy={handleFlashBuy}
          />
          <ZetaFoodPreview
            items={catalogFood}
            onExplore={() => navigateModule("food")}
          />
          <ZetaCatalog
            initialCategory={marketCategory}
            initialCity={catalogCity}
            products={catalogProducts}
            onAddToCart={handleAddToCart}
            onDirectBuy={handleDirectBuy}
            searchFilter={searchQuery}
            orders={orders}
            favorites={favorites}
            onToggleFavorite={onToggleFavorite}
            onOpenStore={onOpenStore}
            currentUser={currentUser}
            onReplyReview={onReplyReview}
            flashSaleItems={flashSaleItems}
            cartQuantities={cartQuantities}
            onUpdateCartQuantity={onUpdateCartQuantity}
          />
        </>
      )}

      {/* When filtering to specific service modules */}
      {/* Transportasi: SATU halaman (Motor/Mobil/Kirim) — rute, jadwal,
          voucher & pembayaran tetap tersimpan saat pindah layanan di dalam
          halaman. Masuk lewat kartu beranda ("ride"/"car"/"send") atau tab
          nav ("transport") hanya mengganti mode awal, bukan me-reset halaman. */}
      {(activeModule === "transport" ||
        activeModule === "ride" ||
        activeModule === "car" ||
        activeModule === "send") && (
        <div className="max-w-[1440px] w-full mx-auto px-4 py-8">
          <Suspense fallback={<ZetaBoot />}>
          <TransportService
            initialMode={
              activeModule === "transport"
                ? "ride"
                : (activeModule as "ride" | "car" | "send")
            }
            onCreateOrder={handleCreateOrder}
          />
          </Suspense>
        </div>
      )}

      {activeModule === "food" && !restaurantId && (
        <div className="max-w-[1440px] w-full mx-auto px-4 py-8">
          <Suspense fallback={<ZetaBoot />}>
          <FoodService
            key={currentUser?.id}
            userId={currentUser?.id || "guest"}
            menuItems={catalogFood}
            searchFilter={searchQuery}
            onAddToFoodCart={addFood}
            foodCart={foodCart}
            onUpdateFoodQuantity={onUpdateFoodQuantity}
            onCreateOrder={handleCreateOrder}
            orders={orders}
            onOpenRestaurant={onOpenRestaurant}
          />
          </Suspense>
        </div>
      )}

      {activeModule === "market" && !storeSellerId && (
        <div className="max-w-[1440px] w-full mx-auto px-4 py-8">
          <ZetaCatalog
            initialCategory={marketCategory}
            initialCity={catalogCity}
            products={catalogProducts}
            onAddToCart={handleAddToCart}
            onDirectBuy={handleDirectBuy}
            searchFilter={searchQuery}
            orders={orders}
            favorites={favorites}
            onToggleFavorite={onToggleFavorite}
            onOpenStore={onOpenStore}
            currentUser={currentUser}
            onReplyReview={onReplyReview}
            flashSaleItems={flashSaleItems}
            cartQuantities={cartQuantities}
            onUpdateCartQuantity={onUpdateCartQuantity}
          />
        </div>
      )}

    </div>
  )}

  {/* Empty state tamu halaman Akun (/akun*): <Operations> di App.tsx
      hanya dirender saat sudah masuk, jadi tamu yang membuka nav
      "Pesanan" atau sub-route akun lain tidak mendapat konten apa pun
      di area utama. Tampilkan prompt masuk di sini, dengan wording dan
      gaya yang sama seperti empty state tamu di ActiveOrdersSheet.
      (Lapis kedua — direct-load /akun* sudah 302 ke / oleh server.) */}
  {!currentUser && ["orders", "chat", "vouchers", "account"].includes(activity) && (
    <div className="max-w-[1440px] w-full mx-auto px-4 py-8">
      <div className="p-12 text-center">
        <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center mx-auto mb-3">
          <LogIn className="w-7 h-7 text-[var(--brand)]" />
        </div>
        <p className="text-sm font-bold text-slate-900">Masuk untuk melihat pesananmu</p>
        <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
          Pesanan ZetaRide, ZetaCar, ZetaFood, ZetaSend, dan ZetaMarket kamu tersimpan di sini setelah kamu masuk.
        </p>
        <button
          type="button"
          onClick={handleOpenLogin}
          className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
        >
          <LogIn className="w-4 h-4" />
          <span>Masuk ke Akun Zeta</span>
        </button>
        <p className="text-xs text-slate-400 mt-3">
          Belum punya akun? Kamu bisa daftar gratis di halaman masuk.
        </p>
      </div>
    </div>
  )}

  {/* v2.6.20: blok "Pusat Kendali ZETA" (AdminView) DIHAPUS dari aplikasi
      utama — admin mengendalikan dari /dashboard/admin (Ringkasan,
      Pesanan, Antrean persetujuan untuk verifikasi mitra, Log aktivitas
      untuk jejak audit). Tiket bantuan belum punya layar dashboard, lihat
      temuan di ~/workspace/zeta-dashboards-v2.6.20/agent-redirect.md.
      File roles/AdminView.tsx dibiarkan di disk (dead code) supaya mudah
      dikembalikan/dihapus koordinator bila perlu. */}
</main>
  );
}
