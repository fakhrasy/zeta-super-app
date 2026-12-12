/**
 * Deteksi penyalahgunaan voucher — voucher yang dipakai lintas banyak
 * akun, satu akun memakai banyak voucher, atau voucher dipakai di
 * luar masa berlakunya.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { formatRupiah, formatAngka, formatTanggalJam } from "../../format";
import { daftar, namaAkun, namaToko } from "./helpers";

export const VoucherAnehAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();

  const vouchers = useMemo(() => daftar(data, "zeta-vouchers-v2"), [data]);
  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const lintasAkun = useMemo(() => {
    return vouchers
      .map((v) => ({
        id: String(v.id),
        code: String(v.code ?? v.id),
        pemilik: v.storeId || v.merchantId ? namaToko(accounts, String(v.storeId || v.merchantId)) : "Platform",
        pemakai: ((v.usedBy as string[] | undefined) ?? []).length,
        diklaim: ((v.savedBy as string[] | undefined) ?? []).length,
        expires: String(v.expires ?? ""),
      }))
      .filter((v) => v.pemakai >= 5)
      .sort((a, b) => b.pemakai - a.pemakai);
  }, [vouchers, accounts]);

  const satuAkunBanyak = useMemo(() => {
    const m = new Map<string, { voucher: Set<string>; order: number }>();
    for (const o of semuaOrder.filter((x) => x.voucherId)) {
      const k = String(o.customerId);
      const cur = m.get(k) ?? { voucher: new Set<string>(), order: 0 };
      cur.voucher.add(String(o.voucherId));
      cur.order += 1;
      m.set(k, cur);
    }
    return [...m.entries()]
      .map(([uid, v]) => ({
        id: uid,
        nama: namaAkun(accounts, uid),
        jumlahVoucher: v.voucher.size,
        order: v.order,
      }))
      .filter((v) => v.jumlahVoucher >= 3)
      .sort((a, b) => b.jumlahVoucher - a.jumlahVoucher);
  }, [semuaOrder, accounts]);

  const luarMasa = useMemo(() => {
    const hariIni = new Date().toISOString().slice(0, 10);
    return semuaOrder
      .filter((o) => o.voucherId)
      .map((o) => {
        const v = vouchers.find((x) => String(x.id) === String(o.voucherId));
        return { o, v };
      })
      .filter(({ v }) => v && String(v.expires ?? "") < hariIni)
      .map(({ o, v }) => ({
        id: String(o.id),
        code: String(o.code ?? o.id),
        voucher: String(v!.code ?? v!.id),
        pembeli: namaAkun(accounts, o.customerId),
        expires: String(v!.expires ?? ""),
        waktu: String(o.createdAt ?? ""),
        fare: Number(o.fare) || 0,
      }));
  }, [semuaOrder, vouchers, accounts]);

  return (
    <div className="space-y-6">
      <AlertBanner
        tone="info"
        title="Ambang yang dipakai"
        message="Voucher dipakai ≥5 akun berbeda, satu akun memakai ≥3 voucher berbeda, atau pesanan memakai voucher yang masa berlakunya sudah habis."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Voucher lintas banyak akun" value={formatAngka(lintasAkun.length)} subtext="dipakai ≥5 akun" updatedAt={lastUpdated} />
        <KpiCard label="Akun memakai banyak voucher" value={formatAngka(satuAkunBanyak.length)} subtext="≥3 voucher berbeda" updatedAt={lastUpdated} />
        <KpiCard label="Dipakai di luar masa berlaku" value={formatAngka(luarMasa.length)} subtext="pesanan dengan voucher kedaluwarsa" tone={luarMasa.length > 0 ? "bad" : undefined} updatedAt={lastUpdated} />
      </div>

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">Voucher dipakai lintas banyak akun</h2>
        <DataTable
          columns={[
            { key: "code", label: "Voucher", render: (r) => <span className="font-semibold">{r.code}</span> },
            { key: "pemilik", label: "Pemilik", render: (r) => r.pemilik },
            { key: "pemakai", label: "Pemakai", align: "right", render: (r) => formatAngka(r.pemakai) },
            { key: "diklaim", label: "Diklaim", align: "right", render: (r) => formatAngka(r.diklaim) },
            { key: "expires", label: "Berlaku sampai", render: (r) => r.expires },
          ]}
          rows={lintasAkun}
          searchFields={["code", "pemilik"]}
          searchPlaceholder="Cari kode atau pemilik…"
          emptyTitle="Tidak ada voucher lintas banyak akun"
        />
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">Satu akun memakai banyak voucher</h2>
        <DataTable
          columns={[
            { key: "nama", label: "Pengguna", render: (r) => <span className="font-semibold">{r.nama}</span> },
            { key: "jumlahVoucher", label: "Voucher berbeda", align: "right", render: (r) => formatAngka(r.jumlahVoucher) },
            { key: "order", label: "Order bervoucher", align: "right", render: (r) => formatAngka(r.order) },
          ]}
          rows={satuAkunBanyak}
          searchFields={["nama"]}
          searchPlaceholder="Cari nama pengguna…"
          emptyTitle="Tidak ada akun memakai banyak voucher"
        />
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">Dipakai di luar masa berlaku</h2>
        <DataTable
          columns={[
            { key: "code", label: "Pesanan", render: (r) => <span className="font-semibold">{r.code}</span> },
            { key: "voucher", label: "Voucher", render: (r) => r.voucher },
            { key: "pembeli", label: "Pembeli", render: (r) => r.pembeli },
            { key: "expires", label: "Masa berlaku habis", render: (r) => r.expires },
            { key: "waktu", label: "Waktu order", render: (r) => formatTanggalJam(r.waktu) },
            { key: "fare", label: "Total", align: "right", render: (r) => formatRupiah(r.fare) },
          ]}
          rows={luarMasa}
          searchFields={["code", "voucher", "pembeli"]}
          searchPlaceholder="Cari kode, voucher, atau pembeli…"
          emptyTitle="Tidak ada pemakaian di luar masa berlaku"
          emptyMessage="Server menolak voucher kedaluwarsa saat bayar; bila ada, itu tercatat di sini."
        />
      </section>
    </div>
  );
};
