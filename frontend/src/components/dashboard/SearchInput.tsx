/**
 * SearchInput — kolom pencarian dengan ikon, dipakai di DataTable,
 * FilterBar, dan layar mana pun yang butuh pencarian.
 */
import React from "react";
import { Search, X } from "lucide-react";

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  className?: string;
  autoFocus?: boolean;
}

export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder = "Cari…",
  label = "Cari",
  className = "",
  autoFocus = false,
}) => (
  <label
    className={`relative flex min-h-11 items-center rounded-lg border border-[var(--dash-border)] bg-[var(--dash-card)] focus-within:border-[var(--dash-accent)] focus-within:ring-2 focus-within:ring-[var(--dash-accent)]/20 ${className}`}
  >
    <span className="sr-only">{label}</span>
    <Search
      className="pointer-events-none ml-3 h-4 w-4 shrink-0 text-[var(--dash-label)]"
      aria-hidden="true"
    />
    <input
      type="search"
      value={value}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={label}
      className="min-w-0 flex-1 bg-transparent px-2.5 py-2.5 text-sm text-[var(--dash-text)] outline-none placeholder:text-[var(--dash-label)]"
    />
    {value ? (
      <button
        type="button"
        aria-label="Hapus pencarian"
        onClick={() => onChange("")}
        className="mr-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--dash-label)] hover:bg-[var(--dash-page)] hover:text-[var(--dash-text)]"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    ) : null}
  </label>
);
