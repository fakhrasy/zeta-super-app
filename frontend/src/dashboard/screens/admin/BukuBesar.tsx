/**
 * Buku besar ZetaPay — semua transaksi dompet dalam satu tabel, dengan
 * filter jenis (top-up, bayar, payout, refund, cashback, penarikan)
 * dan pencarian berdasarkan kode order / pengguna. Read-only: walletTx
 * hanya dibuat server.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { ExportButton } from "../../../components/dashboard/ExportButton";
import { formatRupiah, formatTanggalJam } from "../../format";
import { daftar, namaAkun } from "./helpers";

const JENIS: Array<{ value: string; label: string }> = [
  { value: "topup", label: "Top-up" },
  { value: "payment", label: "Bayar (ZetaPay)" },
  { value: "payout_merchant", label: "Payout merchant" },
  { value: "payout_driver", label: "Payout driver" },
  { value: "payout_reversal_merchant", label: "Reversal merchant" },
  { value: "payout_reversal_driver", label: "Reversal driver" },
  { value: "refund", label: "Refund" },
  { value: "cashback", label: "Cashback" },
  { value: "withdrawal", label: "Penarikan" },
];

export const BukuBesarAdmin: React.FC = () => {
  const { data, accounts } = useDashboard();
  const [jenis, setJenis] = useState("");

  const semuaTx = useMemo(
    () =>
      [...daftar(data, "zeta-wallet-tx-v2")].sort((a, b) =>
        String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
      ),
    [data],
  );

  const kodeOrder = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of daftar(data, "zeta-orders-v2")) m.set(String(o.id), String(o.code ?? o.id));
    return m;
  }, [data]);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <ExportButton
          data={semuaTx}
          fileName="buku-besar-zetapay"
          columns={[
            { key: "id", label: "ID" },
            { key: "userId", label: "Pengguna", format: (v) => namaAkun(accounts, String(v)) },
            { key: "kind", label: "Jenis" },
            { key: "amount", label: "Jumlah (Rp)", format: (v) => String(Number(v) || 0) },
            { key: "orderId", label: "Kode order", format: (v) => kodeOrder.get(String(v)) ?? String(v ?? "") },
            { key: "note", label: "Catatan" },
            { key: "createdAt", label: "Waktu", format: (v) => formatTanggalJam(v) },
          ]}
        />
      </div>
      <DataTable
        columns={[
          { key: "createdAt", label: "Waktu", render: (r) => formatTanggalJam(r.createdAt) },
          { key: "userId", label: "Pengguna", render: (r) => namaAkun(accounts, r.userId) },
          { key: "kind", label: "Jenis", render: (r) => String(r.kind) },
          { key: "orderId", label: "Kode order", render: (r) => (r.orderId ? kodeOrder.get(String(r.orderId)) ?? String(r.orderId) : "—") },
          { key: "note", label: "Catatan", render: (r) => String(r.note ?? "") },
          {
            key: "amount",
            label: "Jumlah",
            align: "right",
            render: (r) => (
              <span className={`font-semibold ${Number(r.amount) < 0 ? "text-[#DC2626]" : ""}`}>
                {formatRupiah(Number(r.amount) || 0)}
              </span>
            ),
          },
        ]}
        rows={semuaTx}
        searchFields={["orderId", "note", "kind"]}
        searchPlaceholder="Cari kode order, catatan, atau jenis…"
        statusFilter={{
          value: jenis,
          options: JENIS,
          onChange: setJenis,
          field: "kind",
        }}
        emptyTitle="Belum ada transaksi dompet"
        emptyMessage="Transaksi ZetaPay (top-up, bayar, payout, refund) akan muncul di sini."
      />
      <p className="text-xs text-[var(--dash-label)]">
        Buku besar bersifat read-only — riwayat transaksi dibuat server dan
        tidak bisa diubah dari dashboard.
      </p>
    </div>
  );
};
