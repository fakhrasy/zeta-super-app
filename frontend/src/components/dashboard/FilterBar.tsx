/**
 * FilterBar — baris filter di atas tabel/daftar: pencarian + pilihan
 * (select) + rentang tanggal + tombol reset. Semua filter dikontrol
 * lewat props; komponen ini tidak memegang data sendiri.
 */
import React from "react";
import { SearchInput } from "./SearchInput";
import { DateRangePicker, type DateRange } from "./DateRangePicker";

export interface FilterOption {
  value: string;
  label: string;
}

export interface FilterSelect {
  key: string;
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
}

export interface FilterBarProps {
  search?: { value: string; onChange: (v: string) => void; placeholder?: string };
  selects?: FilterSelect[];
  dateRange?: { value: DateRange; onChange: (r: DateRange) => void };
  /** Dipanggil saat tombol "Reset filter" ditekan. */
  onReset?: () => void;
  /** Ada filter aktif (selain pencarian kosong) — menentukan tombol reset. */
  hasActiveFilter?: boolean;
  className?: string;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  search,
  selects,
  dateRange,
  onReset,
  hasActiveFilter = false,
  className = "",
}) => (
  <div className={`flex flex-wrap items-end gap-2.5 ${className}`}>
    {search ? (
      <SearchInput
        value={search.value}
        onChange={search.onChange}
        placeholder={search.placeholder ?? "Cari…"}
        className="w-full sm:w-64"
      />
    ) : null}
    {selects?.map((s) => (
      <label key={s.key} className="flex flex-col gap-1">
        <span className="text-xs font-medium text-[var(--dash-label)]">{s.label}</span>
        <select
          aria-label={s.label}
          value={s.value}
          onChange={(e) => s.onChange(e.target.value)}
          className="min-h-11 rounded-lg border border-[var(--dash-border)] bg-[var(--dash-card)] px-3 py-2.5 text-sm text-[var(--dash-text)] outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
        >
          {s.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    ))}
    {dateRange ? (
      <DateRangePicker value={dateRange.value} onChange={dateRange.onChange} />
    ) : null}
    {onReset && hasActiveFilter ? (
      <button
        type="button"
        onClick={onReset}
        className="min-h-11 rounded-lg border border-[var(--dash-border)] bg-[var(--dash-card)] px-4 text-sm font-semibold text-[#DC2626] transition-colors hover:border-[#DC2626]"
      >
        Reset filter
      </button>
    ) : null}
  </div>
);
