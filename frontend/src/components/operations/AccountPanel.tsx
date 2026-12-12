import React, { useState } from "react";
import { UserProfile, WalletTx } from "../../types";
import { editAccount } from "../../utils/auth";
import { formatRupiah as rp } from "../../utils/pricing";

export interface AccountPanelProps {
  user: UserProfile;
  admin: boolean;
  account: UserProfile;
  accountId: string;
  setAccountId: (id: string) => void;
  accounts: UserProfile[];
  profilePhoto: string | undefined;
  upload: (file: File | undefined, cb: (s: string) => void) => Promise<void>;
  saveProfilePhoto: (avatarUrl: string) => Promise<void>;
  setNotice: (s: string) => void;
  onRefresh: () => void;
  busy: boolean;
  transactions?: WalletTx[];
}

/** Label riwayat dompet; cashback & payout (v2.6.17) sebelumnya jatuh ke "Refund retur". */
export function txKindLabel(kind: WalletTx["kind"]): string {
  switch (kind) {
    case "topup": return "Top-up";
    case "payment": return "Pembayaran";
    case "cashback": return "Cashback";
    case "payout_merchant": return "Pembayaran masuk (penjualan)";
    case "payout_driver": return "Pembayaran masuk (antar)";
    case "payout_reversal_merchant":
    case "payout_reversal_driver": return "Penarikan (pembatalan/retur)";
    default: return "Refund retur";
  }
}

export function AccountPanel(p: AccountPanelProps) {
  const { user, admin, account, accountId, setAccountId, accounts, profilePhoto, upload, saveProfilePhoto, setNotice, onRefresh, busy, transactions = [] } = p;
  const txSorted = [...transactions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // R-2 (16 Nov 2026): email/telepon adalah identitas login — bila
  // berubah, server mewajibkan kata sandi saat ini. Lacak perubahan di
  // form supaya field kata sandi lama jadi required + muncul hint.
  const [identityChanged, setIdentityChanged] = useState(false);
  const checkIdentityChanged = (e: React.ChangeEvent<HTMLInputElement>) => {
    const form = e.currentTarget.form;
    if (!form) return;
    const email = (form.elements.namedItem("email") as HTMLInputElement | null)?.value ?? "";
    const phone = (phoneInput(form)) ?? "";
    setIdentityChanged(email !== account.email || phone !== account.phone);
  };
  function phoneInput(form: HTMLFormElement): string {
    return (form.elements.namedItem("phone") as HTMLInputElement | null)?.value ?? "";
  }
  return (
  <div className="ops-account">
    <h2>{admin ? "Kelola semua akun" : "Pengaturan akun"}</h2>
    {admin && (
      <label>
        Akun yang diedit
        <select
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} · {a.role}
            </option>
          ))}
        </select>
      </label>
    )}
    <div className="ops-card" style={{ display: "flex", flexWrap: "wrap", gap: "8px 32px" }}>
      <span><strong>Membership:</strong> {user.membershipTier}</span>
      <span><strong>Poin:</strong> {user.zetaPoints.toLocaleString("id-ID")}</span>
      <span><strong>Saldo ZetaPay:</strong> {rp(user.zetaPayBalance)}</span>
    </div>
    <form
      key={account.id}
      className="ops-card ops-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const d = new FormData(form);
        const result = await editAccount(user, account.id, {
          avatarUrl: profilePhoto,
          name: String(d.get("name")),
          email: String(d.get("email")),
          phone: String(d.get("phone")),
          password: String(d.get("password") || ""),
          currentPassword: String(d.get("currentPassword") || ""),
          address: String(d.get("address") || ""),
          bio: String(d.get("bio") || ""),
          storeName: String(d.get("storeName") || ""),
          vehicleInfo: String(d.get("vehicleInfo") || ""),
          storeType:
            (d.get("storeType") as "food" | "retail") || undefined,
        });
        setNotice(
          result.success
            ? "Data akun berhasil diperbarui."
            : result.error || "Gagal menyimpan.",
        );
        if (result.success) {
          onRefresh();
          form
            .querySelectorAll<HTMLInputElement>("input[type=password]")
            .forEach((i) => (i.value = ""));
        }
      }}
    >
      <div className="z-profile-editor">
        <div className="z-profile-avatar">
          {(profilePhoto ?? account.avatarUrl) ? (
            <img
              src={profilePhoto ?? account.avatarUrl}
              alt={`Foto profil ${account.name}`}
            />
          ) : (
            <span>{account.avatarInitials}</span>
          )}
        </div>
        <label>
          Foto profil
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              upload(e.target.files?.[0], saveProfilePhoto);
              e.target.value = "";
            }}
          />
        </label>
        <p>
          JPG, PNG, atau WebP, maksimal 8 MB. Foto langsung tersimpan
          setelah diunggah.
        </p>
        <button type="button" className="min-h-[44px]" onClick={() => saveProfilePhoto("")}>
          Hapus foto profil
        </button>
      </div>
      <label>
        Nama lengkap
        <input
          name="name"
          minLength={3}
          defaultValue={account.name}
          required
        />
      </label>
      <label>
        Email
        <input
          name="email"
          type="email"
          defaultValue={account.email}
          onChange={checkIdentityChanged}
          required
        />
      </label>
      <label>
        Nomor telepon
        <input name="phone" defaultValue={account.phone} onChange={checkIdentityChanged} required />
      </label>
      <label id="akun-alamat">
        Alamat
        <textarea name="address" defaultValue={account.address} />
      </label>
      <label>
        Bio
        <textarea name="bio" defaultValue={account.bio} />
      </label>
      {account.role === "merchant" && (
        <label>
          Nama toko
          <input name="storeName" defaultValue={account.storeName} />
        </label>
      )}
      {account.role === "driver" && (
        <label>
          Kendaraan & nomor polisi
          <input name="vehicleInfo" defaultValue={account.vehicleInfo} />
        </label>
      )}
      {account.role === "merchant" && (
        <label>
          Jenis toko
          <select
            name="storeType"
            defaultValue={account.storeType || "food"}
          >
            <option value="food">Toko Makanan</option>
            <option value="retail">Toko Barang (Retail)</option>
          </select>
        </label>
      )}
      {identityChanged && !admin && (
        <p>
          Email atau nomor telepon berubah — masukkan kata sandi saat ini
          untuk verifikasi.
        </p>
      )}
      {!admin && (
        <label id="akun-keamanan">
          Password lama{identityChanged ? " (wajib — verifikasi perubahan email/telepon)" : " (jika mengganti password)"}
          <input
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required={identityChanged}
          />
        </label>
      )}
      <label>
        Password baru (opsional)
        <input
          name="password"
          type="password"
          minLength={8}
          autoComplete="new-password"
        />
      </label>
      <button disabled={busy} className="min-h-[44px]">Simpan akun</button>
    </form>
    <div className="ops-card">
      <h3>Riwayat transaksi ZetaPay</h3>
      <p>Top-up, pembayaran, dan refund.</p>
      {txSorted.length === 0 ? (
        <p className="ops-empty">Belum ada transaksi.</p>
      ) : (
        <ul className="ops-tx">
          {txSorted.map((t) => (
            <li key={t.id}>
              <span>{txKindLabel(t.kind)} · {t.note}</span>
              <strong>{t.amount >= 0 ? '+' : '−'}{rp(Math.abs(t.amount))}</strong>
              <small>{new Date(t.createdAt).toLocaleString('id-ID')}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  </div>
  );
}
