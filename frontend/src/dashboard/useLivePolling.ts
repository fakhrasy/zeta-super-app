/**
 * useLivePolling — live layer dashboard (polling saja, tanpa
 * websocket/SSE — sesuai desain).
 *
 * - Poll GET /api/dashboard/bootstrap tiap 30 detik.
 * - Jeda saat tab tidak aktif (document.hidden); saat tab kembali
 *   terlihat, langsung refresh sekali.
 * - Tombol refresh manual lewat `refresh()`.
 * - `newOrderIds`: id order yang muncul sejak poll terakhir — dipakai
 *   LiveOrderFeed untuk badge "baru". Bersihkan dengan `clearNew()`
 *   setelah pengguna melihatnya.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchDashboardBootstrap } from "./api";
import type { DashboardBootstrap, ZetaRecord } from "./types";

export const LIVE_POLL_INTERVAL_MS = 30_000;

function idOrder(data: DashboardBootstrap): Set<string> {
  const orders = data.data["zeta-orders-v2"];
  const arr: ZetaRecord[] = Array.isArray(orders) ? orders : [];
  return new Set(arr.map((o) => String(o.id ?? "")).filter(Boolean));
}

export interface LivePolling {
  /** Muat ulang sekarang (tombol refresh manual). */
  refresh: () => Promise<void>;
  /** True saat sebuah poll/refresh sedang berjalan. */
  refreshing: boolean;
  /** Waktu poll sukses terakhir. */
  lastUpdated: Date | null;
  /** Id order yang muncul sejak poll terakhir. */
  newOrderIds: string[];
  /** Bersihkan daftar order baru (mis. setelah dilihat). */
  clearNew: () => void;
  /** Pesan error poll terakhir (null bila sukses). */
  error: string | null;
}

export function useLivePolling(
  onSnapshot: (next: DashboardBootstrap) => void,
  opts?: { intervalMs?: number; enabled?: boolean },
): LivePolling {
  const intervalMs = opts?.intervalMs ?? LIVE_POLL_INTERVAL_MS;
  const enabled = opts?.enabled ?? true;
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [newOrderIds, setNewOrderIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const onSnapshotRef = useRef(onSnapshot);
  onSnapshotRef.current = onSnapshot;
  const idsRef = useRef<Set<string> | null>(null);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setRefreshing(true);
    try {
      const res = await fetchDashboardBootstrap();
      if (!mountedRef.current) return;
      if (res.ok) {
        const prev = idsRef.current;
        const next = idOrder(res.data);
        if (prev) {
          const baru = [...next].filter((id) => !prev.has(id));
          if (baru.length) setNewOrderIds(baru);
        }
        idsRef.current = next;
        setLastUpdated(new Date());
        setError(null);
        onSnapshotRef.current(res.data);
      } else {
        setError(res.error.message);
      }
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const tick = () => {
      if (!document.hidden) void refresh();
    };
    const timer = window.setInterval(tick, intervalMs);
    const onVisible = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, intervalMs, refresh]);

  const clearNew = useCallback(() => setNewOrderIds([]), []);

  return { refresh, refreshing, lastUpdated, newOrderIds, clearNew, error };
}
