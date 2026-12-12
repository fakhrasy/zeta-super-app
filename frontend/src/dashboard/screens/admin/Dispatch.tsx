/**
 * Dispatch & penugasan driver — pesanan siap antar yang belum punya
 * driver (food_ready / packed / pending ride-car-send berbayar),
 * tugaskan manual ke driver online terverifikasi, plus beban kerja
 * tiap driver (berapa pesanan aktif yang sedang dibawa).
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { useToast } from "../../../components/dashboard/Toast";
import { DataTable } from "../../../components/dashboard/DataTable";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { DetailDrawer } from "../../../components/dashboard/DetailDrawer";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { formatRupiah, formatTanggalJam } from "../../format";
import { daftar, labelLayanan, namaAkun, namaTokoOrder, patchAdmin } from "./helpers";
import { OrderDetailDrawer } from "./OrderDetailDrawer";
import type { ZetaRecord } from "../../types";

const SIAP: Record<string, string[]> = {
  food: ["food_ready"],
  market: ["packed"],
  ride: ["pending"],
  car: ["pending"],
  send: ["pending"],
};

export const DispatchAdmin: React.FC = () => {
  const { data, accounts, refresh, setSnapshot } = useDashboard();
  const toast = useToast();
  const [detailId, setDetailId] = useState<string | null>(null);
  const [pilih, setPilih] = useState<ZetaRecord | null>(null);
  const [driverPilih, setDriverPilih] = useState("");
  const [memproses, setMemproses] = useState(false);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const roster = useMemo(() => daftar(data, "zeta-drivers-v2"), [data]);
  const availability = useMemo(() => {
    const m = new Map<string, boolean>();
    const raw = data["zeta-driver-availability-v2"];
    if (raw && !Array.isArray(raw)) {
      for (const [k, v] of Object.entries(raw)) {
        // Nilai MAPS ini boolean; tipenya di bootstrap generik (ZetaRecord).
        const nilai = v as unknown as boolean;
        m.set(k, nilai !== false);
      }
    }
    return m;
  }, [data]);

  const tanpaDriver = useMemo(
    () =>
      semuaOrder
        .filter(
          (o) =>
            !o.driverId &&
            (o.paymentState === "paid" || o.paymentState === "cod") &&
            (SIAP[o.type as string] ?? []).includes(o.status),
        )
        .sort((a, b) => String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? ""))),
    [semuaOrder],
  );

  const beban = useMemo(() => {
    const aktif = semuaOrder.filter(
      (o) => o.driverId && !["completed", "cancelled"].includes(o.status),
    );
    const perDriver = new Map<string, ZetaRecord[]>();
    for (const o of aktif) {
      const k = String(o.driverId);
      if (!perDriver.has(k)) perDriver.set(k, []);
      perDriver.get(k)!.push(o);
    }
    return roster.map((d) => ({
      driver: d,
      aktif: perDriver.get(String(d.id)) ?? [],
      tersediaPeta: availability.get(String(d.id)),
    }));
  }, [roster, semuaOrder, availability]);

  const driverBisa = useMemo(
    () =>
      roster.filter(
        (d) =>
          d.isVerified === true &&
          d.isOnline === true &&
          !(beban.find((b) => String(b.driver.id) === String(d.id))?.aktif.length ?? 0),
      ),
    [roster, beban],
  );

  async function tugaskan() {
    if (!pilih) return;
    const d = roster.find((r) => String(r.id) === driverPilih);
    if (!d) {
      toast.error("Pilih driver dulu.");
      return;
    }
    setMemproses(true);
    const ok = await patchAdmin(
      [
        {
          key: "zeta-orders-v2",
          id: String(pilih.id),
          before: pilih,
          after: {
            ...pilih,
            driverId: d.id,
            driverName: d.name,
            driverVehicle: `${d.vehicleModel ?? ""} (${d.vehiclePlate ?? ""})`.trim(),
            status: "driver_assigned",
          },
        },
      ],
      { setSnapshot, refresh },
      toast,
      `Driver ${d.name} ditugaskan ke pesanan ${pilih.code ?? pilih.id}.`,
    );
    setMemproses(false);
    if (ok) setPilih(null);
  }

  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">
          Menunggu driver ({tanpaDriver.length})
        </h2>
        <DataTable
          columns={[
            { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
            { key: "type", label: "Layanan", render: (r) => labelLayanan(r.type) },
            { key: "customerId", label: "Pembeli", render: (r) => namaAkun(accounts, r.customerId) },
            { key: "storeIds", label: "Merchant", render: (r) => namaTokoOrder(accounts, r) },
            { key: "status", label: "Status", render: (r) => <StatusBadge status={String(r.status)} /> },
            { key: "fare", label: "Total", align: "right", render: (r) => formatRupiah(Number(r.fare) || 0) },
            { key: "createdAt", label: "Dibuat", render: (r) => formatTanggalJam(r.createdAt) },
          ]}
          rows={tanpaDriver}
          searchFields={["code", "customerName"]}
          searchPlaceholder="Cari kode atau pembeli…"
          onSelect={(r) => setPilih(r)}
          emptyTitle="Tidak ada pesanan menunggu driver"
          emptyMessage="Pesanan berbayar yang siap diantar akan ditugaskan otomatis ke driver simulasi bila ada; sisanya muncul di sini."
        />
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">
          Driver online & beban kerja
        </h2>
        {beban.length === 0 ? (
          <EmptyState
            title="Belum ada driver terdaftar"
            message="Driver yang mendaftar akan muncul di sini."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {beban.map(({ driver, aktif, tersediaPeta }) => (
              <article
                key={String(driver.id)}
                className="rounded-xl border border-[#E5E7EB] bg-white p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-[#1A1A1A]">{String(driver.name)}</h3>
                    <p className="text-sm text-[var(--dash-label)]">
                      {String(driver.vehicleModel ?? "")} · {String(driver.vehiclePlate ?? "")}
                    </p>
                  </div>
                  <StatusBadge status={driver.isOnline === true ? "online" : "offline"} />
                </div>
                <p className="mt-3 text-sm">
                  <span className="text-[var(--dash-label)]">Sedang mengantar: </span>
                  <span className="font-semibold">{aktif.length} pesanan</span>
                </p>
                <p className="text-sm">
                  <span className="text-[var(--dash-label)]">Terverifikasi: </span>
                  <span className="font-semibold">{driver.isVerified === true ? "Ya" : "Belum"}</span>
                  {tersediaPeta === false ? <span className="text-[#DC2626]"> · nonaktif di peta ketersediaan</span> : ""}
                </p>
                <p className="text-sm">
                  <span className="text-[var(--dash-label)]">Total trip: </span>
                  <span className="font-semibold">{Number(driver.totalTrips) || 0}</span>
                  <span className="text-[var(--dash-label)]"> · rating </span>
                  <span className="font-semibold">{Number(driver.rating) || 0}</span>
                </p>
                {aktif.length > 0 ? (
                  <ul className="mt-2 space-y-1 border-t border-[#E5E7EB] pt-2 text-sm">
                    {aktif.map((o) => (
                      <li key={String(o.id)}>
                        <button
                          type="button"
                          onClick={() => setDetailId(String(o.id))}
                          className="font-medium text-[var(--dash-accent)] hover:underline"
                        >
                          {String(o.code ?? o.id)}
                        </button>
                        <span className="text-[var(--dash-label)]"> · {labelLayanan(o.type)}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>

      <DetailDrawer
        open={pilih !== null}
        onClose={() => setPilih(null)}
        title={pilih ? `Tugaskan driver — ${String(pilih.code ?? pilih.id)}` : "Tugaskan driver"}
        subtitle={pilih ? `${labelLayanan(pilih.type)} · ${namaTokoOrder(accounts, pilih)}` : undefined}
      >
        {pilih ? (
          <div className="space-y-4 text-sm">
            <p>
              <span className="text-[var(--dash-label)]">Pembeli: </span>
              <span className="font-medium">{namaAkun(accounts, pilih.customerId)}</span>
            </p>
            <p>
              <span className="text-[var(--dash-label)]">Total: </span>
              <span className="font-semibold">{formatRupiah(Number(pilih.fare) || 0)}</span>
            </p>
            <div>
              <label htmlFor="pilih-driver" className="mb-1 block font-medium">
                Driver online & terverifikasi yang sedang tidak mengantar
              </label>
              <select
                id="pilih-driver"
                value={driverPilih}
                onChange={(e) => setDriverPilih(e.target.value)}
                className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2"
              >
                <option value="">Pilih driver…</option>
                {driverBisa.map((d) => (
                  <option key={String(d.id)} value={String(d.id)}>
                    {String(d.name)} · {String(d.vehicleModel ?? "")} ({String(d.vehiclePlate ?? "")})
                  </option>
                ))}
              </select>
              {driverBisa.length === 0 ? (
                <p className="mt-1 text-xs text-[#DC2626]">
                  Tidak ada driver online yang bebas saat ini.
                </p>
              ) : null}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={memproses || !driverPilih}
                onClick={() => void tugaskan()}
                className="rounded-lg bg-[var(--dash-accent)] px-4 py-2 font-semibold text-white disabled:opacity-50"
              >
                Tugaskan driver
              </button>
              <button
                type="button"
                onClick={() => {
                  setPilih(null);
                  setDetailId(String(pilih.id));
                }}
                className="rounded-lg border border-[#E5E7EB] px-4 py-2 font-semibold hover:bg-[var(--dash-page)]"
              >
                Lihat detail pesanan
              </button>
            </div>
            <p className="text-xs text-[var(--dash-label)]">
              Penugasan manual menimpa dispatch simulasi — pesanan yang
              ditugaskan ke driver manusia tidak lagi dimajukan otomatis.
            </p>
          </div>
        ) : null}
      </DetailDrawer>

      <OrderDetailDrawer orderId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
