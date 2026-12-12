/**
 * Sidebar — menu hijau gelap dashboard (ala Zeta Hijau, v2.6.20): latar hijau gelap
 * #0A4A36, teks #CBD5E1, menu aktif pil hijau #0E6B4F dengan teks putih,
 * tanpa aksen oranye. Logo ZETA + nama akun di atas, tombol keluar di
 * bawah. Label kelompok memakai nilai route.group apa adanya (hanya
 * tampil huruf kapital lewat CSS). Di bawah 1024px sidebar
 * disembunyikan — navigasi pindah ke BottomNav.
 */
import React from "react";
import { LogOut } from "lucide-react";
import type { DashboardRoute } from "../../dashboard/types";
import { AvatarCard } from "./AvatarCard";

export interface SidebarProps {
  routes: DashboardRoute[];
  activePath: string;
  onNavigate: (path: string) => void;
  userName: string;
  userSubtitle: string;
  avatarUrl?: string | null;
  initials?: string;
  onLogout: () => void;
  /** Judul kecil di atas menu, mis. "Dashboard Admin". */
  heading?: string;
  /** True bila dipakai di dalam drawer HP (selalu terlihat). */
  alwaysVisible?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  routes,
  activePath,
  onNavigate,
  userName,
  userSubtitle,
  avatarUrl,
  initials,
  onLogout,
  heading = "Dashboard ZETA",
  alwaysVisible = false,
}) => {
  const groups = new Map<string, DashboardRoute[]>();
  routes.forEach((r) => {
    const g = r.group ?? "";
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(r);
  });
  return (
    <aside
      className={`${
        alwaysVisible ? "flex h-full" : "hidden lg:flex"
      } w-64 shrink-0 flex-col bg-[var(--dash-sidebar)] text-white`}
      aria-label="Menu dashboard"
    >
      <div className="flex items-center gap-2.5 px-5 pb-4 pt-5">
        <img
          src="/images/zeta-logo.png"
          alt=""
          className="h-9 w-9 object-contain"
        />
        <div className="min-w-0">
          <p className="truncate text-lg font-bold leading-tight tracking-tight text-white">
            ZETA
          </p>
          <p className="truncate text-xs text-[var(--dash-sidebar-group)]">{heading}</p>
        </div>
      </div>
      <nav className="dash-sidebar-nav min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {[...groups.entries()].map(([group, items]) => (
          <div key={group || "utama"} className="mt-2">
            {group ? (
              <p className="px-3 pb-1.5 pt-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--dash-sidebar-group)]">
                {group}
              </p>
            ) : null}
            <ul className="space-y-1">
              {items.map((r) => {
                const Icon = r.icon;
                const aktif =
                  activePath === r.path ||
                  (r.path !== "/dashboard/admin" &&
                    r.path !== "/dashboard/toko" &&
                    r.path !== "/dashboard/driver" &&
                    activePath.startsWith(r.path + "/"));
                return (
                  <li key={r.path}>
                    <button
                      type="button"
                      aria-current={aktif ? "page" : undefined}
                      onClick={() => onNavigate(r.path)}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                        aktif
                          ? "bg-[var(--dash-sidebar-active)] text-[var(--dash-sidebar-text-active)]"
                          : "text-[var(--dash-sidebar-text)] hover:bg-[var(--dash-sidebar-hover)] hover:text-white"
                      }`}
                    >
                      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{r.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {routes.length === 0 ? (
          <p className="px-3 pt-4 text-sm leading-relaxed text-white/60">
            Menu layar akan muncul di sini setelah agen layar mengisi
            registry peran ini.
          </p>
        ) : null}
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
          <AvatarCard
            name={userName}
            avatarUrl={avatarUrl}
            initials={initials}
            subtitle={userSubtitle}
            size="sm"
            tone="dark"
          />
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="mt-2 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-[var(--dash-sidebar-text)] transition-colors hover:bg-[var(--dash-sidebar-hover)] hover:text-white"
        >
          <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
          Keluar
        </button>
      </div>
    </aside>
  );
};
