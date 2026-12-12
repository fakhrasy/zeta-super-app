/**
 * DashboardContext — data bootstrap + navigasi untuk semua layar.
 * Diisi DashboardApp dari GET /api/dashboard/bootstrap (satu-satunya
 * sumber data dashboard; terfilter per peran di server).
 */
import React, { createContext, useContext } from "react";
import type {
  DashboardBootstrap,
  DashboardRole,
  DashboardSlug,
  DashboardUser,
  ZetaRecord,
} from "./types";

export interface DashboardContextValue {
  bootstrap: DashboardBootstrap;
  slug: DashboardSlug;
  role: DashboardRole;
  user: DashboardUser;
  /** Akun counterparty teredaksi (lihat API-CONTRACT §3.1). */
  accounts: DashboardUser[];
  /** Akses koleksi terfilter (array; MAPS berupa object). */
  data: Record<string, ZetaRecord[] | Record<string, ZetaRecord>>;
  /** Waktu pembaruan terakhir (polling / refresh manual). */
  lastUpdated: Date;
  /** True saat refresh/poll sedang berjalan. */
  refreshing: boolean;
  /** Muat ulang bootstrap (manual). */
  refresh: () => Promise<void>;
  /** Perbarui snapshot di context (dipakai useLivePolling). */
  setSnapshot: (next: DashboardBootstrap) => void;
  /** Id order yang muncul sejak poll terakhir (badge "baru"). */
  newOrderIds: string[];
  /** Bersihkan daftar order baru (setelah dilihat). */
  clearNew: () => void;
  /** Navigasi SPA di dalam dashboard (pushState, tanpa reload). */
  navigate: (path: string) => void;
  currentPath: string;
}

const Ctx = createContext<DashboardContextValue | null>(null);

export const DashboardProvider: React.FC<{
  value: DashboardContextValue;
  children: React.ReactNode;
}> = ({ value, children }) => <Ctx.Provider value={value}>{children}</Ctx.Provider>;

export function useDashboard(): DashboardContextValue {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useDashboard harus dipakai di dalam DashboardApp");
  return ctx;
}

/** Ambil koleksi sebagai array (MAPS diubah jadi array nilai). */
export function koleksiArray(
  data: DashboardContextValue["data"],
  key: string,
): ZetaRecord[] {
  const v = data[key];
  if (!v) return [];
  return Array.isArray(v) ? v : Object.values(v);
}

/** Cari akun (diri/counterparty) berdasarkan id. */
export function cariAkun(
  accounts: DashboardUser[],
  id: string | undefined | null,
): DashboardUser | undefined {
  if (!id) return undefined;
  return accounts.find((a) => a.id === id);
}
