/**
 * Pagination — halaman tabel (nomor berjendela + sebelum/berikut).
 * Semua angka berasal dari props; tidak ada data dummy.
 */
import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface PaginationProps {
  page: number;
  totalPages: number;
  totalItems?: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  className?: string;
}

function halamanSekitar(page: number, total: number): number[] {
  const out = new Set<number>([1, total, page - 1, page, page + 1]);
  return [...out].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
}

export const Pagination: React.FC<PaginationProps> = ({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  className = "",
}) => {
  if (totalPages <= 1) return null;
  const pages = halamanSekitar(page, totalPages);
  const from =
    totalItems !== undefined && pageSize
      ? (page - 1) * pageSize + 1
      : undefined;
  const to =
    totalItems !== undefined && pageSize
      ? Math.min(page * pageSize, totalItems)
      : undefined;
  const btn =
    "flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-[var(--dash-border)] bg-[var(--dash-card)] px-2.5 text-sm font-medium text-[var(--dash-text)] transition-colors hover:border-[var(--dash-accent)] hover:text-[var(--dash-accent)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[var(--dash-border)] disabled:hover:text-[var(--dash-text)]";
  return (
    <nav
      aria-label="Halaman"
      className={`flex flex-wrap items-center justify-between gap-3 ${className}`}
    >
      <p className="text-sm text-[var(--dash-label)]">
        {from !== undefined && to !== undefined && totalItems !== undefined
          ? `Menampilkan ${from}–${to} dari ${totalItems}`
          : `Halaman ${page} dari ${totalPages}`}
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label="Halaman sebelumnya"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className={btn}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        {pages.map((n, i) => (
          <React.Fragment key={n}>
            {i > 0 && pages[i - 1] !== n - 1 ? (
              <span aria-hidden="true" className="px-1 text-sm text-[var(--dash-label)]">
                …
              </span>
            ) : null}
            <button
              type="button"
              aria-label={`Halaman ${n}`}
              aria-current={n === page ? "page" : undefined}
              onClick={() => onPageChange(n)}
              className={`${btn} ${
                n === page
                  ? "border-[var(--dash-accent)] bg-[var(--dash-accent)] font-semibold text-white hover:text-white"
                  : ""
              }`}
            >
              {n}
            </button>
          </React.Fragment>
        ))}
        <button
          type="button"
          aria-label="Halaman berikutnya"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className={btn}
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
};
