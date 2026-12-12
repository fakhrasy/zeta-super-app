/**
 * Riwayat saldo (mutasi) — Fase 1.
 * Semua pemasukan & pengeluaran toko dengan filter jenis dan pencarian
 * kode order, plus daftar refund & retur yang memotong saldo.
 */
import React, { useMemo, useState } from "react";
import { DataTable } from "../../../components/dashboard/DataTable";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { formatRupiah, formatTanggalJam } from "../../format";
import { useToko } from "./helpers";
import type { ZetaRecord } from "../../types";
import type { DateRange } from "../../../components/dashboard/DateRangePicker";

const LABEL_JENIS: Record<string, string> = {
  payout_merchant: "Penjualan",
  payout_reversal_merchant: "Reversal payout",
  refund: "Refund ke pembeli",
  topup: "Top-up",
  payment: "Pembayaran",
  cashback: "Cashback",
  withdrawal: "Penarikan saldo",
  payout_driver: "Payout driver",
  payout_reversal_driver: "Reversal driver",
};

export const MutasiScreen: React.FC = () => {
  const toko = useToko();
  const [jenis, setJenis] = useState("");
  const [rentang, setRentang] = useState<DateRange>({ from: "", to: "" });

  const jenisTersedia = useMemo(() => {
    const s = new Set(toko.walletTx.map((t) => String(t.kind ?? "")));
    return [...s].map((k) => ({ value: k, label: LABEL_JENIS[k] ?? k }));
  }, [toko.walletTx]);

  const refundRetur = useMemo(() => {
    const orderBatal = new Set(
      toko.orders.filter((o) => o.status === "cancelled").map((o) => String(o.id)),
    );
    const returSetuju = new Set(
      toko.returns.filter((r) => r.status === "approved").map((r) => String(r.orderId ?? "")),
    );
    return toko.walletTx.filter(
      (t) =>
        (t.kind === "refund" || t.kind === "payout_reversal_merchant") &&
        (orderBatal.has(String(t.orderId ?? "")) || returSetuju.has(String(t.orderId ?? ""))),
    );
  }, [toko.walletTx, toko.orders, toko.returns]);

  const totalRefund = refundRetur.reduce((s, t) => s + Math.abs(Number(t.amount ?? 0)), 0);

  return (
    <div className="space-y-5">
      <DataTable
        columns={[
          { key: "createdAt", label: "Tanggal", render: (r) => formatTanggalJam(r.createdAt) },
          {
            key: "kind",
            label: "Jenis",
            render: (r) => LABEL_JENIS[String(r.kind ?? "")] ?? String(r.kind ?? "—"),
          },
          { key: "note", label: "Keterangan", render: (r) => String(r.note ?? "—") },
          { key: "orderId", label: "Kode order", render: (r) => String(r.orderId ?? "—") },
          {
            key: "amount",
            label: "Jumlah",
            align: "right",
            render: (r) => (
              <span className={`font-bold ${Number(r.amount ?? 0) < 0 ? "text-[#DC2626]" : "text-[#15803D]"}`}>
                {Number(r.amount ?? 0) < 0 ? "" : "+"}
                {formatRupiah(Number(r.amount ?? 0))}
              </span>
            ),
          },
        ]}
        rows={toko.walletTx as Array<ZetaRecord & { id: string }>}
        searchFields={["note", "orderId"]}
        searchPlaceholder="Cari keterangan atau kode order…"
        statusFilter={{ value: jenis, options: jenisTersedia, onChange: setJenis, field: "kind" }}
        dateFilter={{ value: rentang, onChange: setRentang }}
        emptyTitle="Belum ada mutasi saldo"
        emptyMessage="Pemasukan dan pengeluaran toko akan tercatat di sini."
      />

      <section>
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">
          Refund & retur yang memotong saldo ({formatRupiah(totalRefund)})
        </h3>
        {refundRetur.length === 0 ? (
          <EmptyState
            title="Tidak ada refund atau retur"
            message="Pembatalan berbayar dan retur yang disetujui akan muncul di sini beserta nominal yang dibalik dari saldo toko."
          />
        ) : (
          <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white">
            {refundRetur.map((t) => (
              <li key={String(t.id)} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{String(t.note ?? t.kind)}</span>
                  <span className="block text-xs text-[var(--dash-label)]">
                    {String(t.orderId ?? "")} · {formatTanggalJam(t.createdAt)}
                  </span>
                </span>
                <span className="shrink-0 font-bold text-[#DC2626]">
                  {formatRupiah(Number(t.amount ?? 0))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
