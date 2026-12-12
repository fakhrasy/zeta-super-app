/**
 * Keuangan toko — Fase 1 (ringkasan).
 * Kartu saldo, penghasilan hari ini & bulan ini, dana ditahan vs dana
 * tersedia, status payout per pesanan, penghasilan per pesanan, pesanan
 * belum lunas, penghasilan yang masih diproses, poin & voucher yang
 * memotong penghasilan, notifikasi keuangan. Semua angka dibaca saja.
 */
import React, { useMemo, useState } from "react";
import { Wallet } from "lucide-react";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { DataTable } from "../../../components/dashboard/DataTable";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { formatAngka, formatRupiah, formatTanggalJam, formatTanggal } from "../../format";
import {
  bulanIniWib,
  hariIniWib,
  kedaluwarsaBayar,
  settingNumber,
  useToko,
  wibYmd,
} from "./helpers";
import { OrderDetailDrawer } from "./OrderDetail";
import type { ZetaRecord } from "../../types";

export const KeuanganScreen: React.FC = () => {
  const toko = useToko();
  const [detail, setDetail] = useState<ZetaRecord | null>(null);
  const hariIni = hariIniWib();
  const bulanIni = bulanIniWib();
  const batasSaldo = settingNumber(toko.settings, "topupMaxBalance", 10000000);

  const stat = useMemo(() => {
    const tx = toko.walletTx;
    const sumKind = (kind: string, hari?: string, bulan?: string) =>
      tx
        .filter(
          (t) =>
            t.kind === kind &&
            (!hari || wibYmd(t.createdAt) === hari) &&
            (!bulan || wibYmd(t.createdAt).slice(0, 7) === bulan),
        )
        .reduce((s, t) => s + Number(t.amount ?? 0), 0);
    const penghasilanHariIni = sumKind("payout_merchant", hariIni);
    const penghasilanBulanIni = sumKind("payout_merchant", undefined, bulanIni);
    const penghasilanBulanLalu = (() => {
      const [y, m] = bulanIni.split("-").map(Number);
      const lalu = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
      return sumKind("payout_merchant", undefined, lalu);
    })();
    // Dana ditahan: subtotal pesanan sudah bayar tapi belum selesai (escrow ditahan).
    const ditahan = toko.orders
      .filter(
        (o) =>
          o.paymentState === "paid" &&
          o.escrowState === "held" &&
          o.status !== "completed" &&
          o.status !== "cancelled",
      )
      .reduce((s, o) => s + Number(o.subtotal ?? 0), 0);
    const belumLunas = toko.orders.filter(
      (o) => o.status === "pending" && o.paymentState === "pending",
    );
    const masihDiproses = toko.orders.filter(
      (o) =>
        o.paymentState === "paid" &&
        o.status !== "completed" &&
        o.status !== "cancelled",
    );
    const potonganPromo = toko.orders.filter((o) => Number(o.discount ?? 0) > 0);
    const notifKeuangan = tx
      .filter((t) =>
        ["payout_merchant", "payout_reversal_merchant", "refund", "withdrawal", "cashback"].includes(
          String(t.kind ?? ""),
        ),
      )
      .sort((a, b) => (Date.parse(String(b.createdAt ?? "")) || 0) - (Date.parse(String(a.createdAt ?? "")) || 0))
      .slice(0, 8);
    return {
      penghasilanHariIni,
      penghasilanBulanIni,
      penghasilanBulanLalu,
      ditahan,
      belumLunas,
      masihDiproses,
      potonganPromo,
      notifKeuangan,
    };
  }, [toko.walletTx, toko.orders, hariIni, bulanIni]);

  const saldo = Number(toko.user.zetaPayBalance ?? 0);
  const dekatBatas = saldo >= batasSaldo * 0.9;

  return (
    <div className="space-y-5">
      {dekatBatas ? (
        <AlertBanner
          tone="warning"
          title="Saldo mendekati batas maksimal"
          message={`Saldo toko ${formatRupiah(saldo)} sudah mencapai 90% dari batas maksimal ${formatRupiah(batasSaldo)}.`}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          label="Saldo toko"
          value={formatRupiah(saldo)}
          subtext="Total saldo (termasuk yang ditahan)"
          icon={Wallet}
          updatedAt={toko.lastUpdated}
        />
        <KpiCard
          label="Penghasilan hari ini"
          value={formatRupiah(stat.penghasilanHariIni)}
          subtext="Subtotal yang dikredit hari ini"
          updatedAt={toko.lastUpdated}
        />
        <KpiCard
          label="Penghasilan bulan ini"
          value={formatRupiah(stat.penghasilanBulanIni)}
          subtext={`Bulan lalu: ${formatRupiah(stat.penghasilanBulanLalu)}`}
          updatedAt={toko.lastUpdated}
        />
        <KpiCard
          label="Dana ditahan"
          value={formatRupiah(stat.ditahan)}
          subtext="Pesanan sudah bayar, belum selesai (escrow ditahan)"
        />
        <KpiCard
          label="Dana tersedia"
          value={formatRupiah(Math.max(0, saldo - stat.ditahan))}
          subtext={`Saldo ${formatRupiah(saldo)} - ditahan ${formatRupiah(stat.ditahan)}`}
        />
        <KpiCard
          label="Pesanan belum lunas"
          value={formatAngka(stat.belumLunas.length)}
          subtext={`Potensi hilang: ${formatRupiah(
            stat.belumLunas.reduce((s, o) => s + Number(o.fare ?? o.subtotal ?? 0), 0),
          )}`}
          tone={stat.belumLunas.length > 0 ? "accent" : "brand"}
        />
      </div>

      <section>
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">
          Status payout per pesanan
        </h3>
        <DataTable
          columns={[
            { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
            { key: "createdAt", label: "Tanggal", render: (r) => formatTanggal(r.createdAt) },
            { key: "subtotal", label: "Subtotal", align: "right", render: (r) => formatRupiah(Number(r.subtotal ?? 0)) },
            {
              key: "payout",
              label: "Payout toko",
              align: "right",
              render: (r) =>
                r.payoutMerchantCredited
                  ? formatRupiah(Number(r.payoutMerchantAmount ?? 0))
                  : "Belum masuk",
            },
            {
              key: "statusPayout",
              label: "Status",
              render: (r) =>
                r.payoutMerchantReversed ? (
                  <StatusBadge status="refunded" label="Dibalik" tone="bad" />
                ) : r.payoutMerchantCredited ? (
                  <span className="inline-flex flex-wrap items-center gap-1">
                    <StatusBadge status="paid" label="Dikredit" tone="ok" />
                    {r.escrowState === "held" ? <StatusBadge status="held" /> : null}
                  </span>
                ) : (
                  <StatusBadge status="pending" label="Menunggu" tone="wait" />
                ),
            },
            { key: "status", label: "Pesanan", render: (r) => <StatusBadge status={String(r.status ?? "pending")} /> },
          ]}
          rows={toko.orders.filter((o) => o.paymentState === "paid" || o.paymentState === "cod") as Array<ZetaRecord & { id: string }>}
          searchFields={["code"]}
          searchPlaceholder="Cari kode pesanan…"
          onSelect={(r) => setDetail(r)}
          emptyTitle="Belum ada pesanan berbayar"
          emptyMessage="Pesanan yang sudah dibayar akan muncul di sini beserta status payoutnya."
        />
      </section>

      <section>
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">
          Pesanan belum lunas (batas bayar 30 menit)
        </h3>
        {stat.belumLunas.length === 0 ? (
          <EmptyState title="Tidak ada pesanan belum lunas" message="Semua pesanan sudah dibayar atau sudah kedaluwarsa." />
        ) : (
          <ul className="space-y-2">
            {stat.belumLunas.map((o) => {
              const exp = kedaluwarsaBayar(o);
              return (
                <li key={String(o.id)} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 py-3 text-sm">
                  <span className="font-semibold">{String(o.code ?? o.id)}</span>
                  <span className="text-[var(--dash-label)]">
                    {o.customerName ?? toko.namaAkun(o.customerId) ?? "Pembeli"}
                  </span>
                  <span className="font-bold">{formatRupiah(Number(o.fare ?? o.subtotal ?? 0))}</span>
                  <span className="text-[#854D0E]">
                    Kedaluwarsa {exp ? formatTanggalJam(exp) : "—"} WIB
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">
          Penghasilan yang masih diproses
        </h3>
        {stat.masihDiproses.length === 0 ? (
          <EmptyState title="Tidak ada penghasilan yang masih diproses" message="Semua pesanan berbayar sudah selesai atau dibatalkan." />
        ) : (
          <DataTable
            columns={[
              { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
              { key: "status", label: "Status", render: (r) => <StatusBadge status={String(r.status ?? "pending")} /> },
              { key: "escrowState", label: "Escrow", render: (r) => <StatusBadge status={String(r.escrowState ?? "none")} /> },
              { key: "subtotal", label: "Subtotal", align: "right", render: (r) => formatRupiah(Number(r.subtotal ?? 0)) },
            ]}
            rows={stat.masihDiproses as Array<ZetaRecord & { id: string }>}
            searchFields={["code"]}
            onSelect={(r) => setDetail(r)}
            emptyTitle="Tidak ada penghasilan yang masih diproses"
          />
        )}
      </section>

      <section>
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">
          Poin & voucher yang memotong penghasilan
        </h3>
        {stat.potonganPromo.length === 0 ? (
          <EmptyState title="Tidak ada potongan promo" message="Pesanan yang memakai voucher atau poin akan muncul di sini beserta nilainya." />
        ) : (
          <DataTable
            columns={[
              { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
              {
                key: "voucherId",
                label: "Voucher",
                render: (r) => {
                  const v = toko.vouchers.find((x) => String(x.id) === String(r.voucherId ?? ""));
                  return v ? String(v.code ?? v.id) : String(r.voucherId ?? "—");
                },
              },
              { key: "discount", label: "Diskon", align: "right", render: (r) => `-${formatRupiah(Number(r.discount ?? 0))}` },
              { key: "cashbackEarned", label: "Poin untuk pembeli", align: "right", render: (r) => formatAngka(Number(r.cashbackEarned ?? 0)) },
              { key: "subtotal", label: "Subtotal toko", align: "right", render: (r) => formatRupiah(Number(r.subtotal ?? 0)) },
            ]}
            rows={stat.potonganPromo as Array<ZetaRecord & { id: string }>}
            searchFields={["code", "voucherId"]}
            onSelect={(r) => setDetail(r)}
            emptyTitle="Tidak ada potongan promo"
          />
        )}
        <p className="mt-2 text-xs text-[var(--dash-label)]">
          Diskon voucher mengurangi total bayar pembeli; subtotal toko tetap tercatat apa adanya.
          Poin cashback adalah poin yang diberikan ke pembeli, bukan potongan saldo toko.
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">Notifikasi keuangan</h3>
        {stat.notifKeuangan.length === 0 ? (
          <EmptyState title="Belum ada aktivitas keuangan" message="Payout, reversal, dan refund akan muncul di sini." />
        ) : (
          <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white">
            {stat.notifKeuangan.map((t) => (
              <li key={String(t.id)} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{String(t.note ?? t.kind)}</span>
                  <span className="block text-xs text-[var(--dash-label)]">{formatTanggalJam(t.createdAt)}</span>
                </span>
                <span className={`shrink-0 font-bold ${Number(t.amount ?? 0) < 0 ? "text-[#DC2626]" : "text-[#15803D]"}`}>
                  {Number(t.amount ?? 0) < 0 ? "" : "+"}
                  {formatRupiah(Number(t.amount ?? 0))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <OrderDetailDrawer orderId={detail?.id ?? null} onClose={() => setDetail(null)} />
    </div>
  );
};
