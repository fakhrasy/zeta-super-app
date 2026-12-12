/**
 * Anomali uang — peringatan otomatis dari data asli: top-up besar
 * berulang dari satu pengguna, refund berulang, payout ganda ke
 * pesanan yang sama, dan lonjakan saldo tiba-tiba. Setiap temuan
 * menyebut angka dan periode yang sebenarnya; tidak ada ambang yang
 * disembunyikan.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { formatRupiah, formatAngka, formatTanggalJam } from "../../format";
import { daftar, namaAkun, parseTanggal } from "./helpers";

interface Temuan {
  id: string;
  level: "Kritis" | "Waspada" | "Info";
  judul: string;
  rincian: string;
  waktu: string;
}

const BATAS_TOPUP_BESAR = 5000000;
const BATAS_LONJAKAN = 5000000;

export const AnomaliUangAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();

  const semuaTx = useMemo(() => daftar(data, "zeta-wallet-tx-v2"), [data]);
  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const temuan: Temuan[] = useMemo(() => {
    const out: Temuan[] = [];
    const now = Date.now();
    const dalam = (t: (typeof semuaTx)[number], hari: number) => {
      const d = parseTanggal(t.createdAt);
      return d !== null && now - d.getTime() <= hari * 24 * 3600 * 1000;
    };

    // 1. Top-up besar berulang (≥3 top-up ≥ Rp5 jt dalam 7 hari, atau total ≥ Rp20 jt).
    const topupPerUser = new Map<string, typeof semuaTx>();
    for (const t of semuaTx.filter((x) => x.kind === "topup" && dalam(x, 7))) {
      const k = String(t.userId);
      if (!topupPerUser.has(k)) topupPerUser.set(k, []);
      topupPerUser.get(k)!.push(t);
    }
    for (const [uid, list] of topupPerUser) {
      const besar = list.filter((t) => (Number(t.amount) || 0) >= BATAS_TOPUP_BESAR);
      const total = list.reduce((s, t) => s + (Number(t.amount) || 0), 0);
      if (besar.length >= 3 || total >= 20000000) {
        out.push({
          id: `topup-${uid}`,
          level: "Waspada",
          judul: `Top-up besar berulang — ${namaAkun(accounts, uid)}`,
          rincian: `${formatAngka(besar.length)} top-up ≥ ${formatRupiah(BATAS_TOPUP_BESAR)} dalam 7 hari terakhir; total ${formatRupiah(total)} dari ${formatAngka(list.length)} top-up.`,
          waktu: formatTanggalJam(list[0].createdAt),
        });
      }
    }

    // 2. Refund berulang (≥3 refund dalam 30 hari).
    const refundPerUser = new Map<string, typeof semuaTx>();
    for (const t of semuaTx.filter((x) => x.kind === "refund" && dalam(x, 30))) {
      const k = String(t.userId);
      if (!refundPerUser.has(k)) refundPerUser.set(k, []);
      refundPerUser.get(k)!.push(t);
    }
    for (const [uid, list] of refundPerUser) {
      if (list.length >= 3) {
        out.push({
          id: `refund-${uid}`,
          level: "Waspada",
          judul: `Refund berulang — ${namaAkun(accounts, uid)}`,
          rincian: `${formatAngka(list.length)} refund dalam 30 hari terakhir, total ${formatRupiah(list.reduce((s, t) => s + (Number(t.amount) || 0), 0))}.`,
          waktu: formatTanggalJam(list[0].createdAt),
        });
      }
    }

    // 3. Payout ganda ke pesanan yang sama (lebih dari satu walletTx payout sejenis per order).
    const payoutPerOrder = new Map<string, { merchant: number; driver: number }>();
    for (const t of semuaTx) {
      if (!t.orderId) continue;
      const k = String(t.orderId);
      const cur = payoutPerOrder.get(k) ?? { merchant: 0, driver: 0 };
      if (t.kind === "payout_merchant") cur.merchant += 1;
      if (t.kind === "payout_driver") cur.driver += 1;
      payoutPerOrder.set(k, cur);
    }
    for (const [oid, c] of payoutPerOrder) {
      if (c.merchant > 1 || c.driver > 1) {
        const o = semuaOrder.find((x) => String(x.id) === oid);
        out.push({
          id: `ganda-${oid}`,
          level: "Kritis",
          judul: `Payout ganda — pesanan ${o ? String(o.code ?? oid) : oid}`,
          rincian: `Tercatat ${formatAngka(c.merchant)} payout merchant dan ${formatAngka(c.driver)} payout driver untuk satu pesanan yang sama.`,
          waktu: o ? formatTanggalJam(o.createdAt) : "—",
        });
      }
    }

    // 4. Lonjakan saldo tiba-tiba (jumlah transaksi positif ≥ Rp5 jt dalam 24 jam).
    const masukPerUser = new Map<string, number>();
    const waktuMasuk = new Map<string, string>();
    for (const t of semuaTx.filter((x) => (Number(x.amount) || 0) > 0 && dalam(x, 1))) {
      const k = String(t.userId);
      masukPerUser.set(k, (masukPerUser.get(k) ?? 0) + (Number(t.amount) || 0));
      if (!waktuMasuk.has(k)) waktuMasuk.set(k, String(t.createdAt));
    }
    for (const [uid, total] of masukPerUser) {
      if (total >= BATAS_LONJAKAN) {
        out.push({
          id: `lonjak-${uid}`,
          level: "Info",
          judul: `Lonjakan saldo — ${namaAkun(accounts, uid)}`,
          rincian: `Uang masuk ${formatRupiah(total)} dalam 24 jam terakhir (top-up, payout, refund, cashback).`,
          waktu: formatTanggalJam(waktuMasuk.get(uid)),
        });
      }
    }

    return out.sort((a, b) =>
      (a.level === "Kritis" ? 0 : a.level === "Waspada" ? 1 : 2) -
      (b.level === "Kritis" ? 0 : b.level === "Waspada" ? 1 : 2),
    );
  }, [semuaTx, semuaOrder, accounts]);

  const kritis = temuan.filter((t) => t.level === "Kritis").length;
  const waspada = temuan.filter((t) => t.level === "Waspada").length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Temuan kritis"
          value={formatAngka(kritis)}
          subtext="payout ganda ke pesanan yang sama"
          tone={kritis > 0 ? "bad" : undefined}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Temuan waspada"
          value={formatAngka(waspada)}
          subtext="top-up besar berulang & refund berulang"
          tone={waspada > 0 ? "bad" : undefined}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Total temuan"
          value={formatAngka(temuan.length)}
          subtext="dari seluruh riwayat dompet & pesanan"
          updatedAt={lastUpdated}
        />
      </div>

      {temuan.length === 0 ? (
        <EmptyState
          title="Tidak ada anomali uang"
          message="Tidak ditemukan top-up besar berulang, refund berulang, payout ganda, atau lonjakan saldo pada data saat ini."
        />
      ) : (
        <div className="space-y-3">
          {temuan.map((t) => (
            <AlertBanner
              key={t.id}
              tone={t.level === "Kritis" ? "error" : t.level === "Waspada" ? "warning" : "info"}
              title={`${t.level}: ${t.judul}`}
              message={`${t.rincian} (terakhir ${t.waktu})`}
            />
          ))}
        </div>
      )}
      <p className="text-xs text-[var(--dash-label)]">
        Ambang yang dipakai: top-up ≥ Rp5.000.000 (≥3 kali dalam 7 hari atau
        total ≥ Rp20.000.000), refund ≥3 kali dalam 30 hari, payout ganda =
        lebih dari satu transaksi payout sejenis untuk satu pesanan, lonjakan
        saldo = uang masuk ≥ Rp5.000.000 dalam 24 jam.
      </p>
    </div>
  );
};
