/**
 * DataTable — tabel generik dashboard: header abu, pencarian +
 * filter tanggal/status di atas (via FilterBar), klik baris → onSelect.
 * Baris kosong menampilkan EmptyState, bukan baris 0 yang menyesatkan.
 * Pagination diserahkan ke komponen Pagination oleh pemanggil.
 */
import React, { useEffect, useMemo, useState } from "react";
import { FilterBar } from "./FilterBar";
import { EmptyState } from "./EmptyState";
import { parseTanggal, wibYmd } from "../../dashboard/format";
import type { DateRange } from "./DateRangePicker";

export interface DataTableColumn<T> {
  key: string;
  label: string;
  /** Render isi sel; default: String(row[key]). */
  render?: (row: T) => React.ReactNode;
  align?: "left" | "right" | "center";
  /** Lebar kolom (CSS width). */
  width?: string;
}

export interface DataTableProps<T extends { id: string }> {
  columns: DataTableColumn<T>[];
  rows: T[];
  /** Pencarian bebas: field yang ikut dicari (dipakai String(field)). */
  searchFields?: Array<keyof T>;
  searchPlaceholder?: string;
  /** Filter status: {value, options} — value "" = semua. */
  statusFilter?: {
    value: string;
    options: Array<{ value: string; label: string }>;
    onChange: (v: string) => void;
    /** Field baris yang dibandingkan dengan value (default "status"). */
    field?: keyof T;
  };
  /** Filter rentang tanggal (field "createdAt" default). */
  dateFilter?: {
    value: DateRange;
    onChange: (r: DateRange) => void;
    field?: keyof T;
  };
  onSelect?: (row: T) => void;
  emptyTitle?: string;
  emptyMessage?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  className?: string;
  /** Nilai awal kolom pencarian (mis. dari query `?q=` pencarian header). */
  initialSearch?: string;
  /**
   * Dipanggil tiap kali baris yang tampil berubah (pencarian / filter
   * status / filter tanggal di dalam tabel) — dipakai tombol export
   * supaya file berisi persis baris yang tampil, bukan semua baris.
   */
  onFilteredRowsChange?: (rows: T[]) => void;
}

export function DataTable<T extends { id: string }>({
  columns,
  rows,
  searchFields,
  searchPlaceholder = "Cari…",
  statusFilter,
  dateFilter,
  onSelect,
  emptyTitle = "Belum ada data",
  emptyMessage,
  emptyActionLabel,
  onEmptyAction,
  className = "",
  initialSearch = "",
  onFilteredRowsChange,
}: DataTableProps<T>) {
  const [search, setSearch] = useState(initialSearch);
  const filtered = useMemo(() => {
    let out = rows;
    const q = search.trim().toLowerCase();
    if (q && searchFields?.length) {
      out = out.filter((r) =>
        searchFields.some((f) =>
          String(r[f] ?? "").toLowerCase().includes(q),
        ),
      );
    }
    if (statusFilter?.value) {
      const field = statusFilter.field ?? ("status" as keyof T);
      out = out.filter((r) => String(r[field] ?? "") === statusFilter.value);
    }
    if (dateFilter && (dateFilter.value.from || dateFilter.value.to)) {
      const field = dateFilter.field ?? ("createdAt" as keyof T);
      out = out.filter((r) => {
        const d = parseTanggal(r[field]);
        if (!d) return false;
        const ymd = wibYmd(d);
        if (dateFilter.value.from && ymd < dateFilter.value.from) return false;
        if (dateFilter.value.to && ymd > dateFilter.value.to) return false;
        return true;
      });
    }
    return out;
  }, [rows, search, searchFields, statusFilter, dateFilter]);

  useEffect(() => {
    onFilteredRowsChange?.(filtered);
  }, [filtered, onFilteredRowsChange]);

  const hasFilter =
    Boolean(search) ||
    Boolean(statusFilter?.value) ||
    Boolean(dateFilter?.value.from || dateFilter?.value.to);

  const resetFilter = () => {
    setSearch("");
    statusFilter?.onChange("");
    dateFilter?.onChange({ from: "", to: "" });
  };

  return (
    <div className={className}>
      <FilterBar
        search={
          searchFields?.length
            ? { value: search, onChange: setSearch, placeholder: searchPlaceholder }
            : undefined
        }
        selects={
          statusFilter
            ? [
                {
                  key: "status",
                  label: "Status",
                  value: statusFilter.value,
                  options: [
                    { value: "", label: "Semua status" },
                    ...statusFilter.options,
                  ],
                  onChange: statusFilter.onChange,
                },
              ]
            : undefined
        }
        dateRange={dateFilter}
        onReset={resetFilter}
        hasActiveFilter={hasFilter}
        className="mb-3"
      />
      {filtered.length === 0 ? (
        <EmptyState
          title={emptyTitle}
          message={emptyMessage}
          actionLabel={emptyActionLabel}
          onAction={onEmptyAction}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--dash-border)] bg-[var(--dash-card)]">
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <thead>
              <tr className="bg-[var(--dash-page)] text-left">
                {columns.map((c) => (
                  <th
                    key={c.key}
                    scope="col"
                    style={c.width ? { width: c.width } : undefined}
                    className={`px-4 py-3 text-xs font-semibold text-[var(--dash-label)] ${
                      c.align === "right"
                        ? "text-right"
                        : c.align === "center"
                          ? "text-center"
                          : "text-left"
                    }`}
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr
                  key={row.id}
                  onClick={onSelect ? () => onSelect(row) : undefined}
                  className={`border-t border-[var(--dash-border)] ${
                    onSelect
                      ? "cursor-pointer hover:bg-[var(--dash-page)] focus-visible:outline-2 focus-visible:outline-[var(--dash-accent)]"
                      : ""
                  }`}
                  tabIndex={onSelect ? 0 : undefined}
                  onKeyDown={
                    onSelect
                      ? (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onSelect(row);
                          }
                        }
                      : undefined
                  }
                >
                  {columns.map((c) => (
                    <td
                      key={c.key}
                      className={`px-4 py-3 align-top text-[var(--dash-text)] ${
                        c.align === "right"
                          ? "text-right"
                          : c.align === "center"
                            ? "text-center"
                            : "text-left"
                      }`}
                    >
                      {c.render ? c.render(row) : String(row[c.key as keyof T] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
