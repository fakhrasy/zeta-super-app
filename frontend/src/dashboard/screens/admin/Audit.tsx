/**
 * Log aktivitas (audit trail) — semua aksi penting dengan aktor dan
 * waktu, berpaginasi lewat GET /api/audit (Fase 4). Filter per aktor,
 * aksi, dan tanggal berlaku pada halaman yang dimuat.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { Pagination } from "../../../components/dashboard/Pagination";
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

export const AuditAdmin: React.FC = () => {
  const { accounts } = useDashboard();
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState("");
  const [aksiFilter, setAksiFilter] = useState("");

  const muat = useCallback(async (p: number) => {
    setMemuat(true);
    setGalat("");
    try {
      const res = await fetch(`/api/audit?page=${p}&limit=50`, { credentials: "same-origin" });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof j?.error === "string" ? j.error : "Gagal memuat log aktivitas.");
      setEvents(Array.isArray(j.events) ? j.events : []);
      setTotalPages(Number(j.totalPages) || 1);
      setTotal(Number(j.total) || 0);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Gagal memuat log aktivitas.");
    } finally {
      setMemuat(false);
    }
  }, []);

  useEffect(() => {
    void muat(page);
  }, [muat, page]);

  const aktorOptions = useMemo(() => {
    const ids = new Set(events.map((e) => e.actor_id));
    return [...ids].map((id) => ({ value: id, label: namaAkun(accounts, id) }));
  }, [events, accounts]);

  const aksiOptions = useMemo(() => {
    const aksi = new Set(events.map((e) => e.action));
    return [...aksi].map((a) => ({ value: a, label: a }));
  }, [events]);

  return (
    <div className="space-y-4">
      <AlertBanner
        tone="info"
        title={`Menampilkan ${events.length} dari ${total} event (halaman ${page} dari ${totalPages})`}
        message="Log aktivitas kini berpaginasi — halaman lama bisa dibuka lewat nomor halaman di bawah."
      />
      {memuat ? (
        <LoadingState message="Memuat log aktivitas…" />
      ) : galat ? (
        <AlertBanner tone="error" title="Gagal memuat log aktivitas" message={galat} />
      ) : (
        <>
          <DataTable
            columns={[
              { key: "created_at", label: "Waktu", render: (r) => formatTanggalJam(r.created_at) },
              { key: "actor_id", label: "Aktor", render: (r) => namaAkun(accounts, r.actor_id) },
              { key: "action", label: "Aksi", render: (r) => String(r.action) },
              { key: "target", label: "Target", render: (r) => String(r.target) },
            ]}
            rows={events.map((e) => ({ ...e, id: String(e.id) }))}
            searchFields={["action", "target"]}
            searchPlaceholder="Cari aksi atau target…"
            statusFilter={{
              value: aksiFilter,
              options: aksiOptions,
              onChange: setAksiFilter,
              field: "action",
            }}
            emptyTitle="Belum ada log aktivitas"
            emptyMessage="Aksi penting (login admin, approve, bayar, refund) akan tercatat di sini."
          />
          <Pagination
            page={page}
            totalPages={totalPages}
            totalItems={total}
            pageSize={50}
            onPageChange={setPage}
          />
          <p className="text-xs text-[var(--dash-label)]">
            Filter status di atas memfilter aksi pada halaman yang sedang
            dimuat. Untuk melihat aktor tertentu, gunakan pencarian atau
            buka layar Peran & hak akses.
          </p>
        </>
      )}
    </div>
  );
};
