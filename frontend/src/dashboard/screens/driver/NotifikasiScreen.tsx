/**
 * Notifikasi driver (Fase 1) — tujuan tombol lonceng di header.
 *
 * Daftar notifikasi (order baru, pesanan batal, chat masuk, payout,
 * penarikan). Menandai dibaca hanya mengubah field `read` (satu-satunya
 * yang diizinkan server untuk notifikasi).
 */
import React, { useMemo, useState } from "react";
import { Bell } from "lucide-react";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { Tabs } from "../../../components/dashboard/Tabs";
import { useToast } from "../../../components/dashboard/Toast";
import { formatTanggalJam } from "../../format";
import {
  DRIVER_BASE,
  patchSatu,
  useDriver,
} from "./helpers";

type TabKey = "semua" | "belum" | "order" | "lainnya";

export const NotifikasiScreen: React.FC = () => {
  const d = useDriver();
  const toast = useToast();
  const [tab, setTab] = useState<TabKey>("semua");

  const belumDibaca = d.notifications.filter((n) => n.read !== true).length;

  const tampil = useMemo(() => {
    switch (tab) {
      case "belum":
        return d.notifications.filter((n) => n.read !== true);
      case "order":
        return d.notifications.filter((n) => n.type === "order");
      case "lainnya":
        return d.notifications.filter((n) => n.type !== "order");
      default:
        return d.notifications;
    }
  }, [d.notifications, tab]);

  const tandaiDibaca = async (n: (typeof d.notifications)[number]) => {
    if (n.read === true) return;
    await patchSatu(
      d,
      "zeta-notifications-v2",
      n,
      { ...n, read: true },
      undefined,
      toast,
    );
  };

  const tandaiSemua = async () => {
    const belum = d.notifications.filter((n) => n.read !== true);
    if (belum.length === 0) return;
    // Satu patch per notifikasi (server hanya mengizinkan read milik sendiri).
    let ok = 0;
    for (const n of belum) {
      const r = await patchSatu(d, "zeta-notifications-v2", n, {
        ...n,
        read: true,
      });
      if (r) ok += 1;
    }
    if (ok > 0) toast.success(`${ok} notifikasi ditandai sudah dibaca.`);
  };

  /** Klik baris: tandai dibaca, lalu buka detail pesanan bila ada orderId. */
  const buka = (n: (typeof d.notifications)[number]) => {
    void tandaiDibaca(n);
    if (n.orderId) {
      d.navigate(`${DRIVER_BASE}/pesanan?order=${encodeURIComponent(String(n.orderId))}`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-[var(--dash-label)]">
          {belumDibaca > 0
            ? `${belumDibaca} belum dibaca`
            : "Semua notifikasi sudah dibaca"}
        </p>
        {belumDibaca > 0 ? (
          <button
            type="button"
            onClick={() => void tandaiSemua()}
            className="text-sm font-semibold text-[var(--dash-accent)] hover:underline"
          >
            Tandai semua sudah dibaca
          </button>
        ) : null}
      </div>

      <Tabs
        tabs={[
          { value: "semua", label: "Semua", count: d.notifications.length },
          { value: "belum", label: "Belum dibaca", count: belumDibaca },
          {
            value: "order",
            label: "Pesanan",
            count: d.notifications.filter((n) => n.type === "order").length,
          },
          {
            value: "lainnya",
            label: "Lainnya",
            count: d.notifications.filter((n) => n.type !== "order").length,
          },
        ]}
        value={tab}
        onChange={(v) => setTab(v as TabKey)}
      />

      {tampil.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={
            tab === "belum"
              ? "Tidak ada notifikasi belum dibaca"
              : "Belum ada notifikasi"
          }
          message="Pemberitahuan order baru, pesanan batal, chat masuk, payout, dan penarikan akan muncul di sini."
        />
      ) : (
        <ul className="space-y-2">
          {tampil.map((n) => {
            const order = n.orderId
              ? d.orders.find((o) => o.id === n.orderId)
              : undefined;
            return (
              <li
                key={String(n.id)}
                className={`rounded-xl border ${
                  n.read === true
                    ? "border-[#E5E7EB] bg-white"
                    : "border-[var(--dash-accent)]/40 bg-[var(--dash-accent)]/5"
                }`}
              >
                <button
                  type="button"
                  onClick={() => buka(n)}
                  className="block w-full rounded-xl p-4 text-left"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#1A1A1A]">
                      {String(n.title ?? "Notifikasi")}
                    </span>
                    {n.read !== true ? (
                      <span className="rounded-full bg-[var(--dash-accent)] px-2 py-0.5 text-[11px] font-bold text-white">
                        Baru
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-sm text-[var(--dash-label)]">
                    {String(n.body ?? "")}
                  </span>
                  <span className="mt-1 block text-xs text-[var(--dash-label)]">
                    {n.createdAt ? formatTanggalJam(n.createdAt) : ""}
                    {order ? ` · Pesanan ${String(order.code ?? order.id)} — ketuk untuk membuka` : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
