/**
 * DashboardLayout — kerangka semua dashboard (ala Zeta Hijau, v2.6.20):
 * sidebar hijau ZETA di kiri, konten kanan di atas latar kertas hangat —
 * judul halaman + subjudul di kiri, kolom pencarian di tengah, lonceng
 * notifikasi + avatar di kanan; header putih translusen. Di bawah
 * 1024px: satu kolom + BottomNav; di bawah 768px semua dashboard
 * satu kolom.
 */
import React from "react";
import { Bell, Menu, Search } from "lucide-react";
import type { DashboardRoute, DashboardUser } from "../../dashboard/types";
import { Sidebar } from "./Sidebar";
import { BottomNav } from "./BottomNav";
import { AvatarCard } from "./AvatarCard";

export interface DashboardLayoutProps {
  routes: DashboardRoute[];
  activePath: string;
  onNavigate: (path: string) => void;
  title: string;
  subtitle?: string;
  /** Tombol aksi di kanan judul (mis. ExportButton). */
  actions?: React.ReactNode;
  user: DashboardUser;
  heading?: string;
  /** Badge angka BottomNav (mis. pesanan masuk baru). */
  badges?: Record<string, number>;
  /** Jumlah notifikasi belum dibaca — dari data asli; 0 = tanpa badge. */
  unreadNotifications?: number;
  onBellClick?: () => void;
  onLogout: () => void;
  /** Slot di atas konten (mis. saklar online/offline driver). */
  topSlot?: React.ReactNode;
  /**
   * Pencarian global di header (ala Zeta Hijau). Opsional — bila tidak
   * diisi, kolom pencarian DISEMBUNYIKAN (kotak pencarian mati lebih
   * buruk daripada tidak ada). Bila diisi, Enter meneruskan query ke
   * handler ini (DashboardApp mengarahkannya ke layar pencarian /
   * daftar pesanan peran itu lewat `?q=`).
   */
  onHeaderSearch?: (query: string) => void;
  headerSearchPlaceholder?: string;
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  routes,
  activePath,
  onNavigate,
  title,
  subtitle,
  actions,
  user,
  heading,
  badges,
  unreadNotifications = 0,
  onBellClick,
  onLogout,
  topSlot,
  onHeaderSearch,
  headerSearchPlaceholder,
  children,
}) => {
  const [menuTerbuka, setMenuTerbuka] = React.useState(false);
  const [pencarian, setPencarian] = React.useState("");
  const mainRef = React.useRef<HTMLElement | null>(null);
  /**
   * Tujuan chip profil header, diturunkan dari registry peran itu:
   * rute berlabel "Profil…" bila ada (admin "Profil saya", driver
   * "Profil & kendaraan"); toko/toko-makanan tidak punya rute Profil
   * sendiri — profilnya seksi "Profil akun" di "Pengaturan toko".
   */
  const tujuanProfil =
    routes.find((r) => r.label.startsWith("Profil"))?.path ??
    routes.find((r) => r.label === "Pengaturan toko")?.path;
  // Shell setinggi viewport: <main> yang scroll, bukan dokumen — tiap
  // pindah menu, scroll konten reset ke atas.
  React.useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activePath]);
  return (
    <div className="dash flex h-dvh overflow-hidden bg-[var(--dash-page)] text-[var(--dash-text)]">
      <Sidebar
        routes={routes}
        activePath={activePath}
        onNavigate={onNavigate}
        userName={user.name}
        userSubtitle={user.storeName ?? user.role}
        avatarUrl={user.avatarUrl}
        initials={user.avatarInitials}
        onLogout={onLogout}
        heading={heading}
      />
      {/* Drawer menu di HP: sidebar yang sama, dibuka lewat tombol menu. */}
      {menuTerbuka ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-label="Menu dashboard">
          <button
            type="button"
            aria-label="Tutup menu"
            onClick={() => setMenuTerbuka(false)}
            className="absolute inset-0 h-full w-full bg-black/40"
          />
          <div className="absolute left-0 top-0 h-full w-64 bg-[var(--dash-sidebar)]">
            <Sidebar
              routes={routes}
              activePath={activePath}
              onNavigate={(p) => {
                setMenuTerbuka(false);
                onNavigate(p);
              }}
              userName={user.name}
              userSubtitle={user.storeName ?? user.role}
              avatarUrl={user.avatarUrl}
              initials={user.avatarInitials}
              onLogout={onLogout}
              heading={heading}
              alwaysVisible
            />
          </div>
        </div>
      ) : null}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="z-30 shrink-0 border-b border-[var(--dash-border)] bg-white/95 backdrop-blur">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
            <button
              type="button"
              aria-label="Buka menu"
              onClick={() => setMenuTerbuka(true)}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-[var(--dash-text)] hover:bg-[var(--dash-page)] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-xl font-bold leading-tight tracking-tight">
                {title}
              </h1>
              {subtitle ? (
                <p className="truncate text-sm text-[var(--dash-label)]">{subtitle}</p>
              ) : null}
            </div>
            {/* Pencarian header ala Zeta Hijau: di tengah, disembunyikan di HP
                dan bila tidak ada handler (jangan tampilkan kotak mati). */}
            {onHeaderSearch ? (
              <form
                role="search"
                className="hidden min-w-0 flex-1 justify-center md:flex"
                onSubmit={(e) => {
                  e.preventDefault();
                  onHeaderSearch(pencarian.trim());
                }}
              >
                <label className="relative w-full max-w-md">
                  <span className="sr-only">Cari di dashboard</span>
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dash-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={pencarian}
                    onChange={(e) => setPencarian(e.target.value)}
                    placeholder={
                      headerSearchPlaceholder ??
                      "Cari pesanan, pelanggan, produk…"
                    }
                    className="h-10 w-full rounded-lg border border-[var(--dash-border)] bg-white pl-9 pr-3 text-sm text-[var(--dash-text)] outline-none placeholder:text-[var(--dash-muted)] focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
                  />
                </label>
              </form>
            ) : null}
            {actions}
            <button
              type="button"
              aria-label={
                unreadNotifications > 0
                  ? `Notifikasi, ${unreadNotifications} belum dibaca`
                  : "Notifikasi"
              }
              onClick={onBellClick}
              className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--dash-text)] hover:bg-[var(--dash-page)]"
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
              {unreadNotifications > 0 ? (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--dash-accent)] px-1 text-[10px] font-bold text-white">
                  {unreadNotifications > 99 ? "99+" : unreadNotifications}
                </span>
              ) : null}
            </button>
            {tujuanProfil ? (
              <button
                type="button"
                aria-label="Profil akun"
                onClick={() => onNavigate(tujuanProfil)}
                className="hidden shrink-0 cursor-pointer rounded-lg p-1 transition-colors hover:bg-[var(--dash-page)] sm:block"
              >
                <AvatarCard
                  name={user.name}
                  avatarUrl={user.avatarUrl}
                  initials={user.avatarInitials}
                  subtitle={user.storeName ?? user.role}
                />
              </button>
            ) : (
              <span className="hidden shrink-0 sm:block">
                <AvatarCard
                  name={user.name}
                  avatarUrl={user.avatarUrl}
                  initials={user.avatarInitials}
                  subtitle={user.storeName ?? user.role}
                />
              </span>
            )}
          </div>
        </header>
        <main
          ref={mainRef}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          <div className="mx-auto w-full max-w-6xl px-4 pb-24 pt-5 sm:px-6 lg:pb-10">
            {topSlot}
            {children}
          </div>
        </main>
      </div>
      <BottomNav routes={routes} activePath={activePath} onNavigate={onNavigate} badges={badges} />
    </div>
  );
};
