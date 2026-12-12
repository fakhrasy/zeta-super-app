/**
 * Monitor login gagal (Fase 4) — daftar akun dengan percobaan login
 * gagal berulang dari zeta-login-attempts-v1, lengkap dengan waktu
 * dan tombol blokir sementara (tangguhkan akun lewat /api/account).
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { useToast } from "../../../components/dashboard/Toast";
import { dashboardPost } from "../../api";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { ConfirmDialog } from "../../../components/dashboard/ConfirmDialog";
import { formatAngka, formatTanggalJam } from "../../format";
import { daftar, namaAkun, parseTanggal } from "./helpers";

export const LoginGagalAdmin: React.FC = () => {
  const { data, accounts, refresh } = useDashboard();
  const toast = useToast();
  const [blokirId, setBlokirId] = useState<string | null>(null);
  const [memproses, setMemproses] = useState(false);

  const attempts = useMemo(
    () =>
      [...daftar(data, "zeta-login-attempts-v1")].sort((a, b) =>
        String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
      ),
    [data],
  );

  const perIdentifier = useMemo(() => {
    const m = new Map<string, { jumlah: number; terakhir: string; alasan: Map<string, number>; ip: Set<string> }>();
    for (const a of attempts) {
      const k = String(a.identifier ?? "—");
      const cur = m.get(k) ?? { jumlah: 0, terakhir: "", alasan: new Map(), ip: new Set<string>() };
      cur.jumlah += 1;
      if (String(a.createdAt ?? "") > cur.terakhir) cur.terakhir = String(a.createdAt);
      cur.alasan.set(String(a.reason ?? ""), (cur.alasan.get(String(a.reason ?? "")) ?? 0) + 1);
      if (a.ip) cur.ip.add(String(a.ip));
      m.set(k, cur);
    }
    return [...m.entries()]
      .map(([identifier, v]) => ({ id: identifier, identifier, ...v, ipList: [...v.ip] }))
      .sort((a, b) => b.jumlah - a.jumlah);
  }, [attempts]);

  const dalam24Jam = useMemo(() => {
    const now = Date.now();
    return attempts.filter((a) => {
      const d = parseTanggal(a.createdAt);
      return d !== null && now - d.getTime() <= 24 * 3600 * 1000;
    }).length;
  }, [attempts]);

  const akunIdentifier = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of accounts) {
      m.set(a.email?.toLowerCase() ?? "", a.id);
      m.set((a.phone ?? "").replace(/\D/g, ""), a.id);
    }
    return m;
  }, [accounts]);

  async function tangguhkan() {
    if (!blokirId) return;
    const uid = akunIdentifier.get(blokirId.toLowerCase()) ?? akunIdentifier.get(blokirId.replace(/\D/g, ""));
    if (!uid) {
      toast.error("Akun untuk identifier ini tidak ditemukan (mungkin akun tak dikenal).");
      setBlokirId(null);
      return;
    }
    setMemproses(true);
    try {
      await dashboardPost("account", { id: uid, updates: { accountStatus: "ditangguhkan" } });
      toast.success(`Akun ${namaAkun(accounts, uid)} ditangguhkan sementara.`);
      setBlokirId(null);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal menangguhkan akun.");
    } finally {
      setMemproses(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Percobaan gagal tercatat" value={formatAngka(attempts.length)} subtext="sejak pencatatan dimulai" />
        <KpiCard label="Gagal 24 jam terakhir" value={formatAngka(dalam24Jam)} subtext="percobaan login gagal" tone={dalam24Jam > 0 ? "bad" : undefined} />
        <KpiCard label="Identifier berbeda" value={formatAngka(perIdentifier.length)} subtext="email/telepon yang dicoba" />
      </div>

      <DataTable
        columns={[
          { key: "identifier", label: "Identifier", render: (r) => <span className="font-semibold">{r.identifier}</span> },
          { key: "jumlah", label: "Gagal", align: "right", render: (r) => <span className={`font-semibold ${r.jumlah >= 3 ? "text-[#DC2626]" : ""}`}>{formatAngka(r.jumlah)}</span> },
          { key: "alasan", label: "Alasan", render: (r) => [...r.alasan.entries()].map(([k, v]) => `${k} (${v})`).join(", ") || "—" },
          { key: "ipList", label: "IP", render: (r) => (r.ipList.length ? r.ipList.join(", ") : "—") },
          { key: "terakhir", label: "Terakhir", render: (r) => formatTanggalJam(r.terakhir) },
          {
            key: "aksi",
            label: "Aksi",
            render: (r) =>
              r.jumlah >= 3 ? (
                <button
                  type="button"
                  onClick={() => setBlokirId(r.identifier)}
                  className="rounded-lg bg-[#DC2626] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Blokir sementara
                </button>
              ) : (
                "—"
              ),
          },
        ]}
        rows={perIdentifier}
        searchFields={["identifier"]}
        searchPlaceholder="Cari email atau nomor HP…"
        emptyTitle="Belum ada percobaan login gagal"
        emptyMessage="Percobaan login yang gagal dicatat server dan akan muncul di sini."
      />
      <p className="text-xs text-[var(--dash-label)]">
        “Blokir sementara” menangguhkan akun lewat /api/account — akun tidak
        bisa login sampai diaktifkan kembali di layar Suspend/ban. Identifier
        yang bukan akun terdaftar tidak bisa ditangguhkan.
      </p>

      <ConfirmDialog
        open={blokirId !== null}
        onOpenChange={(b) => { if (!b) setBlokirId(null); }}
        title={`Tangguhkan akun ${blokirId ?? ""}?`}
        message="Akun tidak bisa login sampai diaktifkan kembali oleh admin."
        confirmLabel="Ya, tangguhkan"
        tone="danger"
        loading={memproses}
        onConfirm={() => void tangguhkan()}
      />
    </div>
  );
};
