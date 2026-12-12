/**
 * Suspend / ban pengguna (Fase 4) — nonaktifkan akun bermasalah dengan
 * mengubah accountStatus (aktif / ditangguhkan / diblokir) lewat
 * POST /api/account. Hanya admin pusat (enforce di server). Akun yang
 * ditangguhkan/diblokir tidak bisa login. Perubahan dicatat di audit.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { useToast } from "../../../components/dashboard/Toast";
import { dashboardPost } from "../../api";
import { DataTable } from "../../../components/dashboard/DataTable";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { DetailDrawer } from "../../../components/dashboard/DetailDrawer";
import { ConfirmDialog } from "../../../components/dashboard/ConfirmDialog";
import { formatTanggal } from "../../format";
import type { DashboardUser } from "../../types";

type StatusAkun = "aktif" | "ditangguhkan" | "diblokir";

export const SuspendAdmin: React.FC = () => {
  const { accounts, refresh, user } = useDashboard();
  const toast = useToast();
  const [pilih, setPilih] = useState<DashboardUser | null>(null);
  const [target, setTarget] = useState<StatusAkun>("ditangguhkan");
  const [konfirm, setKonfirm] = useState(false);
  const [memproses, setMemproses] = useState(false);

  const baris = useMemo(
    () =>
      [...accounts]
        .filter((a) => a.id !== user.id)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [accounts, user.id],
  );
  const ditangguhkan = useMemo(
    () => accounts.filter((a) => a.accountStatus && a.accountStatus !== "aktif"),
    [accounts],
  );

  async function ubahStatus() {
    if (!pilih) return;
    setMemproses(true);
    try {
      await dashboardPost("account", {
        id: pilih.id,
        updates: { accountStatus: target },
      });
      toast.success(
        target === "aktif"
          ? `Akun ${pilih.name} diaktifkan kembali.`
          : `Akun ${pilih.name} ${target === "diblokir" ? "diblokir" : "ditangguhkan"}.`,
      );
      setKonfirm(false);
      setPilih(null);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal mengubah status akun.");
    } finally {
      setMemproses(false);
    }
  }

  return (
    <div className="space-y-5">
      <p className="rounded-xl border border-[#E5E7EB] bg-white p-4 text-sm leading-relaxed">
        Akun yang <strong>ditangguhkan</strong> atau <strong>diblokir</strong>{" "}
        tidak bisa login sampai diaktifkan kembali. Saat ini ada{" "}
        <strong>{ditangguhkan.length} akun</strong> tidak aktif. Status hanya
        bisa diubah admin pusat — server menolak perubahan dari peran lain.
      </p>

      <DataTable
        columns={[
          { key: "name", label: "Nama", render: (r) => <span className="font-semibold">{r.name}</span> },
          { key: "role", label: "Peran", render: (r) => String(r.role) },
          { key: "storeName", label: "Toko", render: (r) => r.storeName ?? "—" },
          { key: "email", label: "Email", render: (r) => r.email ?? "—" },
          { key: "accountStatus", label: "Status akun", render: (r) => <StatusBadge status={String(r.accountStatus ?? "aktif")} /> },
          { key: "createdAt", label: "Terdaftar", render: (r) => formatTanggal(r.createdAt) },
        ]}
        rows={baris}
        searchFields={["name", "email", "storeName"]}
        searchPlaceholder="Cari nama, email, atau toko…"
        onSelect={(r) => {
          setPilih(r);
          setTarget((r.accountStatus as StatusAkun) === "aktif" ? "ditangguhkan" : "aktif");
        }}
        emptyTitle="Belum ada pengguna lain"
      />

      <DetailDrawer
        open={pilih !== null}
        onClose={() => setPilih(null)}
        title={pilih ? `Kelola status — ${pilih.name}` : "Kelola status"}
        subtitle={pilih ? `${pilih.role}${pilih.storeName ? ` · ${pilih.storeName}` : ""}` : undefined}
      >
        {pilih ? (
          <div className="space-y-4 text-sm">
            <p>
              <span className="text-[var(--dash-label)]">Status saat ini: </span>
              <StatusBadge status={String(pilih.accountStatus ?? "aktif")} />
            </p>
            <div>
              <label htmlFor="status-akun" className="mb-1 block font-medium">
                Ubah status menjadi
              </label>
              <select
                id="status-akun"
                value={target}
                onChange={(e) => setTarget(e.target.value as StatusAkun)}
                className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2"
              >
                <option value="aktif">Aktif</option>
                <option value="ditangguhkan">Ditangguhkan (sementara)</option>
                <option value="diblokir">Diblokir</option>
              </select>
            </div>
            <p className="text-xs text-[var(--dash-label)]">
              Perubahan tercatat di audit log dengan aktor admin yang
              melakukannya.
            </p>
            <button
              type="button"
              disabled={memproses || target === (pilih.accountStatus ?? "aktif")}
              onClick={() => setKonfirm(true)}
              className="rounded-lg bg-[#DC2626] px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              Simpan status
            </button>
          </div>
        ) : null}
      </DetailDrawer>

      <ConfirmDialog
        open={konfirm}
        onOpenChange={setKonfirm}
        title={
          target === "aktif"
            ? `Aktifkan kembali ${pilih?.name}?`
            : `${target === "diblokir" ? "Blokir" : "Tangguhkan"} akun ${pilih?.name}?`
        }
        message={
          target === "aktif"
            ? "Akun bisa login lagi seperti biasa."
            : "Akun tidak bisa login sampai diaktifkan kembali oleh admin."
        }
        confirmLabel="Ya, simpan"
        tone={target === "aktif" ? "primary" : "danger"}
        loading={memproses}
        onConfirm={() => void ubahStatus()}
      />
    </div>
  );
};
