/**
 * DateRangePicker — pemilih rentang tanggal (input date + preset).
 * Nilai berupa string YYYY-MM-DD; kosong = tanpa batas.
 * Preset memakai tanggal WIB (Asia/Jakarta), mengikuti utils yang ada.
 */
import React, { useMemo } from "react";
import { todayWibDate } from "../../utils/catalogFilters";

export interface DateRange {
  from: string;
  to: string;
}

export interface DateRangePickerProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
  label?: string;
  className?: string;
}

/**
 * Tambah/kurangi hari dari tanggal WIB "YYYY-MM-DD".
 * Aritmetika murni di kalender UTC (bukan Date lokal + toISOString —
 * pola `T00:00:00+07:00` + toISOString mengembalikan satu hari lebih
 * awal karena 00:00 WIB = 17:00 UTC hari sebelumnya).
 */
function tambahHari(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  value,
  onChange,
  label = "Rentang tanggal",
  className = "",
}) => {
  const hariIni = useMemo(() => todayWibDate(), []);
  const presets: Array<{ label: string; range: DateRange }> = [
    { label: "Hari ini", range: { from: hariIni, to: hariIni } },
    { label: "7 hari", range: { from: tambahHari(hariIni, -6), to: hariIni } },
    {
      label: "30 hari",
      range: { from: tambahHari(hariIni, -29), to: hariIni },
    },
    {
      label: "Bulan ini",
      range: { from: `${hariIni.slice(0, 8)}01`, to: hariIni },
    },
  ];
  const aktif = presets.find(
    (p) => p.range.from === value.from && p.range.to === value.to,
  )?.label;
  const inputCls =
    "min-h-11 rounded-lg border border-[var(--dash-border)] bg-[var(--dash-card)] px-3 py-2.5 text-sm text-[var(--dash-text)] outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20";
  return (
    <fieldset className={className}>
      <legend className="sr-only">{label}</legend>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            aria-label="Dari tanggal"
            value={value.from}
            max={value.to || undefined}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
            className={inputCls}
          />
          <span aria-hidden="true" className="text-sm text-[var(--dash-label)]">
            –
          </span>
          <input
            type="date"
            aria-label="Sampai tanggal"
            value={value.to}
            min={value.from || undefined}
            onChange={(e) => onChange({ ...value, to: e.target.value })}
            className={inputCls}
          />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Preset cepat">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              aria-pressed={aktif === p.label}
              onClick={() => onChange(p.range)}
              className={`min-h-9 rounded-full border px-3 text-xs font-semibold transition-colors ${
                aktif === p.label
                  ? "border-[var(--dash-accent)] bg-[var(--dash-accent)] text-white"
                  : "border-[var(--dash-border)] bg-[var(--dash-card)] text-[var(--dash-text)] hover:border-[var(--dash-accent)] hover:text-[var(--dash-accent)]"
              }`}
            >
              {p.label}
            </button>
          ))}
          {(value.from || value.to) && (
            <button
              type="button"
              onClick={() => onChange({ from: "", to: "" })}
              className="min-h-9 rounded-full border border-[var(--dash-border)] bg-[var(--dash-card)] px-3 text-xs font-semibold text-[#DC2626] hover:border-[#DC2626]"
            >
              Hapus
            </button>
          )}
        </div>
      </div>
    </fieldset>
  );
};
