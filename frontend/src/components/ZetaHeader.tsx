import React, { useEffect, useState } from "react";
import {
  Search,
  ShoppingBag,
  MapPin,
  ChevronDown,
  ArrowUpRight,
  UserRound,
  ListOrdered,
  Sun,
  Moon,
  Bell,
  LayoutDashboard,
} from "lucide-react";
import type { NotificationItem, ServiceModule, UserProfile, UserRole } from "../types";
import { JAKARTA_LOCATIONS } from "../utils/pricing";
import { serverState } from "../utils/server";
import { dashboardUrlForUser } from "../utils/auth";

interface Props {
  onDemoRoleChange?: (role: UserRole) => void;
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  activeModule: ServiceModule;
  onModuleChange: (module: ServiceModule) => void;
  cartCount: number;
  onOpenCart: () => void;
  activeOrderCount: number;
  onOpenOrders: () => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedCity: string;
  onSelectCity: (city: string) => void;
  currentUser: UserProfile | null;
  notifications?: NotificationItem[];
  onMarkRead?: (id: string) => void;
  onMarkAllRead?: () => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onLogout: () => void;
  onOpenTopUp: () => void;
  onOpenEditProfile?: () => void;
  /** true saat di /akun*: tidak ada tab layanan yang aktif, tombol
      "Pesanan" tampil aktif. */
  accountActive?: boolean;
  /** true saat di /akun/pengaturan (menu "Pengaturan akun" aktif). */
  accountSettingsActive?: boolean;
  /** Buka /akun/pengaturan, opsional scroll ke section (anchor id). */
  onOpenAccount?: (anchor?: string) => void;
}
const tabs: [ServiceModule, string][] = [
  ["all", "Untukmu"],
  ["market", "Belanja"],
  ["food", "Makanan"],
  // Motor/Mobil/Kirim digabung jadi satu tab "Transportasi" (satu halaman,
  // pemilih layanan di dalam halaman; "ride"/"car"/"send" tetap ada sebagai
  // mode awal saat masuk lewat kartu beranda).
  ["transport", "Transportasi"],
];
export function ZetaHeader(p: Props) {
  const [dark, setDark] = useState(
    () => document.documentElement.dataset.theme === "dark",
  );
  // "Ganti akun" hanya tampil saat mode demo aktif (flag `demo` dari bootstrap server).
  const [demoEnabled, setDemoEnabled] = useState(() => serverState().demo === true);
  useEffect(() => {
    const syncDemo = () => setDemoEnabled(serverState().demo === true);
    window.addEventListener("zeta-server-data", syncDemo);
    return () => window.removeEventListener("zeta-server-data", syncDemo);
  }, []);
  const changeTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    try {
      localStorage.setItem("zeta-theme", next ? "dark" : "light");
    } catch {}
  };
  const notifications = p.notifications || [];
  const unread = notifications.filter((n) => !n.read).length;
  const choose = (module: ServiceModule) => {
    p.onModuleChange(module);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  // Menu avatar: tutup <details> setelah item diklik (navigasi SPA
  // tidak menutupnya sendiri).
  const closeMenu = (e: React.MouseEvent) => {
    e.currentTarget.closest("details")?.removeAttribute("open");
  };
  return (
    <header className="z-header">
      <a className="z-skip" href="#main-content">
        Lewati ke konten
      </a>
      <div className="z-topline">
        <div className="z-container">
          <span>Belanja dan kebutuhan harian, dalam satu tempat.</span>
        </div>
      </div>
      <div className="z-container z-header-main">
        <button
          className="z-wordmark min-h-[44px]"
          aria-label="Zeta, kembali ke beranda"
          onClick={() => {
            p.onRoleChange("buyer");
            choose("all");
          }}
        >
          <img src="/images/zeta-logo.png" alt="Zeta" className="zeta-brand-logo" /><span className="zeta-brand-name" aria-hidden="true">eta</span>
        </button>
        <details className="z-location">
          <summary aria-label={`Lokasi layanan: ${p.selectedCity}. Pilih lokasi layanan`}>
            <MapPin size={18} />
            <span>
              <small>Lokasi layanan</small>
              <strong>{p.selectedCity}</strong>
            </span>
            <ChevronDown size={14} />
          </summary>
          <div className="z-popover">
            <p>Pilih area di Jakarta</p>
            {JAKARTA_LOCATIONS.map((loc) => (
              <button
                key={loc.id}
                onClick={(e) => {
                  p.onSelectCity(loc.name);
                  e.currentTarget.closest("details")?.removeAttribute("open");
                }}
              >
                {loc.name}
              </button>
            ))}
          </div>
        </details>
        <form
          className="z-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            // Dari /akun, cari apa pun harus pindah ke / dulu (modul
            // aktif sudah basi di halaman akun).
            if (p.accountActive) {
              choose("market");
              return;
            }
            // Di tab Makanan/Belanja pencarian tetap di modul itu; dari modul
            // lain (beranda, ride, dsb.) tetap ke hasil produk seperti dulu.
            if (p.activeModule !== "food" && p.activeModule !== "market")
              choose("market");
          }}
        >
          <Search size={19} />
          <input
            aria-label="Cari produk atau toko"
            placeholder={
              p.activeModule === "food"
                ? "Cari makanan atau resto di Zeta"
                : "Cari produk atau toko di Zeta"
            }
            value={p.searchQuery}
            onChange={(e) => {
              p.onSearchChange(e.target.value);
              // Mengetik di tab Makanan/Belanja tidak boleh memaksa pindah
              // modul — pencarian memfilter modul yang sedang dibuka.
              // Di /akun, App (handleSearchChange) yang memindahkan ke /
              // via replaceState; header tidak boleh memanggil
              // onModuleChange per ketikan (membanjiri riwayat).
              if (
                e.target.value &&
                !p.accountActive &&
                p.activeModule !== "food" &&
                p.activeModule !== "market"
              )
                p.onModuleChange("market");
            }}
          />
          {p.searchQuery && (
            <button
              type="button"
              onClick={() => p.onSearchChange("")}
              aria-label="Hapus pencarian"
            >
              Hapus
            </button>
          )}
          <button type="submit" className="z-search-submit min-h-[44px] min-w-[44px]" aria-label="Cari">
            <ArrowUpRight size={18} />
          </button>
        </form>
        <div className="z-header-actions">
          <button
            className="z-icon-button min-h-[44px] min-w-[44px]"
            onClick={changeTheme}
            aria-label={dark ? "Gunakan tema terang" : "Gunakan tema gelap"}
          >
            {dark ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <button
            className="z-icon-button z-cart-button min-h-[44px] min-w-[44px]"
            onClick={p.onOpenCart}
            aria-label={`Keranjang, ${p.cartCount} barang`}
          >
            <ShoppingBag size={22} />
            {p.cartCount > 0 && (
              <span className="z-counter">{p.cartCount}</span>
            )}
          </button>
          {p.currentUser && (
            <details className="z-account z-notif">
              <summary
                className="z-icon-button"
                aria-label={`Notifikasi, ${unread} belum dibaca`}
              >
                <Bell size={20} />
                {unread > 0 && (
                  <span className="z-counter">{unread > 99 ? "99+" : unread}</span>
                )}
              </summary>
              <div className="z-popover z-notif-popover">
                <p>Notifikasi</p>
                {unread > 0 && (
                  <button className="min-h-[44px]" onClick={() => p.onMarkAllRead?.()}>
                    Tandai semua dibaca
                  </button>
                )}
                {notifications.length === 0 && (
                  <p className="z-notif-empty">Belum ada notifikasi.</p>
                )}
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={"z-notif-item" + (n.read ? "" : " unread")}
                  >
                    <strong>{n.title}</strong>
                    <small>{n.body}</small>
                    <span>
                      {new Date(n.createdAt).toLocaleString("id-ID", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    {!n.read && (
                      <button className="min-h-[44px]" onClick={() => p.onMarkRead?.(n.id)}>
                        Tandai dibaca
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </details>
          )}
          {/* v2.6.20: jalan kembali ke dashboard untuk peran dashboard —
              panel Kendali lama di aplikasi utama sudah dihapus, jadi tanpa
              tombol ini mereka terjebak di storefront tanpa jalan ke satu-
              satunya akses kendali mereka. Buyer tidak melihat tombol ini. */}
          {p.currentUser && dashboardUrlForUser(p.currentUser) && (
            <button
              className="z-button z-login"
              onClick={() => {
                const url = dashboardUrlForUser(p.currentUser!);
                if (url) window.location.assign(url);
              }}
            >
              <LayoutDashboard size={17} />
              <span>Dashboard</span>
            </button>
          )}
          {p.currentUser ? (
            <details className="z-account">
              <summary className="z-avatar" aria-label="Menu akun">
                {p.currentUser.avatarUrl ? (
                  <img
                    className="z-header-avatar"
                    src={p.currentUser.avatarUrl}
                    alt="Foto profil"
                  />
                ) : (
                  p.currentUser.avatarInitials
                )}
              </summary>
              <div className="z-popover">
                <p className="z-menu-head">AKUN SAYA</p>
                <button
                  onClick={(e) => {
                    closeMenu(e);
                    (p.onOpenAccount || p.onOpenEditProfile)?.();
                  }}
                >
                  Profil saya
                </button>
                <button
                  aria-current={p.accountSettingsActive ? "page" : undefined}
                  className={p.accountSettingsActive ? "is-active" : undefined}
                  onClick={(e) => {
                    closeMenu(e);
                    (p.onOpenAccount || p.onOpenEditProfile)?.();
                  }}
                >
                  Pengaturan akun
                </button>
                <button
                  onClick={(e) => {
                    closeMenu(e);
                    p.onOpenAccount?.("akun-alamat");
                  }}
                >
                  Alamat tersimpan
                </button>
                <button
                  onClick={(e) => {
                    closeMenu(e);
                    p.onOpenAccount?.("akun-keamanan");
                  }}
                >
                  Keamanan &amp; kata sandi
                </button>
                <button
                  className="is-danger"
                  onClick={(e) => {
                    closeMenu(e);
                    p.onLogout();
                  }}
                >
                  Keluar
                </button>
              </div>
            </details>
          ) : (
            <button className="z-button z-login" onClick={p.onOpenLogin}>
              <UserRound size={17} />
              <span>Masuk</span>
            </button>
          )}
        </div>
      </div>
      {/* S8: pemilih lokasi disembunyikan CSS di bawah 1024px (.z-location
          display:none di zeta.css) sehingga hilang total di HP. Baris khusus
          mobile ini (lg:hidden, styling Tailwind sendiri — tanpa menyentuh
          CSS) mengembalikannya di bawah baris utama header. */}
      <div className="z-container lg:hidden">
        <details className="relative">
          <summary
            className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 py-1 text-sm [&::-webkit-details-marker]:hidden"
            aria-label={`Lokasi layanan: ${p.selectedCity}. Ketuk untuk memilih lokasi layanan`}
          >
            <MapPin size={18} aria-hidden="true" />
            <span className="min-w-0">
              <small className="block text-xs opacity-70">Lokasi layanan</small>
              <strong className="block truncate text-xs">{p.selectedCity}</strong>
            </span>
            <ChevronDown size={14} aria-hidden="true" />
          </summary>
          <div className="absolute left-0 top-full z-50 mt-1 w-64 rounded-xl border border-slate-200 bg-white p-2 text-slate-900 shadow-lg">
            <p className="px-2 py-1 text-xs font-semibold">Pilih area di Jakarta</p>
            {JAKARTA_LOCATIONS.map((loc) => (
              <button
                key={loc.id}
                type="button"
                className="block min-h-[44px] w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-slate-100"
                onClick={(e) => {
                  p.onSelectCity(loc.name);
                  e.currentTarget.closest("details")?.removeAttribute("open");
                }}
              >
                {loc.name}
              </button>
            ))}
          </div>
        </details>
      </div>
      <div className="z-container z-nav-row">
        {/* S8: nav mobile bisa di-scroll horizontal (sudah overflow-x:auto di
            CSS) tapi tanpa petunjuk — mask fade di tepi kanan + tombol yang
            tidak menyusut memberi affordance bahwa "Mobil"/"Kirim barang"
            ada di ujung scroll. */}
        <nav
          aria-label="Layanan Zeta"
          className="z-tabs min-w-0 flex-1"
          style={{ maskImage: "linear-gradient(to right, #000 88%, transparent 100%)", WebkitMaskImage: "linear-gradient(to right, #000 88%, transparent 100%)" }}
        >
          {tabs.map(([id, label]) => (
            <button
              key={id}
              className="min-h-[44px] shrink-0"
              aria-current={
                // Tab Transportasi aktif juga saat masuk lewat kartu beranda
                // (activeModule "ride"/"car"/"send" — mode awal halaman yang sama).
                !p.accountActive &&
                (id === "transport"
                  ? ["transport", "ride", "car", "send"].includes(
                      p.activeModule,
                    )
                  : p.activeModule === id)
                  ? "page"
                  : undefined
              }
              // R-2.1 (8 Des 2026): JANGAN panggil onRoleChange("buyer")
              // di sini. changeRole("buyer") = navigateActivity("home")
              // yang push "/" dulu sebelum choose() push URL seksi, jadi
              // tiap klik tab menyisipkan entri "/" hantu di riwayat:
              // [/, /belanja, /, /makanan, /, /transportasi] — Back dari
              // /transportasi mendarat di "/" (bukan /makanan), persis
              // seperti yang terverifikasi live di patch v2. navigateModule
              // sudah mengatur tampilan seksi sendiri (activity + modul),
              // jadi langkah "pulang dulu" itu murni redundan. Klik logo
              // (di atas) tetap memakai onRoleChange karena di sana "/"
              // memang tujuannya, bukan entri perantara.
              onClick={() => {
                choose(id);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="z-nav-extra">
          <button
            className={
              "z-text-button min-h-[44px]" +
              (p.accountActive ? " is-active" : "")
            }
            aria-current={p.accountActive ? "page" : undefined}
            onClick={p.onOpenOrders}
          >
            <ListOrdered size={16} />
            Pesanan
            {p.activeOrderCount > 0 && <span>({p.activeOrderCount})</span>}
          </button>
          {demoEnabled && (
          <details className="z-account">
            <summary>
              Ruang mitra <ChevronDown size={13} />
            </summary>
            <div className="z-popover">
              <p>Ganti akun</p>
              {(
                [
                  ["buyer", "Pembeli"],
                  ["merchant", "Penjual"],
                  ["driver", "Pengemudi"],
                  ["admin", "Admin"],
                ] as [UserRole, string][]
              ).map(([role, label]) => (
                <button
                  key={role}
                  aria-pressed={p.currentRole === role}
                  onClick={(e) => {
                    (p.onDemoRoleChange || p.onRoleChange)(role);
                    e.currentTarget.closest("details")?.removeAttribute("open");
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </details>
          )}
        </div>
      </div>
    </header>
  );
}
