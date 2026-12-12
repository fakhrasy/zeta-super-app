import {flush} from '../utils/server';
import { serverState } from "../utils/server";
import { canManageProduct, storeOwner } from "../utils/inventory";
import { ChatWorkspace } from "./ChatWorkspace";
import { OrdersPanel } from "./operations/OrdersPanel";
import { ProductsPanel } from "./operations/ProductsPanel";
import { VouchersPanel } from "./operations/VouchersPanel";
import { AccountPanel } from "./operations/AccountPanel";
import { WishlistPanel } from "./operations/WishlistPanel";
import { AccountSwitcher } from "./AccountExperience";
import React, { useState, useEffect } from "react";
import {
  UserProfile,
  UnifiedOrder,
  MenuItem,
  MarketProduct,
  DriverPartner,
  ReturnCase,
  SupportTicket,
  WalletTx,
} from "../types";
import {
  saveStoredAccounts,
  editAccount,
} from "../utils/auth";
import {
  Conversation,
  Voucher,
  useSaved,
  ownsOrder,
  decideOrder,
  imageData,
} from "../utils/operations";
import "../operations.css";
type Setter<T> = React.Dispatch<React.SetStateAction<T>>;
export { ensureStoreAccounts } from "../utils/auth";

const statuses: Record<string, string> = {
  pending: "Menunggu konfirmasi",
  kitchen_preparing: "Disiapkan toko",
  food_ready: "Siap diambil",
  seller_confirmed: "Penjual mengonfirmasi",
  packed: "Pesanan dikemas",
  driver_assigned: "Driver menerima",
  driver_arrived: "Driver tiba",
  in_transit: "Dalam perjalanan",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};
export interface WorkspaceProps {
  user: UserProfile;
  accounts: UserProfile[];
  onSwitch: (u: UserProfile) => void;
  onRefresh: () => void;
  orders: UnifiedOrder[];
  setOrders: Setter<UnifiedOrder[]>;
  food: MenuItem[];
  setFood: Setter<MenuItem[]>;
  products: MarketProduct[];
  setProducts: Setter<MarketProduct[]>;
  vouchers: Voucher[];
  setVouchers: Setter<Voucher[]>;
  tab: string;
  setTab: (t: string) => void;
  onTrack: (id: string) => void;
  onPay: (id: string) => void;
  returns?: ReturnCase[];
  onDecideReturn?: (c: ReturnCase, approved: boolean, note: string) => void;
  transactions?: WalletTx[];
  // FIX 6: aksi pembeli dari /akun.
  onReorder?: (o: UnifiedOrder) => void;
  onFileReturn?: (order: UnifiedOrder, data: { reason: string; description: string; photo?: string }) => void;
  onCreateTicket?: (t: Omit<SupportTicket, "id" | "code" | "createdAt">) => void;
  // FIX 7: halaman wishlist khusus.
  favorites?: string[];
  onToggleFavorite?: (id: string) => void;
  onAddToCart?: (product: MarketProduct, quantity?: number) => void;
  onDirectBuy?: (product: MarketProduct, quantity: number, variant?: string) => void;
  onReplyReview?: (orderId: string, text: string) => void;
  onOpenStore?: (sellerId: string) => void;
}
export function Operations(p: WorkspaceProps) {
  const { user: u, tab, setTab } = p;
  const admin = u.role === "admin";
  const seller = admin || u.role === "merchant";
  const [availability, setAvailability] = useSaved<Record<string, boolean>>(
    "zeta-driver-availability-v2",
    {},
  );
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  // "Ganti akun" hanya tampil saat mode demo aktif (flag `demo` dari
  // bootstrap server). Tanpa ini, tombol ganti akun 1-klik (termasuk ke
  // Super Admin) akan terlihat di situs publik saat zeta.demo=false (K1).
  const [demoEnabled, setDemoEnabled] = useState(() => serverState().demo === true);
  useEffect(() => {
    const syncDemo = () => setDemoEnabled(serverState().demo === true);
    window.addEventListener("zeta-server-data", syncDemo);
    return () => window.removeEventListener("zeta-server-data", syncDemo);
  }, []);
  // Panel akun selalu tampil penuh (revisi /akun 16 Nov 2026): tombol
  // "Sembunyikan panel"/"Tampilkan panel" dan state panelOpen dihapus.
  const [profilePhoto, setProfilePhoto] = useState<string | undefined>(
    undefined,
  );
  const [accountId, setAccountId] = useState(u.id);
  const [editing, setEditing] = useState<MenuItem | MarketProduct | null>(null);
  const [productPhoto, setProductPhoto] = useState("");
  const [storeId, setStoreId] = useState(u.storeId || "");
  const [filter, setFilter] = useState("all");
  useEffect(() => {
    setAccountId(u.id);
    setEditing(null);
    setStoreId(u.storeId || "");
    setNotice("");
  }, [u.id]);
  const stores = p.accounts.filter(
    (a) => a.role === "merchant" && (admin || a.id === u.id),
  );
  const currentStore = stores.find((a) => a.storeId === storeId) || stores[0];
  const account = (admin ? p.accounts.find((a) => a.id === accountId) : u) || u;
  useEffect(() => setProfilePhoto(undefined), [account.id]);
  // Audit 19 Nov 2026 §4: bila flush() gagal (mis. 409 "Data sudah
  // berubah"), server.ts mengembalikan state lokal ke snapshot server —
  // status yang baru tampil (mis. batal) berbalik. Jangan biarkan itu
  // terjadi diam-diam: failNotice menjelaskan ke user bahwa perubahannya
  // TIDAK tersimpan dan status kembali seperti sebelumnya.
  async function attempt(fn: () => void, failNotice?: string) {
    try {
      fn();
      if (await flush()) setNotice("Perubahan tersimpan di server.");
      else setNotice(failNotice || "Gagal disimpan. Periksa pesan server.");
    } catch (e) {
      setNotice((e as Error).message);
    }
  }
  async function upload(file: File | undefined, cb: (s: string) => void) {
    if (!file) return;
    setBusy(true);
    try {
      const image = await imageData(file);
      setNotice("Foto siap disimpan.");
      cb(image);
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function saveProfilePhoto(avatarUrl: string) {
    const result = await editAccount(u, account.id, {
      name: account.name,
      email: account.email,
      phone: account.phone,
      avatarUrl,
    });
    if (result.success) {
      setProfilePhoto(avatarUrl);
      p.onRefresh();
      setNotice("Foto profil tersimpan dan tampil di header akun terkait.");
    } else setNotice(result.error || "Foto gagal disimpan.");
  }
  function decision(o: UnifiedOrder, accept: boolean) {
    attempt(() => {
      if (accept && u.role === "driver" && availability[u.id] === false)
        throw Error("Aktifkan status online sebelum menerima pesanan.");
      const updated = decideOrder(o, u, accept);
      p.setOrders((old) => old.map((x) => (x.id === o.id ? updated : x)));
    }, accept
      ? "Keputusan gagal disimpan di server — status pesanan tidak berubah. Silakan coba lagi."
      : "Pembatalan gagal disimpan di server — pesanan kembali ke status sebelumnya dan TIDAK batal. Silakan coba batalkan lagi.");
  }
  function status(o: UnifiedOrder, value: UnifiedOrder["status"]) {
    attempt(() => {
      if (!ownsOrder(u, o) || (u.role === "driver" && o.driverId !== u.id))
        throw Error("Terima pesanan sebelum memperbarui statusnya.");
      if (o.paymentState === "pending" && value !== "cancelled")
        throw Error("Pembayaran belum selesai.");
      p.setOrders((old) =>
        old.map((x) =>
          x.id === o.id
            ? {
                ...x,
                status: value,
                events: [
                  ...(x.events || []),
                  {
                    at: new Date().toISOString(),
                    actor: u.name,
                    action: statuses[value],
                  },
                ],
              }
            : x,
        ),
      );
    }, value === "cancelled"
      ? "Pembatalan gagal disimpan di server — pesanan kembali ke status sebelumnya dan TIDAK batal. Silakan coba batalkan lagi."
      : "Perubahan status gagal disimpan di server — status pesanan tidak berubah. Silakan coba lagi.");
  }
  async function saveProduct(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (
      !currentStore ||
      (!admin &&
        (currentStore.id !== u.id || currentStore.storeId !== u.storeId))
    ) {
      setNotice("Akses toko ditolak.");
      return;
    }
    if (
      editing &&
      (!canManageProduct(u, editing) ||
        storeOwner(editing) !== currentStore.storeId)
    ) {
      setNotice("Produk bukan milik toko terpilih.");
      return;
    }
    const form = e.currentTarget;
              const d = new FormData(form);
    const price = Number(d.get("price"));
    const stock = Number(d.get("stock"));
    if (
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isInteger(stock) ||
      stock < 0
    ) {
      setNotice("Harga harus positif dan stok harus bilangan bulat.");
      return;
    }
    const common = {
      id: editing?.id || crypto.randomUUID(),
      name: String(d.get("name")).trim(),
      description: String(d.get("description")),
      price,
      stock,
      category: String(d.get("category")),
      imageUrl: productPhoto || editing?.imageUrl,
      originalPrice: undefined,
      discountPercent: undefined,
    };
    if (currentStore.storeType === "food") {
      const item: MenuItem = {
        ...editing,
        ...common,
        restaurantId: currentStore.storeId!,
        restaurantName: currentStore.storeName || currentStore.name,
      };
      p.setFood((old) =>
        editing
          ? old.map((x) =>
              x.id === item.id && storeOwner(x) === currentStore.storeId
                ? item
                : x,
            )
          : [item, ...old],
      );
    } else {
      const item: MarketProduct = {
        rating: 0,
        salesCount: 0,
        ...editing,
        ...common,
        sellerId: currentStore.storeId!,
        sellerName: currentStore.storeName || currentStore.name,
      };
      p.setProducts((old) =>
        editing
          ? old.map((x) =>
              x.id === item.id && storeOwner(x) === currentStore.storeId
                ? item
                : x,
            )
          : [item, ...old],
      );
    }
    if(!(await flush())){setNotice("Produk gagal disimpan di server.");return;}
    setEditing(null);
    setProductPhoto("");
    form.reset();
    setNotice("Produk tersimpan dan katalog diperbarui.");
  }
  // v2.6.20: panel Kendali lama HANYA untuk buyer ("Halo, {nama}" +
  // pesanan/chat/voucher/pengaturan akun pembeli). Admin, merchant, dan
  // driver mengendalikan dari dashboard masing-masing — satu peran satu
  // akses kendali (lihat checklist parity di
  // ~/workspace/zeta-dashboards-v2.6.20/agent-redirect.md). Di aplikasi
  // utama mereka hanya melihat storefront, tanpa panel Kendali.
  // Login sudah me-redirect mereka ke dashboard (handleLoginSuccess di
  // App.tsx); gate ini menutup jalan kembali lewat buka / manual.
  if (u.role !== "buyer") return null;
  // S5 (revisi /akun 16 Nov 2026): panel akun HANYA dirender saat di
  // /akun* — App.tsx sudah mengganti gate ini berbasis rute (hanya
  // dirender bila pathname /akun*). Guard di sini lapis kedua: tab
  // layanan/beranda tidak pernah menampilkan panel akun.
  if (["home", "shop", "food", "transport", "send"].includes(tab)) return null;
  return (
    <section className="ops z-container" aria-label="Pusat aktivitas Zeta">
      <button
        type="button"
        className="ops-back-link"
        onClick={() => setTab("home")}
      >
        ← Kembali ke belanja
      </button>
      <div className="ops-heading">
        <div>
          {/* v2.6.20: hanya buyer yang sampai di sini (gate peran di atas),
              jadi heading selalu sapaan pembeli — judul "Kendali ..." lama
              sudah tidak ada lagi di aplikasi utama. */}
          <h1>{"Halo, " + u.name}</h1>
          <p>
            Pesanan, percakapan, dan kebutuhan akun Anda.
          </p>
        </div>
        {demoEnabled && (
        <button
          className="z-switch-account min-h-[44px]"
          onClick={() => setSwitcherOpen(true)}
        >
          Ganti akun
        </button>
        )}
        {demoEnabled && switcherOpen && (
          <AccountSwitcher
            accounts={p.accounts}
            user={u}
            onSwitch={p.onSwitch}
            onClose={() => setSwitcherOpen(false)}
          />
        )}
      </div>
      <nav id="ops-tabs-nav" className="ops-tabs" aria-label="Aktivitas" style={{ maskImage: "linear-gradient(to right, #000 88%, transparent 100%)", WebkitMaskImage: "linear-gradient(to right, #000 88%, transparent 100%)" }}>
        {[
          ["orders", "Pesanan & histori"],
          ["chat", "Chat"],
          ...(seller ? [["products", "Produk toko"]] : []),
          ["vouchers", "Voucher"],
          // FIX 7: entri navigasi halaman wishlist di nav /akun.
          ["wishlist", `Wishlist${p.favorites?.length ? ` (${p.favorites.length})` : ""}`],
          ["account", "Pengaturan"],
        ].map(([id, label]) => (
          <button
            key={id}
            className="min-h-[44px] shrink-0"
            aria-pressed={tab === id}
            onClick={() => {
              setTab(id);
              setNotice("");
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      {notice && (
        <p role="status" className="ops-notice">
          {notice}
        </p>
      )}
      {tab === "orders" && (
        <OrdersPanel user={u} accounts={p.accounts} admin={admin} orders={p.orders}
          filter={filter} setFilter={setFilter} availability={availability} setAvailability={setAvailability}
          decision={decision} status={status} onTrack={p.onTrack} onPay={p.onPay}
          setOrders={p.setOrders} setNotice={setNotice} statuses={statuses}
          returns={p.returns || []} onDecideReturn={p.onDecideReturn}
          onReorder={p.onReorder} onFileReturn={p.onFileReturn} onCreateTicket={p.onCreateTicket} />
      )}
      {tab === "wishlist" && (
        <WishlistPanel user={u} products={p.products} orders={p.orders}
          favorites={p.favorites || []}
          onToggleFavorite={p.onToggleFavorite || (() => {})}
          onAddToCart={p.onAddToCart || (() => {})}
          onDirectBuy={p.onDirectBuy || (() => {})}
          onOpenStore={p.onOpenStore || (() => {})}
          onReplyReview={p.onReplyReview || (() => {})}
          setNotice={setNotice} />
      )}
      {tab === "chat" && (
        <div data-zeta-chat-page>
          <ChatWorkspace key={u.id} user={u} accounts={p.accounts} />
        </div>
      )}
      {tab === "products" && seller && (
        <ProductsPanel user={u} stores={stores} currentStore={currentStore} setStoreId={setStoreId}
          editing={editing} setEditing={setEditing} productPhoto={productPhoto} setProductPhoto={setProductPhoto}
          upload={upload} saveProduct={saveProduct} food={p.food} products={p.products} busy={busy} />
      )}
      {tab === "vouchers" && (
        <VouchersPanel user={u} admin={admin} seller={seller} stores={stores} accounts={p.accounts}
          vouchers={p.vouchers} setVouchers={p.setVouchers} setNotice={setNotice} />
      )}
      {tab === "account" && (
        <AccountPanel user={u} admin={admin} account={account} accountId={accountId} setAccountId={setAccountId}
          accounts={p.accounts} profilePhoto={profilePhoto} upload={upload} saveProfilePhoto={saveProfilePhoto}
          setNotice={setNotice} onRefresh={p.onRefresh} busy={busy} transactions={p.transactions || []} />
      )}
    </section>
  );
}
export { PaymentDemo } from "./PaymentDemo";
