/**
 * ProfileCard — kartu profil akun (admin/merchant/driver) untuk layar
 * Profil & halaman ringkasan. Memakai AvatarCard; menampilkan rekening
 * hanya sebagai bank + pemegang + 4 digit terakhir (API-CONTRACT B.6:
 * nomor rekening lengkap TIDAK PERNAH dikembalikan ke client).
 */
import React from "react";
import { AvatarCard } from "./AvatarCard";
import { StatusBadge } from "./StatusBadge";

export interface ProfileCardProps {
  name: string;
  roleLabel: string;
  email?: string;
  phone?: string;
  avatarUrl?: string | null;
  initials?: string;
  /** "aktif" | "ditangguhkan" | "diblokir" — tampil sebagai badge bila ada. */
  accountStatus?: string;
  /** Baris statistik kecil, mis. [{label: "Pesanan", value: "128"}]. */
  stats?: Array<{ label: string; value: string }>;
  /** Info rekening (hanya last4 yang boleh tampil). */
  bank?: { bankName?: string; holder?: string; last4?: string };
  /** Tombol/aksi di bawah kartu. */
  actions?: React.ReactNode;
  className?: string;
}

export const ProfileCard: React.FC<ProfileCardProps> = ({
  name,
  roleLabel,
  email,
  phone,
  avatarUrl,
  initials,
  accountStatus,
  stats,
  bank,
  actions,
  className = "",
}) => (
  <section
    className={`rounded-xl border border-[var(--dash-border)] bg-[var(--dash-card)] p-5 ${className}`}
    aria-label={`Profil ${name}`}
  >
    <div className="flex flex-wrap items-start justify-between gap-3">
      <AvatarCard
        name={name}
        avatarUrl={avatarUrl}
        initials={initials}
        subtitle={roleLabel}
        size="lg"
      />
      {accountStatus ? <StatusBadge status={accountStatus} /> : null}
    </div>
    <dl className="mt-4 space-y-1.5 text-sm">
      {email ? (
        <div className="flex gap-2">
          <dt className="w-16 shrink-0 text-[var(--dash-label)]">Email</dt>
          <dd className="min-w-0 break-words font-medium text-[var(--dash-text)]">
            {email}
          </dd>
        </div>
      ) : null}
      {phone ? (
        <div className="flex gap-2">
          <dt className="w-16 shrink-0 text-[var(--dash-label)]">Telepon</dt>
          <dd className="min-w-0 break-words font-medium text-[var(--dash-text)]">
            {phone}
          </dd>
        </div>
      ) : null}
      {bank?.bankName || bank?.last4 ? (
        <div className="flex gap-2">
          <dt className="w-16 shrink-0 text-[var(--dash-label)]">Rekening</dt>
          <dd className="min-w-0 break-words font-medium text-[var(--dash-text)]">
            {[bank.bankName, bank.holder].filter(Boolean).join(" · ")}
            {bank.last4 ? ` · •••• ${bank.last4}` : ""}
          </dd>
        </div>
      ) : null}
    </dl>
    {stats?.length ? (
      <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-[var(--dash-border)] pt-4">
        {stats.map((s) => (
          <div key={s.label} className="min-w-0 text-center">
            <dd className="truncate text-lg font-bold text-[var(--dash-text)]">
              {s.value}
            </dd>
            <dt className="truncate text-xs text-[var(--dash-label)]">{s.label}</dt>
          </div>
        ))}
      </dl>
    ) : null}
    {actions ? <div className="mt-4 flex flex-wrap gap-2">{actions}</div> : null}
  </section>
);
