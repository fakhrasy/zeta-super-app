/**
 * Jam sibuk & antrean dapur — heatmap pesanan per jam (0–23, komponen
 * bersama HeatmapCard) + pesanan berstatus kitchen_preparing yang
 * dikelompokkan per merchant.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { HeatmapCard } from "../../../components/dashboard/HeatmapCard";
import { DataTable } from "../../../components/dashboard/DataTable";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { formatRupiah, formatTanggalJam } from "../../format";
import { daftar, labelLayanan, namaAkun, namaTokoOrder, parseTanggal } from "./helpers";

export const JamSibukAdmin: React.FC = () => {
  const { data, accounts } = useDashboard();

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const perJam = useMemo(() => {
    const hitung = new Array<number>(24).fill(0);
    for (const o of semuaOrder) {
      const d = parseTanggal(o.createdAt);
      if (!d) continue;
      const jam = Number(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          hour12: false,
        }).format(d),
      );
      if (jam >= 0 && jam < 24) hitung[jam]++;
    }
    return hitung.map((value, hour) => ({ hour, value }));
  }, [semuaOrder]);

  const dapur = useMemo(() => {
    const antre = semuaOrder.filter(
      (o) => o.type === "food" && o.status === "kitchen_preparing",
    );
    const perMerchant = new Map<string, typeof antre>();
    for (const o of antre) {
      const k = (o.storeIds as string[] | undefined)?.[0] ?? "—";
      if (!perMerchant.has(k)) perMerchant.set(k, []);
      perMerchant.get(k)!.push(o);
    }
    return [...perMerchant.entries()]
      .map(([storeId, list]) => ({
        storeId,
        nama: namaTokoOrder(accounts, list[0]),
        list: [...list].sort((a, b) =>
          String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")),
        ),
      }))
      .sort((a, b) => b.list.length - a.list.length);
  }, [semuaOrder, accounts]);

  const semuaDapur = useMemo(() => dapur.flatMap((d) => d.list), [dapur]);

  return (
    <div className="space-y-6">
      <HeatmapCard
        title="Jam sibuk"
        subtitle="Jumlah pesanan per jam (WIB), dari seluruh pesanan yang tercatat"
        data={perJam}
        formatValue={(v) => `${v} pesanan`}
        emptyTitle="Belum ada data jam sibuk"
        emptyMessage="Pesanan yang masuk akan mengisi heatmap ini."
      />

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">
          Antrean dapur per merchant ({semuaDapur.length} pesanan disiapkan)
        </h2>
        {dapur.length === 0 ? (
          <EmptyState
            title="Dapur sedang tidak antre"
            message="Pesanan makanan berstatus “Disiapkan” akan muncul di sini, dikelompokkan per merchant."
          />
        ) : (
          <div className="space-y-4">
            {dapur.map((d) => (
              <article key={d.storeId} className="rounded-xl border border-[#E5E7EB] bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-[#1A1A1A]">{d.nama}</h3>
                  <span className="rounded-full bg-[#EAB308]/15 px-3 py-1 text-sm font-semibold text-[#854D0E]">
                    {d.list.length} antre
                  </span>
                </div>
                <ul className="mt-3 divide-y divide-[#E5E7EB] text-sm">
                  {d.list.map((o) => (
                    <li key={String(o.id)} className="flex items-center justify-between gap-2 py-2">
                      <span>
                        <span className="font-medium">{String(o.code ?? o.id)}</span>
                        <span className="block text-xs text-[var(--dash-label)]">
                          {namaAkun(accounts, o.customerId)} · {formatTanggalJam(o.createdAt)}
                        </span>
                      </span>
                      <span className="font-semibold">{formatRupiah(Number(o.fare) || 0)}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
