/**
 * Daftar pengguna + pencarian — semua akun dalam satu tabel dengan
 * filter peran dan pencarian nama/email/HP. Klik baris membuka profil
 * 360° (data profil, riwayat pesanan, saldo & transaksi dompet, chat,
 * ulasan).
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { Tabs } from "../../../components/dashboard/Tabs";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { formatRupiah, formatAngka, formatTanggal } from "../../format";
import { UserDetailDrawer } from "./UserDetailDrawer";

const LABEL_PERAN: Record<string, string> = {
  buyer: "Pembeli",
  merchant: "Merchant",
  driver: "Driver",
  admin: "Admin",
};

export const PenggunaAdmin: React.FC = () => {
  const { accounts, lastUpdated } = useDashboard();
  const [tab, setTab] = useState("semua");
  const [detailId, setDetailId] = useState<string | null>(null);

  const hitung = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of accounts) m.set(a.role, (m.get(a.role) ?? 0) + 1);
    return m;
  }, [accounts]);

  const tampil = useMemo(
    () =>
      [...accounts]
        .filter((a) => tab === "semua" || a.role === tab)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [accounts, tab],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total akun" value={formatAngka(accounts.length)} subtext="semua peran" updatedAt={lastUpdated} />
        <KpiCard label="Pembeli" value={formatAngka(hitung.get("buyer") ?? 0)} subtext="akun buyer" updatedAt={lastUpdated} />
        <KpiCard label="Merchant" value={formatAngka(hitung.get("merchant") ?? 0)} subtext="pemilik toko" updatedAt={lastUpdated} />
        <KpiCard label="Driver" value={formatAngka(hitung.get("driver") ?? 0)} subtext="mitra pengantar" updatedAt={lastUpdated} />
      </div>

      <Tabs
        tabs={[
          { value: "semua", label: "Semua", count: accounts.length },
          { value: "buyer", label: "Pembeli", count: hitung.get("buyer") ?? 0 },
          { value: "merchant", label: "Merchant", count: hitung.get("merchant") ?? 0 },
          { value: "driver", label: "Driver", count: hitung.get("driver") ?? 0 },
          { value: "admin", label: "Admin", count: hitung.get("admin") ?? 0 },
        ]}
        value={tab}
        onChange={setTab}
      />

      <DataTable
        columns={[
          { key: "name", label: "Nama", render: (r) => <span className="font-semibold">{r.name}</span> },
          { key: "role", label: "Peran", render: (r) => LABEL_PERAN[r.role] ?? r.role },
          { key: "storeName", label: "Toko", render: (r) => r.storeName ?? "—" },
          { key: "email", label: "Email", render: (r) => r.email ?? "—" },
          { key: "phone", label: "HP", render: (r) => r.phone ?? "—" },
          { key: "zetaPayBalance", label: "Saldo", align: "right", render: (r) => formatRupiah(Number(r.zetaPayBalance) || 0) },
          { key: "accountStatus", label: "Status akun", render: (r) => <StatusBadge status={String(r.accountStatus ?? "aktif")} /> },
          { key: "createdAt", label: "Terdaftar", render: (r) => formatTanggal(r.createdAt) },
        ]}
        rows={tampil}
        searchFields={["name", "email", "phone", "storeName"]}
        searchPlaceholder="Cari nama, email, HP, atau toko…"
        onSelect={(r) => setDetailId(r.id)}
        emptyTitle="Belum ada pengguna"
        emptyMessage="Akun yang terdaftar akan muncul di sini."
      />

      <UserDetailDrawer userId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
