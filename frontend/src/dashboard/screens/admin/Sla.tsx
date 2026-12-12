/**
 * Pesanan terlambat / SLA (Fase 4) — batas dari pengaturan platform
 * (default: disiapkan > 30 menit, diantar > 60 menit). Durasi dihitung
 * dari statusHistory yang dicatat server: disiapkan = pending →
 * food_ready/packed/driver_assigned (per tipe), diantar =
 * driver_assigned → completed. Pesanan aktif yang sudah melewati batas
 * ditandai terlambat; pesanan lama tanpa riwayat status tampil tanpa
 * durasi (bukan angka karangan).
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { Tabs } from "../../../components/dashboard/Tabs";
import { formatAngka, formatTanggalJam } from "../../format";
import {
  daftar,
  durasiStatus,
  labelLayanan,
  namaAkun,
  namaTokoOrder,
  pengaturan,
  parseTanggal,
  statusSejak,
} from "./helpers";
import { OrderDetailDrawer } from "./OrderDetailDrawer";
import type { Baris } from "./helpers";

function targetSiap(type: string): string {
  if (type === "food") return "food_ready";
  if (type === "market") return "packed";
  return "driver_assigned";
}

const STATUS_SIAP = ["pending", "kitchen_preparing", "seller_confirmed"];
const STATUS_ANTAR = ["driver_assigned", "driver_arrived", "in_transit"];

interface BarisSla {
  o: Baris;
  siapMenit: number | null;
  antarMenit: number | null;
  terlambatSiap: boolean;
  terlambatAntar: boolean;
}

export const SlaAdmin: React.FC = () => {
  const { data, accounts, lastUpdated, navigate } = useDashboard();
  const [tab, setTab] = useState("terlambat");
  const [detailId, setDetailId] = useState<string | null>(null);

  const set = useMemo(() => pengaturan(data), [data]);
  const batasSiap = Number(set.slaPrepareMinutes ?? 30);
  const batasAntar = Number(set.slaDeliverMinutes ?? 60);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const baris: BarisSla[] = useMemo(() => {
    const now = new Date();
    return semuaOrder.map((o) => {
      const siapTarget = targetSiap(String(o.type));
      let siapMenit = durasiStatus(o, "pending", siapTarget);
      let antarMenit = durasiStatus(o, "driver_assigned", "completed");
      // Pesanan aktif: hitung dari status terakhir yang relevan sampai sekarang.
      if (siapMenit === null && STATUS_SIAP.includes(String(o.status))) {
        const sejak = statusSejak(o, "pending") ?? parseTanggal(o.createdAt);
        if (sejak) siapMenit = Math.round((now.getTime() - sejak.getTime()) / 60000);
      }
      if (antarMenit === null && STATUS_ANTAR.includes(String(o.status))) {
        const sejak = statusSejak(o, "driver_assigned");
        if (sejak) antarMenit = Math.round((now.getTime() - sejak.getTime()) / 60000);
      }
      const terlambatSiap = siapMenit !== null && siapMenit > batasSiap;
      const terlambatAntar = antarMenit !== null && antarMenit > batasAntar;
      return { o, siapMenit, antarMenit, terlambatSiap, terlambatAntar };
    });
  }, [semuaOrder, batasSiap, batasAntar]);

  const terlambat = useMemo(
    () => baris.filter((b) => b.terlambatSiap || b.terlambatAntar),
    [baris],
  );
  const tanpaRiwayat = useMemo(
    () => baris.filter((b) => b.siapMenit === null && b.antarMenit === null).length,
    [baris],
  );
  const rataSiap = useMemo(() => {
    const v = baris.map((b) => b.siapMenit).filter((x): x is number => x !== null);
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  }, [baris]);
  const rataAntar = useMemo(() => {
    const v = baris.map((b) => b.antarMenit).filter((x): x is number => x !== null);
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  }, [baris]);

  const tampil = useMemo(() => {
    const list =
      tab === "terlambat"
        ? terlambat
        : tab === "siap"
          ? baris.filter((b) => b.terlambatSiap)
          : tab === "antar"
            ? baris.filter((b) => b.terlambatAntar)
            : baris;
    return [...list]
      .sort((a, b) => (b.siapMenit ?? 0) + (b.antarMenit ?? 0) - ((a.siapMenit ?? 0) + (a.antarMenit ?? 0)))
      .map((b) => b.o);
  }, [tab, terlambat, baris]);

  const petaBaris = useMemo(() => {
    const m = new Map<string, BarisSla>();
    for (const b of baris) m.set(String(b.o.id), b);
    return m;
  }, [baris]);

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title={`Batas SLA saat ini: disiapkan > ${batasSiap} menit, diantar > ${batasAntar} menit`}
        message="Batas bisa diubah di Pengaturan platform. Durasi dihitung dari riwayat status server (statusHistory); pesanan lama tanpa riwayat tampil tanpa durasi."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Terlambat disiapkan"
          value={formatAngka(baris.filter((b) => b.terlambatSiap).length)}
          subtext={`batas ${batasSiap} menit`}
          tone={baris.some((b) => b.terlambatSiap) ? "bad" : undefined}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Terlambat diantar"
          value={formatAngka(baris.filter((b) => b.terlambatAntar).length)}
          subtext={`batas ${batasAntar} menit`}
          tone={baris.some((b) => b.terlambatAntar) ? "bad" : undefined}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Rata-rata waktu disiapkan"
          value={rataSiap === null ? "—" : `${formatAngka(rataSiap)} menit`}
          subtext="dari pesanan yang durasinya tercatat"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Rata-rata waktu antar"
          value={rataAntar === null ? "—" : `${formatAngka(rataAntar)} menit`}
          subtext="dari pesanan yang durasinya tercatat"
          updatedAt={lastUpdated}
        />
      </div>

      {tanpaRiwayat > 0 ? (
        <AlertBanner
          tone="warning"
          title={`${formatAngka(tanpaRiwayat)} pesanan tanpa riwayat status`}
          message="Pesanan-pesanan ini dibuat sebelum pencatatan statusHistory, jadi durasinya tidak bisa dihitung dan tidak ditandai terlambat."
        />
      ) : null}

      <Tabs
        tabs={[
          { value: "terlambat", label: "Terlambat", count: terlambat.length },
          { value: "siap", label: "Terlambat disiapkan", count: baris.filter((b) => b.terlambatSiap).length },
          { value: "antar", label: "Terlambat diantar", count: baris.filter((b) => b.terlambatAntar).length },
          { value: "semua", label: "Semua", count: baris.length },
        ]}
        value={tab}
        onChange={setTab}
      />

      <DataTable
        columns={[
          { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
          { key: "type", label: "Layanan", render: (r) => labelLayanan(r.type) },
          { key: "storeIds", label: "Merchant", render: (r) => namaTokoOrder(accounts, r) },
          { key: "driverId", label: "Driver", render: (r) => (r.driverId ? namaAkun(accounts, r.driverId) : "—") },
          {
            key: "siap",
            label: "Disiapkan",
            align: "right",
            render: (r) => {
              const b = petaBaris.get(String(r.id));
              if (!b || b.siapMenit === null) return "—";
              return (
                <span className={b.terlambatSiap ? "font-semibold text-[#DC2626]" : ""}>
                  {formatAngka(b.siapMenit)} mnt
                </span>
              );
            },
          },
          {
            key: "antar",
            label: "Diantar",
            align: "right",
            render: (r) => {
              const b = petaBaris.get(String(r.id));
              if (!b || b.antarMenit === null) return "—";
              return (
                <span className={b.terlambatAntar ? "font-semibold text-[#DC2626]" : ""}>
                  {formatAngka(b.antarMenit)} mnt
                </span>
              );
            },
          },
          { key: "status", label: "Status", render: (r) => <StatusBadge status={String(r.status)} /> },
          { key: "createdAt", label: "Dibuat", render: (r) => formatTanggalJam(r.createdAt) },
        ]}
        rows={tampil}
        searchFields={["code", "customerName"]}
        searchPlaceholder="Cari kode atau pembeli…"
        onSelect={(r) => setDetailId(String(r.id))}
        emptyTitle={tab === "terlambat" ? "Tidak ada pesanan terlambat" : "Belum ada data SLA"}
        emptyMessage={
          tab === "terlambat"
            ? "Semua pesanan masih dalam batas SLA."
            : "Pesanan dengan riwayat status akan muncul di sini."
        }
      />
      <button
        type="button"
        onClick={() => navigate("/dashboard/admin/pengaturan")}
        className="text-sm font-semibold text-[var(--dash-accent)] hover:underline"
      >
        Ubah batas SLA di Pengaturan platform
      </button>

      <OrderDetailDrawer orderId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
