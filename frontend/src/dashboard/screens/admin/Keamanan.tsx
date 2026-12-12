/**
 * Pusat peringatan keamanan — satu panel berisi semua anomali dengan
 * level Info, Waspada, dan Kritis: login gagal, top-up janggal,
 * voucher aneh, refund berulang, payout ganda, dan retur bermasalah.
 * Tiap kartu mengarah ke layar monitornya masing-masing.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { formatAngka, formatTanggalJam } from "../../format";
import { daftar, namaAkun, parseTanggal } from "./helpers";

interface Peringatan {
  id: string;
  level: "Kritis" | "Waspada" | "Info";
  judul: string;
  rincian: string;
  tautan: string;
  labelTautan: string;
}

export const KeamananAdmin: React.FC = () => {
  const { data, accounts, lastUpdated, navigate } = useDashboard();

  const semuaTx = useMemo(() => daftar(data, "zeta-wallet-tx-v2"), [data]);
  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const vouchers = useMemo(() => daftar(data, "zeta-vouchers-v2"), [data]);
  const loginGagal = useMemo(() => daftar(data, "zeta-login-attempts-v1"), [data]);
  const semuaReturns = useMemo(() => daftar(data, "zeta-returns-v2"), [data]);

  const daftarPeringatan: Peringatan[] = useMemo(() => {
    const out: Peringatan[] = [];
    const now = Date.now();
    const dalam = (t: string | undefined, hari: number) => {
      const d = parseTanggal(t);
      return d !== null && now - d.getTime() <= hari * 24 * 3600 * 1000;
    };

    // Login gagal berulang (≥3 percobaan untuk satu identifier dalam 24 jam).
    const gagalPerId = new Map<string, number>();
    for (const a of loginGagal.filter((x) => dalam(x.createdAt, 1))) {
      gagalPerId.set(String(a.identifier), (gagalPerId.get(String(a.identifier)) ?? 0) + 1);
    }
    for (const [id, n] of gagalPerId) {
      if (n >= 3) {
        out.push({
          id: `login-${id}`,
          level: n >= 10 ? "Kritis" : "Waspada",
          judul: `Login gagal berulang — ${id}`,
          rincian: `${formatAngka(n)} percobaan gagal dalam 24 jam terakhir.`,
          tautan: "/dashboard/admin/login-gagal",
          labelTautan: "Lihat monitor login gagal",
        });
      }
    }

    // Top-up janggal: ≥ Rp9 jt sekali panggil (mendekati batas Rp10 jt).
    const janggal = semuaTx.filter(
      (t) => t.kind === "topup" && (Number(t.amount) || 0) >= 9000000 && dalam(t.createdAt, 7),
    );
    for (const t of janggal.slice(0, 5)) {
      out.push({
        id: `topup-${String(t.id)}`,
        level: "Waspada",
        judul: `Top-up mendekati batas — ${namaAkun(accounts, t.userId)}`,
        rincian: `Top-up ${new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(t.amount) || 0)} pada ${formatTanggalJam(t.createdAt)}.`,
        tautan: "/dashboard/admin/topup-janggal",
        labelTautan: "Lihat monitor top-up janggal",
      });
    }

    // Voucher dipakai lintas banyak akun (satu voucher, ≥5 pemakai).
    for (const v of vouchers) {
      const pakai = ((v.usedBy as string[] | undefined) ?? []).length;
      if (pakai >= 5) {
        out.push({
          id: `voucher-${String(v.id)}`,
          level: "Waspada",
          judul: `Voucher dipakai banyak akun — ${String(v.code ?? v.id)}`,
          rincian: `Dipakai ${formatAngka(pakai)} akun berbeda.`,
          tautan: "/dashboard/admin/voucher-aneh",
          labelTautan: "Lihat deteksi voucher",
        });
      }
    }

    // Refund berulang (≥3 refund satu pengguna dalam 30 hari).
    const refundPerUser = new Map<string, number>();
    for (const t of semuaTx.filter((x) => x.kind === "refund" && dalam(x.createdAt, 30))) {
      refundPerUser.set(String(t.userId), (refundPerUser.get(String(t.userId)) ?? 0) + 1);
    }
    for (const [uid, n] of refundPerUser) {
      if (n >= 3) {
        out.push({
          id: `refund-${uid}`,
          level: "Waspada",
          judul: `Refund berulang — ${namaAkun(accounts, uid)}`,
          rincian: `${formatAngka(n)} refund dalam 30 hari terakhir.`,
          tautan: "/dashboard/admin/refund-berulang",
          labelTautan: "Lihat monitor refund berulang",
        });
      }
    }

    // Payout ganda.
    const payoutPerOrder = new Map<string, { m: number; d: number }>();
    for (const t of semuaTx) {
      if (!t.orderId) continue;
      const k = String(t.orderId);
      const cur = payoutPerOrder.get(k) ?? { m: 0, d: 0 };
      if (t.kind === "payout_merchant") cur.m += 1;
      if (t.kind === "payout_driver") cur.d += 1;
      payoutPerOrder.set(k, cur);
    }
    for (const [oid, c] of payoutPerOrder) {
      if (c.m > 1 || c.d > 1) {
        const o = semuaOrder.find((x) => String(x.id) === oid);
        out.push({
          id: `ganda-${oid}`,
          level: "Kritis",
          judul: `Payout ganda — pesanan ${o ? String(o.code ?? oid) : oid}`,
          rincian: `${formatAngka(c.m)} payout merchant, ${formatAngka(c.d)} payout driver untuk satu pesanan.`,
          tautan: "/dashboard/admin/payout-ganda",
          labelTautan: "Lihat monitor payout",
        });
      }
    }

    // Retur bermasalah: merchant dengan ≥3 retur.
    const returMerchant = new Map<string, number>();
    for (const r of semuaReturns) {
      returMerchant.set(String(r.sellerId), (returMerchant.get(String(r.sellerId)) ?? 0) + 1);
    }
    for (const [sid, n] of returMerchant) {
      if (n >= 3) {
        const owner = accounts.find((a) => a.storeId === sid);
        out.push({
          id: `retur-${sid}`,
          level: "Waspada",
          judul: `Retur berulang — ${owner?.storeName ?? sid}`,
          rincian: `${formatAngka(n)} pengajuan retur untuk toko ini.`,
          tautan: "/dashboard/admin/retur-bermasalah",
          labelTautan: "Lihat pantau retur",
        });
      }
    }

    const bobot = (l: string) => (l === "Kritis" ? 0 : l === "Waspada" ? 1 : 2);
    return out.sort((a, b) => bobot(a.level) - bobot(b.level));
  }, [semuaTx, semuaOrder, vouchers, loginGagal, semuaReturns, accounts]);

  const kritis = daftarPeringatan.filter((p) => p.level === "Kritis").length;
  const waspada = daftarPeringatan.filter((p) => p.level === "Waspada").length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Kritis" value={formatAngka(kritis)} subtext="butuh tindakan segera" tone={kritis > 0 ? "bad" : undefined} updatedAt={lastUpdated} />
        <KpiCard label="Waspada" value={formatAngka(waspada)} subtext="perlu dicek" tone={waspada > 0 ? "bad" : undefined} updatedAt={lastUpdated} />
        <KpiCard label="Total peringatan" value={formatAngka(daftarPeringatan.length)} subtext="dari seluruh data platform" updatedAt={lastUpdated} />
      </div>

      {daftarPeringatan.length === 0 ? (
        <EmptyState
          title="Tidak ada peringatan keamanan"
          message="Tidak ditemukan login gagal berulang, top-up janggal, voucher aneh, refund berulang, payout ganda, atau retur bermasalah pada data saat ini."
        />
      ) : (
        <div className="space-y-3">
          {daftarPeringatan.map((p) => (
            <div key={p.id}>
              <AlertBanner
                tone={p.level === "Kritis" ? "error" : p.level === "Waspada" ? "warning" : "info"}
                title={`${p.level}: ${p.judul}`}
                message={p.rincian}
              />
              <button
                type="button"
                onClick={() => navigate(p.tautan)}
                className="mt-1 text-sm font-semibold text-[var(--dash-accent)] hover:underline"
              >
                {p.labelTautan} →
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
