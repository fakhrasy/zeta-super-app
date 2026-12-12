/**
 * Lacak pengiriman & driver — Fase 1.
 * Status pengiriman per pesanan beserta nama drivernya, plus peta
 * posisi driver yang sedang mengantar pesanan toko ini.
 */
import React, { useMemo, useState } from "react";
import { DataTable } from "../../../components/dashboard/DataTable";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { DriverMap } from "../../DriverMap";
import { useDashboard } from "../../DashboardContext";
import { formatTanggalJam } from "../../format";
import { orderNamaToko, useToko } from "./helpers";
import { OrderDetailDrawer } from "./OrderDetail";
import type { ZetaRecord } from "../../types";
import type { DriverPosition } from "../../types";

const STATUS_LACAK = ["driver_assigned", "driver_arrived", "in_transit", "completed"];

/** Titik koordinat {lat, lng} atau null — cerminan ringkas
 * driver/helpers.titikKoordinat (layar toko tidak mengimpor helper
 * driver). */
function titikKoordinat(v: unknown): { lat: number; lng: number } | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Record<string, unknown>;
  const lat = Number(r.lat);
  const lng = Number(r.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

export const LacakScreen: React.FC = () => {
  const toko = useToko();
  const { data, accounts } = useDashboard();
  const [detail, setDetail] = useState<ZetaRecord | null>(null);

  const lacak = useMemo(
    () => toko.orders.filter((o) => STATUS_LACAK.includes(String(o.status)) && o.driverId),
    [toko.orders],
  );

  const drivers = useMemo<DriverPosition[]>(() => {
    // zeta-delivery-locations-v1 adalah MAP {driverId: {lat, lng, ...}}
    // — nilainya TIDAK membawa field id (kunci map = id driver).
    // koleksiArray() mengembalikan Object.values() sehingga l.id selalu
    // undefined dan filter driverIds tidak pernah cocok: peta toko
    // tidak pernah tampil (selalu "Belum ada posisi driver"). Karena itu
    // baca MAP-nya langsung lewat Object.entries.
    const lokasiMap = (data["zeta-delivery-locations-v1"] ?? {}) as Record<
      string,
      ZetaRecord
    >;
    const driverIds = new Set(lacak.map((o) => String(o.driverId)));
    return Object.entries(lokasiMap)
      .filter(
        ([id, l]) =>
          driverIds.has(id) &&
          typeof l.lat === "number" &&
          typeof l.lng === "number",
      )
      .map(([id, l]) => {
        const order = lacak.find((o) => String(o.driverId) === id);
        // Rute butuh titik jemput & tujuan ASLI dari order — dulu
        // pickup/dropoff tidak dikirim, jadi DriverMap memakai posisi
        // driver sebagai jemput dan rute tidak pernah tergambar.
        const jemput = order ? titikKoordinat(order.pickupCoordinates) : null;
        const antar = order ? titikKoordinat(order.destinationCoordinates) : null;
        return {
          driverId: id,
          driverName:
            accounts.find((a) => a.id === id)?.name ?? String(order?.driverName ?? id),
          lat: Number(l.lat),
          lng: Number(l.lng),
          vehicleType: (accounts.find((a) => a.id === id)?.vehicleType as "motor" | "car" | undefined) ?? "motor",
          pickup: jemput
            ? { ...jemput, name: order ? orderNamaToko(order) || "Toko" : "Toko" }
            : undefined,
          dropoff: antar ? { ...antar, name: "Tujuan antar" } : undefined,
          orderId: order ? String(order.code ?? order.id) : undefined,
        };
      });
  }, [data, lacak, accounts]);

  return (
    <div className="space-y-4">
      {drivers.length > 0 ? (
        <DriverMap drivers={drivers} />
      ) : (
        <EmptyState
          title="Belum ada posisi driver"
          message="Peta driver muncul saat ada driver yang sedang mengantar pesanan toko ini dan membagikan lokasinya."
        />
      )}

      <DataTable
        columns={[
          { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
          {
            key: "customerName",
            label: "Pembeli",
            render: (r) => (
              <span>
                {String(r.customerName ?? toko.namaAkun(r.customerId) ?? "—")}
                <span className="block text-xs text-[var(--dash-label)]">{formatTanggalJam(r.createdAt)}</span>
              </span>
            ),
          },
          {
            key: "driverName",
            label: "Driver",
            render: (r) => (
              <span>
                {String(r.driverName ?? "—")}
                {r.driverVehicle ? <span className="block text-xs text-[var(--dash-label)]">{String(r.driverVehicle)}</span> : null}
              </span>
            ),
          },
          {
            key: "destinationLocation",
            label: "Tujuan",
            render: (r) => String(r.destinationLocation ?? "—"),
          },
          { key: "status", label: "Status", render: (r) => <StatusBadge status={String(r.status ?? "pending")} /> },
        ]}
        rows={lacak as Array<ZetaRecord & { id: string }>}
        searchFields={["code", "customerName", "driverName"]}
        searchPlaceholder="Cari kode, pembeli, atau driver…"
        onSelect={(r) => setDetail(r)}
        emptyTitle="Belum ada pengiriman aktif"
        emptyMessage="Pesanan yang sudah ditugaskan ke driver akan muncul di sini."
      />
      <OrderDetailDrawer orderId={detail?.id ?? null} onClose={() => setDetail(null)} />
    </div>
  );
};
