/**
 * Backup & ekspor data (Fase 4) — unduh backup JSON lengkap lewat
 * POST /api/backup (admin, CSRF) dan ekspor CSV untuk orders &
 * walletTx. Tidak ada endpoint restore di server.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { useToast } from "../../../components/dashboard/Toast";
import { dashboardPost } from "../../api";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { ExportButton } from "../../../components/dashboard/ExportButton";
import { formatTanggalJam } from "../../format";
import { daftar, formatUkuran } from "./helpers";

export const BackupAdmin: React.FC = () => {
  const { data } = useDashboard();
  const toast = useToast();
  const [memproses, setMemproses] = useState(false);
  const [infoTerakhir, setInfoTerakhir] = useState<{
    generatedAt: string;
    version: string;
    users: number;
    ukuran: number;
  } | null>(null);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const semuaTx = useMemo(() => daftar(data, "zeta-wallet-tx-v2"), [data]);

  async function unduhBackup() {
    setMemproses(true);
    try {
      const j = (await dashboardPost("backup", {})) as Record<string, unknown>;
      const isi = JSON.stringify(j, null, 2);
      const blob = new Blob([isi], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const tanggal = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `zeta-backup-${tanggal}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setInfoTerakhir({
        generatedAt: String(j.generatedAt ?? ""),
        version: String(j.version ?? ""),
        users: Array.isArray(j.users) ? j.users.length : 0,
        ukuran: new Blob([isi]).size,
      });
      toast.success("Backup JSON selesai diunduh.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal membuat backup.");
    } finally {
      setMemproses(false);
    }
  }

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title="Backup lengkap, tanpa data sensitif"
        message="Backup berisi seluruh data platform (25 koleksi) tanpa password_hash dan tanpa nomor rekening. Tidak ada endpoint restore — backup dipakai untuk arsip dan pemeriksaan manual."
      />

      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h2 className="text-base font-semibold text-[#1A1A1A]">Unduh backup JSON</h2>
        <p className="mt-1 text-sm text-[var(--dash-label)]">
          File berisi seluruh koleksi data ZETA beserta event audit.
        </p>
        <button
          type="button"
          onClick={() => void unduhBackup()}
          disabled={memproses}
          className="mt-4 rounded-lg bg-[var(--dash-accent)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {memproses ? "Membuat backup…" : "Unduh backup JSON"}
        </button>
        {infoTerakhir ? (
          <p className="mt-3 text-sm text-[var(--dash-label)]">
            Backup terakhir dibuat {formatTanggalJam(infoTerakhir.generatedAt)}
            {" · "}versi {infoTerakhir.version}
            {" · "}pengguna {infoTerakhir.users}
            {" · "}ukuran {formatUkuran(infoTerakhir.ukuran)}
          </p>
        ) : null}
      </div>

      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h2 className="mb-4 text-base font-semibold text-[#1A1A1A]">Ekspor CSV cepat</h2>
        <div className="flex flex-wrap gap-3">
          <ExportButton
            data={semuaOrder}
            columns={[
              { key: "id", label: "ID" },
              { key: "code", label: "Kode" },
              { key: "type", label: "Layanan" },
              { key: "status", label: "Status" },
              { key: "paymentState", label: "Pembayaran" },
              { key: "customerName", label: "Pembeli" },
              { key: "fare", label: "Total (Rp)" },
              { key: "createdAt", label: "Dibuat" },
            ]}
            fileName="zeta-orders"
            label="Ekspor pesanan (CSV)"
          />
          <ExportButton
            data={semuaTx}
            columns={[
              { key: "id", label: "ID" },
              { key: "kind", label: "Jenis" },
              { key: "userId", label: "Pengguna" },
              { key: "orderId", label: "Pesanan" },
              { key: "amount", label: "Jumlah (Rp)" },
              { key: "createdAt", label: "Dibuat" },
            ]}
            fileName="zeta-wallet-tx"
            label="Ekspor transaksi dompet (CSV)"
          />
        </div>
        <p className="mt-3 text-sm text-[var(--dash-label)]">
          Ekspor CSV dipakai untuk pemeriksaan cepat di spreadsheet; backup
          JSON berisi data lengkap.
        </p>
      </div>
    </div>
  );
};
