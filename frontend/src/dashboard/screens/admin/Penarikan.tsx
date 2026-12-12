/**
 * Penarikan saldo — pengajuan penarikan ZetaPay ke bank. Alur server:
 * pending → approved (saldo berkurang SEKALI di sini) → completed,
 * atau pending → rejected (tanpa potongan). Hanya admin yang
 * memutuskan; rekening tampil hanya sebagai bank + holder + •••• last4.
 * Mode pencairan (diatur di Pengaturan platform): Manual = semua
 * pengajuan menunggu keputusan admin; Otomatis = pengajuan yang
 * memenuhi aturan (akun aktif, rekening atas nama sendiri, jumlah
 * ≤ batas auto) langsung disetujui saat diajukan (ditandai "Otomatis").
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { useToast } from "../../../components/dashboard/Toast";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { DetailDrawer } from "../../../components/dashboard/DetailDrawer";
import { ConfirmDialog } from "../../../components/dashboard/ConfirmDialog";
import { formatRupiah, formatAngka, formatTanggalJam } from "../../format";
import { daftar, namaAkun, patchAdmin, pengaturan } from "./helpers";
import type { ZetaRecord } from "../../types";

export const PenarikanAdmin: React.FC = () => {
  const { data, accounts, refresh, setSnapshot } = useDashboard();
  const toast = useToast();
  const [pilih, setPilih] = useState<ZetaRecord | null>(null);
  const [catatan, setCatatan] = useState("");
  const [konfirm, setKonfirm] = useState<"approved" | "rejected" | "completed" | null>(null);
  const [memproses, setMemproses] = useState(false);

  const semua = useMemo(
    () =>
      [...daftar(data, "zeta-withdrawals-v1")].sort((a, b) =>
        String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
      ),
    [data],
  );

  const pending = useMemo(() => semua.filter((w) => w.status === "pending"), [semua]);
  const totalPending = useMemo(
    () => pending.reduce((s, w) => s + (Number(w.amount) || 0), 0),
    [pending],
  );
  const totalDisetujui = useMemo(
    () =>
      semua
        .filter((w) => w.status === "approved" || w.status === "completed")
        .reduce((s, w) => s + (Number(w.amount) || 0), 0),
    [semua],
  );

  const setelan = useMemo(() => pengaturan(data), [data]);
  const modePenarikan = String(setelan.withdrawalMode ?? "manual") === "auto" ? "Otomatis" : "Manual";

  function tutup() {
    setPilih(null);
    setCatatan("");
    setKonfirm(null);
  }

  async function putuskan(statusBaru: "approved" | "rejected" | "completed") {
    if (!pilih) return;
    if (catatan.trim().length > 500) {
      toast.error("Catatan maksimal 500 karakter.");
      return;
    }
    setMemproses(true);
    const ok = await patchAdmin(
      [
        {
          key: "zeta-withdrawals-v1",
          id: String(pilih.id),
          before: pilih,
          after: { ...pilih, status: statusBaru, note: catatan.trim() },
        },
      ],
      { setSnapshot, refresh },
      toast,
      statusBaru === "approved"
        ? `Penarikan ${formatRupiah(Number(pilih.amount) || 0)} disetujui — saldo pengguna berkurang.`
        : statusBaru === "rejected"
          ? "Pengajuan penarikan ditolak."
          : "Penarikan ditandai selesai (dana sudah dikirim).",
    );
    setMemproses(false);
    if (ok) tutup();
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Menunggu keputusan"
          value={formatAngka(pending.length)}
          subtext={`total ${formatRupiah(totalPending)}`}
          tone={pending.length > 0 ? "bad" : undefined}
        />
        <KpiCard
          label="Disetujui / selesai"
          value={formatRupiah(totalDisetujui)}
          subtext={`${formatAngka(semua.filter((w) => w.status === "approved" || w.status === "completed").length)} pengajuan`}
        />
        <KpiCard
          label="Ditolak"
          value={formatAngka(semua.filter((w) => w.status === "rejected").length)}
          subtext="tanpa potongan saldo"
        />
      </div>
      <p className="text-sm text-[var(--dash-label)]">
        Mode pencairan saat ini: <span className="font-semibold text-[#1A1A1A]">{modePenarikan}</span>
        {modePenarikan === "Otomatis"
          ? " — pengajuan yang memenuhi aturan langsung disetujui saat diajukan; sisanya tetap menunggu keputusan manual. Mode diubah di Pengaturan platform."
          : " — setiap pengajuan menunggu keputusan admin. Mode diubah di Pengaturan platform."}
      </p>

      <DataTable
        columns={[
          { key: "createdAt", label: "Diajukan", render: (r) => formatTanggalJam(r.createdAt) },
          { key: "userId", label: "Pengguna", render: (r) => `${namaAkun(accounts, r.userId)} (${String(r.userRole ?? "")})` },
          { key: "amount", label: "Jumlah", align: "right", render: (r) => <span className="font-semibold">{formatRupiah(Number(r.amount) || 0)}</span> },
          { key: "fee", label: "Biaya admin", align: "right", render: (r) => formatRupiah(Number(r.fee) || 0) },
          { key: "bankName", label: "Rekening", render: (r) => `${String(r.bankName ?? "")} · ${String(r.bankAccountHolder ?? "")} · ••••${String(r.bankAccountLast4 ?? "")}` },
          { key: "status", label: "Status", render: (r) => <StatusBadge status={String(r.status)} /> },
          {
            key: "cara",
            label: "Cara",
            render: (r) =>
              r.status === "pending" ? (
                "—"
              ) : r.approvedBy === "auto" ? (
                <span className="font-semibold text-[#15803D]">Otomatis</span>
              ) : (
                "Manual"
              ),
          },
        ]}
        rows={semua}
        searchFields={["bankName", "bankAccountHolder"]}
        searchPlaceholder="Cari bank atau nama pemilik rekening…"
        onSelect={(r) => setPilih(r)}
        emptyTitle="Belum ada pengajuan penarikan"
        emptyMessage="Pengajuan penarikan saldo dari merchant/driver akan muncul di sini."
      />
      <p className="text-xs text-[var(--dash-label)]">
        Penarikan tidak mengubah payout pesanan apa pun. Transfer bank nyata
        di luar sistem — “selesai” berarti dana sudah dikirim secara manual.
      </p>

      <DetailDrawer
        open={pilih !== null}
        onClose={tutup}
        title={pilih ? `Penarikan ${formatRupiah(Number(pilih.amount) || 0)}` : "Penarikan"}
        subtitle={pilih ? `${namaAkun(accounts, pilih.userId)} · ${formatTanggalJam(pilih.createdAt)}` : undefined}
      >
        {pilih ? (
          <div className="space-y-3 text-sm">
            <p><span className="text-[var(--dash-label)]">Pengguna: </span><span className="font-medium">{namaAkun(accounts, pilih.userId)} ({String(pilih.userRole ?? "")})</span></p>
            <p><span className="text-[var(--dash-label)]">Jumlah: </span><span className="font-semibold">{formatRupiah(Number(pilih.amount) || 0)}</span></p>
            <p><span className="text-[var(--dash-label)]">Biaya admin: </span>{formatRupiah(Number(pilih.fee) || 0)}</p>
            <p><span className="text-[var(--dash-label)]">Rekening: </span>{String(pilih.bankName ?? "")} · {String(pilih.bankAccountHolder ?? "")} · ••••{String(pilih.bankAccountLast4 ?? "")}</p>
            <p><span className="text-[var(--dash-label)]">Status: </span><StatusBadge status={String(pilih.status)} /></p>
            {pilih.status !== "pending" ? (
              <p><span className="text-[var(--dash-label)]">Cara persetujuan: </span><span className="font-medium">{pilih.approvedBy === "auto" ? "Otomatis" : "Manual"}</span></p>
            ) : null}
            <p><span className="text-[var(--dash-label)]">Saldo sudah dipotong: </span>{pilih.deducted ? "Ya" : "Belum"}</p>
            {pilih.note ? <p><span className="text-[var(--dash-label)]">Catatan: </span>{String(pilih.note)}</p> : null}
            {pilih.status === "pending" ? (
              <>
                <textarea
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Catatan keputusan (maks 500 karakter, opsional)…"
                  maxLength={500}
                  rows={2}
                  className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={memproses}
                    onClick={() => setKonfirm("approved")}
                    className="rounded-lg bg-[var(--dash-accent)] px-4 py-2 font-semibold text-white disabled:opacity-50"
                  >
                    Setujui (potong saldo)
                  </button>
                  <button
                    type="button"
                    disabled={memproses}
                    onClick={() => setKonfirm("rejected")}
                    className="rounded-lg bg-[#DC2626] px-4 py-2 font-semibold text-white disabled:opacity-50"
                  >
                    Tolak
                  </button>
                </div>
              </>
            ) : null}
            {pilih.status === "approved" ? (
              <button
                type="button"
                disabled={memproses}
                onClick={() => setKonfirm("completed")}
                className="rounded-lg bg-[var(--dash-accent)] px-4 py-2 font-semibold text-white disabled:opacity-50"
              >
                Tandai dana sudah dikirim
              </button>
            ) : null}
          </div>
        ) : null}
      </DetailDrawer>

      <ConfirmDialog
        open={konfirm !== null}
        onOpenChange={(b) => { if (!b) setKonfirm(null); }}
        title={
          konfirm === "approved"
            ? "Setujui penarikan?"
            : konfirm === "rejected"
              ? "Tolak penarikan?"
              : "Tandai dana sudah dikirim?"
        }
        message={
          konfirm === "approved"
            ? `Saldo ${pilih ? namaAkun(accounts, pilih.userId) : ""} akan berkurang ${pilih ? formatRupiah(Number(pilih.amount) || 0) : ""} tepat sekali.`
            : konfirm === "rejected"
              ? "Pengajuan ditolak tanpa potongan saldo."
              : "Tidak ada perubahan saldo — ini hanya menandai dana sudah dikirim."
        }
        confirmLabel="Ya, lanjutkan"
        tone={konfirm === "rejected" ? "danger" : "primary"}
        loading={memproses}
        onConfirm={() => {
          if (konfirm) void putuskan(konfirm);
        }}
      />
    </div>
  );
};
