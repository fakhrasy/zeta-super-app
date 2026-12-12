/**
 * LiveOrderFeed — daftar pesanan masuk terbaru (live layer).
 * Diisi dari snapshot polling (useLivePolling); order yang muncul
 * sejak poll terakhir mendapat badge "baru". Daftar kosong →
 * EmptyState, bukan daftar 0 yang menyesatkan.
 */
import React, { useMemo } from "react";
import { ShoppingBag } from "lucide-react";
import type { ZetaRecord } from "./types";
import { StatusBadge } from "../components/dashboard/StatusBadge";
import { EmptyState } from "../components/dashboard/EmptyState";
import { formatRupiah, formatTanggalJam } from "./format";
import { labelStatusToko } from "../utils/orderLabels";

const TYPE_LABEL: Record<string, string> = {
  food: "Makanan",
  market: "Belanja",
  ride: "Ojek",
  car: "Mobil",
  send: "Kirim paket",
};

export interface LiveOrderFeedProps {
  orders: ZetaRecord[];
  /** Id order yang muncul sejak poll terakhir (badge "baru"). */
  newOrderIds?: string[];
  /** Nama pembeli dari order (pemanggil yang tahu cara lookup akun). */
  getBuyerName?: (order: ZetaRecord) => string | undefined;
  onSelect?: (order: ZetaRecord) => void;
  onClearNew?: () => void;
  /** Jumlah maksimum yang ditampilkan (default 10). */
  limit?: number;
  className?: string;
}

export const LiveOrderFeed: React.FC<LiveOrderFeedProps> = ({
  orders,
  newOrderIds = [],
  getBuyerName,
  onSelect,
  onClearNew,
  limit = 10,
  className = "",
}) => {
  const terbaru = useMemo(() => {
    const sorted = [...orders].sort((a, b) => {
      const ta = Date.parse(String(a.createdAt ?? "")) || 0;
      const tb = Date.parse(String(b.createdAt ?? "")) || 0;
      return tb - ta;
    });
    return sorted.slice(0, limit);
  }, [orders, limit]);
  const baru = new Set(newOrderIds);

  return (
    <section
      className={`rounded-xl border border-[var(--dash-border)] bg-[var(--dash-card)] p-5 ${className}`}
      aria-label="Pesanan masuk terbaru"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-[var(--dash-text)]">
          Pesanan masuk
        </h3>
        {newOrderIds.length > 0 && onClearNew ? (
          <button
            type="button"
            onClick={onClearNew}
            className="text-sm font-semibold text-[var(--dash-accent)] hover:underline"
          >
            Tandai sudah dibaca
          </button>
        ) : null}
      </div>
      {terbaru.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="Belum ada pesanan masuk"
          message="Pesanan baru akan muncul di sini secara otomatis."
          className="mt-4 border-none py-8"
        />
      ) : (
        <ul className="mt-3 divide-y divide-[var(--dash-border)]">
          {terbaru.map((o) => {
            const isBaru = baru.has(String(o.id ?? ""));
            const buyer = getBuyerName?.(o);
            return (
              <li key={String(o.id)}>
                <button
                  type="button"
                  onClick={onSelect ? () => onSelect(o) : undefined}
                  disabled={!onSelect}
                  className={`flex w-full items-start gap-3 py-3 text-left ${
                    onSelect ? "cursor-pointer hover:bg-[var(--dash-page)] rounded-lg px-2 -mx-2" : ""
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                      isBaru ? "bg-[var(--dash-accent)]/10 text-[var(--dash-accent)]" : "bg-[var(--dash-page)] text-[var(--dash-accent)]"
                    }`}
                  >
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--dash-text)]">
                        {String(o.code ?? o.id ?? "")}
                      </span>
                      {isBaru ? (
                        <span className="rounded-full bg-[var(--dash-accent)] px-2 py-0.5 text-[11px] font-bold text-white">
                          Baru
                        </span>
                      ) : null}
                      {/* FIX 9: label sadar-pembayaran — pesanan lunas
                          tampil "Menunggu konfirmasi", bukan "Menunggu bayar". */}
                      <StatusBadge status={String(o.status ?? "pending")} label={labelStatusToko(String(o.status ?? "pending"), String(o.paymentState ?? "pending"))} />
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-[var(--dash-label)]">
                      {TYPE_LABEL[String(o.type ?? "")] ?? String(o.type ?? "Pesanan")}
                      {buyer ? ` · ${buyer}` : ""}
                      {o.createdAt ? ` · ${formatTanggalJam(o.createdAt)}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-bold text-[var(--dash-text)]">
                    {formatRupiah(Number(o.fare ?? o.subtotal ?? 0))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
