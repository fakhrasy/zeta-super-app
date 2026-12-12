/**
 * Kesehatan sistem (Fase 4) — status aplikasi, versi, pengguna, ukuran
 * database, dan jumlah tiap koleksi, langsung dari GET /api/health.
 */
import React, { useEffect, useMemo, useState } from "react";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { LoadingState } from "../../../components/dashboard/LoadingState";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { formatAngka, formatTanggalJam } from "../../format";
import { formatUkuran } from "./helpers";

interface Health {
  success?: boolean;
  status?: string;
  app?: string;
  version?: string;
  time?: string;
  users?: number;
  collections?: Record<string, number>;
  auditEvents?: number;
  dbSizeBytes?: number;
}

export const KesehatanAdmin: React.FC = () => {
  const [health, setHealth] = useState<Health | null>(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState("");

  useEffect(() => {
    let aktif = true;
    (async () => {
      try {
        const res = await fetch("/api/health", { credentials: "same-origin" });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error("Server tidak merespons endpoint kesehatan.");
        if (aktif) setHealth(j as Health);
      } catch (e) {
        if (aktif) setGalat(e instanceof Error ? e.message : "Gagal memuat status kesehatan.");
      } finally {
        if (aktif) setMemuat(false);
      }
    })();
    return () => {
      aktif = false;
    };
  }, []);

  const koleksi = useMemo(
    () =>
      health?.collections
        ? Object.entries(health.collections)
            .map(([nama, jumlah]) => ({ id: nama, nama, jumlah }))
            .sort((a, b) => b.jumlah - a.jumlah)
        : [],
    [health],
  );

  if (memuat) return <LoadingState message="Memeriksa kesehatan sistem…" />;

  return (
    <div className="space-y-5">
      {galat ? (
        <AlertBanner tone="error" title="Tidak bisa memuat status kesehatan" message={galat} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <KpiCard label="Status" value={String(health?.status ?? "—")} subtext={`${String(health?.app ?? "ZETA")} v${String(health?.version ?? "—")}`} />
            <KpiCard label="Pengguna terdaftar" value={formatAngka(health?.users ?? 0)} subtext="akun di database" />
            <KpiCard label="Ukuran database" value={formatUkuran(health?.dbSizeBytes ?? 0)} subtext={`${formatAngka(health?.auditEvents ?? 0)} event audit tercatat`} />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={health?.status === "ok" ? "paid" : "pending"} label={health?.status === "ok" ? "Sistem OK" : "Perlu diperiksa"} />
            {health?.time ? (
              <span className="text-sm text-[var(--dash-label)]">Diperiksa {formatTanggalJam(health.time)}</span>
            ) : null}
          </div>

          <DataTable
            columns={[
              { key: "nama", label: "Koleksi", render: (r) => <span className="font-mono text-sm">{r.nama}</span> },
              { key: "jumlah", label: "Jumlah record", align: "right", render: (r) => formatAngka(r.jumlah) },
            ]}
            rows={koleksi}
            searchFields={["nama"]}
            searchPlaceholder="Cari nama koleksi…"
            emptyTitle="Tidak ada data koleksi"
            emptyMessage="Endpoint kesehatan tidak mengembalikan rincian koleksi."
          />
        </>
      )}
    </div>
  );
};
