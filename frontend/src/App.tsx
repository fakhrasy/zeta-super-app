import { scopedCatalog } from "./utils/inventory";
import { FloatingChat } from "./components/FloatingChat";
import { serverState } from "./utils/server";
import { useCartState } from "./hooks/useCartState";
import { useOrderActions } from "./hooks/useOrderActions";
import { AppMain } from "./components/AppMain";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, lazy, Suspense } from "react";
import {
  UserRole,
  ServiceModule,
  MenuItem,
  MarketProduct,
  DriverPartner,
  UnifiedOrder,
  SupportTicket,
  CartItem,
  FlashSaleItem,
  UserProfile,
  NotificationItem,
  ReturnCase,
  WalletTx,
} from "./types";
import {
  INITIAL_MENU_ITEMS,
  INITIAL_MARKET_PRODUCTS,
  INITIAL_DRIVERS,
  INITIAL_ORDERS,
  INITIAL_TICKETS,
} from "./data/mockData";
import { FloatingOrderTrackingPill } from "./components/tracking/FloatingOrderTrackingPill";
import {
  getActiveSession,
  saveActiveSession,
  topUpBalance,
  dashboardUrlForUser,
} from "./utils/auth";

import {
  useSaved,
  ownsOrder,
  Voucher,
} from "./utils/operations";
import {
  getStoredAccounts,
  toUserProfile,
  ensureStoreAccounts,
} from "./utils/auth";
import { ZetaHeader } from "./components/ZetaHeader";
import { ZetaFooter } from "./components/ZetaFooter";
import { locationToCatalogCity } from "./utils/pricing";
import {
  DEFAULT_CITY,
  readSavedCity,
  writeSelectedCity,
} from "./utils/cityPreference";

import { ZetaBoot } from "./components/ZetaBoot";
const Operations = lazy(() => import("./components/Operations").then((m) => ({ default: m.Operations })));
const PaymentDemo = lazy(() => import("./components/Operations").then((m) => ({ default: m.PaymentDemo })));
const AppModals = lazy(() => import("./components/AppModals").then((m) => ({ default: m.AppModals })));

export default function App() {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() =>
    getActiveSession(),
  );
  const [currentRole, setCurrentRole] = useState<UserRole>(() => {
    const session = getActiveSession();
    return session ? session.role : "buyer";
  });
  // R-2 (deep linking, 8 Des 2026): URL mengikuti seksi atas.
  // market -> /belanja, food -> /makanan, transport/ride/car/send ->
  // /transportasi, all -> /. Sub-mode transportasi (Motor/Mobil/Kirim)
  // tetap di /transportasi (lihat TransportService: mode internal).
  const MODULE_URLS: Record<ServiceModule, string> = {
    all: "/",
    market: "/belanja",
    food: "/makanan",
    transport: "/transportasi",
    ride: "/transportasi",
    car: "/transportasi",
    send: "/transportasi",
  };
  const moduleFromPath = (path: string): ServiceModule | null => {
    const p = path.replace(/\/+$/, "") || "/";
    if (p === "/belanja") return "market";
    if (p === "/makanan") return "food";
    if (p === "/transportasi") return "transport";
    if (p === "/") return "all";
    return null;
  };
  // ITEM 5: muat langsung /belanja harus membuka modul market, bukan home
  // (AppMain hanya merender katalog bila activeModule === "market").
  // R-2: sama untuk /makanan -> food dan /transportasi -> transport.
  const [activeModule, setActiveModule] = useState<ServiceModule>(() =>
    moduleFromPath(window.location.pathname) ?? "all",
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [marketCategory, setMarketCategory] = useState<string>("Semua");
  // Lokasi layanan header: disimpan LANGSUNG di localStorage (bukan
  // useSaved) supaya pilihan tamu pun bertahan setelah reload.
  // useSaved menyimpan ke state.data di memori yang hanya tahan lewat
  // flush() POST ke server; flush() tamu sengaja kembali tanpa POST
  // (guard banner 8 Des 2026), jadi kota tamu hilang tiap reload.
  // selectedCity null = belum ada preferensi tersimpan: label header
  // tetap menampilkan DEFAULT_CITY, tapi katalog default "Semua"
  // (semua kota) sampai pengguna aktif memilih kota di header.
  // Diteruskan ke filter kota katalog lewat catalogCity di bawah.
  const [selectedCity, setSelectedCity] = useState<string | null>(() =>
    readSavedCity(),
  );
  useEffect(() => {
    if (selectedCity !== null) writeSelectedCity(selectedCity);
  }, [selectedCity]);
  const displayCity = selectedCity ?? DEFAULT_CITY;
  const catalogCity =
    selectedCity === null ? "Semua" : locationToCatalogCity(selectedCity);
  const [menuItems, setMenuItems] = useSaved<MenuItem[]>(
    "zeta-food-v2",
    INITIAL_MENU_ITEMS,
  );
  const [products, setProducts] = useSaved<MarketProduct[]>(
    "zeta-products-v2",
    INITIAL_MARKET_PRODUCTS,
  );
  const [drivers, setDrivers] = useSaved<DriverPartner[]>(
    "zeta-drivers-v2",
    INITIAL_DRIVERS,
  );
  const [orders, setOrders] = useSaved<UnifiedOrder[]>("zeta-orders-v2", []);
  const [tickets, setTickets] = useSaved<SupportTicket[]>(
    "zeta-tickets-v2",
    INITIAL_TICKETS,
  );
  const [accounts, setAccounts] = useState(() =>
    ensureStoreAccounts(menuItems, products, drivers),
  );
  const catalogFood = scopedCatalog(currentUser, menuItems);
  const catalogProducts = scopedCatalog(currentUser, products);
  // Revisi /akun (16 Nov 2026): peta pathname -> activity, History API
  // pushState/popstate TANPA react-router dan TANPA hash (tiru pola
  // DashboardApp). / = layanan; /akun* = halaman akun pembeli. Slug liar
  // /akun/* sudah 404 di server (Zeta::akunSub), jadi klien hanya perlu
  // memetakan slug whitelist; segmen dalam dipetakan ke tab terdekat.
  const AKUN_ROUTES: Record<string, string> = {
    "/akun": "orders",
    "/akun/pesanan": "orders",
    "/akun/chat": "chat",
    "/akun/voucher": "vouchers",
    "/akun/pengaturan": "account",
  };
  const AKUN_URLS: Record<string, string> = {
    orders: "/akun/pesanan",
    chat: "/akun/chat",
    vouchers: "/akun/voucher",
    account: "/akun/pengaturan",
  };
  const activityFromPath = (path: string): string => {
    if (path === "/akun" || path === "/akun/") return "orders";
    const hit = AKUN_ROUTES[path];
    if (hit) return hit;
    if (path.startsWith("/akun/")) return "orders";
    // ITEM 5 (8 Des 2026): alias /belanja -> toko (activity "shop").
    // Server menyajikan shell SPA yang sama (Routes.php).
    // R-2: /makanan -> "food", /transportasi -> "transport"; klik tab
    // dalam aplikasi kini JUGA push URL ini (navigateModule).
    if (path === "/belanja" || path === "/belanja/") return "shop";
    if (path === "/makanan" || path === "/makanan/") return "food";
    if (path === "/transportasi" || path === "/transportasi/")
      return "transport";
    return "home";
  };
  const isAkunPath = (path: string): boolean =>
    path === "/akun" || path.startsWith("/akun/");
  // FIX A3 (16 Nov 2026): ingat URL tujuan /akun* setelah login. Server
  // meng-302 tamu dari /akun* ke /?next=/akun/... — nilai itu dibaca sekali
  // saat mount, divalidasi ke whitelist AKUN_ROUTES (anti open-redirect:
  // hanya path internal /akun* yang diizinkan), disimpan di sessionStorage,
  // lalu param dibersihkan dari URL. handleLoginSuccess mengonsumsinya
  // untuk buyer; peran dashboard tetap ke dashboard-nya.
  const POST_LOGIN_NEXT_KEY = "zeta-post-login-next";
  const isValidPostLoginNext = (p: string | null): p is string =>
    p !== null && Object.prototype.hasOwnProperty.call(AKUN_ROUTES, p);
  const rememberPostLoginNext = (p: string | null) => {
    if (p === null) return;
    // Normalisasi: buang awalan /index.php (spark serve lokal) + garis
    // miring akhir, supaya cocok dengan whitelist AKUN_ROUTES.
    const norm =
      p.replace(/^\/index\.php/, "").replace(/\/+$/, "") || "/";
    if (!isValidPostLoginNext(norm)) return;
    try {
      sessionStorage.setItem(POST_LOGIN_NEXT_KEY, norm);
    } catch {
      /* penyimpanan mati — login tetap jalan tanpa redirect tujuan */
    }
  };
  const takePostLoginNext = (): string | null => {
    try {
      const v = sessionStorage.getItem(POST_LOGIN_NEXT_KEY);
      sessionStorage.removeItem(POST_LOGIN_NEXT_KEY);
      return isValidPostLoginNext(v) ? v : null;
    } catch {
      return null;
    }
  };
  // v2.6.20: selalu "home" — panel Kendali lama (activity "orders" dkk.)
  // sudah tidak dirender untuk peran dashboard, jadi sesi peran dashboard
  // yang dipulihkan tidak boleh mendarat di activity kosong. Mereka
  // tetap di home (tanpa redirect paksa saat load) dan masuk dashboard
  // lewat tombol Dashboard di header / login.
  const [currentPath, setCurrentPath] = useState(
    () => window.location.pathname,
  );
  const [activity, setActivity] = useState(() =>
    activityFromPath(window.location.pathname),
  );
  const isAkunRoute = isAkunPath(currentPath);
  const [vouchers, setVouchers] = useSaved<Voucher[]>("zeta-vouchers-v2", []);
  const [notifications, setNotifications] = useSaved<NotificationItem[]>("zeta-notifications-v2", []);
  const [returns, setReturns] = useSaved<ReturnCase[]>("zeta-returns-v2", []);
  const [walletTx] = useSaved<WalletTx[]>("zeta-wallet-tx-v2", []);
  const [wishlists, setWishlists] = useSaved<Record<string, string[]>>("zeta-wishlist-v1", {});
  // v2.6: koleksi flash sale harian dari snapshot server (Worker A), seperti zeta-products-v2.
  const [flashSaleItems] = useSaved<FlashSaleItem[]>("zeta-flash-sale-v1", []);
  const [storeSellerId, setStoreSellerId] = useState<string | null>(null);
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    const fn = () => setStorageError(true);
    window.addEventListener("zeta-storage-error", fn);
    return () => window.removeEventListener("zeta-storage-error", fn);
  }, []);
  // ITEM 1 / temuan 9: flush() server yang gagal (utils/server.ts) memberi
  // tahu lewat event ini — tampilkan di banner error global yang sama
  // seperti zeta-storage-error, bukan sistem toast baru.
  const [saveError, setSaveError] = useState<string | null>(null);
  useEffect(() => {
    const fn = (e: Event) =>
      setSaveError(
        (e as CustomEvent<string>).detail ||
          "Perubahan terakhir gagal disimpan ke server.",
      );
    window.addEventListener("zeta-save-error", fn);
    return () => window.removeEventListener("zeta-save-error", fn);
  }, []);
  const refreshAccounts = () => {
    setAccounts(getStoredAccounts().map(toUserProfile));
    const session = getActiveSession();
    setCurrentUser(session);
    setCurrentRole(session?.role || "buyer");
  };
  const visibleOrders = currentUser
    ? orders.filter((o) => ownsOrder(currentUser, o))
    : [];
  const switchAccount = async (u: UserProfile) => {
    const response=await saveActiveSession(u);
    if(!response?.success){alert(response?.error||"Gagal mengganti akun.");return;}
    setCurrentUser(response.user);
    setCurrentRole(response.user.role);

    setIsCartOpen(false);
    setCartTab("retail");
    setPaymentId(null);
    navigateActivity("home");
    // v2.6.20: ganti akun (demo-switch) ke peran dashboard = sesi baru
    // peran itu — langsung ke dashboard-nya, sama seperti login berhasil.
    // Buyer tetap di home. Tanpa ini, akun dashboard mendarat di home
    // tanpa panel Kendali (panel lama sudah dihapus untuk mereka).
    const dashboardUrl = dashboardUrlForUser(response.user);
    if (dashboardUrl && window.location.pathname !== dashboardUrl) {
      window.location.assign(dashboardUrl);
    }
  };
  const navigateToPath = (path: string, replace = false) => {
    if (window.location.pathname !== path) {
      if (replace) window.history.replaceState(null, "", path);
      else window.history.pushState(null, "", path);
    }
    setCurrentPath(window.location.pathname);
    window.scrollTo({ top: 0 });
  };
  const navigateModule = (module: ServiceModule) => {
    setStoreSellerId(null);
    setActiveModule(module);
    setActivity(
      module === "ride" || module === "car" || module === "transport"
        ? "transport"
        : module === "food"
          ? "food"
          : module === "send"
            ? "send"
            : module === "all"
              ? "home"
              : "shop",
    );
    // R-2 (deep linking): URL mengikuti modul — satu pushState, termasuk
    // saat datang dari /akun* (tanpa entri "/" perantara). navigateToPath
    // no-op bila pathname sudah sama (mis. klik tab yang sama).
    const url = MODULE_URLS[module];
    if (window.location.pathname !== url) navigateToPath(url);
  };
  const navigateActivity = (tab: string) => {
    setActivity(tab);
    if (tab === "shop") setActiveModule("market");
    if (tab === "home") setActiveModule("all");
    if (tab === "transport" && !["ride", "car", "transport", "send"].includes(activeModule))
      setActiveModule("ride");
    if (tab === "food") setActiveModule("food");
    if (tab === "send") setActiveModule("send");
    // Setiap pindah halaman akun/layanan mengubah URL (bukan hanya state).
    const akunUrl = AKUN_URLS[tab];
    // R-2: pindah layanan lewat activity juga mengubah URL (deep linking)
    // — mis. buka toko -> /belanja, buka resto -> /makanan. navigateToPath
    // no-op bila pathname sudah sama.
    const sectionUrl: string | undefined = {
      home: "/",
      shop: "/belanja",
      food: "/makanan",
      transport: "/transportasi",
      send: "/transportasi",
    }[tab];
    if (akunUrl) navigateToPath(akunUrl);
    else if (sectionUrl) navigateToPath(sectionUrl);
  };
  // Tombol back/forward browser: sinkronkan activity dari pathname.
  useEffect(() => {
    const onPop = () => {
      setCurrentPath(window.location.pathname);
      const next = activityFromPath(window.location.pathname);
      setActivity(next);
      // ITEM 5: /belanja -> modul market; kembali ke / -> modul all,
      // sama seperti pemetaan di navigateActivity.
      // R-2: /makanan -> food, /transportasi -> transport (mode awal
      // Motor; sub-mode Motor/Mobil/Kirim dipilih di dalam halaman).
      if (next === "shop") setActiveModule("market");
      else if (next === "food") setActiveModule("food");
      else if (next === "transport") setActiveModule("transport");
      else if (next === "home") setActiveModule("all");
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // REVISI chat-fix (16 Nov 2026): penanda body[data-zeta-akun] DIHAPUS —
  // dock chat di /akun* kembali ke bottom 28px, sama persis seperti home
  // (lihat index.css). Ruang bawah konten akun kini di .ops.z-container.
  // (Effect ini dulu menaikkan dock ke 140px di halaman akun.)
  // FIX A3: baca ?next= dari redirect server (tamu /akun* -> /?next=...).
  // Hanya saat belum login; param dibersihkan dari URL setelah dibaca —
  // termasuk ?next= kosong (tidak ada nilai untuk diingat, tapi paramnya
  // tetap dihapus supaya URL tidak tersisa /?next=).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("next")) return;
    const next = params.get("next");
    if (next && !getActiveSession()) rememberPostLoginNext(next);
    params.delete("next");
    const q = params.toString();
    window.history.replaceState(
      null,
      "",
      window.location.pathname + (q ? `?${q}` : ""),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const sync = () => refreshAccounts();
    window.addEventListener("zeta-accounts-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("zeta-accounts-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const changeRole = (role: UserRole) => {
    if (role === "buyer") {
      navigateActivity("home");
      return;
    }
    const target = accounts.find((a) => a.role === role);
    if (target) switchAccount(target);
  };
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [isOrdersOpen, setIsOrdersOpen] = useState<boolean>(false);
  const {
    cartOwner, cart, setCart, foodCart, setFoodCarts, cartTab, setCartTab,
    addFood: baseAddFood, updateFoodQuantity,
    handleAddToCart: baseHandleAddToCart, handleDirectBuy: baseHandleDirectBuy, handleUpdateCartQuantity,
    handleRemoveCartItem, handleToggleCartSelect, handleToggleCartSelectAll,
    handleRemoveSelectedCartItems, handleChangeVariant,
  } = useCartState({ currentUser, menuItems, setIsCartOpen });

  // v2.6: beli lewat flash sale menempelkan flashSaleId di item keranjang agar
  // server menerapkan harga promo dan mengurangi kuota. Item flash dipisah
  // dari item biasa produk yang sama (kunci: product.id + flashSaleId) dan
  // jumlahnya dibatasi kuota yang tersisa saat diklik.
  // ITEM 1 (8 Des 2026): tamu tidak boleh menambah ke keranjang — server
  // menolak tamu (401 di /api/patch), jadi item yang ditambah lokal lalu
  // hilang diam-diam saat flush gagal. Arahkan ke login dulu, seperti
  // handleToggleFavorite di bawah.
  const handleAddToCart = (product: MarketProduct, quantity: number = 1, flashSaleId?: string, variant?: string) => {
    if (!currentUser) {
      handleOpenLogin();
      return;
    }
    // Item flash sale tidak punya varian paket (harga promo hanya untuk
    // Reguler) — varian yang ikut terkirim diabaikan.
    if (!flashSaleId) { baseHandleAddToCart(product, quantity, variant); return; }
    const flash = flashSaleItems.find((f) => f.id === flashSaleId);
    const cap = Math.min(product.stock, flash && flash.quotaLeft > 0 ? flash.quotaLeft : 0);
    if (cap <= 0) return;
    const amount = Math.min(cap, Math.max(1, Math.floor(quantity) || 1));
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id && i.flashSaleId === flashSaleId);
      if (existing) return prev.map((i) => (i === existing ? { ...i, quantity: Math.min(cap, i.quantity + amount) } : i));
      return [...prev, { product, quantity: amount, selected: true, flashSaleId }];
    });
  };

  // v2.6.24: tombol Beli di flash sale = beli sekarang: tambah ke keranjang
  // (harga promo + kuota, lewat handleAddToCart di atas) lalu langsung buka
  // keranjang — polanya sama seperti handleDirectBuy. Tamu diarahkan ke
  // login dulu (ITEM 1): server menolak tamu (401), jadi tanpa gate ini
  // item hilang diam-diam saat flush gagal. Kalau kuota sudah 0, jangan buka
  // keranjang (tombolnya juga sudah nonaktif dalam keadaan itu).
  const handleFlashBuy = (product: MarketProduct, flashSaleId: string) => {
    if (!currentUser) {
      handleOpenLogin();
      return;
    }
    const flash = flashSaleItems.find((f) => f.id === flashSaleId);
    const cap = Math.min(product.stock, flash && flash.quotaLeft > 0 ? flash.quotaLeft : 0);
    if (cap <= 0) return;
    handleAddToCart(product, 1, flashSaleId);
    setCartTab("retail");
    setIsCartOpen(true);
  };

  // ITEM 1: Beli Langsung tamu = ke login dulu, jangan buka keranjang
  // (kosong) — pola yang sama seperti handleToggleFavorite di bawah.
  const handleDirectBuy = (product: MarketProduct, quantity: number = 1, variant?: string) => {
    if (!currentUser) {
      handleOpenLogin();
      return;
    }
    baseHandleDirectBuy(product, quantity, variant);
  };

  // ITEM 1 (8 Des 2026): tamu menekan "+ Keranjang" makanan = ke login dulu,
  // pola yang sama seperti handleAddToCart/handleDirectBuy/handleFlashBuy.
  // Sebelumnya addFood mentah dari hook diam-diam menolak tamu tanpa pesan
  // apa pun; sekarang tamu diarahkan ke dialog login seperti di Belanja
  // dan Transportasi. (Pemicu banner merahnya sendiri ada di server.ts:
  // auto-locate lokasi di halaman Makanan mencoba menyimpan untuk tamu.)
  const handleAddFood = (item: MenuItem, quantity: number) => {
    if (!currentUser) {
      handleOpenLogin();
      return;
    }
    baseAddFood(item, quantity);
  };

  // Authentication & Top Up modal states
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authModalTab, setAuthModalTab] = useState<"login" | "register">(
    "login",
  );
  const [isTopUpModalOpen, setIsTopUpModalOpen] = useState<boolean>(false);

  const handleOpenLogin = () => {
    // FIX A3: tamu yang membuka modal login dari dalam /akun* (navigasi
    // client-side tanpa 302 server) tetap kembali ke sana setelah login.
    if (!currentUser && isAkunPath(window.location.pathname))
      rememberPostLoginNext(window.location.pathname);
    setAuthModalTab("login");
    setIsAuthModalOpen(true);
  };

  const handleOpenRegister = () => {
    setAuthModalTab("register");
    setIsAuthModalOpen(true);
  };

  const handleLoginSuccess = (user: UserProfile) => {
    setCurrentUser(user);
    setCurrentRole(user.role);
    saveActiveSession(user);
    setAccounts(getStoredAccounts().map(toUserProfile));
    // v2.6.20: setelah login berhasil, peran dashboard langsung ke dashboard
    // perannya (navigasi penuh — main.tsx bercabang ke DashboardApp dari
    // pathname /dashboard/*). Buyer tetap di home (null = tanpa redirect).
    // Hanya di aksi login ini; sesi yang dipulihkan dari bootstrap tidak
    // pernah me-redirect. Gagal login tidak sampai ke sini (AuthModal hanya
    // memanggil onLoginSuccess bila res.success).
    const dashboardUrl = dashboardUrlForUser(user);
    if (dashboardUrl && window.location.pathname !== dashboardUrl) {
      // FIX minor (16 Nov 2026): konsumsi/hapus zeta-post-login-next yang
      // basi — peran dashboard tidak memakainya, dan tanpa ini nilai
      // /akun/... tertinggal di tab yang sama setelah login admin.
      takePostLoginNext();
      window.location.assign(dashboardUrl);
      return;
    }
    // FIX A3: buyer yang tadinya tamu di /akun* kembali ke tujuan itu
    // (diingat di sessionStorage); login normal dari / tetap di / (home).
    const next = takePostLoginNext();
    if (!dashboardUrl && next) {
      navigateActivity(activityFromPath(next));
      return;
    }
    setActivity("home");
    setActiveModule("all");
  };

  // v2.6.20: tombol yang dulu membuka tab panel Kendali lama — "Pesanan"
  // dan "Edit profil" di header, "Lihat pesanan" setelah bayar. Tab itu
  // sudah tidak ada untuk peran dashboard, jadi tombolnya membuka layar
  // yang sama di dashboard peran itu. Mengembalikan false untuk buyer
  // (dan tamu) supaya pemanggil memakai jalur lama (setActivity).
  // Admin tidak punya layar profil sendiri di dashboard (temuan parity),
  // jadi "Edit profil" admin membuka beranda dashboard-nya.
  const openDashboardPage = (sub: string): boolean => {
    const base = currentUser ? dashboardUrlForUser(currentUser) : null;
    if (!base) return false;
    window.location.assign(sub ? `${base}/${sub}` : base);
    return true;
  };

  const handleOpenOrders = () => {
    if (!openDashboardPage("pesanan")) navigateActivity("orders");
  };

  const handleOpenEditProfile = () => {
    // Buyer: "Edit profil" -> /akun/pengaturan (bukan modal — modal
    // EditProfileModal sudah dihapus sebagai jalur kedua).
    if (!currentUser || currentUser.role === "buyer") {
      navigateActivity("account");
      return;
    }
    openDashboardPage(
      currentUser.role === "merchant"
        ? "pengaturan"
        : currentUser.role === "driver"
          ? "profil"
          : "",
    );
  };

  // Menu avatar -> /akun/pengaturan + scroll ke section (anchor):
  // "akun-alamat" (Alamat tersimpan) / "akun-keamanan" (Keamanan &
  // kata sandi). Tanpa anchor = atas halaman pengaturan.
  // FIX 2g (16 Nov 2026, ronde 2): anchor disimpan sebagai request
  // bernomor dan di-POLL oleh effect di bawah sampai elemen ada di DOM
  // (interval 50 ms, batas 2 dtk) — Operations dimuat malas, jadi timer
  // tetap 200 ms kalah cepat dari mount panel. Nomor (n) membuat klik
  // menu yang sama dua kali berturut di halaman yang sama tetap jalan.
  const [accountAnchorReq, setAccountAnchorReq] = useState<{
    anchor: string;
    n: number;
  } | null>(null);
  const handleOpenAccountSection = (anchor?: string) => {
    if (currentUser && currentUser.role !== "buyer") {
      handleOpenEditProfile();
      return;
    }
    navigateActivity("account");
    if (anchor)
      setAccountAnchorReq((prev) => ({
        anchor,
        n: (prev?.n ?? 0) + 1,
      }));
  };
  // FIX 2g ronde 2 (16 Nov 2026): anchor di-POLL sampai elemen ada,
  // bukan timer tetap. Operations/AccountPanel dimuat malas (React.lazy)
  // — #akun-keamanan baru muncul di DOM ~246 ms setelah klik, sedangkan
  // timer 200 ms ronde 1 sudah keburu jalan (getElementById -> null,
  // scrollIntoView tidak pernah dieksekusi). Poll tiap 50 ms sampai
  // elemen ada (batas 2 dtk), lalu scrollIntoView dan bersihkan request.
  // Cleanup effect membatalkan poll bila pengguna pindah halaman.
  useEffect(() => {
    if (activity !== "account" || !accountAnchorReq) return;
    const anchor = accountAnchorReq.anchor;
    const started = Date.now();
    const tryScroll = (): boolean => {
      const el = document.getElementById(anchor);
      if (!el) return false;
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      setAccountAnchorReq(null);
      return true;
    };
    if (tryScroll()) return;
    const iv = window.setInterval(() => {
      if (tryScroll() || Date.now() - started > 2000) {
        window.clearInterval(iv);
        setAccountAnchorReq(null);
      }
    }, 50);
    return () => window.clearInterval(iv);
  }, [activity, accountAnchorReq]);

  // Mengetik di search saat di /akun harus pindah ke / dulu — pakai
  // replaceState supaya tiap ketikan tidak menambah entri riwayat.
  const handleSearchChange = (q: string) => {
    if (isAkunPath(window.location.pathname)) {
      navigateToPath("/belanja", true);
      setActivity("shop");
      setActiveModule("market");
    }
    setSearchQuery(q);
  };

  const handleLogout = async () => {
    await saveActiveSession(null);
    setCurrentUser(null);
    // Keluar saat di /akun*: kembali ke / (server juga akan 302 tamu).
    if (isAkunPath(window.location.pathname)) {
      navigateToPath("/", true);
      setActivity("home");
      setActiveModule("all");
    }

    setCurrentRole("buyer");
  };

  const handleConfirmTopUp = async (amount: number): Promise<{success: boolean; error?: string}> => {
    if (!currentUser) return { success: false, error: "Silakan masuk terlebih dahulu." };
    const res = await topUpBalance(currentUser.id, amount);
    if (res.success && res.user) {
      setCurrentUser(res.user);
      return { success: true };
    }
    return { success: false, error: res.error || "Top-up gagal. Coba lagi." };
  };

  // Edit Profile Modal state — DIHAPUS (revisi /akun 16 Nov 2026):
  // "Edit profil" buyer kini ke /akun/pengaturan; EditProfileModal
  // tidak lagi dipakai sebagai jalur kedua. Lihat AppModals.

  // Real-time Order Tracking Visualizer state
  const [isTrackingVisualizerOpen, setIsTrackingVisualizerOpen] =
    useState<boolean>(false);
  const [trackingOrderId, setTrackingOrderId] = useState<string | undefined>(
    undefined,
  );

  const handleOpenTrackingVisualizer = (orderId?: string) => {
    setTrackingOrderId(orderId);
    setIsTrackingVisualizerOpen(true);
  };

  // Cart operations


  // Order workflow updates across roles
  const { finishPayment, handleCreateOrder, handleCheckout, handleReorder } = useOrderActions({
    currentUser, cart, menuItems, paymentId, setOrders, setVouchers,
    setPaymentId, setActivity, setIsCartOpen, setCart, setTrackingOrderId, handleOpenLogin,
  });

  const handleUpdateOrderStatus = (
    orderId: string,
    newStatus: UnifiedOrder["status"],
  ) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (
          order.id !== orderId ||
          !currentUser ||
          !ownsOrder(currentUser, order) ||
          order.paymentState === "pending" ||
          order.status === "cancelled"
        )
          return order;

        // v2.6.17 payout: pendapatan driver dihitung server saat completed
        // (todayEarnings += driverShare, totalTrips += 1) dan masuk lewat
        // snapshot — bump lokal sebesar fare penuh di sini dihapus.
        return {
          ...order,
          status: newStatus,
          events: [
            ...(order.events || []),
            {
              at: new Date().toISOString(),
              actor: currentUser.name,
              action: newStatus,
            },
          ],
        };
      }),
    );
  };

  const handleTakeOrder = (orderId: string, driver: DriverPartner) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: "driver_assigned",
              driverId: driver.id,
              driverName: driver.name,
              driverVehicle: `${driver.vehicleModel} (${driver.vehiclePlate})`,
            }
          : o,
      ),
    );
  };

  const handleToggleOnline = (driverId: string) => {
    setDrivers((prev) =>
      prev.map((d) =>
        d.id === driverId ? { ...d, isOnline: !d.isOnline } : d,
      ),
    );
  };

  const handleVerifyDriver = (driverId: string, approved: boolean) => {
    if (currentUser?.role !== "admin") return;
    if (!approved) {
      // LOW-8: "Tolak" = hapus entri roster (patch after:null, hanya
      // admin yang diizinkan server). Akun driver-nya tetap ada; bila ia
      // memperbarui profil, seedStore membuat entri pending baru.
      setDrivers((prev) => prev.filter((d) => d.id !== driverId));
      return;
    }
    // "Setujui" tetap mem-patch isVerified=true (admin, diizinkan).
    setDrivers((prev) =>
      prev.map((d) =>
        d.id === driverId
          ? { ...d, isVerified: true, joinedDate: "Terverifikasi Hari Ini" }
          : d,
      ),
    );
  };

  const handleReplyTicket = (ticketId: string, reply: string) => {
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId ? { ...t, status: "resolved", adminReply: reply } : t,
      ),
    );
  };

  const handleUpdateStock = (itemId: string, newStock: number) => {
    setMenuItems((prev) =>
      prev.map((item) =>
        item.id === itemId ? { ...item, stock: newStock } : item,
      ),
    );
  };

  const handleSubmitReview = (
    orderId: string,
    rating: number,
    comment: string,
  ) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              review: {
                ...o.review,
                rating,
                comment,
                // FIX 8: stempel optimistis (server menimpanya dengan
                // stempelnya sendiri); tanpa ini kartu tetap menampilkan
                // ulasan yang baru dikirim sebagai "Belum ada rating".
                submittedAt: o.review?.submittedAt || new Date().toISOString(),
                submittedBy: o.review?.submittedBy || currentUser?.id,
                productId:
                  o.review?.productId ||
                  o.marketDetails?.items?.[0]?.productId ||
                  o.foodDetails?.items?.[0]?.productId,
              },
            }
          : o,
      ),
    );
  };

  const handleReplyReview = (orderId: string, text: string) => {
    if (!currentUser) return;
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId && o.review
          ? {
              ...o,
              review: {
                ...o.review,
                reply: { text, by: currentUser.name, at: new Date().toISOString() },
              },
            }
          : o,
      ),
    );
  };

  const handleFileReturn = (
    order: UnifiedOrder,
    data: { reason: string; description: string; photo?: string },
  ) => {
    if (!currentUser) {
      handleOpenLogin();
      return;
    }
    const c: ReturnCase = {
      id: `ret-${Date.now()}`,
      orderId: order.id,
      buyerId: currentUser.id,
      sellerId: order.storeIds?.[0] || "",
      reason: data.reason,
      description: data.description,
      photo: data.photo,
      status: "open",
      refundAmount: order.fare,
      createdAt: new Date().toISOString(),
    };
    setReturns((old) => [c, ...old]);
  };

  const handleDecideReturn = (c: ReturnCase, approved: boolean, note: string) => {
    setReturns((old) =>
      old.map((x) =>
        x.id === c.id
          ? { ...x, status: approved ? "approved" : "rejected", decisionNote: note, decidedAt: new Date().toISOString() }
          : x,
      ),
    );
  };

  const wishlistOwner = currentUser?.id || "guest";
  const favorites = wishlists[wishlistOwner] || [];
  const handleToggleFavorite = (id: string) => {
    if (!currentUser) {
      handleOpenLogin();
      return;
    }
    if (!products.some((prod) => prod.id === id)) return;
    setWishlists((old) => {
      const mine = old[wishlistOwner] || [];
      return {
        ...old,
        [wishlistOwner]: mine.includes(id) ? mine.filter((x) => x !== id) : [...mine, id],
      };
    });
  };

  const handleMarkRead = (id: string) =>
    setNotifications((old) => old.map((n) => (n.id === id ? { ...n, read: true } : n)));
  const handleMarkAllRead = () =>
    setNotifications((old) => old.map((n) => ({ ...n, read: true })));

  // Saldo di header ikut saldo server (mis. refund retur yang dikreditkan server).
  useEffect(() => {
    const sync = () => {
      const u = serverState().user as UserProfile | null;
      if (u && currentUser && u.id === currentUser.id && u.zetaPayBalance !== currentUser.zetaPayBalance)
        setCurrentUser(u);
    };
    window.addEventListener("zeta-server-data", sync);
    return () => window.removeEventListener("zeta-server-data", sync);
  }, [currentUser]);

  const handleCreateTicket = (
    ticketData: Omit<SupportTicket, "id" | "code" | "createdAt">,
  ) => {
    const newTicket: SupportTicket = {
      id: `tkt-${Date.now()}`,
      code: `TCK-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      createdAt: "Baru saja",
      ...ticketData,
    };
    setTickets((prev) => [newTicket, ...prev]);
  };

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  // Jumlah per produk di keranjang (tanpa item flash sale) untuk stepper di kartu produk.
  const cartQuantities = cart.reduce<Record<string, number>>((acc, item) => {
    if (!item.flashSaleId) acc[item.product.id] = (acc[item.product.id] || 0) + item.quantity;
    return acc;
  }, {});
  const activeOrderCount = visibleOrders.filter(
    (o) => o.status !== "completed" && o.status !== "cancelled",
  ).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      {/* ZETA Super-App Main Header */}
      <ZetaHeader
        currentRole={currentRole}
        onRoleChange={changeRole}
        onDemoRoleChange={(role) => {
          const target = accounts.find((a) => a.role === role);
          if (target) switchAccount(target);
        }}
        activeModule={activeModule}
        onModuleChange={navigateModule}
        cartCount={
          totalCartCount + foodCart.reduce((n, x) => n + x.quantity, 0)
        }
        onOpenCart={() => {
          setCart((old) =>
            old.map((i) => ({
              ...i,
              product: products.find((p) => p.id === i.product.id) || i.product,
            })),
          );
          setIsCartOpen(true);
        }}
        activeOrderCount={activeOrderCount}
        onOpenOrders={handleOpenOrders}
        accountActive={isAkunRoute}
        accountSettingsActive={currentPath === "/akun/pengaturan"}
        onOpenAccount={handleOpenAccountSection}
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        selectedCity={displayCity}
        onSelectCity={setSelectedCity}
        currentUser={currentUser}
        onOpenLogin={handleOpenLogin}
        onOpenRegister={handleOpenRegister}
        onLogout={handleLogout}
        onOpenTopUp={() => setIsTopUpModalOpen(true)}
        onOpenEditProfile={handleOpenEditProfile}
        notifications={notifications}
        onMarkRead={handleMarkRead}
        onMarkAllRead={handleMarkAllRead}
      />

      {storageError && (
        <div role="alert" className="ops-global-error">
          Penyimpanan browser penuh. Perubahan terakhir tidak tersimpan. Kurangi
          foto atau ekspor data sebelum melanjutkan.
          <button onClick={() => setStorageError(false)}>Tutup</button>
        </div>
      )}
      {saveError && (
        <div role="alert" className="ops-global-error">
          {saveError}
          <button onClick={() => setSaveError(null)}>Tutup</button>
        </div>
      )}
      {/* Operations (halaman akun) hanya dirender saat di /akun* —
          gate berbasis rute, bukan tab layanan. */}
      {currentUser && isAkunRoute && (
        <Suspense fallback={<ZetaBoot />}>
        <Operations
          user={currentUser}
          accounts={accounts}
          onSwitch={switchAccount}
          onRefresh={refreshAccounts}
          orders={orders}
          setOrders={setOrders}
          food={menuItems}
          setFood={setMenuItems}
          products={products}
          setProducts={setProducts}
          vouchers={vouchers}
          setVouchers={setVouchers}
          tab={activity}
          setTab={navigateActivity}
          onTrack={handleOpenTrackingVisualizer}
          onPay={setPaymentId}
          returns={returns}
          onDecideReturn={handleDecideReturn}
          transactions={walletTx}
          // FIX 6: aksi pembeli dari /akun (dulu hanya ke sheet mati).
          onReorder={handleReorder}
          onFileReturn={handleFileReturn}
          onCreateTicket={handleCreateTicket}
          // FIX 7: halaman wishlist khusus di tab /akun.
          favorites={favorites}
          onToggleFavorite={handleToggleFavorite}
          onAddToCart={handleAddToCart}
          onDirectBuy={handleDirectBuy}
          onReplyReview={handleReplyReview}
          onOpenStore={(sellerId) => { setStoreSellerId(sellerId); setRestaurantId(null); navigateActivity("shop"); window.scrollTo({ top: 0 }); }}
        />
        </Suspense>
      )}
      {paymentId && currentUser && orders.find((o) => o.id === paymentId) && (
        <Suspense fallback={<ZetaBoot />}>
        <PaymentDemo
          key={paymentId}
          order={orders.find((o) => o.id === paymentId)!}
          user={currentUser}
          vouchers={vouchers}
          onDone={finishPayment}
          // Menutup modal (Bayar nanti / x) hanya menutup modal: layar
          // sukses pesanan tetap terlihat. Hanya "Lihat pesanan" yang
          // memindahkan tab ke riwayat pesanan.
          onClose={() => {
            setPaymentId(null);
          }}
          onViewOrders={() => {
            setPaymentId(null);
            if (!openDashboardPage("pesanan")) navigateActivity("orders");
          }}
        />
        </Suspense>
      )}
      {/* Main Content Area */}
      <AppMain activity={activity} activeModule={activeModule} navigateModule={navigateModule}
        currentUser={currentUser} handleOpenLogin={handleOpenLogin} onOpenTopUp={() => setIsTopUpModalOpen(true)}
        marketCategory={marketCategory} setMarketCategory={setMarketCategory}
        catalogCity={catalogCity}
        catalogFood={catalogFood} catalogProducts={catalogProducts} searchQuery={searchQuery}
        handleAddToCart={handleAddToCart} handleDirectBuy={handleDirectBuy} handleFlashBuy={handleFlashBuy} addFood={handleAddFood}
        foodCart={foodCart} onUpdateFoodQuantity={updateFoodQuantity}
        flashSaleItems={flashSaleItems}
        handleCreateOrder={handleCreateOrder} accounts={accounts} drivers={drivers}
        visibleOrders={visibleOrders} tickets={tickets}
        handleVerifyDriver={handleVerifyDriver} handleReplyTicket={handleReplyTicket}
        orders={orders} favorites={favorites} onToggleFavorite={handleToggleFavorite}
        onOpenStore={(sellerId) => { setStoreSellerId(sellerId); setRestaurantId(null); navigateActivity("shop"); window.scrollTo({ top: 0 }); }}
        onOpenRestaurant={(id) => { setRestaurantId(id); setStoreSellerId(null); navigateActivity("food"); window.scrollTo({ top: 0 }); }}
        restaurantId={restaurantId} onCloseRestaurant={() => setRestaurantId(null)}
        storeSellerId={storeSellerId} onCloseStore={() => setStoreSellerId(null)} onReplyReview={handleReplyReview}
        cartQuantities={cartQuantities} onUpdateCartQuantity={handleUpdateCartQuantity} />

      <Suspense fallback={<ZetaBoot />}>
      <AppModals handleCreateOrder={handleCreateOrder}
        cartTab={cartTab} setCartTab={setCartTab} foodCart={foodCart} vouchers={vouchers} setVouchers={setVouchers} flashSaleItems={flashSaleItems}
        cartOwner={cartOwner} menuItems={menuItems} currentUser={currentUser}
        updateFoodQuantity={updateFoodQuantity} setFoodCarts={setFoodCarts}
        isCartOpen={isCartOpen} setIsCartOpen={setIsCartOpen} cart={cart}
        handleUpdateCartQuantity={handleUpdateCartQuantity} handleRemoveCartItem={handleRemoveCartItem}
        handleToggleCartSelect={handleToggleCartSelect} handleToggleCartSelectAll={handleToggleCartSelectAll}
        handleChangeVariant={handleChangeVariant}
        handleRemoveSelectedCartItems={handleRemoveSelectedCartItems} handleCheckout={handleCheckout}
        isOrdersOpen={isOrdersOpen} setIsOrdersOpen={setIsOrdersOpen} visibleOrders={visibleOrders}
        handleSubmitReview={handleSubmitReview} handleCreateTicket={handleCreateTicket}
        handleOpenTrackingVisualizer={handleOpenTrackingVisualizer} handleReorder={handleReorder}
        isTrackingVisualizerOpen={isTrackingVisualizerOpen} setIsTrackingVisualizerOpen={setIsTrackingVisualizerOpen}
        trackingOrderId={trackingOrderId} handleUpdateOrderStatus={handleUpdateOrderStatus}
        activeModule={activeModule} activity={activity}
        returns={returns} onFileReturn={handleFileReturn}
        paymentId={paymentId} setPaymentId={setPaymentId} setActivity={navigateActivity}
        isAuthModalOpen={isAuthModalOpen} setIsAuthModalOpen={setIsAuthModalOpen} authModalTab={authModalTab}
        handleLoginSuccess={handleLoginSuccess} isTopUpModalOpen={isTopUpModalOpen}
        setIsTopUpModalOpen={setIsTopUpModalOpen} handleConfirmTopUp={handleConfirmTopUp}
        handleOpenLogin={handleOpenLogin} accounts={accounts} />
      </Suspense>
      {/* Floating Live Order Tracking Indicator */}
      {["home", "shop", "food", "transport", "send"].includes(activity) &&
        !paymentId && (
          <FloatingOrderTrackingPill
            activeOrder={
              visibleOrders.find(
                (o) =>
                  o.status !== "completed" &&
                  o.status !== "cancelled" &&
                  (o.paymentState ?? "pending") !== "pending",
              ) || null
            }
            onOpenTracking={handleOpenTrackingVisualizer}
          />
        )}

      <FloatingChat
        key={currentUser?.id || "guest"}
        user={currentUser}
        accounts={accounts}
        onLogin={handleOpenLogin}
      />

      {/* Rich ZETA Super-App Footer */}
      <ZetaFooter
        onModuleChange={(m) => {
          navigateModule(m);
        }}
      />
    </div>
  );
}
