/**
 * Efektivitas promo — per voucher: berapa order yang dihasilkan, GMV
 * tambahan, dan biaya diskon vs pendapatan. Rasio dihitung dari angka
 * asli (GMV per Rp1 diskon); voucher yang belum pernah dipakai tampil
 * dengan order 0, bukan angka karangan.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { formatRupiah, formatAngka } from "../../format";
import { daftar, jumlahFare, namaToko, pesananGmv } from "./helpers";

export const EfektivitasPromoAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();

  const vouchers = useMemo(() => daftar(data, "zeta-vouchers-v2"), [data]);
  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const gmv = useMemo(() => pesananGmv(semuaOrder), [semuaOrder]);

  const perVoucher = useMemo(() => {
    return vouchers.map((v) => {
      const orderVoucher = gmv.filter((o) => o.voucherId === v.id);
      const diskon = orderVoucher.reduce((s, o) => s + (Number(o.discount) || 0), 0);
      const nilai = jumlahFare(orderVoucher);
      return {
        id: String(v.id),
        code: String(v.code ?? v.id),
        pemilik: v.storeId || v.merchantId ? namaToko(accounts, String(v.storeId || v.merchantId)) : "Platform",
        dipakai: ((v.usedBy as string[] | undefined) ?? []).length,
        order: orderVoucher.length,
        gmv: nilai,
        diskon,
        rasio: diskon > 0 ? nilai / diskon : null,
      };
    }).sort((a, b) => b.gmv - a.gmv);
  }, [vouchers, gmv, accounts]);

  const totalDiskon = useMemo(
    () => perVoucher.reduce((s, v) => s + v.diskon, 0),
    [perVoucher],
  );
  const totalGmvPromo = useMemo(
    () => perVoucher.reduce((s, v) => s + v.gmv, 0),
    [perVoucher],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="GMV dari order bervoucher"
          value={formatRupiah(totalGmvPromo)}
          subtext="total fare pesanan lunas yang memakai voucher"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Biaya diskon voucher"
          value={formatRupiah(totalDiskon)}
          subtext="total diskon pada pesanan lunas bervoucher"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="GMV per Rp1 diskon"
          value={totalDiskon > 0 ? `Rp${formatAngka(Math.round(totalGmvPromo / totalDiskon))}` : "—"}
          subtext="semakin besar semakin efektif"
          updatedAt={lastUpdated}
        />
      </div>

      <DataTable
        columns={[
          { key: "code", label: "Voucher", render: (r) => <span className="font-semibold">{r.code}</span> },
          { key: "pemilik", label: "Pemilik", render: (r) => r.pemilik },
          { key: "dipakai", label: "Dipakai", align: "right", render: (r) => formatAngka(r.dipakai) },
          { key: "order", label: "Order dihasilkan", align: "right", render: (r) => formatAngka(r.order) },
          { key: "gmv", label: "GMV", align: "right", render: (r) => formatRupiah(r.gmv) },
          { key: "diskon", label: "Biaya diskon", align: "right", render: (r) => formatRupiah(r.diskon) },
          {
            key: "rasio",
            label: "GMV / Rp1 diskon",
            align: "right",
            render: (r) => (r.rasio === null ? "—" : `Rp${formatAngka(Math.round(r.rasio))}`),
          },
        ]}
        rows={perVoucher}
        searchFields={["code", "pemilik"]}
        searchPlaceholder="Cari kode voucher atau pemilik…"
        emptyTitle="Belum ada voucher"
        emptyMessage="Voucher yang dipakai pada pesanan akan muncul di sini beserta efektivitasnya."
      />
      <p className="text-xs text-[var(--dash-label)]">
        “Order dihasilkan” dihitung dari pesanan lunas yang field
        voucherId-nya berisi voucher itu. Promo kode checkout (mis.
        ZETAPROMO) bukan voucher record, jadi tidak masuk tabel ini.
      </p>
    </div>
  );
};
