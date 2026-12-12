/**
 * Peta live driver & pesanan — posisi driver aktif dari
 * zeta-delivery-locations-v1 (komponen bersama DriverMap) + daftar
 * pesanan yang sedang diantar tiap driver.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { DriverMap } from "../../DriverMap";
import { DataTable } from "../../../components/dashboard/DataTable";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { formatRupiah, formatTanggalJam } from "../../format";
import { daftar, labelLayanan, namaAkun, namaTokoOrder, peta } from "./helpers";
import type { DriverPosition } from "../../types";

export const PetaDriverAdmin: React.FC = () => {
  const { data, accounts } = useDashboard();

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const lokasi = useMemo(() => peta(data, "zeta-delivery-locations-v1"), [data]);

  const drivers: DriverPosition[] = useMemo(() => {
    const aktif = semuaOrder.filter(
      (o) => o.driverId && ["driver_assigned", "driver_arrived", "in_transit"].includes(o.status),
    );
    const out: DriverPosition[] = [];
    const sudah = new Set<string>();
    for (const o of aktif) {
      const id = String(o.driverId);
      if (sudah.has(id)) continue;
      const loc = lokasi[id] as { lat?: number; lng?: number } | undefined;
      if (typeof loc?.lat !== "number" || typeof loc?.lng !== "number") continue;
      sudah.add(id);
      const pickup = o.pickupCoordinates as { lat?: number; lng?: number } | undefined;
      const drop = o.destinationCoordinates as { lat?: number; lng?: number } | undefined;
      out.push({
        driverId: id,
        driverName: namaAkun(accounts, id),
        lat: loc.lat,
        lng: loc.lng,
        vehicleType: (accounts.find((a) => a.id === id)?.vehicleType as "motor" | "car" | undefined) ?? "motor",
        pickup:
          pickup && typeof pickup.lat === "number"
            ? { lat: pickup.lat, lng: pickup.lng as number, name: "Titik jemput" }
            : undefined,
        dropoff:
          drop && typeof drop.lat === "number"
            ? { lat: drop.lat, lng: drop.lng as number, name: "Tujuan" }
            : undefined,
        orderId: String(o.id),
      });
    }
    // Driver online lain yang posisinya tercatat tapi belum membawa pesanan.
    for (const [id, loc] of Object.entries(lokasi)) {
      if (sudah.has(id)) continue;
      const l = loc as { lat?: number; lng?: number };
      if (typeof l?.lat !== "number" || typeof l?.lng !== "number") continue;
      out.push({
        driverId: id,
        driverName: namaAkun(accounts, id),
        lat: l.lat,
        lng: l.lng,
      });
    }
    return out;
  }, [semuaOrder, lokasi, accounts]);

  const sedangAntar = useMemo(
    () =>
      semuaOrder
        .filter((o) => ["driver_assigned", "driver_arrived", "in_transit"].includes(o.status))
        .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))),
    [semuaOrder],
  );

  return (
    <div className="space-y-5">
      <DriverMap drivers={drivers} height="420px" />
      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">
          Pesanan sedang diantar ({sedangAntar.length})
        </h2>
        {sedangAntar.length === 0 ? (
          <EmptyState
            title="Tidak ada pesanan yang sedang diantar"
            message="Pesanan yang sudah ditugaskan ke driver dan sedang dalam perjalanan akan muncul di sini."
          />
        ) : (
          <DataTable
            columns={[
              { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
              { key: "type", label: "Layanan", render: (r) => labelLayanan(r.type) },
              { key: "customerId", label: "Pembeli", render: (r) => namaAkun(accounts, r.customerId) },
              { key: "storeIds", label: "Merchant", render: (r) => namaTokoOrder(accounts, r) },
              { key: "driverId", label: "Driver", render: (r) => namaAkun(accounts, r.driverId) },
              { key: "status", label: "Status", render: (r) => <StatusBadge status={String(r.status)} /> },
              { key: "fare", label: "Total", align: "right", render: (r) => formatRupiah(Number(r.fare) || 0) },
              { key: "createdAt", label: "Dibuat", render: (r) => formatTanggalJam(r.createdAt) },
            ]}
            rows={sedangAntar}
            searchFields={["code", "customerName"]}
            searchPlaceholder="Cari kode atau pembeli…"
            emptyTitle="Tidak ada pesanan yang sedang diantar"
          />
        )}
      </section>
    </div>
  );
};
