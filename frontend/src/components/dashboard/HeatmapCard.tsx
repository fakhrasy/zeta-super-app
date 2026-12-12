/**
 * HeatmapCard — peta jam sibuk (24 jam) untuk analitik toko/admin.
 * Intensitas warna mengikuti nilai relatif terhadap jam tersibuk;
 * jam tanpa data tampil pucat (bukan 0 yang menyesatkan).
 */
import React, { useMemo } from "react";
import { EmptyState } from "./EmptyState";
import { Clock } from "lucide-react";
import { formatAngka } from "../../dashboard/format";

export interface HeatmapHour {
  hour: number; // 0–23
  value: number;
}

export interface HeatmapCardProps {
  title: string;
  subtitle?: string;
  data: HeatmapHour[];
  formatValue?: (v: number) => string;
  emptyTitle?: string;
  emptyMessage?: string;
  className?: string;
}

export const HeatmapCard: React.FC<HeatmapCardProps> = ({
  title,
  subtitle,
  data,
  formatValue = formatAngka,
  emptyTitle = "Belum ada data jam sibuk",
  emptyMessage,
  className = "",
}) => {
  const byHour = useMemo(() => {
    const m = new Map<number, number>();
    data.forEach((d) => m.set(d.hour, d.value));
    return m;
  }, [data]);
  const max = useMemo(() => Math.max(0, ...data.map((d) => d.value)), [data]);
  const tersibuk = useMemo(() => {
    let h = -1;
    let v = 0;
    data.forEach((d) => {
      if (d.value > v) {
        v = d.value;
        h = d.hour;
      }
    });
    return { hour: h, value: v };
  }, [data]);

  return (
    <section
      className={`rounded-xl border border-[var(--dash-border)] bg-[var(--dash-card)] p-5 ${className}`}
      aria-label={title}
    >
      <h3 className="text-base font-semibold text-[var(--dash-text)]">{title}</h3>
      {subtitle ? (
        <p className="mt-0.5 text-sm text-[var(--dash-label)]">{subtitle}</p>
      ) : null}
      {data.length === 0 || max === 0 ? (
        <EmptyState
          icon={Clock}
          title={emptyTitle}
          message={emptyMessage ?? "Jam sibuk akan muncul setelah ada pesanan."}
          className="mt-4 border-none py-8"
        />
      ) : (
        <>
          <div className="mt-4 grid grid-cols-6 gap-1.5 sm:grid-cols-12">
            {Array.from({ length: 24 }, (_, h) => {
              const v = byHour.get(h) ?? 0;
              const f = max > 0 ? v / max : 0;
              const bg =
                f === 0
                  ? "var(--dash-page)"
                  : f < 0.34
                    ? "#BBF7D0"
                    : f < 0.67
                      ? "#86EFAC"
                      : "var(--dash-accent)";
              return (
                <div
                  key={h}
                  className="flex flex-col items-center gap-1"
                  title={`${String(h).padStart(2, "0")}:00 — ${formatValue(v)}`}
                >
                  <span
                    aria-hidden="true"
                    className="h-9 w-full rounded-md"
                    style={{ backgroundColor: bg }}
                  />
                  <span className="text-[10px] leading-none text-[var(--dash-label)]">
                    {String(h).padStart(2, "0")}
                  </span>
                  <span className="sr-only">
                    {`Jam ${h}: ${formatValue(v)}`}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-sm text-[var(--dash-label)]">
            Jam tersibuk:{" "}
            <span className="font-semibold text-[var(--dash-text)]">
              {tersibuk.hour >= 0
                ? `${String(tersibuk.hour).padStart(2, "0")}:00 (${formatValue(tersibuk.value)})`
                : "—"}
            </span>
          </p>
        </>
      )}
    </section>
  );
};
