import {
  Voucher,
  voucherDiscount as savedVoucherDiscount,
  findStoreVoucherByCode,
} from "../../utils/operations";
import { useDialogFocus } from "../../utils/useDialogFocus";
import { flush, serverState } from "../../utils/server";
import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  X,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  ShoppingBag,
  Ticket,
  Truck,
  Coins,
  Store,
  ChevronDown,
  MessageSquare,
  Search,
  Check,
  AlertCircle,
  Clock,
  Sparkles,
} from "lucide-react";
import { CartItem, FlashSaleItem, MarketProduct, UnifiedOrder, UserProfile } from "../../types";
import { OrderSteps } from "../common/OrderSteps";
import {
  formatRupiah,
  generateBookingCode,
  applyPromoCode,
  slotAfterStoreVoucher,
  slotAfterPlatformCode,
  type DiscountSlot,
} from "../../utils/pricing";
import {
  groupSelectedCartByStore,
  findCheckoutGroup,
  paymentRemainingMs,
  formatPaymentCountdown,
  bundleContents,
  bundleIdOfCartItem,
  readBundles,
  SHIPPING_FEES,
  FREE_SHIPPING_MIN,
} from "../../utils/cart";
import {
  PRODUCT_VARIANTS,
  cartLineKey,
  normalizeVariant,
  variantMaxUnits,
  variantOriginalUnitPrice,
  variantPcsPerUnit,
  variantUnitPrice,
} from "../../utils/variants";
import { payOrdersSequentially } from "../../hooks/useOrderActions";
import "../../checkout-v26.css";

/** Hitung mundur batas bayar 30 menit satu pesanan (berdetak tiap detik). */
const PaymentCountdown: React.FC<{ order: UnifiedOrder }> = ({ order }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const remaining = paymentRemainingMs(order, now);
  return (
    <span
      className={`z26-countdown${remaining <= 0 ? " z26-expired" : ""}`}
      role="timer"
      aria-label={
        remaining <= 0
          ? "Batas waktu bayar habis"
          : `Sisa waktu bayar ${formatPaymentCountdown(remaining)}`
      }
    >
      <Clock className="w-3.5 h-3.5" />
      <span>{formatPaymentCountdown(remaining)}</span>
    </span>
  );
};

type Setter<T> = React.Dispatch<React.SetStateAction<T>>;

interface CartDrawerProps {
  foodPanel?: React.ReactNode;
  cartTab?: "retail" | "food";
  onCartTab?: (t: "retail" | "food") => void;
  foodCount?: number;
  vouchers?: Voucher[];
  /** Setter voucher (dari App.tsx via AppModals) — dipakai auto-save saat
      pembeli mengetik kode voucher toko di kolom promo. Mekanisme sama
      persis seperti tombol "Simpan voucher" di VouchersPanel. */
  setVouchers?: Setter<Voucher[]>;
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onRemoveItem: (productId: string) => void;
  onToggleSelect?: (productId: string, selected?: boolean) => void;
  onToggleSelectAll?: (selectAll: boolean) => void;
  onRemoveSelected?: () => void;
  /** Ganti varian satu baris keranjang (produk + varian). */
  onChangeVariant?: (lineKey: string, variant: string) => void;
  onCheckout: (order: UnifiedOrder) => Promise<boolean | undefined>;
  /** Buka alur bayar (PaymentDemo) untuk satu pesanan pecahan. */
  onPay?: (orderId: string) => void;
  currentUser?: UserProfile | null;
  /** Daftar akun — dipakai "Chat Penjual" untuk mencari akun toko via storeId. */
  accounts: UserProfile[];
  /** Item flash sale hari ini — dipakai menghitung harga promo di keranjang. */
  flashSaleItems?: FlashSaleItem[];
  /** Buka modal login — dipakai "Chat Penjual" saat tamu belum login. */
  onOpenLogin: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  foodPanel,
  cartTab = "retail",
  onCartTab,
  foodCount = 0,
  vouchers = [],
  setVouchers,
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onToggleSelect,
  onToggleSelectAll,
  onRemoveSelected,
  onChangeVariant,
  onCheckout,
  onPay,
  currentUser,
  accounts,
  flashSaleItems,
  onOpenLogin,
}) => {
  useDialogFocus(isOpen, onClose, "CartDrawer Zeta");
  // Chat Penjual: buka percakapan dengan penjual toko ini — pola yang sama
  // seperti chat merchant di StorePage dan "Chat Driver" di
  // OrderTrackingVisualizer (tutup sheet dulu, lalu event zeta-open-chat).
  // Tamu diarahkan ke login dulu, seperti jalur chat lainnya.
  const chatSeller = (store: { sellerId: string; sellerName: string }) => {
    if (!currentUser) {
      onOpenLogin();
      return;
    }
    const merchant =
      accounts.find((a) => a.storeId === store.sellerId) ||
      accounts.find(
        (a) => a.storeName === store.sellerName || a.name === store.sellerName,
      );
    if (!merchant) return;
    onClose();
    window.dispatchEvent(
      new CustomEvent("zeta-open-chat", { detail: { userId: merchant.id } }),
    );
  };
  const [savedVoucherId, setSavedVoucherId] = useState("");
  useEffect(() => {
    if (isOpen) {
      setCheckoutSuccessCode("");
      setCheckoutOrders(null);
      setCheckoutFare(null);
      setCheckoutItems(null);
      setIsPayingAll(false);
      setPayAllError("");
      setPayAllInfo("");
      setCheckoutError("");
      setIsCheckingOut(false);
    }
  }, [isOpen, currentUser?.id]);
  // Selection state — dihitung per BARIS keranjang (produk + varian),
  // bukan per produk: satu produk bisa punya dua baris varian berbeda.
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(
    new Set(items.map((i) => cartLineKey(i))),
  );

  // Sync selectedItemIds when items change
  useEffect(() => {
    setSelectedItemIds(() => {
      const next = new Set<string>();
      items.forEach((item) => {
        if (item.selected !== false) {
          next.add(cartLineKey(item));
        }
      });
      return next;
    });
  }, [items]);

  // Vouchers and Coins
  const [promoCodeInput, setPromoCodeInput] = useState<string>("");
  const [appliedVoucher, setAppliedVoucher] = useState<{
    code: string;
    discountAmount: number;
    title: string;
  } | null>(null);
  const [promoError, setPromoError] = useState<string>("");
  const [useZetaCoins, setUseZetaCoins] = useState<boolean>(false);
  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState<boolean>(false);

  // Search filter inside cart
  const [cartSearchQuery, setCartSearchQuery] = useState<string>("");

  // Checkout sub-step inside Cart modal
  const [isCheckingOut, setIsCheckingOut] = useState<boolean>(false);
  // Total server untuk pesanan yang baru dibuat: dibaca dari state server
  // setelah checkout, karena keranjang dikosongkan dan grandTotal dihitung
  // dari keranjang akan menjadi 0 setelah itu.
  const [checkoutFare, setCheckoutFare] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<
    "cod" | "transfer" | "qris" | "zetapay"
  >("cod");
  const [shippingType, setShippingType] = useState<"reguler" | "instant">(
    "reguler",
  );
  const [customerName, setCustomerName] = useState<string>(
    currentUser?.name || "Fakhri Rasyid",
  );
  const [customerPhone, setCustomerPhone] = useState<string>(
    currentUser?.phone || "0812-4411-9022",
  );
  const [shippingAddress, setShippingAddress] = useState<string>(
    currentUser?.address ||
      "Jl. Kebon Sirih No. 45, Menteng, Jakarta Pusat 10340",
  );
  const [isProcessingOrder, setIsProcessingOrder] = useState<boolean>(false);
  // Pesan error checkout yang terlihat (dulu gagal checkout diam saja).
  const [checkoutError, setCheckoutError] = useState<string>("");
  const [checkoutSuccessCode, setCheckoutSuccessCode] = useState<string>("");
  // Pesanan hasil checkout dari snapshot server: satu pesanan untuk satu
  // toko, atau satu pesanan per toko bila keranjang berisi beberapa toko.
  const [checkoutOrders, setCheckoutOrders] = useState<UnifiedOrder[] | null>(
    null,
  );
  // Item yang dibeli pada checkout terakhir (keranjang sudah dikosongkan):
  // dipakai layar sukses untuk mencatat bundel (bundleId + nama paket).
  const [checkoutItems, setCheckoutItems] = useState<CartItem[] | null>(null);
  // "Bayar semua" di layar sukses grup: membayar tiap pesanan yang belum
  // dibayar secara berurutan lewat payOrdersSequentially.
  const [isPayingAll, setIsPayingAll] = useState(false);
  const [payAllError, setPayAllError] = useState("");
  const [payAllInfo, setPayAllInfo] = useState("");

  // Saat layar sukses terbuka, ikuti pembaruan snapshot server: bila
  // server memecah pesanan multi-toko, saudaranya bisa tiba lewat
  // polling 4 detik setelah patch pertama.
  useEffect(() => {
    if (!checkoutSuccessCode) return;
    const sync = () => {
      const orders = serverState().data["zeta-orders-v2"] as
        | UnifiedOrder[]
        | undefined;
      const group = findCheckoutGroup(orders, checkoutSuccessCode);
      if (group.length > 0) {
        setCheckoutOrders((prev) =>
          JSON.stringify(prev) === JSON.stringify(group) ? prev : group,
        );
      }
    };
    sync();
    window.addEventListener("zeta-server-data", sync);
    return () => window.removeEventListener("zeta-server-data", sync);
  }, [checkoutSuccessCode]);

  // Variant selector popover state
  const [activeVariantPickerId, setActiveVariantPickerId] = useState<
    string | null
  >(null);

  const modalRef = useRef<HTMLDivElement>(null);

  // Handle ESC key to close modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        if (isVoucherModalOpen) {
          setIsVoucherModalOpen(false);
        } else if (isCheckingOut) {
          setIsCheckingOut(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isVoucherModalOpen, isCheckingOut, onClose]);

  // Sync user info
  useEffect(() => {
    if (currentUser) {
      setCustomerName(currentUser.name);
      setCustomerPhone(currentUser.phone);
      if (currentUser.address) {
        setShippingAddress(currentUser.address);
      }
    }
  }, [currentUser]);

  // Group items by Seller
  const storesGrouped = useMemo(() => {
    const map = new Map<
      string,
      { sellerName: string; isOfficialStore?: boolean; items: CartItem[] }
    >();
    items.forEach((item) => {
      const sellerId = item.product.sellerId || item.product.sellerName;
      if (!map.has(sellerId)) {
        map.set(sellerId, {
          sellerName: item.product.sellerName,
          isOfficialStore: item.product.isOfficialStore,
          items: [],
        });
      }
      map.get(sellerId)!.items.push(item);
    });
    return Array.from(map.entries()).map(([sellerId, data]) => ({
      sellerId,
      ...data,
    }));
  }, [items]);

  // Filter items by search query if any
  const filteredStores = useMemo(() => {
    if (!cartSearchQuery.trim()) return storesGrouped;
    const q = cartSearchQuery.toLowerCase();
    return storesGrouped
      .map((store) => ({
        ...store,
        items: store.items.filter(
          (item) =>
            item.product.name.toLowerCase().includes(q) ||
            item.product.sellerName.toLowerCase().includes(q),
        ),
      }))
      .filter((store) => store.items.length > 0);
  }, [storesGrouped, cartSearchQuery]);

  // Selections
  const totalItemsCount = items.length;
  const selectedItems = useMemo(
    () => items.filter((item) => selectedItemIds.has(cartLineKey(item))),
    [items, selectedItemIds],
  );
  const selectedCount = selectedItems.length;
  const isAllSelected =
    totalItemsCount > 0 && selectedCount === totalItemsCount;

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedItemIds(new Set());
      if (onToggleSelectAll) onToggleSelectAll(false);
    } else {
      const allIds = new Set(items.map((i) => cartLineKey(i)));
      setSelectedItemIds(allIds);
      if (onToggleSelectAll) onToggleSelectAll(true);
    }
  };

  const toggleItemSelect = (lineKey: string) => {
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(lineKey)) {
        next.delete(lineKey);
      } else {
        next.add(lineKey);
      }
      return next;
    });
    if (onToggleSelect) {
      onToggleSelect(lineKey, !selectedItemIds.has(lineKey));
    }
  };

  const toggleStoreSelect = (storeItems: CartItem[]) => {
    const storeItemIds = storeItems.map((i) => cartLineKey(i));
    const allStoreSelected = storeItemIds.every((id) =>
      selectedItemIds.has(id),
    );

    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (allStoreSelected) {
        storeItemIds.forEach((id) => next.delete(id));
      } else {
        storeItemIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const isStoreSelected = (storeItems: CartItem[]) => {
    const storeItemIds = storeItems.map((i) => cartLineKey(i));
    return (
      storeItemIds.length > 0 &&
      storeItemIds.every((id) => selectedItemIds.has(id))
    );
  };

  // Calculations
  // v2.6.24 flash sale: harga satuan item flash = promoPrice dari snapshot
  // flash sale (bukan harga katalog). Server memvalidasi ulang promo ini
  // saat checkout — flashSaleId harus ada di payload (lihat bawah).
  const flashPromoPrice = (item: CartItem): number | undefined => {
    if (!item.flashSaleId) return undefined;
    const flash = flashSaleItems?.find((f) => f.id === item.flashSaleId);
    if (!flash || !(flash.promoPrice > 0) || !(flash.promoPrice < item.product.price)) return undefined;
    return flash.promoPrice;
  };
  // Harga satuan satu baris: promo flash sale bila ada, kalau tidak harga
  // varian paket (Reguler = harga katalog, Hemat = 2×harga − 10% per paket,
  // Gift Box = harga + Rp15.000 per paket). Dipakai subtotal, ongkir per
  // toko, dan harga yang dikirim saat checkout.
  const lineUnitPrice = (item: CartItem) =>
    flashPromoPrice(item) ?? variantUnitPrice(item.product.price, item.variant);
  // Harga "asli" sebelum diskon — untuk harga coret (Hemat: 2×harga katalog;
  // flash: harga katalog; Gift Box: sama dengan harga satuan, tanpa coret).
  const lineOriginalUnitPrice = (item: CartItem): number => {
    if (flashPromoPrice(item) !== undefined) return item.product.price;
    return variantOriginalUnitPrice(
      item.product.price,
      item.variant,
      item.product.originalPrice,
    );
  };
  const rawSubtotal = useMemo(() => {
    return selectedItems.reduce(
      (sum, item) => sum + lineUnitPrice(item) * item.quantity,
      0,
    );
  }, [selectedItems, flashSaleItems]);

  const rawOriginalTotal = useMemo(() => {
    return selectedItems.reduce(
      (sum, item) => sum + lineOriginalUnitPrice(item) * item.quantity,
      0,
    );
  }, [selectedItems, flashSaleItems]);

  const productSavings = Math.max(0, rawOriginalTotal - rawSubtotal);

  // Voucher discount
  const voucherDiscount = appliedVoucher ? appliedVoucher.discountAmount : 0;

  // Zeta Coins discount (up to 2,500 if user toggles)
  const maxZetaCoinsDiscount = Math.min(
    2500,
    currentUser?.zetaPoints || 2500,
    rawSubtotal,
  );
  const coinsDiscount = useZetaCoins ? maxZetaCoinsDiscount : 0;

  // Ongkir per toko (v2.6): tiap toko kena ongkir sendiri — reguler
  // Rp12.000 / instant Rp20.000 — gratis bila subtotal toko >= Rp30.000.
  // Total keranjang = jumlah total per toko: ongkir tidak terhitung ganda.
  const storeGroups = useMemo(
    () => groupSelectedCartByStore(selectedItems, shippingType, lineUnitPrice),
    [selectedItems, shippingType, flashSaleItems],
  );
  const finalShippingFee = storeGroups.reduce(
    (sum, g) => sum + g.shippingFee,
    0,
  );
  const freeStoreCount = storeGroups.filter((g) => g.freeShipping).length;
  // Semua toko terpilih gratis ongkir (dipakai label tombol Reguler).
  const isFreeShippingQualified =
    storeGroups.length > 0 && freeStoreCount === storeGroups.length;
  // Semua toko akan gratis bila memakai Reguler (dipakai label tombol Reguler):
  // ongkir reguler jadi Rp0 bila subtotal toko >= Rp30.000, apa pun tipe saat ini.
  const isRegulerFreeQualified =
    storeGroups.length > 0 &&
    storeGroups.every((g) => g.subtotal >= FREE_SHIPPING_MIN);
  // Semua toko sudah dapat diskon ongkir tapi ongkir belum Rp0 (kasus instant).
  const allStoresDiscounted =
    storeGroups.length > 0 &&
    storeGroups.every((g) => g.subtotal >= FREE_SHIPPING_MIN) &&
    !isFreeShippingQualified;
  // Hemat ongkir sebenarnya vs tarif dasar (server: diskon Rp12.000 per toko
  // bila subtotal toko >= Rp30.000 — reguler jadi gratis, instant jadi Rp8.000).
  const shippingDiscount = storeGroups.reduce(
    (sum, g) => sum + (SHIPPING_FEES[shippingType] - g.shippingFee),
    0,
  );

  const baseGrandTotal = Math.max(
    0,
    rawSubtotal - voucherDiscount - coinsDiscount + finalShippingFee,
  );
  // Total sebelum diskon kode platform — dipakai menilai kelayakan voucher
  // toko yang diketik: voucher toko melepas kode platform, jadi minimum
  // dinilai dari tarif tanpa promo (sama seperti yang dicek server saat
  // pesanan dibuat tanpa promoCode).
  const totalBeforePromo = Math.max(
    0,
    rawSubtotal - coinsDiscount + finalShippingFee,
  );
  const storeIds = [...new Set(selectedItems.map((i) => i.product.sellerId))];
  const eligibleVouchers = vouchers.filter(
    (v) =>
      savedVoucherDiscount(v, currentUser?.id || "", storeIds, baseGrandTotal) >
      0,
  );
  const savedVoucher = eligibleVouchers.find((v) => v.id === savedVoucherId);
  const savedVoucherDiscountAmount = savedVoucher
    ? savedVoucherDiscount(
        savedVoucher,
        currentUser?.id || "",
        storeIds,
        baseGrandTotal,
      )
    : 0;
  const grandTotal = baseGrandTotal - savedVoucherDiscountAmount;
  const totalSavings =
    productSavings + voucherDiscount + coinsDiscount + shippingDiscount;

  // Slot diskon saat ini (kode platform ATAU voucher toko — tidak pernah
  // keduanya; lihat DiscountSlot di pricing.ts).
  const currentDiscountSlot = (): DiscountSlot => ({
    platformCode: appliedVoucher?.code ?? null,
    storeVoucherId: savedVoucherId || null,
  });

  // Handle promo code application — kode voucher toko dicek DULU (19 Nov
  // 2026): kode toko yang valid otomatis tersimpan + terpilih, dan melepas
  // kode platform. Satu pesanan = satu diskon.
  const handleApplyPromoCode = async (codeToApply?: string) => {
    const code = (codeToApply || promoCodeInput).trim().toUpperCase();
    if (!code) {
      setPromoError("Masukkan kode voucher terlebih dahulu");
      return;
    }

    // 1. Kode voucher toko: cocok → simpan otomatis + pilih, lepas kode platform.
    const storeMatch = findStoreVoucherByCode(
      vouchers,
      code,
      currentUser?.id || "",
      storeIds,
      totalBeforePromo,
    );
    if (storeMatch) {
      if (!currentUser) {
        // Tamu belum bisa memakai voucher toko: penyimpanan butuh id akun.
        setPromoError("Masuk dulu untuk menyimpan dan memakai voucher toko.");
        return;
      }
      if (savedVoucherId === storeMatch.id && !appliedVoucher) {
        // Voucher ini sudah terpilih — tidak dobel; tutup modal, keadaan
        // terpasang (dropdown + total) sudah menunjukkannya.
        setPromoError("");
        setIsVoucherModalOpen(false);
        return;
      }
      if (!setVouchers) {
        setPromoError("Voucher tidak bisa disimpan saat ini.");
        return;
      }
      if (!storeMatch.savedBy.includes(currentUser.id)) {
        // Auto-save: mekanisme sama persis seperti tombol "Simpan voucher"
        // di VouchersPanel (setVouchers + flush segera — voucher harus
        // sudah tersimpan di server sebelum checkout, karena server
        // menolak voucher yang belum ada di savedBy saat bayar).
        setVouchers((old) =>
          old.map((x) =>
            x.id === storeMatch.id
              ? { ...x, savedBy: [...x.savedBy, currentUser.id] }
              : x,
          ),
        );
        if (!(await flush())) {
          setPromoError("Voucher gagal disimpan, coba lagi.");
          return;
        }
      }
      const next = slotAfterStoreVoucher(
        currentDiscountSlot(),
        storeMatch.id,
      );
      setAppliedVoucher(null);
      setSavedVoucherId(next.storeVoucherId ?? "");
      setPromoError("");
      setIsVoucherModalOpen(false);
      return;
    }

    if (code === "GRATISONGKIR") {
      // Server memberi diskon sebesar ongkir yang dikenakan (0 bila ongkir
      // sudah gratis), jadi UI memakai angka yang sama agar total cocok
      // dengan tarif server — bukan potongan tetap Rp12.000.
      if (finalShippingFee <= 0) {
        setPromoError(
          "Ongkir sudah gratis — kode GRATISONGKIR tidak memberi potongan tambahan.",
        );
        return;
      }
      const next = slotAfterPlatformCode(currentDiscountSlot(), "GRATISONGKIR");
      setAppliedVoucher({
        code: "GRATISONGKIR",
        discountAmount: finalShippingFee,
        title: "Gratis Ongkir",
      });
      setSavedVoucherId(next.storeVoucherId ?? "");
      setPromoError("");
      setIsVoucherModalOpen(false);
      return;
    }

    const res = applyPromoCode(code, rawSubtotal);
    if (res.valid) {
      const next = slotAfterPlatformCode(currentDiscountSlot(), code);
      setAppliedVoucher({
        code,
        discountAmount: res.discountAmount,
        title: res.message || `Diskon Voucher ${code}`,
      });
      setSavedVoucherId(next.storeVoucherId ?? "");
      setPromoError("");
      setIsVoucherModalOpen(false);
    } else {
      setPromoError(res.message || "Kode voucher tidak valid");
    }
  };

  const handleRemoveVoucher = () => {
    // Tombol "Hapus": bersihkan kedua slot sekaligus (platform + toko).
    setAppliedVoucher(null);
    setSavedVoucherId("");
    setPromoCodeInput("");
    setPromoError("");
  };

  const handleProceedToCheckout = () => {
    if (selectedCount === 0) return;
    setCheckoutError("");
    setIsCheckingOut(true);
  };

  const handleFinalizeOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCount === 0) return;

    setIsProcessingOrder(true);
    setCheckoutError("");
    setTimeout(async () => {
      const code = generateBookingCode("MKT");
      // Tangkap item yang dibeli sebelum keranjang dikosongkan — layar
      // sukses memakainya untuk mencatat bundel (bundleId + nama paket).
      const purchasedItems = selectedItems;
      setCheckoutItems(purchasedItems);
      const newOrder: UnifiedOrder = {
        id: `ord-${Date.now()}`,
        code,
        type: "market",
        title: `${selectedCount} Produk Belanja`,
        pickupLocation:
          selectedItems[0]?.product.sellerName || "Gudang ZETA Official",
        destinationLocation: shippingAddress,
        distanceKm: shippingType === "instant" ? 4.2 : 7.5,
        fare: baseGrandTotal,
        checkout: {shippingType,promoCode:appliedVoucher?.code,useCoins:useZetaCoins},
        voucherId: savedVoucher?.id,
        storeIds,
        status: "pending",
        createdAt: "Baru saja",
        customerName,
        customerPhone,
        marketDetails: {
          sellerName:
            selectedItems[0]?.product.sellerName || "Zeta Official Store",
          // Bentuk item: nama + qty + harga satuan + productId + varian
          // (KONTRAK: server menghitung ulang harga dari harga katalog +
          // label varian — harga kiriman tidak pernah dipercaya — dan
          // mencocokkan produk lewat productId). Baris bundel membawa
          // tambahan field bundleId (server memvalidasi bundel dari
          // bundleId ini) dan TANPA flashSaleId maupun varian.
          items: selectedItems.map((i) => {
            const bId = bundleIdOfCartItem(i);
            return {
              name: i.product.name,
              quantity: i.quantity,
              price: lineUnitPrice(i),
              productId: i.product.id,
              ...(bId ? { bundleId: bId } : { variant: normalizeVariant(i.variant) }),
              ...(!bId && i.flashSaleId ? { flashSaleId: i.flashSaleId } : {}),
            };
          }) as {
            name: string;
            quantity: number;
            price: number;
            productId?: string;
            flashSaleId?: string;
            variant?: string;
          }[],
          paymentMethod,
        },
      };

      // Checkout gagal jangan diam saja: beri tahu pengguna apa yang
      // terjadi (stok berubah / koneksi gagal) — keranjang tetap utuh.
      let created = false;
      try {
        created = (await onCheckout(newOrder)) === true;
      } catch {
        created = false;
      }
      if (!created) {
        setIsProcessingOrder(false);
        setCheckoutError(
          "Pesanan gagal dibuat — kemungkinan stok berubah atau koneksi terputus. Keranjangmu tetap tersimpan; periksa kembali lalu coba lagi.",
        );
        return;
      }
      setIsProcessingOrder(false);
      // Tutup panel konfirmasi checkout agar layar suksesnya terlihat
      // (keranjang sudah dikosongkan, jadi panel itu hanya menampilkan Rp 0).
      setIsCheckingOut(false);
      // v2.6: server memecah keranjang multi-toko menjadi satu pesanan per
      // toko; ambil semua saudaranya dari snapshot (bila belum tiba,
      // effect zeta-server-data di atas memperbaruinya saat polling masuk).
      const group = findCheckoutGroup(
        serverState().data["zeta-orders-v2"] as UnifiedOrder[] | undefined,
        code,
      );
      setCheckoutOrders(group.length > 0 ? group : null);
      setCheckoutFare(group[0]?.fare ?? baseGrandTotal);
      setCheckoutSuccessCode(code);
    }, 900);
  };

  // Bundel untuk tampilan baris keranjang + layar sukses: dibaca dari
  // snapshot server (koleksi zeta-bundles-v1 + katalog produk).
  const bundleList = readBundles(serverState().data["zeta-bundles-v1"]);
  const catalogList =
    (serverState().data["zeta-products-v2"] as MarketProduct[] | undefined) ??
    [];

  // Pesanan grup yang belum dibayar (untuk "Bayar semua").
  const unpaidCheckoutOrders = (checkoutOrders ?? []).filter(
    (o) => o.paymentState === "pending" && o.status !== "cancelled",
  );

  // Saudara yang menerima savedVoucher saat "Bayar semua": voucher toko
  // hanya ke saudara tokonya; voucher platform ke satu saudara yang
  // memenuhi syarat dengan tarif terbesar (diskon terbesar, sekali
  // pakai). savedVoucherDiscount mencerminkan aturan server (storeIds ==
  // [toko voucher], minimum per pesanan, belum dipakai/kedaluwarsa).
  const voucherTargetOrderId = useMemo(() => {
    if (!savedVoucher || !currentUser) return undefined;
    const candidates = unpaidCheckoutOrders.filter(
      (o) =>
        savedVoucherDiscount(
          savedVoucher,
          currentUser.id,
          o.storeIds ?? [],
          o.fare,
        ) > 0,
    );
    if (candidates.length === 0) return undefined;
    return candidates.reduce((best, o) =>
      (o.fare || 0) > (best.fare || 0) ? o : best,
    ).id;
  }, [savedVoucher, unpaidCheckoutOrders, currentUser]);

  /** Tarif yang benar-benar ditagih untuk satu pesanan: fare server
   * dikurangi diskon vouchernya (bila pesanan ini yang kebagian);
   * pesanan yang sudah dibayar memakai fare-nya apa adanya (server
   * sudah memotong diskon di situ). */
  const checkoutOrderPayable = (order: UnifiedOrder): number => {
    if (order.paymentState !== "pending") return order.fare || 0;
    if (
      order.id !== voucherTargetOrderId ||
      !savedVoucher ||
      !currentUser
    )
      return order.fare || 0;
    return (
      (order.fare || 0) -
      savedVoucherDiscount(
        savedVoucher,
        currentUser.id,
        order.storeIds ?? [],
        order.fare,
      )
    );
  };
  const unpaidCheckoutTotal = unpaidCheckoutOrders.reduce(
    (sum, o) => sum + checkoutOrderPayable(o),
    0,
  );

  // "Bayar semua": bayar tiap pesanan grup yang belum dibayar secara
  // berurutan dengan metode bayar yang dipilih saat checkout, voucher
  // tersimpan diteruskan hanya ke saudara yang cocok (lihat
  // voucherTargetOrderId) supaya yang ditagih sama dengan total setelah
  // diskon yang ditampilkan. Kegagalan satu pesanan tidak menghentikan
  // pesanan lain; yang gagal dilaporkan.
  const handlePayAll = async () => {
    if (!checkoutOrders || !currentUser || isPayingAll) return;
    if (unpaidCheckoutOrders.length === 0) return;
    setIsPayingAll(true);
    setPayAllError("");
    setPayAllInfo("");
    const res = await payOrdersSequentially(
      unpaidCheckoutOrders.map((o) => o.id),
      paymentMethod,
      currentUser,
      {
        voucherIdFor: (id) =>
          id === voucherTargetOrderId ? savedVoucher?.id : undefined,
        continueOnError: true,
      },
    );
    setIsPayingAll(false);
    // Voucher dipilih tapi tidak bisa dipakai untuk satu pun saudara
    // (mis. tiap pesanan di bawah minimum) — pesanan dibayar penuh,
    // beri tahu supaya tidak terasa "diskon hilang".
    if (savedVoucher && !voucherTargetOrderId)
      setPayAllInfo(
        `Voucher ${savedVoucher.code} tidak dapat dipakai di sini — tiap pesanan di bawah minimum ${formatRupiah(savedVoucher.minimum)} atau voucher sudah tidak berlaku; pesanan dibayar tanpa voucher.`,
      );
    if (res.failed.length > 0) {
      const failedCodes = res.failed.map(
        (f) =>
          checkoutOrders.find((o) => o.id === f.orderId)?.code ?? "pesanan",
      );
      setPayAllError(
        `Pembayaran gagal untuk: ${failedCodes.join(", ")}${res.failed[0]?.error ? ` (${res.failed[0].error})` : ""}. ` +
          (res.paid.length > 0
            ? `${res.paid.length} pesanan sudah dibayar; yang gagal bisa dibayar satu per satu.`
            : "Pesanan lainnya belum dibayar — coba bayar satu per satu."),
      );
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-heading"
      className="fixed inset-0 z-50 overflow-hidden bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-0 md:p-4"
    >
      {/* Wide Container with 1440px Max Width */}
      <div
        ref={modalRef}
        className="w-full max-w-[1440px] bg-[var(--page)] text-slate-900 h-full md:h-[94vh] rounded-none md:rounded-xs shadow-2xl flex flex-col overflow-hidden border border-slate-200"
        style={{ fontFamily: "Roboto, Helvetica, Arial, sans-serif" }}
      >
        {/* Top Header: Zeta Branding */}
        <header className="bg-white border-b border-[var(--line)] px-4 sm:px-6 py-3.5 flex items-center justify-between sticky top-0 z-30 shadow-xs">
          <div className="flex items-center gap-3 sm:gap-4">
            {/* Lockup wordmark v2.6.4: [logo Z] + "eta" hijau tebal = "Zeta" */}
            <span className="z-wordmark z-wordmark--sm">
              <img src="/images/zeta-logo.png" alt="Zeta" className="zeta-brand-logo" /><span className="zeta-brand-name" aria-hidden="true">eta</span>
            </span>
            <div className="h-6 w-px bg-slate-200" />
            <div>
              <h2
                id="cart-heading"
                className="text-base sm:text-lg font-bold text-slate-900 leading-tight"
              >
                {cartTab === "food"
                  ? "Keranjang Pesanan Makanan"
                  : "Keranjang Belanja Online"}
              </h2>
              <span className="text-xs text-slate-500 font-normal hidden sm:inline">
                Produk terverifikasi dan transaksi aman
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            {/* Search inside Cart */}
            <div className="relative hidden md:block w-64">
              <input
                type="text"
                placeholder="Cari produk di keranjang..."
                value={cartSearchQuery}
                onChange={(e) => setCartSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-[var(--brand)]"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            </div>

            <button
              onClick={onClose}
              aria-label="Tutup Keranjang Belanja"
              className="min-h-[44px] min-w-[44px] p-1.5 sm:p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
            >
              <X className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
          </div>
        </header>

        <div
          className="ops z-cart-tabs"
          role="tablist"
          aria-label="Jenis keranjang"
        >
          <button
            role="tab"
            aria-selected={cartTab === "retail"}
            onClick={() => onCartTab?.("retail")}
          >
            Belanja Online (
            {items.reduce((n, i) => n + i.quantity, 0)})
          </button>
          <button
            role="tab"
            aria-selected={cartTab === "food"}
            onClick={() => onCartTab?.("food")}
          >
            Pesanan Makanan ({foodCount})
          </button>
        </div>
        <OrderSteps current={checkoutSuccessCode ? 2 : 0} />
        {cartTab === "food" ? (
          foodPanel
        ) : (
          <>
            {/* Free Shipping Progress Notification Banner */}
            <div className="bg-[var(--accent-soft)] border-b border-[var(--line-strong)] px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs text-slate-700">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <Truck className="w-4 h-4 text-[var(--brand)] shrink-0" />
                <div className="leading-snug">
                  {/* v2.6: gratis ongkir dihitung per toko (subtotal toko
                      >= Rp 30.000), bukan dari total keranjang. */}
                  {storeGroups.length === 0 ? (
                    <span>
                      Belanja{" "}
                      <strong className="text-[var(--brand)] font-bold">
                        {formatRupiah(Math.max(0, 30000 - rawSubtotal))}
                      </strong>{" "}
                      lagi untuk klaim voucher{" "}
                      <strong className="text-[var(--brand)] font-bold">
                        Gratis Ongkir
                      </strong>
                      !
                    </span>
                  ) : isFreeShippingQualified ? (
                    <span className="font-medium text-[var(--brand)]">
                      Selamat!{" "}
                      {storeGroups.length > 1
                        ? "Semua toko di keranjang ini"
                        : "Toko ini"}{" "}
                      mendapatkan{" "}
                      <strong className="font-bold">Gratis Ongkir</strong>{" "}
                      (subtotal tiap toko Rp 30.000 ke atas)!
                    </span>
                  ) : allStoresDiscounted ? (
                    <span>
                      Semua toko sudah dapat{" "}
                      <strong className="text-[var(--brand)] font-bold">
                        diskon ongkir Rp12.000
                      </strong>{" "}
                      — pilih Reguler untuk gratis ongkir.
                    </span>
                  ) : freeStoreCount > 0 ? (
                    <span>
                      <strong className="text-[var(--brand)] font-bold">
                        {freeStoreCount} dari {storeGroups.length} toko
                      </strong>{" "}
                      sudah gratis ongkir — toko lainnya dapat diskon ongkir Rp12.000 bila
                      subtotalnya mencapai Rp 30.000.
                    </span>
                  ) : (
                    <span>
                      Diskon ongkir Rp12.000 per toko bila subtotal toko mencapai{" "}
                      <strong className="text-[var(--brand)] font-bold">
                        Rp 30.000
                      </strong>{" "}
                      (ongkir reguler jadi gratis) — toko terdekat kurang{" "}
                      <strong className="text-[var(--brand)] font-bold">
                        {formatRupiah(
                          Math.min(
                            ...storeGroups
                              .filter((g) => g.subtotal < 30000)
                              .map((g) => 30000 - g.subtotal),
                          ),
                        )}
                      </strong>{" "}
                      lagi.
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => handleApplyPromoCode("GRATISONGKIR")}
                className="text-xs font-bold text-[var(--brand)] hover:text-[var(--brand-hover)] underline shrink-0 cursor-pointer"
              >
                {appliedVoucher?.code === "GRATISONGKIR"
                  ? "Voucher Terpasang"
                  : "Klaim Voucher"}
              </button>
            </div>

            {/* Main Content Area */}
            {checkoutSuccessCode ? (
              checkoutOrders && checkoutOrders.length > 1 ? (
                /* v2.6 — layar sukses pesanan multi-toko: satu baris per
                   pesanan pecahan, masing-masing dengan total, status,
                   hitung mundur 30 menit, dan tombol bayarnya sendiri. */
                <div className="flex-1 bg-white flex items-start justify-center p-6 overflow-y-auto">
                  <div className="max-w-md w-full space-y-4">
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-6 shadow-xs text-center">
                      <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                        <CheckCircle2 className="w-9 h-9" />
                      </div>
                      <h3 className="text-xl font-bold text-slate-900 mb-1">
                        Pesanan dibuat — {checkoutOrders.length} pesanan, satu
                        per toko
                      </h3>
                      <p className="text-xs text-slate-500 mb-3">
                        Pesanan dipisah per toko, masing-masing dengan ongkir
                        dan status sendiri. Bayar tiap pesanan sebelum batas
                        30 menitnya habis.
                      </p>
                      <p className="text-sm font-bold text-slate-900">
                        Total grup:{" "}
                        <span className="text-[var(--brand)] tabular-nums">
                          {formatRupiah(
                            checkoutOrders.reduce(
                              (sum, o) => sum + checkoutOrderPayable(o),
                              0,
                            ),
                          )}
                        </span>
                      </p>
                    </div>

                    {/* v2.6.24 — "Bayar semua": bayar tiap pesanan grup yang
                        belum dibayar secara berurutan (bukan hanya membuka
                        modal bayar untuk pesanan pertama). */}
                    {unpaidCheckoutOrders.length > 0 ? (
                      <button
                        type="button"
                        onClick={handlePayAll}
                        disabled={isPayingAll}
                        className="w-full py-2.5 bg-[var(--brand)] hover:bg-[var(--brand-hover)] disabled:opacity-50 text-white font-bold text-xs rounded-xs shadow-xs transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
                      >
                        {isPayingAll
                          ? "Membayar pesanan…"
                          : `Bayar semua · ${formatRupiah(unpaidCheckoutTotal)}${unpaidCheckoutOrders.length < checkoutOrders.length ? ` (${unpaidCheckoutOrders.length} tersisa)` : ""}`}
                      </button>
                    ) : (
                      <p className="text-center text-xs font-bold text-[var(--brand)]">
                        Semua pesanan sudah dibayar ✓
                      </p>
                    )}
                    {payAllError && (
                      <p
                        role="alert"
                        className="p-3 bg-red-50 border border-red-200 rounded-xs text-xs text-red-700"
                      >
                        {payAllError}
                      </p>
                    )}
                    {payAllInfo && (
                      <p
                        role="status"
                        className="p-3 bg-amber-50 border border-amber-200 rounded-xs text-xs text-amber-800"
                      >
                        {payAllInfo}
                      </p>
                    )}

                    <div className="z26-group-card">
                      <div className="z26-group-head">
                        <span>
                          Metode bayar:{" "}
                          <strong className="uppercase">
                            {paymentMethod}
                          </strong>{" "}
                          · Kurir:{" "}
                          {shippingType === "instant"
                            ? "ZETA Instant (1-2 Jam)"
                            : "Reguler (2-3 Hari)"}
                        </span>
                        <strong>{checkoutOrders.length} pesanan</strong>
                      </div>
                      {checkoutOrders.map((order) => (
                        <div key={order.id} className="z26-order-row">
                          <div className="z26-order-top">
                            <span className="font-bold text-slate-900">
                              Pesanan {order.groupIndex ?? 1} dari{" "}
                              {order.groupCount ?? checkoutOrders.length}
                              {" · "}
                              {order.marketDetails?.sellerName ||
                                order.pickupLocation}
                            </span>
                            <span className="z26-order-total">
                              {formatRupiah(checkoutOrderPayable(order))}
                            </span>
                          </div>
                          {(order.fare || 0) >
                            checkoutOrderPayable(order) && (
                            <div className="text-xs text-emerald-700 mt-1">
                              Diskon voucher −
                              {formatRupiah(
                                (order.fare || 0) -
                                  checkoutOrderPayable(order),
                              )}
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-2 mt-1">
                            <span className="z26-order-code">
                              {order.code}
                            </span>
                            <span className="text-slate-500">
                              {order.paymentState === "paid"
                                ? "Sudah dibayar"
                                : order.paymentState === "cod"
                                  ? "COD — bayar saat terima"
                                  : "Menunggu bayar"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-2">
                            {order.paymentState === "pending" ? (
                              <PaymentCountdown order={order} />
                            ) : (
                              <span className="text-xs text-slate-500">
                                Batas bayar tidak berlaku
                              </span>
                            )}
                            {order.paymentState === "pending" &&
                              order.status !== "cancelled" &&
                              onPay && (
                                <button
                                  type="button"
                                  onClick={() => onPay(order.id)}
                                  aria-label={`Bayar pesanan ${order.code}`}
                                  className="z26-pay-btn"
                                >
                                  Bayar {formatRupiah(order.fare)}
                                </button>
                              )}
                          </div>
                          {/* Bundel tercatat di pesanan ini (dari item yang
                              dibeli — bundleId + nama paket). */}
                          {(() => {
                            const bItems = (checkoutItems ?? []).filter(
                              (ci) =>
                                bundleIdOfCartItem(ci) &&
                                ci.product.sellerId ===
                                  (order.storeIds?.[0] ?? ""),
                            );
                            if (bItems.length === 0) return null;
                            return (
                              <div className="mt-2 text-xs text-slate-600 space-y-0.5">
                                {bItems.map((ci) => (
                                  <p key={ci.product.id}>
                                    <span className="font-bold text-slate-800">
                                      Paket Bundling:
                                    </span>{" "}
                                    {ci.product.name} × {ci.quantity} ·
                                    bundleId:{" "}
                                    <span className="font-mono">
                                      {bundleIdOfCartItem(ci)}
                                    </span>
                                  </p>
                                ))}
                              </div>
                            );
                          })()}
                        </div>
                      ))}
                    </div>

                    <ol className="p-3.5 bg-white rounded-md border border-slate-200 text-left text-xs text-slate-600 space-y-1.5 list-decimal list-inside">
                      <li>
                        Selesaikan pembayaran tiap pesanan (batas 30 menit per
                        pesanan).
                      </li>
                      <li>
                        Penjual mengonfirmasi pesanan dan mengemas paket.
                      </li>
                      <li>Kurir mengambil dan mengantar paket.</li>
                      <li>Konfirmasi terima setelah paket sampai.</li>
                    </ol>

                    <button
                      onClick={() => {
                        setCheckoutSuccessCode("");
                        setCheckoutOrders(null);
                        setIsCheckingOut(false);
                        onClose();
                      }}
                      className="w-full py-2.5 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white font-bold text-xs rounded-xs shadow-xs transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
                    >
                      Selesai & Lanjut Belanja
                    </button>
                  </div>
                </div>
              ) : (
              /* Order Success View */
              <div className="flex-1 bg-white flex items-center justify-center p-6 text-center overflow-y-auto">
                <div className="max-w-md w-full bg-slate-50 border border-slate-200 rounded-lg p-6 shadow-xs">
                  <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 mb-1">
                    Pesanan dibuat — selesaikan pembayaran agar diproses
                  </h3>
                  <p className="text-xs text-slate-500 mb-4">
                    Selesaikan pembayaran dalam 30 menit. Setelah dibayar,
                    penjual mengonfirmasi dan mengemas paket Anda.
                  </p>

                  <div className="p-3.5 bg-white rounded-md border border-slate-200 text-left text-xs space-y-2 mb-5">
                    <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                      <span className="text-slate-500">Nomor Pesanan:</span>
                      <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md tabular-nums">
                        {checkoutSuccessCode}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Metode Bayar:</span>
                      <span className="font-bold uppercase text-slate-800">
                        {paymentMethod}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Layanan Kurir:</span>
                      <span className="font-semibold text-slate-800">
                        {shippingType === "instant"
                          ? "ZETA Instant (1-2 Jam)"
                          : "Reguler (2-3 Hari)"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Alamat Tujuan:</span>
                      <span className="text-slate-800 truncate max-w-[200px]">
                        {shippingAddress}
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-slate-100 text-sm font-bold text-slate-900">
                      <span>Total yang dibayar:</span>
                      <span className="text-[var(--brand)] tabular-nums font-bold">
                        {formatRupiah(checkoutFare ?? grandTotal)}
                      </span>
                    </div>
                  </div>

                  {/* v2.6.24 — isi pesanan; pembelian bundel tercatat
                      (bundleId + nama paket + isi paket). */}
                  {checkoutItems && checkoutItems.length > 0 && (
                    <div className="p-3.5 bg-white rounded-md border border-slate-200 text-left text-xs space-y-2 mb-5">
                      <span className="font-bold text-slate-900">
                        Isi pesanan:
                      </span>
                      {checkoutItems.map((ci) => {
                        const bId = bundleIdOfCartItem(ci);
                        const bundle = bId
                          ? bundleList.find((b) => b.id === bId)
                          : undefined;
                        return (
                          <div
                            key={cartLineKey(ci)}
                            className="flex justify-between gap-2"
                          >
                            <span>
                              {bId && (
                                <span className="font-bold text-[var(--brand)]">
                                  Paket Bundling ·{" "}
                                </span>
                              )}
                              {ci.product.name}
                              {!bId && (
                                <span className="text-slate-500">
                                  {" "}({normalizeVariant(ci.variant)})
                                </span>
                              )}{" "}
                              × {ci.quantity}
                              {bId && (
                                <span className="block text-slate-500">
                                  bundleId:{" "}
                                  <span className="font-mono">{bId}</span>
                                  {bundle
                                    ? ` · ${bundleContents(bundle, catalogList)
                                        .map(
                                          (c) =>
                                            `${c.name} × ${c.quantity}`,
                                        )
                                        .join(" · ")}`
                                    : ""}
                                </span>
                              )}
                            </span>
                            <span className="font-bold text-slate-900 tabular-nums shrink-0">
                              {formatRupiah(
                                lineUnitPrice(ci) * ci.quantity,
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <ol className="p-3.5 bg-white rounded-md border border-slate-200 text-left text-xs text-slate-600 space-y-1.5 mb-5 list-decimal list-inside">
                    <li>Selesaikan pembayaran (batas 30 menit).</li>
                    <li>Penjual mengonfirmasi pesanan dan mengemas paket.</li>
                    <li>Kurir mengambil dan mengantar paket.</li>
                    <li>Konfirmasi terima setelah paket sampai.</li>
                  </ol>

                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setCheckoutSuccessCode("");
                        setIsCheckingOut(false);
                        onClose();
                      }}
                      className="flex-1 py-2.5 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white font-bold text-xs rounded-xs shadow-xs transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
                    >
                      Selesai & Lanjut Belanja
                    </button>
                  </div>
                </div>
              </div>
              )
            ) : items.length === 0 ? (
              /* Empty Cart State */
              <div className="flex-1 bg-white flex flex-col items-center justify-center p-8 text-center">
                <div className="w-24 h-24 rounded-full bg-[var(--accent-soft)] text-[var(--brand)] flex items-center justify-center mb-4">
                  <ShoppingBag className="w-12 h-12" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-1">
                  Keranjang belanja Anda kosong
                </h3>
                <p className="text-xs text-slate-500 max-w-sm mb-6 leading-relaxed">
                  Jelajahi produk-produk pilihan dari Zeta seperti kopi
                  artisanal, fashion nusantara, dan gadget berkualitas.
                </p>
                <button
                  onClick={onClose}
                  className="px-8 py-2.5 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white font-bold text-xs uppercase tracking-wider rounded-xs shadow-sm transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
                >
                  Belanja Sekarang
                </button>
              </div>
            ) : (
              /* Main Cart Content & Table */
              <div className="flex-1 overflow-y-auto p-2 sm:p-4 md:p-6 space-y-4">
                {/* Desktop Table Header */}
                <div className="hidden md:grid grid-cols-12 gap-4 bg-white px-5 py-3 rounded-xs border border-slate-200 text-xs text-slate-600 font-medium items-center shadow-2xs">
                  <div className="col-span-5 flex items-center gap-3">
                    <input
                      type="checkbox"
                      id="select-all-desktop"
                      checked={isAllSelected}
                      onChange={toggleSelectAll}
                      aria-label="Pilih Semua Produk"
                      className="w-4 h-4 rounded-xs border-slate-300 text-[var(--brand)] focus:ring-[var(--brand)] accent-[var(--brand)] cursor-pointer"
                    />
                    <label
                      htmlFor="select-all-desktop"
                      className="cursor-pointer font-bold text-slate-800"
                    >
                      Produk ({totalItemsCount})
                    </label>
                  </div>
                  <div className="col-span-2 text-center">Harga Satuan</div>
                  <div className="col-span-2 text-center">Kuantitas</div>
                  <div className="col-span-2 text-center">Total Harga</div>
                  <div className="col-span-1 text-center">Aksi</div>
                </div>

                {/* Mobile Select All Bar */}
                <div className="md:hidden flex items-center justify-between bg-white px-3.5 py-2.5 rounded-xs border border-slate-200 text-xs">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="select-all-mobile"
                      checked={isAllSelected}
                      onChange={toggleSelectAll}
                      className="w-4 h-4 rounded-xs accent-[var(--brand)] cursor-pointer"
                    />
                    <label
                      htmlFor="select-all-mobile"
                      className="font-bold text-slate-800"
                    >
                      Pilih Semua ({totalItemsCount})
                    </label>
                  </div>
                  {selectedCount > 0 && onRemoveSelected && (
                    <button
                      onClick={onRemoveSelected}
                      className="min-h-[44px] text-slate-500 hover:text-red-600 font-medium text-xs"
                    >
                      Hapus Terpilih ({selectedCount})
                    </button>
                  )}
                </div>

                {/* Store Groupings */}
                {filteredStores.map((store) => {
                  const storeSelected = isStoreSelected(store.items);
                  return (
                    <div
                      key={store.sellerId}
                      className="bg-white rounded-xs border border-slate-200 overflow-hidden shadow-2xs"
                    >
                      {/* Store Header */}
                      <div className="px-4 sm:px-5 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={storeSelected}
                            onChange={() => toggleStoreSelect(store.items)}
                            aria-label={`Pilih semua produk dari toko ${store.sellerName}`}
                            className="w-4 h-4 rounded-xs accent-[var(--brand)] cursor-pointer"
                          />
                          <div className="flex items-center gap-2">
                            {/* R2: badge "Star+" tanpa penjelasan dihapus —
                                hanya toko resmi yang mendapat badge, karena
                                status itu ada datanya (isOfficialStore). */}
                            {store.isOfficialStore && (
                              <span className="bg-[var(--brand)] text-white text-xs font-black px-1.5 py-0.5 rounded-2xs uppercase tracking-wider">
                                Official Store
                              </span>
                            )}
                            <h3 className="font-bold text-xs sm:text-sm text-slate-900 flex items-center gap-1">
                              <Store className="w-3.5 h-3.5 text-slate-500" />
                              <span>{store.sellerName}</span>
                            </h3>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            aria-label="Chat penjual toko ini"
                            onClick={() => chatSeller(store)}
                            className="flex min-h-[44px] items-center gap-1 text-xs text-[var(--brand)] hover:text-[var(--brand-hover)] font-medium px-2 py-1 rounded-xs hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>Chat Penjual</span>
                          </button>
                        </div>
                      </div>

                      {/* Store Items List */}
                      <div className="divide-y divide-slate-100">
                        {store.items.map((item) => {
                          const lineKey = cartLineKey(item);
                          const isSelected = selectedItemIds.has(lineKey);
                          const promo = flashPromoPrice(item);
                          const unit = lineUnitPrice(item);
                          const itemTotal = unit * item.quantity;
                          // Baris bundel (v2.6.24): tag paket + daftar isi.
                          const bundleId = bundleIdOfCartItem(item);
                          const bundle = bundleId
                            ? bundleList.find((b) => b.id === bundleId)
                            : undefined;
                          const bundleItems = bundle
                            ? bundleContents(bundle, catalogList)
                            : [];
                          // Harga coret: harga "asli" di atas harga satuan
                          // (Hemat: 2×harga katalog; flash: harga katalog).
                          const origUnit = lineOriginalUnitPrice(item);
                          const strikePrice =
                            origUnit > unit ? origUnit : undefined;
                          const hasDiscount = strikePrice !== undefined;
                          const discountPct = promo
                            ? Math.round((1 - promo / item.product.price) * 100)
                            : normalizeVariant(item.variant) === 'Paket Hemat (2x)'
                              ? 10
                              : item.product.discountPercent;

                          return (
                            <div
                              key={lineKey}
                              className={`p-3.5 sm:p-5 transition-colors ${
                                isSelected ? "bg-white" : "bg-slate-50/30"
                              }`}
                            >
                              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-center">
                                {/* Product Info Column (Col 1-5) */}
                                <div className="md:col-span-5 flex items-start gap-3">
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() =>
                                      toggleItemSelect(lineKey)
                                    }
                                    aria-label={`Pilih ${item.product.name}`}
                                    className="w-4 h-4 rounded-xs accent-[var(--brand)] cursor-pointer mt-2"
                                  />

                                  {/* Product Thumbnail */}
                                  <div className="w-16 h-16 sm:w-20 sm:h-20 bg-slate-100 rounded-xs border border-slate-200 overflow-hidden shrink-0 relative">
                                    {item.product.imageUrl ? (
                                      <img
                                        src={item.product.imageUrl}
                                        alt={item.product.name}
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center text-slate-300 font-bold text-xs">
                                        ZETA
                                      </div>
                                    )}
                                    {hasDiscount && (
                                      <span className="absolute top-0 right-0 bg-[var(--brand)] text-white text-[9px] font-bold px-1 py-0.2">
                                        -{discountPct || 20}%
                                      </span>
                                    )}
                                  </div>

                                  {/* Title and Variant Picker */}
                                  <div className="flex-1 min-w-0">
                                    <h4 className="font-medium text-xs sm:text-sm text-slate-900 leading-snug line-clamp-2 hover:text-[var(--brand)] transition-colors cursor-pointer">
                                      {item.product.name}
                                    </h4>

                                    {bundle && (
                                      <>
                                        <span
                                          className="z-save-tag"
                                          style={{
                                            display: "inline-block",
                                            marginTop: "0.3rem",
                                          }}
                                        >
                                          Paket Bundling
                                        </span>
                                        <ul className="text-xs text-slate-500 mt-1 space-y-0.5">
                                          {bundleItems.map((c) => (
                                            <li key={c.productId}>
                                              • {c.name} × {c.quantity}
                                            </li>
                                          ))}
                                        </ul>
                                      </>
                                    )}

                                    {/* Pemilih varian paket — tidak ada untuk
                                        baris bundel (satu paket) dan item
                                        flash sale (harga promo hanya Reguler).
                                        Ganti varian langsung mengubah harga
                                        satuan baris ini. */}
                                    {!bundle && !item.flashSaleId && (
                                    <div className="mt-1.5 relative inline-block">
                                      <button
                                        type="button"
                                        aria-label={`Pilih variasi produk ${item.product.name}`}
                                        onClick={() =>
                                          setActiveVariantPickerId(
                                            activeVariantPickerId === lineKey
                                              ? null
                                              : lineKey,
                                          )
                                        }
                                        className="flex min-h-[44px] items-center gap-1 px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs rounded-xs border border-slate-200 transition-colors"
                                      >
                                        <span>
                                          Variasi:{" "}
                                          {normalizeVariant(item.variant)}
                                        </span>
                                        <ChevronDown className="w-3 h-3 text-slate-400" />
                                      </button>

                                      {/* Variant Dropdown Picker */}
                                      {activeVariantPickerId === lineKey && (
                                        <div className="absolute left-0 top-full mt-1 w-56 bg-white border border-slate-200 rounded-xs shadow-lg p-2.5 z-20 text-xs">
                                          <span className="font-bold text-xs text-slate-700 block mb-1.5">
                                            Pilih Varian Produk:
                                          </span>
                                          <div className="space-y-1">
                                            {PRODUCT_VARIANTS.map((varName) => (
                                              <button
                                                key={varName}
                                                type="button"
                                                onClick={() => {
                                                  onChangeVariant?.(lineKey, varName);
                                                  setActiveVariantPickerId(
                                                    null,
                                                  );
                                                }}
                                                className="w-full text-left px-2 py-1 rounded-2xs hover:bg-[var(--accent-soft)] hover:text-[var(--brand)] text-slate-700 text-xs transition-colors flex items-center justify-between"
                                              >
                                                <span>{varName}</span>
                                                {normalizeVariant(item.variant) === varName && (
                                                  <Check className="w-3 h-3 text-[var(--brand)]" />
                                                )}
                                              </button>
                                            ))}
                                          </div>
                                        </div>
                                      )}
                                      {normalizeVariant(item.variant) === 'Paket Hemat (2x)' && (
                                        <span className="block mt-0.5 text-xs text-slate-500">
                                          1 paket = 2 pcs · hemat 10%
                                        </span>
                                      )}
                                      {normalizeVariant(item.variant) === 'Gift Box Spesial' && (
                                        <span className="block mt-0.5 text-xs text-slate-500">
                                          Termasuk gift box Rp15.000 / paket
                                        </span>
                                      )}
                                    </div>
                                    )}

                                    {item.product.freeShipping && (
                                      <div className="mt-1 flex items-center gap-1 text-xs text-emerald-700 font-medium">
                                        <Truck className="w-3 h-3" />
                                        <span>Gratis Ongkir ke Kota Anda</span>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Price Column (Col 6-7) */}
                                <div className="md:col-span-2 text-left md:text-center">
                                  <div className="flex md:flex-col items-center md:items-center gap-2 md:gap-0.5">
                                    {hasDiscount && (
                                      <span className="text-xs text-slate-400 line-through tabular-nums font-mono">
                                        {formatRupiah(strikePrice!)}
                                      </span>
                                    )}
                                    <span className="font-bold text-xs sm:text-sm text-slate-900 tabular-nums font-mono">
                                      {formatRupiah(unit)}
                                    </span>
                                  </div>
                                </div>

                                {/* Quantity Stepper (Col 8-9) — jumlah
                                    dihitung per PAKET; batasnya stok pcs
                                    dibagi pcs per paket (Hemat: 2 pcs/paket).
                                    Baris bundel memakai stok sintetis 99. */}
                                <div className="md:col-span-2 flex flex-col items-start md:items-center">
                                  <div className="flex items-center border border-slate-300 rounded-xs overflow-hidden bg-white">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateQuantity(
                                          lineKey,
                                          item.quantity - 1,
                                        )
                                      }
                                      disabled={item.quantity <= 1}
                                      aria-label="Kurangi jumlah"
                                      className="w-11 h-11 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                    <input
                                      type="number"
                                      min={1}
                                      max={bundle ? 99 : variantMaxUnits(item.product.stock, item.variant)}
                                      value={item.quantity}
                                      onChange={(e) => {
                                        const val = parseInt(
                                          e.target.value,
                                          10,
                                        );
                                        if (!isNaN(val)) {
                                          onUpdateQuantity(
                                            lineKey,
                                            Math.min(
                                              Math.max(1, val),
                                              bundle ? 99 : variantMaxUnits(item.product.stock, item.variant),
                                            ),
                                          );
                                        }
                                      }}
                                      className="w-10 h-7 text-center text-xs font-bold text-slate-900 border-x border-slate-300 focus-visible:outline-hidden"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateQuantity(
                                          lineKey,
                                          item.quantity + 1,
                                        )
                                      }
                                      disabled={
                                        item.quantity >=
                                        (bundle ? 99 : variantMaxUnits(item.product.stock, item.variant))
                                      }
                                      aria-label="Tambah jumlah"
                                      className="w-11 h-11 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                  </div>
                                  {/* Stok tidak ditampilkan untuk baris
                                      bundel (stok sintetis 99; stok tiap isi
                                      paket divalidasi server saat checkout). */}
                                  {!bundle && (
                                    <span className="text-xs text-slate-400 mt-1">
                                      Sisa {item.product.stock || 20} buah
                                      {variantPcsPerUnit(item.variant) > 1 &&
                                        ` · maks. ${variantMaxUnits(item.product.stock, item.variant)} paket`}
                                    </span>
                                  )}
                                </div>

                                {/* Total Price Column (Col 10-11) */}
                                <div className="md:col-span-2 text-left md:text-center">
                                  <span className="text-xs text-slate-400 md:hidden mr-1">
                                    Total:
                                  </span>
                                  <span className="font-bold text-xs sm:text-sm text-[var(--brand)] tabular-nums font-mono">
                                    {formatRupiah(itemTotal)}
                                  </span>
                                </div>

                                {/* Actions Column (Col 12) */}
                                <div className="md:col-span-1 flex md:flex-col items-center justify-end md:justify-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onRemoveItem(lineKey)
                                    }
                                    aria-label={`Hapus ${item.product.name} dari keranjang`}
                                    className="min-h-[44px] text-xs text-slate-500 hover:text-[var(--brand)] transition-colors cursor-pointer flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span className="md:hidden">Hapus</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* v2.6: subtotal + ongkir toko ini (item terpilih). */}
                      {(() => {
                        const group = storeGroups.find(
                          (g) => g.sellerId === store.sellerId,
                        );
                        if (!group) return null;
                        return (
                          <div className="z26-store-totals">
                            <span>
                              Subtotal toko (terpilih):{" "}
                              <strong>
                                {formatRupiah(group.subtotal)}
                              </strong>
                            </span>
                            <span>
                              Ongkir{" "}
                              {shippingType === "instant"
                                ? "Instant"
                                : "Reguler"}
                              :{" "}
                              {group.freeShipping ? (
                                <span className="z26-free">
                                  Gratis (≥ Rp 30.000)
                                </span>
                              ) : (
                                <strong>
                                  {formatRupiah(group.shippingFee)}
                                </strong>
                              )}
                            </span>
                            <span>
                              Total toko:{" "}
                              <strong>{formatRupiah(group.total)}</strong>
                            </span>
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}

                {/* Voucher & Coins Section */}
                <div className="bg-white rounded-xs border border-slate-200 p-4 space-y-3 shadow-2xs">
                  {/* Voucher Row — R5: teks boleh membungkus (sebelumnya
                      label whitespace-nowrap + teks panjang terpotong di HP). */}
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs flex-1 min-w-0">
                      <Ticket className="w-4 h-4 text-[var(--brand)] shrink-0" />
                      <span className="font-bold text-slate-800">
                        Voucher ZETA:
                      </span>
                      {appliedVoucher ? (
                        <span className="bg-[var(--accent-soft)] text-[var(--brand)] border border-[var(--line-strong)] px-2 py-0.5 rounded-2xs font-bold text-xs break-words">
                          {appliedVoucher.code} (-
                          {formatRupiah(appliedVoucher.discountAmount)})
                        </span>
                      ) : savedVoucher ? (
                        <span className="bg-[var(--accent-soft)] text-[var(--brand)] border border-[var(--line-strong)] px-2 py-0.5 rounded-2xs font-bold text-xs break-words">
                          {savedVoucher.code} (-
                          {formatRupiah(savedVoucherDiscountAmount)})
                        </span>
                      ) : (
                        <span className="text-slate-500 text-xs min-w-0 break-words leading-snug">
                          Gunakan / masukkan kode voucher untuk diskon belanja &
                          ongkir
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {(appliedVoucher || savedVoucher) && (
                        <button
                          type="button"
                          onClick={handleRemoveVoucher}
                          className="min-h-[44px] text-xs text-slate-400 hover:text-slate-600 underline"
                        >
                          Hapus
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsVoucherModalOpen(true)}
                        className="min-h-[44px] px-2 text-xs font-bold text-[var(--brand)] hover:text-[var(--brand-hover)] cursor-pointer"
                      >
                        {appliedVoucher || savedVoucher
                          ? "Ubah Voucher"
                          : "Pilih Voucher"}
                      </button>
                    </div>
                  </div>

                  {/* Zeta Coins Cashback Toggle */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs">
                      <Coins className="w-4 h-4 text-amber-500" />
                      <div>
                        <span className="font-bold text-slate-800">
                          Koin ZETA:
                        </span>
                        <span className="text-slate-500 text-xs ml-1.5">
                          Tukarkan hingga 2.500 Koin Zeta (Saldo Koin:{" "}
                          {currentUser?.zetaPoints || 2500})
                        </span>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs cursor-pointer shrink-0">
                      <span className="text-xs text-slate-500 font-medium whitespace-nowrap">
                        [-{formatRupiah(maxZetaCoinsDiscount)}]
                      </span>
                      <input
                        type="checkbox"
                        checked={useZetaCoins}
                        onChange={(e) => setUseZetaCoins(e.target.checked)}
                        className="w-4 h-4 rounded-xs accent-amber-500 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Sticky Bottom Bar for Checkout */}
            {items.length > 0 && !checkoutSuccessCode && (
              <footer className="bg-white border-t border-slate-200 px-4 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] shadow-lg sticky bottom-0 z-20">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4">
                  {/* Left actions: Select All, Bulk Delete */}
                  <div className="flex items-center justify-between w-full sm:w-auto gap-4 text-xs">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="select-all-bottom"
                        checked={isAllSelected}
                        onChange={toggleSelectAll}
                        aria-label="Pilih Semua Produk untuk Checkout"
                        className="w-4 h-4 rounded-xs accent-[var(--brand)] cursor-pointer"
                      />
                      <label
                        htmlFor="select-all-bottom"
                        className="font-bold text-slate-800 cursor-pointer"
                      >
                        Pilih Semua ({totalItemsCount})
                      </label>
                    </div>

                    {selectedCount > 0 && onRemoveSelected && (
                      <button
                        type="button"
                        onClick={onRemoveSelected}
                        className="text-slate-500 hover:text-red-600 transition-colors cursor-pointer text-xs font-medium"
                      >
                        Hapus ({selectedCount})
                      </button>
                    )}
                  </div>

                  {/* Right actions: Total & Big Orange Checkout Button */}
                  <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto gap-4">
                    <div className="text-right">
                      <div className="flex items-baseline gap-1.5 justify-end">
                        <span className="text-xs text-slate-600">
                          Total ({selectedCount} produk):
                        </span>
                        <span className="text-lg sm:text-2xl font-bold text-[var(--brand)] tabular-nums font-mono leading-none">
                          {formatRupiah(grandTotal)}
                        </span>
                      </div>
                      {totalSavings > 0 && (
                        <span className="text-xs text-slate-500 block">
                          Hemat:{" "}
                          <strong className="text-emerald-600 font-bold">
                            {formatRupiah(totalSavings)}
                          </strong>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleProceedToCheckout}
                      disabled={selectedCount === 0}
                      className="px-6 sm:px-10 py-3 bg-[var(--brand)] hover:bg-[var(--brand-hover)] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm sm:text-base rounded-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
                    >
                      <span>Checkout</span>
                      <span className="text-xs font-bold opacity-90">
                        ({selectedCount})
                      </span>
                    </button>
                  </div>
                </div>
              </footer>
            )}

            {/* Voucher Picker Modal Popover */}
            {isVoucherModalOpen && (
              <div className="fixed inset-0 z-60 bg-slate-900/40 backdrop-blur-2xs flex items-center justify-center p-4">
                <div className="bg-white rounded-xs max-w-md w-full p-5 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                    <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                      <Ticket className="w-4 h-4 text-[var(--brand)]" />
                      <span>Pilih Voucher ZETA</span>
                    </h4>
                    <button
                      onClick={() => setIsVoucherModalOpen(false)}
                      aria-label="Tutup pilihan voucher"
                      className="min-h-[44px] min-w-[44px] p-1 text-slate-400 hover:text-slate-600 flex items-center justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Direct Code Input */}
                  <div className="flex gap-2 mb-4">
                    <input
                      type="text"
                      placeholder="Masukkan Kode Promo"
                      value={promoCodeInput}
                      onChange={(e) => {
                        setPromoCodeInput(e.target.value);
                        setPromoError("");
                      }}
                      className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xs uppercase font-mono"
                    />
                    <button
                      onClick={() => handleApplyPromoCode()}
                      className="min-h-[44px] px-4 py-2 bg-[var(--brand)] text-white text-xs font-bold rounded-xs hover:bg-[var(--brand-hover)]"
                    >
                      Terapkan
                    </button>
                  </div>

                  {promoError && (
                    <div className="p-2 mb-3 bg-red-50 text-red-600 text-xs rounded-xs flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>{promoError}</span>
                    </div>
                  )}

                  {/* Recommended Vouchers */}
                  <div className="space-y-2.5 max-h-60 overflow-y-auto">
                    <div
                      onClick={() => handleApplyPromoCode("GRATISONGKIR")}
                      className="p-3 border border-orange-200 bg-[var(--accent-soft)] rounded-xs cursor-pointer hover:border-[var(--brand)] transition-colors"
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="text-xs font-bold text-[var(--brand)] block">
                            GRATISONGKIR
                          </span>
                          <p className="text-xs text-slate-600">
                            Gratis ongkir — potongan sebesar ongkir yang
                            dikenakan
                          </p>
                        </div>
                        <span className="text-xs bg-[var(--brand)] text-white px-1.5 py-0.5 rounded-2xs font-bold">
                          Klaim
                        </span>
                      </div>
                    </div>

                    <div
                      onClick={() => handleApplyPromoCode("ZETAPROMO")}
                      className="p-3 border border-slate-200 bg-white rounded-xs cursor-pointer hover:border-[var(--brand)] transition-colors"
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="text-xs font-bold text-slate-900 block">
                            ZETAPROMO
                          </span>
                          <p className="text-xs text-slate-600">
                            Diskon Langsung Rp 10.000 untuk Semua Produk
                          </p>
                        </div>
                        <span className="text-xs bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded-2xs font-bold">
                          Klaim
                        </span>
                      </div>
                    </div>

                    <div
                      onClick={() => handleApplyPromoCode("DISKON50")}
                      className="p-3 border border-slate-200 bg-white rounded-xs cursor-pointer hover:border-[var(--brand)] transition-colors"
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="text-xs font-bold text-slate-900 block">
                            DISKON50
                          </span>
                          <p className="text-xs text-slate-600">
                            Diskon 50% Khusus Pengguna ZETA Hari Ini
                          </p>
                        </div>
                        <span className="text-xs bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded-2xs font-bold">
                          Klaim
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* In-Modal Checkout Confirmation Drawer / Step */}
            {isCheckingOut && (
              <div className="fixed inset-0 z-60 bg-slate-900/50 backdrop-blur-xs flex justify-end">
                <div className="w-full max-w-lg bg-white h-full shadow-2xl flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-200">
                  {/* Header */}
                  <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
                    <div>
                      <h3 className="font-bold text-base text-slate-900">
                        Konfirmasi Checkout Pesanan
                      </h3>
                      <span className="text-xs text-slate-500 font-medium">
                        {selectedCount} produk terpilih akan diproses
                      </span>
                    </div>
                    <button
                      onClick={() => setIsCheckingOut(false)}
                      aria-label="Tutup konfirmasi checkout"
                      className="min-h-[44px] min-w-[44px] p-1.5 text-slate-400 hover:text-slate-600 rounded-xs flex items-center justify-center"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <OrderSteps current={1} />

                  {/* Checkout Body Form */}
                  <form
                    onSubmit={handleFinalizeOrder}
                    className="p-5 space-y-5 flex-1"
                  >
                    {/* Shipping Destination */}
                    <div className="space-y-3">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                        Alamat Pengiriman
                      </span>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            Nama Penerima
                          </label>
                          <input
                            type="text"
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            required
                            className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            Nomor Handphone
                          </label>
                          <input
                            type="text"
                            value={customerPhone}
                            onChange={(e) => setCustomerPhone(e.target.value)}
                            required
                            className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xs font-mono"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Alamat Lengkap (Beserta Catatan Kurir)
                        </label>
                        <textarea
                          value={shippingAddress}
                          onChange={(e) => setShippingAddress(e.target.value)}
                          rows={2}
                          required
                          className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xs"
                        />
                      </div>
                    </div>

                    {/* Delivery Option */}
                    <div className="space-y-2">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                        Metode Pengiriman
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setShippingType("reguler")}
                          className={`min-h-[44px] p-2.5 rounded-xs border text-left transition-colors cursor-pointer ${
                            shippingType === "reguler"
                              ? "border-[var(--brand)] bg-[var(--accent-soft)] text-slate-900 ring-1 ring-[var(--brand)]"
                              : "border-slate-200 bg-white text-slate-700"
                          }`}
                        >
                          <span className="text-xs font-bold block">
                            Reguler (2-3 Hari)
                          </span>
                          <span className="text-xs text-slate-500">
                            {isRegulerFreeQualified
                              ? "Gratis Ongkir"
                              : "Rp 12.000 / toko"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShippingType("instant")}
                          className={`min-h-[44px] p-2.5 rounded-xs border text-left transition-colors cursor-pointer ${
                            shippingType === "instant"
                              ? "border-[var(--brand)] bg-[var(--accent-soft)] text-slate-900 ring-1 ring-[var(--brand)]"
                              : "border-slate-200 bg-white text-slate-700"
                          }`}
                        >
                          <span className="text-xs font-bold block">
                            ZETA Instant (1-2 Jam)
                          </span>
                          <span className="text-xs text-slate-500">
                            Rp 20.000 / toko (Kurir Motor)
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Payment Option */}
                    <div className="space-y-2">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                        Metode Pembayaran
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("cod")}
                          className={`min-h-[44px] p-2.5 rounded-xs border text-left cursor-pointer ${
                            paymentMethod === "cod"
                              ? "border-[var(--brand)] bg-[var(--accent-soft)] ring-1 ring-[var(--brand)]"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          <span className="text-xs font-bold block text-slate-800">
                            COD (Bayar di Tempat)
                          </span>
                          <span className="text-xs text-slate-500">
                            Bayar saat paket sampai
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("transfer")}
                          className={`min-h-[44px] p-2.5 rounded-xs border text-left cursor-pointer ${
                            paymentMethod === "transfer"
                              ? "border-[var(--brand)] bg-[var(--accent-soft)] ring-1 ring-[var(--brand)]"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          <span className="text-xs font-bold block text-slate-800">
                            Transfer Bank
                          </span>
                          <span className="text-xs text-slate-500">
                            BCA / Mandiri
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("zetapay")}
                          className={`min-h-[44px] p-2.5 rounded-xs border text-left cursor-pointer ${
                            paymentMethod === "zetapay"
                              ? "border-[var(--brand)] bg-[var(--accent-soft)] ring-1 ring-[var(--brand)]"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          <span className="text-xs font-bold block text-slate-800">
                            Saldo ZetaPay
                          </span>
                          <span className="text-xs text-slate-500">
                            Saldo:{" "}
                            {formatRupiah(
                              currentUser?.zetaPayBalance || 250000,
                            )}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("qris")}
                          className={`min-h-[44px] p-2.5 rounded-xs border text-left cursor-pointer ${
                            paymentMethod === "qris"
                              ? "border-[var(--brand)] bg-[var(--accent-soft)] ring-1 ring-[var(--brand)]"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          <span className="text-xs font-bold block text-slate-800">
                            QRIS
                          </span>
                          <span className="text-xs text-slate-500">
                            Scan QR untuk membayar
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Price Breakdown */}
                    <div className="pt-3 border-t border-slate-200 space-y-1.5 text-xs text-slate-600">
                      {/* v2.6: rincian per toko + pemberitahuan pemisahan. */}
                      {storeGroups.length > 1 && (
                        <div className="z26-split-note">
                          <Store className="w-4 h-4" />
                          <span>
                            Pesanan akan dipisah per toko, masing-masing
                            dengan ongkir dan status sendiri. Voucher &amp;
                            koin berlaku untuk seluruh keranjang dan dibagi
                            proporsional ke tiap pesanan.
                          </span>
                        </div>
                      )}
                      {storeGroups.map((g) => (
                        <div key={g.sellerId} className="z26-store-row">
                          <div className="flex justify-between font-semibold text-slate-800">
                            <span>{g.sellerName}</span>
                            <span className="font-mono tabular-nums">
                              {formatRupiah(g.total)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>
                              Subtotal (
                              {g.items.reduce((n, i) => n + i.quantity, 0)}{" "}
                              barang)
                            </span>
                            <span className="font-mono tabular-nums">
                              {formatRupiah(g.subtotal)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>
                              Ongkir{" "}
                              {shippingType === "instant"
                                ? "Instant"
                                : "Reguler"}
                            </span>
                            <span className="font-mono tabular-nums">
                              {g.freeShipping ? (
                                <span className="text-emerald-600 font-bold">
                                  Gratis (≥ Rp 30.000)
                                </span>
                              ) : (
                                formatRupiah(g.shippingFee)
                              )}
                            </span>
                          </div>
                        </div>
                      ))}
                      <div className="flex justify-between">
                        <span>Subtotal Produk ({selectedCount} barang):</span>
                        <span className="font-mono tabular-nums">
                          {formatRupiah(rawSubtotal)}
                        </span>
                      </div>
                      {voucherDiscount > 0 && (
                        <div className="flex justify-between text-[var(--brand)]">
                          <span>
                            Diskon Voucher ZETA ({appliedVoucher?.code}):
                          </span>
                          <span className="font-mono tabular-nums">
                            -{formatRupiah(voucherDiscount)}
                          </span>
                        </div>
                      )}
                      {savedVoucherDiscountAmount > 0 && (
                        <div className="flex justify-between text-[var(--brand)]">
                          <span>
                            Diskon voucher toko ({savedVoucher?.code}):
                          </span>
                          <span className="font-mono tabular-nums">
                            -{formatRupiah(savedVoucherDiscountAmount)}
                          </span>
                        </div>
                      )}
                      {/* Toggle Koin ZETA di langkah konfirmasi checkout:
                          toggle yang sama di ringkasan keranjang tertutup
                          drawer konfirmasi (z-60 di atas modal z-50)
                          sehingga tidak bisa diklik. */}
                      <div className="flex items-center justify-between gap-3">
                        <label
                          htmlFor="zeta-coins-checkout"
                          className="flex items-center gap-2 text-xs cursor-pointer"
                        >
                          <Coins className="w-4 h-4 text-amber-500" />
                          <span className="font-bold text-slate-800">
                            Tukarkan Koin ZETA
                          </span>
                          <span className="text-slate-500">
                            (Saldo: {currentUser?.zetaPoints || 0})
                          </span>
                        </label>
                        <span className="flex items-center gap-2 text-xs shrink-0">
                          <span className="text-slate-500 font-medium whitespace-nowrap">
                            [-{formatRupiah(maxZetaCoinsDiscount)}]
                          </span>
                          <input
                            id="zeta-coins-checkout"
                            type="checkbox"
                            checked={useZetaCoins}
                            onChange={(e) =>
                              setUseZetaCoins(e.target.checked)
                            }
                            className="w-4 h-4 rounded-xs accent-amber-500 cursor-pointer"
                          />
                        </span>
                      </div>
                      {coinsDiscount > 0 && (
                        <div className="flex justify-between text-amber-600">
                          <span>Koin ZETA Digunakan:</span>
                          <span className="font-mono tabular-nums">
                            -{formatRupiah(coinsDiscount)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span>Ongkos Kirim Kurir:</span>
                        <span className="font-mono tabular-nums">
                          {finalShippingFee === 0 ? (
                            <span className="text-emerald-600 font-bold">
                              Gratis (Rp 0)
                            </span>
                          ) : (
                            formatRupiah(finalShippingFee)
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                        <span>Total Pembayaran:</span>
                        <span className="text-[var(--brand)] font-mono tabular-nums text-base">
                          {formatRupiah(grandTotal)}
                        </span>
                      </div>
                    </div>

                    {/* Submit Order Button */}
                    <div className="pt-2">
                      <label className="block text-sm mb-4">
                        Voucher toko / global tersimpan
                        <select
                          aria-label="Voucher tersimpan saat checkout"
                          value={savedVoucher?.id || ""}
                          onChange={(e) => {
                            // Voucher toko dipilih dari daftar: kode platform
                            // yang sedang terpasang dilepas — satu diskon.
                            const id = e.target.value;
                            if (id) setAppliedVoucher(null);
                            setSavedVoucherId(id);
                          }}
                          className="w-full border rounded p-2"
                        >
                          <option value="">Tanpa voucher tambahan</option>
                          {eligibleVouchers.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.code} · {formatRupiah(v.amount)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {checkoutError && (
                        <p
                          role="alert"
                          className="p-3 bg-red-50 border border-red-200 rounded-xs text-xs text-red-700"
                        >
                          {checkoutError}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={isProcessingOrder}
                        className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-[var(--brand)] hover:bg-[var(--brand-hover)] disabled:opacity-50 text-white font-bold text-sm rounded-xs shadow-md transition-all cursor-pointer"
                      >
                        {isProcessingOrder ? (
                          <span className="flex items-center gap-2">
                            <Clock className="w-4 h-4 animate-spin" />
                            <span>Membuat Pesanan...</span>
                          </span>
                        ) : (
                          <>
                            <span>
                              Buat Pesanan ({formatRupiah(grandTotal)})
                            </span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                      <p className="text-xs text-slate-500 text-center mt-2 flex items-center justify-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>
                          Dilindungi oleh Jaminan Pembayaran Aman ZETA
                        </span>
                      </p>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
