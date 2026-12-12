/**
 * Kartu pesanan driver (mobile-first) — antrean berupa kartu, bukan
 * tabel lebar. Satu kartu = satu order yang ditugaskan ke driver ini.
 */
import React from "react";
import { ArrowRight, MapPin, Package } from "lucide-react";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { formatRupiah, formatTanggalJam } from "../../format";
import {
  LABEL_TIPE,
  settingNumber,
  tarifDriver,
  teksTitik,
  useDriver,
} from "./helpers";
import type { ZetaRecord } from "../../types";

export const OrderCard: React.FC<{
  order: ZetaRecord;
  baru?: boolean;
  onSelect: (order: ZetaRecord) => void;
}> = ({ order, baru = false, onSelect }) => {
  const d = useDriver();
  // v2.6.26 (perbaikan cek 11): tarif yang tampil HARUS tarif yang
  // benar-benar dikredit (payoutDriverAmount) bila pesanan sudah selesai
  // — sebelumnya kartu memakai bagiHasil() yang menghitung ulang dengan
  // rumus minimum fee saat ini, sehingga order lama yang dikredit Rp0
  // (selesai sebelum aturan minimum live) tampil Rp8.000 di kartu
  // padahal rincian, Penghasilan, dan leaderboard menunjukkan Rp0.
  // tarifDriver() memakai nominal tersimpan bila sudah dikredit dan
  // baru menghitung bila pesanan masih diproses.
  const tarif = tarifDriver(
    order,
    settingNumber(d.settings, "driverMinFee", 8000),
  );
  const jemput = teksTitik(order.pickupCoordinates, d.namaToko(order));
  const antar = teksTitik(order.destinationCoordinates, "Alamat antar");
  return (
    <article className="rounded-xl border border-[#E5E7EB] bg-white p-4">
      <button
        type="button"
        onClick={() => onSelect(order)}
        className="block w-full text-left"
        aria-label={`Buka detail pesanan ${String(order.code ?? order.id)}`}
      >
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-[#1A1A1A]">
            {String(order.code ?? order.id)}
          </span>
          {baru ? (
            <span className="rounded-full bg-[var(--dash-accent)] px-2 py-0.5 text-[11px] font-bold text-white">
              Baru
            </span>
          ) : null}
          <StatusBadge status={String(order.status ?? "pending")} />
        </span>
        <span className="mt-1 block text-sm text-[var(--dash-label)]">
          {LABEL_TIPE[String(order.type ?? "")] ?? String(order.type ?? "Pesanan")}
          {" · "}
          {d.namaPembeli(order)}
          {order.createdAt ? ` · ${formatTanggalJam(order.createdAt)}` : ""}
        </span>
        <span className="mt-3 block space-y-1.5 text-sm">
          <span className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--dash-accent)]" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block truncate font-medium text-[#1A1A1A]">
                {d.namaToko(order)}
              </span>
              <span className="block truncate text-[var(--dash-label)]">{jemput}</span>
            </span>
          </span>
          <span className="flex items-start gap-2">
            <ArrowRight className="ml-0.5 mt-0.5 h-4 w-4 shrink-0 text-[var(--dash-accent)]" aria-hidden="true" />
            <span className="block min-w-0 truncate text-[#1A1A1A]">{antar}</span>
          </span>
        </span>
        <span className="mt-3 flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
          <span className="inline-flex items-center gap-1.5 text-sm text-[var(--dash-label)]">
            <Package className="h-4 w-4" aria-hidden="true" />
            {order.distanceKm ? `${Number(order.distanceKm).toFixed(1)} km` : "Jarak tidak tercatat"}
          </span>
          <span className="text-right">
            <span className="block text-sm font-bold text-[#15803D]">
              {formatRupiah(tarif.jumlah)}
            </span>
            <span className="block text-xs text-[var(--dash-label)]">
              dari total {formatRupiah(Number(order.fare ?? 0))}
            </span>
          </span>
        </span>
      </button>
    </article>
  );
};
