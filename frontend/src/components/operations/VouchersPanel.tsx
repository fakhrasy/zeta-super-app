import React from "react";
import { flush } from "../../utils/server";
import { UserProfile } from "../../types";
import { Voucher } from "../../utils/operations";
import { formatRupiah as rp } from "../../utils/pricing";

type Setter<T> = React.Dispatch<React.SetStateAction<T>>;

export interface VouchersPanelProps {
  user: UserProfile;
  admin: boolean;
  seller: boolean;
  stores: UserProfile[];
  accounts: UserProfile[];
  vouchers: Voucher[];
  setVouchers: Setter<Voucher[]>;
  setNotice: (s: string) => void;
}

export function VouchersPanel(p: VouchersPanelProps) {
  const { user, admin, seller, stores, accounts, vouchers, setVouchers, setNotice } = p;
  return (
  <div>
    <h2>{admin ? "Voucher global & toko" : "Voucher Anda"}</h2>
    {seller && (
      <form
        className="ops-card ops-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
        const d = new FormData(form);
          const code = String(d.get("code")).trim().toUpperCase();
          if (vouchers.some((v) => v.code === code)) {
            setNotice("Kode voucher sudah ada.");
            return;
          }
          const v: Voucher = {
            id: crypto.randomUUID(),
            code,
            amount: Number(d.get("amount")),
            minimum: Number(d.get("minimum")),
            expires: String(d.get("expires")),
            storeId: admin
              ? String(d.get("store")) || undefined
              : user.storeId || user.id,
            savedBy: [],
            usedBy: [],
          };
          if (
            !code ||
            v.amount <= 0 ||
            v.minimum < 0 ||
            Date.parse(v.expires + "T23:59:59") < Date.now()
          ) {
            setNotice("Periksa nilai dan masa berlaku voucher.");
            return;
          }
          setVouchers((old) => [v, ...old]);
          if(!(await flush())){setNotice("Voucher gagal disimpan.");return;}
          setNotice("Voucher dibuat dan tersedia untuk pembeli.");
          form.reset();
        }}
      >
        <label>
          Kode voucher
          <input
            name="code"
            required
            pattern="[A-Za-z0-9-]+"
            maxLength={30}
          />
        </label>
        {admin && (
          <label>
            Berlaku untuk
            <select name="store">
              <option value="">Global · semua layanan</option>
              {stores.map((a) => (
                <option key={a.id} value={a.storeId}>
                  {a.storeName || a.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Potongan (Rp)
          <input name="amount" type="number" min="1" required />
        </label>
        <label>
          Minimum transaksi (Rp)
          <input
            name="minimum"
            type="number"
            min="0"
            defaultValue="0"
            required
          />
        </label>
        <label>
          Berlaku sampai
          <input
            name="expires"
            type="date"
            min={new Date().toISOString().slice(0, 10)}
            required
          />
        </label>
        <button>Buat voucher</button>
      </form>
    )}
    <div className="ops-product-grid">
      {vouchers
        .filter(
          (v) =>
            user.role !== "merchant" ||
            v.storeId === user.storeId ||
            !v.storeId,
        )
        .map((v) => (
          <article className="ops-card" key={v.id}>
            <small>
              {v.storeId
                ? accounts.find((a) => a.storeId === v.storeId)
                    ?.storeName
                : "GLOBAL"}
            </small>
            <h3>{v.code}</h3>
            <strong>Hemat {rp(v.amount)}</strong>
            <p>
              Min. {rp(v.minimum)} · s.d. {v.expires}
            </p>
            <p>
              Satu kali per akun. Voucher toko berlaku untuk pesanan satu
              toko.
            </p>
            {v.disabled === true ? (
              <p>Dinonaktifkan admin — tidak bisa dipakai.</p>
            ) : null}
            <button
              disabled={
                v.disabled === true ||
                v.savedBy.includes(user.id) ||
                Date.parse(v.expires + "T23:59:59") < Date.now()
              }
              onClick={() =>
                setVouchers((old) =>
                  old.map((x) =>
                    x.id === v.id
                      ? { ...x, savedBy: [...x.savedBy, user.id] }
                      : x,
                  ),
                )
              }
            >
              {v.disabled === true
                ? "Nonaktif"
                : v.usedBy.includes(user.id)
                  ? "Sudah digunakan"
                  : v.savedBy.includes(user.id)
                    ? "Tersimpan"
                    : "Simpan voucher"}
            </button>
          </article>
        ))}
    </div>
    {!vouchers.length && (
      <p className="ops-empty">
        Belum ada voucher. Toko dan Admin dapat membuat voucher di sini.
      </p>
    )}
  </div>
  );
}
