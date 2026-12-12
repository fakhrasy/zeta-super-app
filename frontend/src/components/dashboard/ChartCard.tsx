/**
 * ChartCard — pembungkus grafik garis/batang yang digambar dengan SVG
 * murni (tanpa dependency chart baru). Data kosong → EmptyState,
 * bukan grafik 0 yang menyesatkan.
 */
import React, { useId, useMemo } from "react";
import { EmptyState } from "./EmptyState";
import { BarChart3 } from "lucide-react";
import { formatAngka } from "../../dashboard/format";

export interface ChartPoint {
  label: string;
  value: number;
}

/** Satu seri garis (untuk grafik arus kas Masuk/Keluar dsb.). */
export interface ChartSeries {
  label: string;
  data: ChartPoint[];
  /** Warna garis; default: hijau aksen Zeta. */
  color?: string;
}

export interface ChartCardProps {
  title: string;
  subtitle?: string;
  /** Seri tunggal (dipakai semua grafik yang sudah ada). */
  data?: ChartPoint[];
  /**
   * Seri jamak (khusus grafik garis, mis. arus kas Masuk vs Keluar) —
   * bila diisi, `data` diabaikan dan legenda seri tampil di kanan atas.
   */
  series?: ChartSeries[];
  type?: "line" | "bar";
  /** Format nilai di sumbu/tooltip (default: angka titik ribuan). */
  formatValue?: (v: number) => string;
  /** Tinggi area grafik (px). */
  height?: number;
  emptyTitle?: string;
  emptyMessage?: string;
  actions?: React.ReactNode;
  className?: string;
}

const W = 640;
const H = 220;
const PAD_L = 8;
const PAD_R = 8;
const PAD_T = 16;
const PAD_B = 28;

export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  subtitle,
  data = [],
  series,
  type = "line",
  formatValue = formatAngka,
  height = 220,
  emptyTitle = "Belum ada data grafik",
  emptyMessage,
  actions,
  className = "",
}) => {
  const gid = useId();
  /** Seri yang dirender: jamak bila `series` diisi, tunggal dari `data`. */
  const seri: ChartSeries[] = useMemo(
    () =>
      series && series.length > 0
        ? series
        : [{ label: title, data, color: "var(--dash-accent)" }],
    [series, title, data],
  );
  const jamak = seri.length > 1;
  const semuaData = useMemo(() => seri.flatMap((s) => s.data), [seri]);
  const max = useMemo(
    () => Math.max(0, ...semuaData.map((d) => d.value)),
    [semuaData],
  );
  const titik = (arr: ChartPoint[]) => {
    if (!arr.length || max === 0) return [];
    const innerW = W - PAD_L - PAD_R;
    const innerH = H - PAD_T - PAD_B;
    return arr.map((d, i) => ({
      x: PAD_L + (arr.length === 1 ? innerW / 2 : (i / (arr.length - 1)) * innerW),
      y: PAD_T + innerH - (d.value / max) * innerH,
      label: d.label,
      value: d.value,
    }));
  };
  const semuaTitik = useMemo(
    () => seri.map((s) => ({ ...s, points: titik(s.data) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seri, max],
  );
  const garis = (pts: Array<{ x: number; y: number }>) =>
    pts
      .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(" ");
  const area = (pts: Array<{ x: number; y: number }>) =>
    pts.length > 1
      ? `${garis(pts)} L${pts[pts.length - 1].x.toFixed(1)},${H - PAD_B} L${pts[0].x.toFixed(1)},${H - PAD_B} Z`
      : "";
  // Grafik batang hanya mendukung satu seri; seri pertama yang dipakai.
  const points = semuaTitik[0]?.points ?? [];
  const barW =
    points.length > 0
      ? Math.max(10, Math.min(44, (W - PAD_L - PAD_R) / points.length - 10))
      : 0;

  return (
    <section
      className={`rounded-xl border border-[var(--dash-border)] bg-[var(--dash-card)] p-5 ${className}`}
      aria-label={title}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-[var(--dash-text)]">{title}</h3>
          {subtitle ? (
            <p className="mt-0.5 text-sm text-[var(--dash-label)]">{subtitle}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {jamak ? (
            <div className="flex items-center gap-3" aria-label="Legenda grafik">
              {seri.map((s) => (
                <span
                  key={s.label}
                  className="flex items-center gap-1.5 text-xs font-medium text-[var(--dash-label)]"
                >
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: s.color ?? "var(--dash-accent)" }}
                  />
                  {s.label}
                </span>
              ))}
            </div>
          ) : null}
          {actions}
        </div>
      </div>
      {semuaData.length === 0 || max === 0 ? (
        <EmptyState
          icon={BarChart3}
          title={emptyTitle}
          message={emptyMessage ?? "Data grafik akan muncul setelah ada transaksi."}
          className="mt-4 border-none py-8"
        />
      ) : (
        <div className="mt-4">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            style={{ height }}
            className="w-full"
            role="img"
            aria-label={`${title}: nilai tertinggi ${formatValue(max)}`}
          >
            {/* Garis grid horizontal */}
            {[0.25, 0.5, 0.75, 1].map((f) => (
              <line
                key={f}
                x1={PAD_L}
                x2={W - PAD_R}
                y1={PAD_T + (H - PAD_T - PAD_B) * (1 - f)}
                y2={PAD_T + (H - PAD_T - PAD_B) * (1 - f)}
                stroke="var(--dash-border)"
                strokeWidth="1"
              />
            ))}
            {/* Nilai tertinggi sumbu Y (kiri atas) */}
            <text x={PAD_L} y={PAD_T - 4} fontSize="11" fill="var(--dash-label)">
              {formatValue(max)}
            </text>
            {type === "line" ? (
              semuaTitik.map((s) => {
                const warna = s.color ?? "var(--dash-accent)";
                const lp = garis(s.points);
                return (
                  <g key={s.label}>
                    {!jamak ? (
                      <path d={area(s.points)} fill={warna} opacity="0.08" />
                    ) : null}
                    <path
                      d={lp}
                      fill="none"
                      stroke={warna}
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                    {s.points.map((p) => (
                      <g key={`${s.label}-${p.label}`}>
                        <circle cx={p.x} cy={p.y} r="4" fill={warna} stroke="#fff" strokeWidth="2" />
                        <title>{`${s.label ? `${s.label} · ` : ""}${p.label}: ${formatValue(p.value)}`}</title>
                      </g>
                    ))}
                  </g>
                );
              })
            ) : (
              points.map((p) => {
                const innerH = H - PAD_T - PAD_B;
                const barH = (p.value / max) * innerH;
                return (
                  <g key={p.label}>
                    <rect
                      x={p.x - barW / 2}
                      y={PAD_T + innerH - barH}
                      width={barW}
                      height={barH}
                      rx="4"
                      fill="var(--dash-accent)"
                    >
                      <title>{`${p.label}: ${formatValue(p.value)}`}</title>
                    </rect>
                  </g>
                );
              })
            )}
            {/* Label sumbu X (maks 12 label supaya tidak bertumpuk).
                O3 (v2.6.19): label tepi memakai textAnchor "middle" di
                x=8 / x=632, jadi separuh teks keluar dari viewBox
                ("Nov 20" terpotong). Label pertama/terakhir kini
                dijangkar ke dalam (start/end) supaya utuh. */}
            {points
              .filter((_, i) => points.length <= 12 || i % Math.ceil(points.length / 12) === 0)
              .map((p, li, arr) => (
                <text
                  key={`l-${p.label}`}
                  x={p.x}
                  y={H - 8}
                  textAnchor={li === 0 ? "start" : li === arr.length - 1 ? "end" : "middle"}
                  fontSize="11"
                  fill="var(--dash-label)"
                >
                  {p.label}
                </text>
              ))}
          </svg>
          <p className="mt-1 text-right text-xs text-[var(--dash-label)]">
            {jamak
              ? seri
                  .map(
                    (s) =>
                      `${s.label} tertinggi: ${formatValue(Math.max(0, ...s.data.map((d) => d.value)))}`,
                  )
                  .join(" · ")
              : `Tertinggi: ${formatValue(max)}`}
          </p>
          <span id={gid} className="sr-only">
            {seri
              .map((s) =>
                s.data.map((d) => `${s.label} ${d.label} ${formatValue(d.value)}`).join(", "),
              )
              .join("; ")}
          </span>
        </div>
      )}
    </section>
  );
};
