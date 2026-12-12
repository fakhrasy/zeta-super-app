/**
 * Log penolakan & percobaan terlarang (Fase 4) — event audit dengan
 * action "ditolak" (percobaan tulis yang ditolak server, misal PATCH
 * walletTx, 409, atau peran tidak diizinkan).
 */
import React, { useCallback, useEffect, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { LoadingState } from "../../../components/dashboard/LoadingState";
import { formatTanggalJam } from "../../format";
import { namaAkun } from "./helpers";

interface AuditEvent {
  id: number;
  actor_id: string;
  action: string;
  target: string;
  created_at: string;
}

export const LogPenolakanAdmin: React.FC = () => {
  const { accounts } = useDashboard();
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState("");

  const muat = useCallback(async () => {
    setMemuat(true);
    setGalat("");
    try {
      const res = await fetch("/api/audit?page=1&limit=200", { credentials: "same-origin" });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof j?.error === "string" ? j.error : "Gagal memuat log penolakan.");
      const semua: AuditEvent[] = Array.isArray(j.events) ? j.events : [];
      setEvents(semua.filter((e) => e.action === "ditolak"));
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Gagal memuat log penolakan.");
    } finally {
      setMemuat(false);
    }
  }, []);

  useEffect(() => {
    void muat();
  }, [muat]);

  return (
    <div className="space-y-4">
      <AlertBanner
        tone="info"
        title="200 event audit terbaru"
        message="Server mencatat setiap percobaan yang ditolak (403/422) dengan action “ditolak” dan target berisi path | pesan. Daftar ini hanya dari 200 event terbaru — percobaan lama tidak lagi terlihat."
      />
      {memuat ? (
        <LoadingState message="Memuat log penolakan…" />
      ) : galat ? (
        <AlertBanner tone="error" title="Gagal memuat log penolakan" message={galat} />
      ) : (
        <DataTable
          columns={[
            { key: "created_at", label: "Waktu", render: (r) => formatTanggalJam(r.created_at) },
            { key: "actor_id", label: "Aktor", render: (r) => namaAkun(accounts, r.actor_id) },
            { key: "target", label: "Yang ditolak (path | pesan)", render: (r) => String(r.target) },
          ]}
          rows={events.map((e) => ({ ...e, id: String(e.id) }))}
          searchFields={["target", "actor_id"]}
          searchPlaceholder="Cari path, pesan, atau aktor…"
          emptyTitle="Tidak ada percobaan terlarang"
          emptyMessage="Percobaan tulis yang ditolak server (misal ubah payout atau hapus pesanan) akan tercatat di sini."
        />
      )}
    </div>
  );
};
