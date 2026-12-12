import React, { useEffect, useRef } from "react";
import { flush } from "../utils/server";
import { removeFoodGroup } from "../utils/foodCart";
import type { CartItem, FlashSaleItem, MenuItem, ReturnCase, ServiceModule, SupportTicket, UnifiedOrder, UserProfile } from "../types";
import type { FoodCartItem } from "../utils/foodCart";
import type { Voucher } from "../utils/operations";
import { CartDrawer } from "./modals/CartDrawer";
import { ActiveOrdersSheet } from "./modals/ActiveOrdersSheet";
import { AuthModal } from "./modals/AuthModal";
import { TopUpModal } from "./modals/TopUpModal";
// CartDrawer + FoodCart memakai class dari operations.css (.z-cart-tabs,
// .z-food-cart, .z-food-line, .ops-*) — import di sini supaya CSS itu ikut
// termuat bersama chunk AppModals saat modal dibuka, tanpa menunggu chunk
// Operations (Operations.tsx) pernah dimuat. Sebelum ini operations.css
// hanya di-import Operations.tsx, jadi keranjang yang dibuka langsung dari
// beranda tampil tanpa styling (tab menempel, panel makanan berantakan).
import "../operations.css";
// EditProfileModal DIHAPUS (revisi /akun 16 Nov 2026): "Edit profil"
// buyer kini ke /akun/pengaturan; tidak boleh ada jalur modal kedua.
// File modals/EditProfileModal.tsx dibiarkan di disk (dead code).
import { OrderTrackingVisualizer } from "./tracking/OrderTrackingVisualizer";
import { FoodCart } from "./FoodCart";

type Setter<T> = React.Dispatch<React.SetStateAction<T>>;

export interface AppModalsProps {
  handleCreateOrder: (o: UnifiedOrder) => Promise<boolean | undefined>;
  cartTab: "retail" | "food";
  setCartTab: (t: "retail" | "food") => void;
  foodCart: FoodCartItem[];
  vouchers: Voucher[];
  /** Setter voucher — diteruskan ke CartDrawer untuk auto-save saat pembeli
      mengetik kode voucher toko di kolom promo. */
  setVouchers: Setter<Voucher[]>;
  cartOwner: string;
  menuItems: MenuItem[];
  currentUser: UserProfile | null;
  updateFoodQuantity: (id: string, q: number) => void;
  setFoodCarts: Setter<Record<string, FoodCartItem[]>>;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  cart: CartItem[];
  handleUpdateCartQuantity: (id: string, q: number) => void;
  handleRemoveCartItem: (id: string) => void;
  handleToggleCartSelect: (id: string, selected?: boolean) => void;
  handleToggleCartSelectAll: (selectAll: boolean) => void;
  handleRemoveSelectedCartItems: () => void;
  /** Ganti varian satu baris keranjang — diteruskan ke CartDrawer. */
  handleChangeVariant: (lineKey: string, variant: string) => void;
  handleCheckout: (o: UnifiedOrder) => Promise<boolean | undefined>;
  isOrdersOpen: boolean;
  setIsOrdersOpen: (open: boolean) => void;
  visibleOrders: UnifiedOrder[];
  handleSubmitReview: (id: string, rating: number, comment: string) => void;
  handleCreateTicket: (t: Omit<SupportTicket, "id" | "code" | "createdAt">) => void;
  handleOpenTrackingVisualizer: (id?: string) => void;
  handleReorder: (o: UnifiedOrder) => UnifiedOrder;
  isTrackingVisualizerOpen: boolean;
  setIsTrackingVisualizerOpen: (open: boolean) => void;
  trackingOrderId: string | undefined;
  // S1: modul & tab aktif saat ini (dioper App.tsx) — dipakai untuk
  // menutup modal tracking saat pengguna pindah modul/tab. AppModals
  // sendiri tidak merender navigasi, jadi nilai ini harus dioper dari
  // pemilik state (App.tsx); tanpa ini modal tidak bisa tahu navigasi
  // berubah dan akan tetap menutupi layar.
  activeModule?: ServiceModule;
  activity?: string;
  // S2: dipertahankan di interface karena App.tsx masih mengopernya, tapi
  // TIDAK lagi diteruskan ke OrderTrackingVisualizer — tombol pembeli
  // "Percepat Status Tahap Berikutnya" sudah dihapus dari UI.
  handleUpdateOrderStatus: (id: string, s: UnifiedOrder["status"]) => void;
  returns?: ReturnCase[];
  onFileReturn?: (order: UnifiedOrder, data: { reason: string; description: string; photo?: string }) => void;
  paymentId: string | null;
  setPaymentId: (id: string | null) => void;
  setActivity: (tab: string) => void;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: (open: boolean) => void;
  authModalTab: "login" | "register";
  handleLoginSuccess: (u: UserProfile) => void;
  isTopUpModalOpen: boolean;
  setIsTopUpModalOpen: (open: boolean) => void;
  handleConfirmTopUp: (amount: number) => Promise<{ success: boolean; error?: string }>;
  handleOpenLogin: () => void;
  /** Daftar akun — diteruskan ke CartDrawer untuk "Chat Penjual". */
  accounts: UserProfile[];
  /** Item flash sale hari ini — diteruskan ke CartDrawer agar harga promo tampil di keranjang dan terkirim saat checkout. */
  flashSaleItems: FlashSaleItem[];
}

export function AppModals(p: AppModalsProps) {
  const { handleCreateOrder, cartTab, setCartTab, foodCart, vouchers, setVouchers, cartOwner, menuItems, currentUser, updateFoodQuantity, setFoodCarts, isCartOpen, setIsCartOpen, cart, handleUpdateCartQuantity, handleRemoveCartItem, handleToggleCartSelect, handleToggleCartSelectAll, handleRemoveSelectedCartItems, handleChangeVariant, handleCheckout, isOrdersOpen, setIsOrdersOpen, visibleOrders, handleSubmitReview, handleCreateTicket, handleOpenTrackingVisualizer, handleReorder, isTrackingVisualizerOpen, setIsTrackingVisualizerOpen, trackingOrderId, paymentId, setPaymentId, setActivity, isAuthModalOpen, setIsAuthModalOpen, authModalTab, handleLoginSuccess, isTopUpModalOpen, setIsTopUpModalOpen, handleConfirmTopUp, handleOpenLogin, accounts, flashSaleItems, returns, onFileReturn, activeModule, activity } = p;

  // S1: tutup modal tracking saat modul layanan / tab aktivitas berubah
  // (mis. klik "Makanan"/"Motor"/"Kirim barang" selagi modal terbuka).
  // Perubahan pertama (mount) dilewati agar modal tidak tertutup sendiri
  // saat dibuka dari halaman yang sama. Escape sudah ditangani di
  // OrderTrackingVisualizer; tombol × punya aria-label="Tutup".
  const prevNavRef = useRef<{ module?: ServiceModule; activity?: string } | null>(null);
  useEffect(() => {
    const prev = prevNavRef.current;
    prevNavRef.current = { module: activeModule, activity };
    if (!prev) return;
    if (prev.module !== activeModule || prev.activity !== activity) {
      if (isTrackingVisualizerOpen) setIsTrackingVisualizerOpen(false);
    }
  }, [activeModule, activity, isTrackingVisualizerOpen, setIsTrackingVisualizerOpen]);

  return (
    <>
{/* Cart Drawer Modal */}
<CartDrawer
  cartTab={cartTab}
  onCartTab={setCartTab}
  foodCount={foodCart.reduce((n, x) => n + x.quantity, 0)}
  vouchers={vouchers}
  setVouchers={setVouchers}
  foodPanel={
    <FoodCart
      key={cartOwner}
      items={foodCart}
      menu={menuItems}
      user={currentUser}
      vouchers={vouchers}
      onQuantity={updateFoodQuantity}
      onBrowseFood={() => {
        setIsCartOpen(false);
        setActivity("food");
      }}
      onCheckout={async (order, storeId) => {
        if (!currentUser) {
          handleOpenLogin();
          return;
        }
        if(!(await handleCreateOrder(order)))return false;
        setFoodCarts((old) => ({
          ...old,
          [cartOwner]: removeFoodGroup(old[cartOwner] || [], storeId),
        }));
        return await flush();
      }}
    />
  }
  isOpen={isCartOpen}
  onClose={() => setIsCartOpen(false)}
  items={cart}
  onUpdateQuantity={handleUpdateCartQuantity}
  onRemoveItem={handleRemoveCartItem}
  onToggleSelect={handleToggleCartSelect}
  onToggleSelectAll={handleToggleCartSelectAll}
  onRemoveSelected={handleRemoveSelectedCartItems}
  onChangeVariant={handleChangeVariant}
  onCheckout={handleCheckout}
  currentUser={currentUser}
  accounts={accounts}
  flashSaleItems={flashSaleItems}
  onOpenLogin={handleOpenLogin}
  onPay={setPaymentId}
/>

{/* Active Orders & Helpdesk Sheet Modal */}
<ActiveOrdersSheet
  isOpen={isOrdersOpen}
  onClose={() => setIsOrdersOpen(false)}
  orders={visibleOrders}
  onSubmitReview={handleSubmitReview}
  onCreateTicket={handleCreateTicket}
  onOpenTrackingVisualizer={handleOpenTrackingVisualizer}
  onReorder={handleReorder}
  returns={returns || []}
  onFileReturn={onFileReturn}
  currentUser={currentUser}
  onPay={setPaymentId}
  onOpenLogin={handleOpenLogin}
/>

{/* Real-time Order Tracking Visualization Modal */}
<OrderTrackingVisualizer
  isOpen={isTrackingVisualizerOpen}
  onClose={() => setIsTrackingVisualizerOpen(false)}
  orders={visibleOrders}
  selectedOrderId={trackingOrderId}
/>

{/* User Login & Register Modal */}
<AuthModal
  isOpen={isAuthModalOpen}
  onClose={() => setIsAuthModalOpen(false)}
  initialTab={authModalTab}
  onLoginSuccess={handleLoginSuccess}
/>

{/* ZetaPay Wallet Top Up Modal */}
<TopUpModal
  isOpen={isTopUpModalOpen}
  onClose={() => setIsTopUpModalOpen(false)}
  currentUser={currentUser}
  onConfirmTopUp={handleConfirmTopUp}
/>

{/* User Profile Edit Modal — DIHAPUS (revisi /akun): ganti profil
    buyer hanya lewat /akun/pengaturan. */}

    </>
  );
}
