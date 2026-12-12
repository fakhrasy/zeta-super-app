/**
 * DriverMap — peta posisi driver aktif + titik antar (live layer).
 *
 * MEMAKAI ULANG FreeMap (components/common/FreeMap.tsx) — Leaflet +
 * tile Esri/OSM yang sama dengan aplikasi user, lengkap dengan
 * atribusi tile, panel cadangan saat tile gagal, dan pemilih basemap.
 * FreeMap hanya menampilkan SATU driver dalam satu waktu, jadi
 * DriverMap menampilkan driver terpilih + daftar pemilih di atasnya;
 * tidak ada peta yang ditulis dari nol.
 */
import React, { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import type { DriverPosition } from "./types";
import { FreeMap } from "../components/common/FreeMap";
import { EmptyState } from "../components/dashboard/EmptyState";

export interface DriverMapProps {
  drivers: DriverPosition[];
  height?: string;
  className?: string;
}

export const DriverMap: React.FC<DriverMapProps> = ({
  drivers,
  height = "320px",
  className = "",
}) => {
  // Kunci pilih = driver + order: satu driver bisa membawa >1 pesanan
  // aktif (layar Pesanan driver membuat satu DriverPosition per order
  // dengan driverId yang sama). Dulu kuncinya hanya driverId — tombol
  // pemilih berbagi key React yang sama dan pilihan selalu jatuh ke
  // order pertama, jadi peta order kedua tidak pernah bisa dipilih.
  const kunci = (d: DriverPosition) => `${d.driverId}::${d.orderId ?? ""}`;
  const [terpilih, setTerpilih] = useState<string | null>(null);
  useEffect(() => {
    // Driver/order terpilih hilang dari daftar → pilih pertama.
    if (terpilih && !drivers.some((d) => kunci(d) === terpilih)) {
      setTerpilih(null);
    }
  }, [drivers, terpilih]);
  const aktif = drivers.find((d) => kunci(d) === terpilih) ?? drivers[0];

  if (!aktif) {
    return (
      <EmptyState
        icon={MapPin}
        title="Belum ada driver aktif di peta"
        message="Driver yang sedang online dan mengantar akan muncul di sini."
        className={className}
      />
    );
  }

  const pickup = aktif.pickup ?? {
    lat: aktif.lat,
    lng: aktif.lng,
    name: aktif.driverName,
    address: "Posisi driver saat ini",
  };

  return (
    <section
      className={`rounded-xl border border-[var(--dash-border)] bg-[var(--dash-card)] p-5 ${className}`}
      aria-label="Peta driver aktif"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-[var(--dash-text)]">
          Peta driver aktif
        </h3>
        <p className="text-sm text-[var(--dash-label)]">
          {new Set(drivers.map((d) => d.driverId)).size} driver online
        </p>
      </div>
      {drivers.length > 1 ? (
        <div
          className="mt-3 flex flex-wrap gap-1.5"
          role="group"
          aria-label="Pilih driver"
        >
          {drivers.map((d) => (
            <button
              key={kunci(d)}
              type="button"
              aria-pressed={kunci(aktif) === kunci(d)}
              onClick={() => setTerpilih(kunci(d))}
              className={`min-h-9 rounded-full border px-3 text-xs font-semibold transition-colors ${
                kunci(aktif) === kunci(d)
                  ? "border-[var(--dash-accent)] bg-[var(--dash-accent)] text-white"
                  : "border-[var(--dash-border)] bg-[var(--dash-card)] text-[var(--dash-text)] hover:border-[var(--dash-accent)] hover:text-[var(--dash-accent)]"
              }`}
            >
              {d.driverName}
              {d.orderId ? ` · ${d.orderId}` : ""}
            </button>
          ))}
        </div>
      ) : null}
      <div className="mt-3">
        <FreeMap
          pickup={pickup}
          dropoff={aktif.dropoff ?? null}
          driverLocation={{
            lat: aktif.lat,
            lng: aktif.lng,
            name: aktif.driverName,
            vehicleType: aktif.vehicleType ?? "motor",
          }}
          height={height}
          interactive
          showControls
        />
      </div>
      <p className="mt-2 text-xs text-[var(--dash-label)]">
        {aktif.driverName}
        {aktif.orderId ? ` sedang mengantar ${aktif.orderId}` : " sedang online"}
        {aktif.updatedAt ? ` · diperbarui ${aktif.updatedAt}` : ""}
      </p>
    </section>
  );
};
