/**
 * LoadingState — layar/area memuat (dipisah dari EmptyState agar
 * impornya ringan; keduanya dipakai di hampir semua layar).
 */
import React from "react";

export interface LoadingStateProps {
  message?: string;
  className?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  message = "Memuat…",
  className = "",
}) => (
  <div
    className={`flex flex-col items-center justify-center px-6 py-16 text-center ${className}`}
    role="status"
    aria-live="polite"
  >
    <span
      aria-hidden="true"
      className="h-10 w-10 animate-spin rounded-full border-[3px] border-[var(--dash-border)] border-t-[var(--dash-accent)]"
    />
    <p className="mt-4 text-sm font-medium text-[var(--dash-label)]">{message}</p>
  </div>
);
