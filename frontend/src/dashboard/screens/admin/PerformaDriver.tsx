/**
 * Performa driver — penyelesaian pesanan, total ongkir/tarif yang
 * diterima (payout driver), rating, status online, dan tingkat
 * pembatalan. Driver yang sering batal atau mangkir terlihat dari
 * angka-angkanya.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { useToast } from "../../../components/dashboard/Toast";
import { formatRupiah, formatAngka } from "../../format";
import { daftar, namaAkun, patchAdmin } from "./helpers";
import { UserDetailDrawer } from "./UserDetailDrawer";

export const PerformaDriverAdmin: React.FC = () => {
  const { data, accounts, lastUpdated, refresh, setSnapshot } = useDashboard();
  const toast = useToast();
  const [detailId, setDetailId] = useState<string | null>(null);
  const [sibukId, setSibukId] = useState<string | null>(null);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const roster = useMemo(() => daftar(data, "zeta-drivers-v2"), [data]);
  // Peta ketersediaan mentah (zeta-driver-availability-v2, MAP key = id
  // driver) — sumber kebenaran saklar online driver, ditulis bersama
  // roster.isOnline oleh saklar driver sendiri (OnlineSwitch).
  const availability = useMemo(() => {
    const v = data["zeta-driver-availability-v2"];
    if (!v || Array.isArray(v)) return {} as Record<string, boolean>;
    return v as unknown as Record<string, boolean>;
  }, [data]);

  /**
   * Saklar online/offline admin (F-A3, v2.6.20 fix round): panel Kendali
   * lama mengizinkan admin mengubah status driver mana pun; dashboard
   * sebelumnya hanya driver sendiri yang bisa. Menulis DUA tempat
   * sekaligus seperti saklar driver (roster.isOnline + MAP ketersediaan)
   * — server mengizinkan admin menulis keduanya (authorize(): MAPS
   * boleh admin; roster hanya admin yang boleh ubah field selain
   * isOnline).
   */
  const toggleOnline = async (id: string, nama: string, saatIni: boolean) => {
    const next = !saatIni;
    const rosterRec = roster.find((r) => String(r.id) === id);
    const changes: Array<{ key: string; id: string; before: unknown; after: unknown }> = [];
    if (rosterRec) {
      changes.push({
        key: "zeta-drivers-v2",
        id,
        before: rosterRec,
        after: { ...rosterRec, isOnline: next },
      });
    }
    changes.push({
      key: "zeta-driver-availability-v2",
      id,
      before: availability[id] ?? null,
      after: next,
    });
    setSibukId(id);
    await patchAdmin(
      changes,
      { setSnapshot, refresh },
      toast,
      next ? `${nama} online — siap menerima order.` : `${nama} offline — order tidak akan ditugaskan.`,
    );
    setSibukId(null);
  };

  const baris = useMemo(() => {
    const m = new Map<string, {
      id: string;
      nama: string;
      selesai: number;
      batal: number;
      aktif: number;
      payout: number;
      ratings: number[];
      online: boolean;
      terverifikasi: boolean;
    }>();
    for (const d of roster) {
      m.set(String(d.id), {
        id: String(d.id),
        nama: String(d.name),
        selesai: 0,
        batal: 0,
        aktif: 0,
        payout: 0,
        ratings: [],
        online:
          typeof availability[String(d.id)] === "boolean"
            ? availability[String(d.id)]
            : d.isOnline === true,
        terverifikasi: d.isVerified === true,
      });
    }
    for (const o of semuaOrder) {
      if (!o.driverId) continue;
      const id = String(o.driverId);
      if (!m.has(id)) {
        m.set(id, {
          id,
          nama: namaAkun(accounts, id),
          selesai: 0,
          batal: 0,
          aktif: 0,
          payout: 0,
          ratings: [],
          online: false,
          terverifikasi: false,
        });
      }
      const cur = m.get(id)!;
      if (o.status === "completed") {
        cur.selesai += 1;
        if (o.payoutDriverCredited) cur.payout += Number(o.payoutDriverAmount) || 0;
      } else if (o.status === "cancelled") {
        cur.batal += 1;
      } else {
        cur.aktif += 1;
      }
      const r = o.review as { rating?: number; driverId?: string } | undefined;
      if (r && typeof r.rating === "number" && r.driverId === id) cur.ratings.push(r.rating);
    }
    return [...m.values()]
      .map((v) => ({
        ...v,
        rating:
          v.ratings.length > 0
            ? Number((v.ratings.reduce((a, b) => a + b, 0) / v.ratings.length).toFixed(1))
            : null,
        ulasan: v.ratings.length,
      }))
      .sort((a, b) => b.selesai - a.selesai);
  }, [semuaOrder, roster, accounts, availability]);

  const totalPayout = useMemo(() => baris.reduce((s, b) => s + b.payout, 0), [baris]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Driver terdaftar" value={formatAngka(baris.length)} subtext={`${formatAngka(baris.filter((b) => b.online).length)} online saat ini`} updatedAt={lastUpdated} />
        <KpiCard label="Total payout driver" value={formatRupiah(totalPayout)} subtext="100% ongkir/tarif pesanan selesai" updatedAt={lastUpdated} />
        <KpiCard label="Driver terbaik (selesai)" value={baris[0]?.nama ?? "—"} subtext={baris[0] ? `${formatAngka(baris[0].selesai)} pesanan selesai` : ""} updatedAt={lastUpdated} />
      </div>

      <DataTable
        columns={[
          { key: "nama", label: "Driver", render: (r) => <span className="font-semibold">{r.nama}</span> },
          { key: "selesai", label: "Selesai", align: "right", render: (r) => formatAngka(r.selesai) },
          { key: "aktif", label: "Sedang antar", align: "right", render: (r) => formatAngka(r.aktif) },
          { key: "batal", label: "Batal", align: "right", render: (r) => formatAngka(r.batal) },
          { key: "payout", label: "Total diterima", align: "right", render: (r) => formatRupiah(r.payout) },
          { key: "rating", label: "Rating", align: "right", render: (r) => (r.rating === null ? "—" : `${r.rating} (${formatAngka(r.ulasan)})`) },
          {
            key: "online",
            label: "Status",
            render: (r) => (
              <button
                type="button"
                aria-pressed={r.online}
                aria-label={`${r.online ? "Buat offline" : "Buat online"}: ${r.nama}`}
                title={r.online ? "Klik untuk membuat offline" : "Klik untuk membuat online"}
                disabled={sibukId === r.id}
                onClick={(e) => {
                  e.stopPropagation();
                  void toggleOnline(r.id, r.nama, r.online);
                }}
                className={`min-h-9 rounded-full border px-3 py-1 text-xs font-semibold disabled:opacity-50 ${
                  r.online
                    ? "border-[var(--dash-accent)] bg-[var(--dash-accent)] text-white"
                    : "border-[#E5E7EB] bg-white text-[var(--dash-label)] hover:border-[var(--dash-accent)] hover:text-[var(--dash-accent)]"
                }`}
              >
                {sibukId === r.id ? "Menyimpan…" : r.online ? "Online" : "Offline"}
              </button>
            ),
          },
          { key: "terverifikasi", label: "Verifikasi", render: (r) => (r.terverifikasi ? "Terverifikasi" : "Belum") },
        ]}
        rows={baris}
        searchFields={["nama"]}
        searchPlaceholder="Cari driver…"
        onSelect={(r) => setDetailId(r.id)}
        emptyTitle="Belum ada driver"
        emptyMessage="Driver yang terdaftar akan muncul di sini beserta performanya."
      />

      <UserDetailDrawer userId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
