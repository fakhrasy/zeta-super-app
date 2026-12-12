import React, { useState } from "react";
import { Star, Search, X, UserRound } from "lucide-react";
import { UserProfile } from "../types";
import { useDialogFocus } from "../utils/useDialogFocus";
export function StarRating({
  value = 0,
  name = "rating",
}: {
  value?: number;
  name?: string;
}) {
  // FIX 8 (8 Des 2026): TIDAK ada bintang terpilih secara default.
  // Sebelumnya value default 5 — form ulasan selalu mengirim 5 bintang
  // walau pengguna tidak pernah menyentuh bintang, dan ulasan hantu itu
  // tersimpan ke server. 0 = belum memilih; submit wajib memilih dulu.
  const [rating, setRating] = useState(value);
  const [hover, setHover] = useState(0);
  return (
    <fieldset className="z-star-rating">
      <legend>Rating pengalaman Anda</legend>
      <input type="hidden" name={name} value={rating} />
      <div
        role="radiogroup"
        aria-label="Rating bintang"
        onMouseLeave={() => setHover(0)}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} bintang`}
            // Bila belum ada yang dipilih, bintang 1 tetap bisa difokuskan.
            tabIndex={rating === n || (rating === 0 && n === 1) ? 0 : -1}
            onMouseEnter={() => setHover(n)}
            onFocus={() => setHover(n)}
            onBlur={() => setHover(0)}
            onClick={() => setRating(n)}
            onKeyDown={(e) => {
              const next =
                e.key === "ArrowRight" || e.key === "ArrowUp"
                  ? Math.min(5, rating + 1)
                  : e.key === "ArrowLeft" || e.key === "ArrowDown"
                    ? Math.max(1, rating - 1)
                    : e.key === "Home"
                      ? 1
                      : e.key === "End"
                        ? 5
                        : 0;
              if (next) {
                e.preventDefault();
                setRating(next);
                (
                  e.currentTarget.parentElement?.children[
                    next - 1
                  ] as HTMLElement
                )?.focus();
              }
            }}
          >
            <Star
              size={29}
              fill={n <= (hover || rating) ? "currentColor" : "none"}
            />
          </button>
        ))}
      </div>
      <small>
        {rating === 0
          ? "Belum dipilih — ketuk bintang 1–5"
          : `${rating}/5 · ${["", "Sangat kurang", "Kurang", "Cukup", "Baik", "Sangat baik"][rating]}`}
      </small>
    </fieldset>
  );
}
export function AccountSwitcher({
  accounts,
  user,
  onSwitch,
  onClose,
}: {
  accounts: UserProfile[];
  user: UserProfile;
  onSwitch: (u: UserProfile) => void;
  onClose: () => void;
}) {
  useDialogFocus(true, onClose, "Pilih akun");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("buyer");
  const groups = [
    ["buyer", "Pembeli"],
    ["food", "Toko makanan"],
    ["retail", "Toko retail"],
    ["driver", "Mitra driver"],
    ["admin", "Super Admin"],
  ];
  const list = accounts
    .filter(
      (a) => (a.role === "merchant" ? a.storeType || "food" : a.role) === group,
    )
    .filter((a) =>
      (a.name + " " + (a.storeName || ""))
        .toLowerCase()
        .includes(query.toLowerCase()),
    );
  return (
    <div className="ops-overlay">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Pilih akun"
        className="ops z-account-picker"
      >
        <div className="ops-toolbar">
          <div>
            <h2>Pilih ruang Anda</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pemilih akun"
          >
            <X size={20} />
          </button>
        </div>
        <p>
          Setiap akun memiliki keranjang dan aktivitas sendiri. Admin dapat
          mengelola semuanya.
        </p>
        <label className="z-account-search">
          <Search size={18} />
          <input
            aria-label="Cari akun"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama akun atau toko"
          />
        </label>
        <nav className="ops-tabs" aria-label="Kelompok akun">
          {groups.map(([id, label]) => (
            <button
              key={id}
              aria-pressed={group === id}
              onClick={() => setGroup(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="z-account-list">
          {list.map((a) => (
            <button
              key={a.id}
              className="z-account-choice"
              aria-pressed={a.id === user.id}
              onClick={() => {
                onSwitch(a);
                onClose();
              }}
            >
              {a.avatarUrl ? (
                <img src={a.avatarUrl} alt="" />
              ) : (
                <span className="z-profile-initials">{a.avatarInitials}</span>
              )}
              <span>
                <strong>{a.name}</strong>
                <small>{a.storeName || a.membershipTier}</small>
              </span>
              <span>{a.id === user.id ? "Aktif" : "Pilih"}</span>
            </button>
          ))}
          {!list.length && (
            <p className="ops-empty">
              Tidak ada akun yang cocok dalam kelompok ini.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
