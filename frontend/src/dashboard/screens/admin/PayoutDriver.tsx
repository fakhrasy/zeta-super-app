/**
 * Payout driver — kredit 100% ongkir/tarif saat pesanan selesai, plus
 * daftar driver dan total yang sudah diterima tiap driver. Payout
 * dihitung server secara otomatis saat pesanan selesai; admin hanya
 * bisa mencairkan MANUAL pesanan selesai yang macet (flag kredit masih
 * false) lewat POST /api/payout-manual.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { useToast } from "../../../components/dashboard/Toast";
import { dashboardPost } from "../../api";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { LeaderboardCard } from "../../../components/dashboard/LeaderboardCard";
import { ConfirmDialog } from "../../../components/dashboard/ConfirmDialog";
import { formatRupiah, formatAngka, formatTanggalJam } from "../../format";
import { daftar, labelLayanan, namaAkun, sudahDibayar } from "./helpers";
import { payoutManualLayak } from "../../../utils/adminFixes";
import { OrderDetailDrawer } from "./OrderDetailDrawer";
import type { DashboardBootstrap, ZetaRecord } from "../../types";

export const PayoutDriverAdmin: React.FC = () => {
  const { data, accounts, setSnapshot, lastUpdated } = useDashboard();
  const toast = useToast();
  const [detailId, setDetailId] = useState<string | null>(null);
  const [cairkanTarget, setCairkanTarget] = useState<ZetaRecord | null>(null);
  const [memproses, setMemproses] = useState(false);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const relevan = useMemo(
    () =>
      semuaOrder
        .filter((o) => o.driverId && sudahDibayar(o))
        .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))),
    [semuaOrder],
  );

  const totalKredit = useMemo(
    () =>
      relevan
        .filter((o) => o.payoutDriverCredited)
        .reduce((s, o) => s + (Number(o.payoutDriverAmount) || 0), 0),
    [relevan],
  );
  const totalReversal = useMemo(
    () =>
      relevan
        .filter((o) => o.payoutDriverReversed)
        .reduce((s, o) => s + (Number(o.payoutDriverAmount) || 0), 0),
    [relevan],
  );
  const selesaiBelumKredit = useMemo(
    () =>
      relevan.filter((o) => o.status === "completed" && !o.payoutDriverCredited).length,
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
      >("payout-manual", { orderId: String(cairkanTarget.id), kind: "driver" });
      setSnapshot(res);
      toast.success(
        `Payout driver ${formatRupiah(res.payout.amount)} untuk ${res.payout.code} dicairkan.`,
      );
      setCairkanTarget(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal mencairkan payout.");
    } finally {
      setMemproses(false);
    }
  }

  const perDriver = useMemo(() => {
    const m = new Map<string, { nama: string; total: number; pesanan: number }>();
    for (const o of relevan.filter((x) => x.payoutDriverCredited)) {
      const id = String(o.driverId);
      const cur = m.get(id) ?? { nama: namaAkun(accounts, id), total: 0, pesanan: 0 };
      cur.total += Number(o.payoutDriverAmount) || 0;
      cur.pesanan += 1;
      m.set(id, cur);
    }
    return [...m.entries()]
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.total - a.total);
  }, [relevan, accounts]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total payout driver terkredit"
          value={formatRupiah(totalKredit)}
          subtext={`${formatAngka(relevan.filter((o) => o.payoutDriverCredited).length)} pesanan`}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Total reversal payout driver"
          value={formatRupiah(totalReversal)}
          subtext="ditarik kembali karena batal/retur"
          tone={totalReversal > 0 ? "bad" : undefined}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Pesanan selesai belum dikredit"
          value={formatAngka(selesaiBelumKredit)}
          subtext="driver dikredit server saat pesanan selesai"
          tone={selesaiBelumKredit > 0 ? "bad" : undefined}
          updatedAt={lastUpdated}
        />
      </div>

      <LeaderboardCard
        title="Total diterima per driver"
        subtitle="100% ongkir/tarif dari pesanan selesai"
        rows={perDriver.map((d) => ({
          id: d.id,
          name: d.nama,
          value: formatRupiah(d.total),
          subtitle: `${formatAngka(d.pesanan)} pesanan selesai`,
        }))}
        emptyTitle="Belum ada payout driver"
        emptyMessage="Driver menerima 100% ongkir/tarif saat pesanan selesai."
      />

      <DataTable
        columns={[
          { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
          { key: "type", label: "Layanan", render: (r) => labelLayanan(r.type) },
          { key: "driverId", label: "Driver", render: (r) => namaAkun(accounts, r.driverId) },
          { key: "fare", label: "Total pesanan", align: "right", render: (r) => formatRupiah(Number(r.fare) || 0) },
          {
            key: "payout",
            label: "Payout driver",
            align: "right",
            render: (r) => formatRupiah(Number(r.payoutDriverAmount) || 0),
          },
          {
            key: "status",
            label: "Status",
            render: (r) => (
              <StatusBadge
                status={
                  r.payoutDriverReversed
                    ? "refunded"
                    : r.payoutDriverCredited
                      ? "paid"
                      : "pending"
                }
                label={
                  r.payoutDriverReversed
                    ? "Dibalik"
                    : r.payoutDriverCredited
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
              payoutManualLayak(r, "driver") ? (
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
        emptyTitle="Belum ada payout driver"
        emptyMessage="Pesanan berbayar yang sudah ditugaskan ke driver akan muncul di sini."
      />
      <p className="text-xs text-[var(--dash-label)]">
        Driver menerima 100% ongkir/tarif saat pesanan selesai. Tombol
        “Cairkan manual” hanya muncul untuk pesanan selesai yang payout-nya
        macet (belum dikredit) — pencairan memakai logika kredit server
        yang sama dan tidak bisa mengkredit ganda.
      </p>

      <OrderDetailDrawer orderId={detailId} onClose={() => setDetailId(null)} />

      <ConfirmDialog
        open={cairkanTarget !== null}
        onOpenChange={(b) => { if (!b) setCairkanTarget(null); }}
        title="Cairkan payout driver secara manual?"
        message={
          cairkanTarget
            ? `Payout ${String(cairkanTarget.code ?? "")} akan dikredit ke saldo driver memakai hitungan server. Sekali dicairkan, tidak bisa diulang.`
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
