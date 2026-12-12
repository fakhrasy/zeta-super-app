/**
 * Peringatan pengguna bermasalah — daftar otomatis yang perlu dicek:
 * pembeli dengan retur/batal terbanyak, merchant dengan rating rendah
 * atau komplain banyak, driver dengan batalan tinggi. Satu klik
 * membuka profil 360°.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { formatAngka } from "../../format";
import { daftar, namaAkun, namaToko } from "./helpers";
import { UserDetailDrawer } from "./UserDetailDrawer";

interface Peringatan {
  id: string;
  jenis: string;
  nama: string;
  userId: string;
  rincian: string;
  level: "Kritis" | "Waspada";
}

export const PeringatanPenggunaAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();
  const [detailId, setDetailId] = useState<string | null>(null);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const semuaReturns = useMemo(() => daftar(data, "zeta-returns-v2"), [data]);
  const semuaTiket = useMemo(() => daftar(data, "zeta-tickets-v2"), [data]);

  const daftarPeringatan: Peringatan[] = useMemo(() => {
    const out: Peringatan[] = [];

    // Pembeli: retur ≥2 atau batal ≥5.
    const returPembeli = new Map<string, number>();
    for (const r of semuaReturns) returPembeli.set(String(r.buyerId), (returPembeli.get(String(r.buyerId)) ?? 0) + 1);
    for (const [uid, n] of returPembeli) {
      if (n >= 2) {
        out.push({
          id: `retur-${uid}`,
          jenis: "Pembeli",
          nama: namaAkun(accounts, uid),
          userId: uid,
          rincian: `${formatAngka(n)} pengajuan retur.`,
          level: n >= 4 ? "Kritis" : "Waspada",
        });
      }
    }
    const batalPembeli = new Map<string, number>();
    for (const o of semuaOrder.filter((x) => x.status === "cancelled")) {
      batalPembeli.set(String(o.customerId), (batalPembeli.get(String(o.customerId)) ?? 0) + 1);
    }
    for (const [uid, n] of batalPembeli) {
      if (n >= 5) {
        out.push({
          id: `batal-${uid}`,
          jenis: "Pembeli",
          nama: namaAkun(accounts, uid),
          userId: uid,
          rincian: `${formatAngka(n)} pesanan dibatalkan.`,
          level: n >= 10 ? "Kritis" : "Waspada",
        });
      }
    }

    // Merchant: rating rata-rata < 3 (min 3 ulasan) atau komplain ≥3.
    const ratingMerchant = new Map<string, number[]>();
    for (const o of semuaOrder) {
      const r = o.review as { rating?: number } | undefined;
      if (!r || typeof r.rating !== "number") continue;
      for (const sid of (o.storeIds as string[] | undefined) ?? []) {
        if (!ratingMerchant.has(sid)) ratingMerchant.set(sid, []);
        ratingMerchant.get(sid)!.push(r.rating);
      }
    }
    for (const [sid, list] of ratingMerchant) {
      if (list.length >= 3) {
        const rata = list.reduce((a, b) => a + b, 0) / list.length;
        if (rata < 3) {
          const owner = accounts.find((a) => a.storeId === sid);
          out.push({
            id: `rating-${sid}`,
            jenis: "Merchant",
            nama: namaToko(accounts, sid),
            userId: owner?.id ?? "",
            rincian: `Rating rata-rata ${rata.toFixed(1)} dari ${formatAngka(list.length)} ulasan.`,
            level: rata < 2 ? "Kritis" : "Waspada",
          });
        }
      }
    }
    const komplainMerchant = new Map<string, number>();
    for (const t of semuaTiket) {
      const o = semuaOrder.find((x) => String(x.id) === String(t.orderId));
      if (!o) continue;
      for (const sid of (o.storeIds as string[] | undefined) ?? []) {
        komplainMerchant.set(sid, (komplainMerchant.get(sid) ?? 0) + 1);
      }
    }
    for (const [sid, n] of komplainMerchant) {
      if (n >= 3) {
        const owner = accounts.find((a) => a.storeId === sid);
        out.push({
          id: `komplain-${sid}`,
          jenis: "Merchant",
          nama: namaToko(accounts, sid),
          userId: owner?.id ?? "",
          rincian: `${formatAngka(n)} komplain terkait pesanan tokonya.`,
          level: "Waspada",
        });
      }
    }

    // Driver: batal ≥3 (pesanan yang ditugaskan lalu batal).
    const batalDriver = new Map<string, number>();
    for (const o of semuaOrder.filter((x) => x.status === "cancelled" && x.driverId)) {
      batalDriver.set(String(o.driverId), (batalDriver.get(String(o.driverId)) ?? 0) + 1);
    }
    for (const [uid, n] of batalDriver) {
      if (n >= 3) {
        out.push({
          id: `driver-${uid}`,
          jenis: "Driver",
          nama: namaAkun(accounts, uid),
          userId: uid,
          rincian: `${formatAngka(n)} pesanan yang ditugaskan kepadanya dibatalkan.`,
          level: n >= 6 ? "Kritis" : "Waspada",
        });
      }
    }

    return out.sort((a, b) => (a.level === "Kritis" ? 0 : 1) - (b.level === "Kritis" ? 0 : 1));
  }, [semuaOrder, semuaReturns, semuaTiket, accounts]);

  const kritis = daftarPeringatan.filter((p) => p.level === "Kritis").length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <KpiCard label="Peringatan kritis" value={formatAngka(kritis)} subtext="perlu ditindak segera" tone={kritis > 0 ? "bad" : undefined} updatedAt={lastUpdated} />
        <KpiCard label="Total peringatan" value={formatAngka(daftarPeringatan.length)} subtext="dari pola retur, batal, rating & komplain" updatedAt={lastUpdated} />
      </div>

      {daftarPeringatan.length === 0 ? (
        <EmptyState
          title="Tidak ada pengguna bermasalah"
          message="Tidak ditemukan pembeli dengan retur/batal berulang, merchant berating rendah, atau driver berbatalan tinggi pada data saat ini."
        />
      ) : (
        <div className="space-y-3">
          {daftarPeringatan.map((p) => (
            <AlertBanner
              key={p.id}
              tone={p.level === "Kritis" ? "error" : "warning"}
              title={`${p.level}: ${p.jenis} — ${p.nama}`}
              message={p.rincian}
            />
          ))}
          <div className="flex flex-wrap gap-2 pt-2">
            {daftarPeringatan
              .filter((p) => p.userId)
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setDetailId(p.userId)}
                  className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm font-semibold hover:bg-[var(--dash-page)]"
                >
                  Profil {p.nama}
                </button>
              ))}
          </div>
        </div>
      )}
      <p className="text-xs text-[var(--dash-label)]">
        Ambang yang dipakai: pembeli retur ≥2 atau batal ≥5, merchant rating
        rata-rata &lt; 3 (min. 3 ulasan) atau komplain ≥3, driver batal ≥3.
      </p>

      <UserDetailDrawer userId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
