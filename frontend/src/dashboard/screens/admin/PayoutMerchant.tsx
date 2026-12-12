/**
 * Payout merchant — status kredit per pesanan (sudah dikredit/belum,
 * jumlah subtotal) dan reversal saat pesanan dibatalkan, plus total
 * per merchant. Payout dihitung server secara otomatis saat bayar
 * terkonfirmasi; admin hanya bisa mencairkan MANUAL pesanan selesai
 * yang macet (flag kredit masih false) lewat POST /api/payout-manual.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { useToast } from "../../../components/dashboard/Toast";
import { dashboardPost } from "../../api";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { ConfirmDialog } from "../../../components/dashboard/ConfirmDialog";
import { formatRupiah, formatAngka, formatTanggalJam } from "../../format";
import { daftar, labelLayanan, namaAkun, namaTokoOrder, sudahDibayar } from "./helpers";
import { payoutManualLayak } from "../../../utils/adminFixes";
import { OrderDetailDrawer } from "./OrderDetailDrawer";
import type { DashboardBootstrap, ZetaRecord } from "../../types";

export const PayoutMerchantAdmin: React.FC = () => {
  const { data, accounts, setSnapshot, lastUpdated } = useDashboard();
  const toast = useToast();
  const [detailId, setDetailId] = useState<string | null>(null);
  const [cairkanTarget, setCairkanTarget] = useState<ZetaRecord | null>(null);
  const [memproses, setMemproses] = useState(false);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const relevan = useMemo(
    () =>
      semuaOrder
        .filter((o) => (o.type === "food" || o.type === "market") && sudahDibayar(o))
        .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))),
    [semuaOrder],
  );

  const totalKredit = useMemo(
    () =>
      relevan
        .filter((o) => o.payoutMerchantCredited)
        .reduce((s, o) => s + (Number(o.payoutMerchantAmount) || 0), 0),
    [relevan],
  );
  const totalReversal = useMemo(
    () =>
      relevan
        .filter((o) => o.payoutMerchantReversed)
        .reduce((s, o) => s + (Number(o.payoutMerchantAmount) || 0), 0),
    [relevan],
  );
  const belumKredit = useMemo(
    () => relevan.filter((o) => !o.payoutMerchantCredited).length,
    [relevan],
  );

  async function cairkanManual() {
    if (!cairkanTarget) return;
    setMemproses(true);
    try {
      const res = await dashboardPost<
        DashboardBootstrap & {
          success: boolean;
          payout: { orderId: string; code: string; kind: string; amount: number };
        }
      >("payout-manual", { orderId: String(cairkanTarget.id), kind: "merchant" });
      setSnapshot(res);
      toast.success(
        `Payout merchant ${formatRupiah(res.payout.amount)} untuk ${res.payout.code} dicairkan.`,
      );
      setCairkanTarget(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal mencairkan payout.");
    } finally {
      setMemproses(false);
    }
  }

  const perMerchant = useMemo(() => {
    const m = new Map<string, { nama: string; total: number; pesanan: number }>();
    for (const o of relevan.filter((x) => x.payoutMerchantCredited)) {
      const sid = (o.storeIds as string[] | undefined)?.[0] ?? "—";
      const cur = m.get(sid) ?? { nama: namaTokoOrder(accounts, o), total: 0, pesanan: 0 };
      cur.total += Number(o.payoutMerchantAmount) || 0;
      cur.pesanan += 1;
      m.set(sid, cur);
    }
    return [...m.values()].sort((a, b) => b.total - a.total);
  }, [relevan, accounts]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total payout merchant terkredit"
          value={formatRupiah(totalKredit)}
          subtext={`${formatAngka(relevan.filter((o) => o.payoutMerchantCredited).length)} pesanan`}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Total reversal payout merchant"
          value={formatRupiah(totalReversal)}
          subtext="ditarik kembali karena batal/retur"
          tone={totalReversal > 0 ? "bad" : undefined}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Pesanan lunas belum dikredit"
          value={formatAngka(belumKredit)}
          subtext="merchant dikredit server saat bayar terkonfirmasi"
          tone={belumKredit > 0 ? "bad" : undefined}
          updatedAt={lastUpdated}
        />
      </div>

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h2 className="text-base font-semibold text-[#1A1A1A]">Total diterima per merchant</h2>
        {perMerchant.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--dash-label)]">Belum ada payout merchant yang terkredit.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[#E5E7EB]">
            {perMerchant.map((m) => (
              <li key={m.nama} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <span className="font-medium">{m.nama}</span>
                  <span className="block text-xs text-[var(--dash-label)]">{formatAngka(m.pesanan)} pesanan</span>
                </span>
                <span className="font-semibold">{formatRupiah(m.total)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <DataTable
        columns={[
          { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
          { key: "type", label: "Layanan", render: (r) => labelLayanan(r.type) },
          { key: "storeIds", label: "Merchant", render: (r) => namaTokoOrder(accounts, r) },
          { key: "subtotal", label: "Subtotal", align: "right", render: (r) => formatRupiah(Number(r.subtotal) || 0) },
          {
            key: "payout",
            label: "Payout",
            align: "right",
            render: (r) => formatRupiah(Number(r.payoutMerchantAmount) || 0),
          },
          {
            key: "status",
            label: "Status",
            render: (r) => (
              <StatusBadge
                status={
                  r.payoutMerchantReversed
                    ? "refunded"
                    : r.payoutMerchantCredited
                      ? "paid"
                      : "pending"
                }
                label={
                  r.payoutMerchantReversed
                    ? "Dibalik"
                    : r.payoutMerchantCredited
                      ? "Terkredit"
                      : "Belum dikredit"
                }
              />
            ),
          },
          { key: "createdAt", label: "Dibuat", render: (r) => formatTanggalJam(r.createdAt) },
          {
            key: "aksi",
            label: "Aksi",
            render: (r) =>
              payoutManualLayak(r, "merchant") ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCairkanTarget(r);
                  }}
                  className="rounded-lg bg-[var(--dash-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                >
                  Cairkan manual
                </button>
              ) : null,
          },
        ]}
        rows={relevan}
        searchFields={["code", "customerName"]}
        searchPlaceholder="Cari kode atau pembeli…"
        onSelect={(r) => setDetailId(String(r.id))}
        emptyTitle="Belum ada payout merchant"
        emptyMessage="Pesanan food/market yang sudah dibayar akan muncul di sini beserta status kredit merchantnya."
      />
      <p className="text-xs text-[var(--dash-label)]">
        Merchant menerima subtotal penuh saat pembayaran terkonfirmasi (komisi
        platform 0%). Tombol “Cairkan manual” hanya muncul untuk pesanan
        selesai yang payout-nya macet (belum dikredit) — pencairan memakai
        logika kredit server yang sama dan tidak bisa mengkredit ganda.
      </p>

      <OrderDetailDrawer orderId={detailId} onClose={() => setDetailId(null)} />

      <ConfirmDialog
        open={cairkanTarget !== null}
        onOpenChange={(b) => { if (!b) setCairkanTarget(null); }}
        title="Cairkan payout merchant secara manual?"
        message={
          cairkanTarget
            ? `Payout ${String(cairkanTarget.code ?? "")} akan dikredit ke saldo merchant memakai hitungan server. Sekali dicairkan, tidak bisa diulang.`
            : ""
        }
        confirmLabel="Ya, cairkan"
        tone="primary"
        loading={memproses}
        onConfirm={() => void cairkanManual()}
      />
    </div>
  );
};
