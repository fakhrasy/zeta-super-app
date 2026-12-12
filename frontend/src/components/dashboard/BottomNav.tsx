/**
 * BottomNav — navigasi bawah 5 tombol untuk driver/HP (ala Zeta Hijau,
 * v2.6.20): latar putih, ikon abu-abu, aktif hijau #0E6B4F. Selalu
 * terlihat di bawah 1024px, bisa ditekan dengan jempol, tombol
 * minimal 56px. Di desktop disembunyikan (sidebar yang jalan).
 * Bila rute kurang dari 5, tampilkan yang ada; bila lebih, tampilkan
 * 5 pertama — layar lain tetap bisa dibuka lewat menu lain.
 */
import React from "react";
import type { DashboardRoute } from "../../dashboard/types";

export interface BottomNavProps {
  routes: DashboardRoute[];
  activePath: string;
  onNavigate: (path: string) => void;
  /** Badge angka di atas ikon (mis. pesanan masuk) — dari data asli. */
  badges?: Record<string, number>;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  routes,
  activePath,
  onNavigate,
  badges,
}) => {
  const items = routes.slice(0, 5);
  if (items.length === 0) return null;
  return (
    <nav
      aria-label="Navigasi bawah"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--dash-border)] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((r) => {
          const Icon = r.icon;
          const aktif = activePath === r.path;
          const badge = badges?.[r.path] ?? 0;
          // FIX2 BUG-2: label pendek (shortLabel) + rantai min-w-0 agar
          // label panjang tidak memaksa lebar minimum grid melewati
          // viewport 390px pada zoom 150% (layout 260px). truncate
          // butuh min-width 0 di li, button, dan span label.
          const label = r.shortLabel ?? r.label;
          return (
            <li key={r.path} className="min-w-0">
              <button
                type="button"
                aria-current={aktif ? "page" : undefined}
                onClick={() => onNavigate(r.path)}
                className={`relative flex min-h-[56px] w-full min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden px-1 py-2 text-[10px] font-semibold ${
                  aktif ? "text-[var(--dash-accent)]" : "text-[var(--dash-label)]"
                }`}
              >
                <span className="relative shrink-0">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {badge > 0 ? (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white">
                      {badge > 99 ? "99+" : badge}
                    </span>
                  ) : null}
                </span>
                <span className="w-full min-w-0 truncate text-center">{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
