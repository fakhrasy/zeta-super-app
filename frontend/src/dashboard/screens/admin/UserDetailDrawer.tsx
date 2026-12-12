/**
 * UserDetailDrawer — profil pengguna 360° (dipakai layar Pengguna dan
 * layar lain yang perlu melihat satu akun): data profil, saldo &
 * transaksi dompet, riwayat pesanan, review yang diberi/diterima, dan
 * chat yang diikuti. Rekening hanya tampil sebagai bank + holder +
 * •••• last4 (nomor lengkap tidak pernah sampai ke client).
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DetailDrawer } from "../../../components/dashboard/DetailDrawer";
import { FotoProfilPicker } from "../../../components/dashboard/FotoProfilPicker";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { ProfileCard } from "../../../components/dashboard/ProfileCard";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { useToast } from "../../../components/dashboard/Toast";
import {
  formatRupiah,
  formatAngka,
  formatTanggal,
  formatTanggalJam,
} from "../../format";
import { daftar, labelLayanan, namaAkun, pesananGmv, jumlahFare, ubahProfilAdmin, uploadFoto } from "./helpers";
import type { ZetaRecord, DashboardUser } from "../../types";

const LABEL_PERAN: Record<string, string> = {
  buyer: "Pembeli",
  merchant: "Merchant",
  driver: "Driver",
  admin: "Admin",
};

/**
 * Form edit akun (F-A5, v2.6.20 fix round): paritas panel Kendali lama
 * ("Kelola semua akun"). Admin-only — drawer ini hanya dipakai layar
 * admin. Tersimpan via POST /api/account yang sudah ada (server:
 * admin boleh mengedit akun mana pun, ganti kata sandi tanpa kata
 * sandi lama — Zeta.php account()). Foto via /api/upload kind avatar.
 * Dipasang dengan key={akun.id} supaya state ikut berganti akun.
 */
const FormEditAkun: React.FC<{ akun: DashboardUser; refresh: () => Promise<void> }> = ({
  akun,
  refresh,
}) => {
  const toast = useToast();
  const [sibuk, setSibuk] = useState(false);
  const [uploadSibuk, setUploadSibuk] = useState(false);
  const [nama, setNama] = useState(String(akun.name ?? ""));
  const [email, setEmail] = useState(String(akun.email ?? ""));
  const [telepon, setTelepon] = useState(String(akun.phone ?? ""));
  const [alamat, setAlamat] = useState(String(akun.address ?? ""));
  const [bio, setBio] = useState(String(akun.bio ?? ""));
  const [namaToko, setNamaToko] = useState(String(akun.storeName ?? ""));
  const [jenisToko, setJenisToko] = useState(String(akun.storeType ?? "food"));
  const [infoKendaraan, setInfoKendaraan] = useState(String(akun.vehicleInfo ?? ""));
  const [sandiBaru, setSandiBaru] = useState("");

  const inputCls =
    "min-h-11 w-full rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20";

  const simpan = async () => {
    if (nama.trim().length < 3) {
      toast.error("Nama minimal 3 karakter.");
      return;
    }
    if (sandiBaru && sandiBaru.length < 8) {
      toast.error("Kata sandi baru minimal 8 karakter.");
      return;
    }
    const updates: Record<string, unknown> = {
      name: nama.trim(),
      email: email.trim().toLowerCase(),
      phone: telepon.trim(),
      address: alamat.trim(),
      bio: bio.trim(),
    };
    if (akun.role === "merchant") {
      updates.storeName = namaToko.trim();
      updates.storeType = jenisToko;
    }
    if (akun.role === "driver") {
      updates.vehicleInfo = infoKendaraan.trim();
    }
    if (sandiBaru) updates.password = sandiBaru;
    setSibuk(true);
    const ok = await ubahProfilAdmin(akun.id, refresh, updates, "Akun diperbarui.", toast);
    setSibuk(false);
    if (ok) setSandiBaru("");
  };

  const simpanAvatar = async (file: File): Promise<boolean> => {
    setUploadSibuk(true);
    const hasil = await uploadFoto(file, "avatar");
    if (!hasil.ok) {
      toast.error(hasil.error);
      setUploadSibuk(false);
      return false;
    }
    const ok = await ubahProfilAdmin(
      akun.id,
      refresh,
      { avatarUrl: hasil.url },
      "Foto profil diperbarui.",
      toast,
    );
    setUploadSibuk(false);
    return ok;
  };

  return (
    <section className="rounded-xl border border-[#E5E7EB] bg-white p-4">
      <h3 className="text-sm font-semibold text-[#1A1A1A]">Edit akun (admin)</h3>
      <p className="mt-1 text-sm text-[var(--dash-label)]">
        Perubahan tersimpan ke akun {akun.name}. Kata sandi baru boleh dikosongkan bila tidak diganti.
      </p>
      <div className="mt-3">
        <FotoProfilPicker
          name={akun.name}
          avatarUrl={akun.avatarUrl}
          initials={akun.avatarInitials}
          sibuk={sibuk || uploadSibuk}
          onSimpan={simpanAvatar}
          onHapus={() => {
            void ubahProfilAdmin(akun.id, refresh, { avatarUrl: "" }, "Foto profil dihapus.", toast);
          }}
        />
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="text-sm font-medium text-[#1A1A1A]" htmlFor={`edit-nama-${akun.id}`}>Nama</label>
          <input id={`edit-nama-${akun.id}`} type="text" value={nama} onChange={(e) => setNama(e.target.value)} className={`${inputCls} mt-1`} />
        </div>
        <div>
          <label className="text-sm font-medium text-[#1A1A1A]" htmlFor={`edit-email-${akun.id}`}>Email</label>
          <input id={`edit-email-${akun.id}`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`${inputCls} mt-1`} />
        </div>
        <div>
          <label className="text-sm font-medium text-[#1A1A1A]" htmlFor={`edit-telepon-${akun.id}`}>Telepon</label>
          <input id={`edit-telepon-${akun.id}`} type="tel" value={telepon} onChange={(e) => setTelepon(e.target.value)} className={`${inputCls} mt-1`} />
        </div>
        <div>
          <label className="text-sm font-medium text-[#1A1A1A]" htmlFor={`edit-alamat-${akun.id}`}>Alamat</label>
          <input id={`edit-alamat-${akun.id}`} type="text" value={alamat} onChange={(e) => setAlamat(e.target.value)} className={`${inputCls} mt-1`} />
        </div>
        {akun.role === "merchant" ? (
          <>
            <div>
              <label className="text-sm font-medium text-[#1A1A1A]" htmlFor={`edit-namatoko-${akun.id}`}>Nama toko</label>
              <input id={`edit-namatoko-${akun.id}`} type="text" value={namaToko} onChange={(e) => setNamaToko(e.target.value)} className={`${inputCls} mt-1`} />
            </div>
            <div>
              <label className="text-sm font-medium text-[#1A1A1A]" htmlFor={`edit-jenistoko-${akun.id}`}>Jenis toko</label>
              <select id={`edit-jenistoko-${akun.id}`} value={jenisToko} onChange={(e) => setJenisToko(e.target.value)} className={`${inputCls} mt-1`}>
                <option value="food">Makanan</option>
                <option value="retail">Retail (barang)</option>
              </select>
            </div>
          </>
        ) : null}
        {akun.role === "driver" ? (
          <div>
            <label className="text-sm font-medium text-[#1A1A1A]" htmlFor={`edit-kendaraan-${akun.id}`}>Info kendaraan</label>
            <input id={`edit-kendaraan-${akun.id}`} type="text" value={infoKendaraan} onChange={(e) => setInfoKendaraan(e.target.value)} placeholder="cth. Honda Vario 160" className={`${inputCls} mt-1`} />
          </div>
        ) : null}
      </div>
      <div className="mt-3">
        <label className="text-sm font-medium text-[#1A1A1A]" htmlFor={`edit-bio-${akun.id}`}>Bio</label>
        <textarea id={`edit-bio-${akun.id}`} value={bio} onChange={(e) => setBio(e.target.value)} rows={2} className={`${inputCls} mt-1`} />
      </div>
      <div className="mt-3">
        <label className="text-sm font-medium text-[#1A1A1A]" htmlFor={`edit-sandi-${akun.id}`}>Kata sandi baru (min. 8 karakter, kosongkan bila tidak diganti)</label>
        <input id={`edit-sandi-${akun.id}`} type="password" value={sandiBaru} onChange={(e) => setSandiBaru(e.target.value)} autoComplete="new-password" className={`${inputCls} mt-1`} />
      </div>
      <button
        type="button"
        disabled={sibuk || uploadSibuk}
        onClick={() => void simpan()}
        className="mt-3 min-h-11 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
      >
        {sibuk ? "Menyimpan…" : "Simpan perubahan"}
      </button>
    </section>
  );
};

export const UserDetailDrawer: React.FC<{
  userId: string | null;
  onClose: () => void;
}> = ({ userId, onClose }) => {
  const { accounts, data, navigate, refresh } = useDashboard();

  const akun = useMemo(
    () => accounts.find((a) => a.id === userId),
    [accounts, userId],
  );

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const semuaTx = useMemo(() => daftar(data, "zeta-wallet-tx-v2"), [data]);
  const semuaReturns = useMemo(() => daftar(data, "zeta-returns-v2"), [data]);

  const pesananSaya = useMemo(() => {
    if (!akun) return [];
    return semuaOrder.filter(
      (o) =>
        o.customerId === akun.id ||
        o.driverId === akun.id ||
        (o.storeIds as string[] | undefined)?.includes(akun.storeId ?? ""),
    );
  }, [akun, semuaOrder]);

  const txSaya = useMemo(
    () => (akun ? semuaTx.filter((t) => t.userId === akun.id) : []),
    [akun, semuaTx],
  );

  const returSaya = useMemo(
    () =>
      akun
        ? semuaReturns.filter((r) => r.buyerId === akun.id || r.sellerId === akun.storeId)
        : [],
    [akun, semuaReturns],
  );

  const reviewSaya: ZetaRecord[] = useMemo(() => {
    if (!akun) return [];
    return semuaOrder.filter((o) => {
      const r = o.review as ZetaRecord | undefined;
      if (!r) return false;
      if (o.customerId === akun.id) return true;
      if (o.driverId === akun.id && r.driverId === akun.id) return true;
      return (o.storeIds as string[] | undefined)?.includes(akun.storeId ?? "") ?? false;
    });
  }, [akun, semuaOrder]);

  const chatSaya = useMemo(
    () =>
      akun
        ? daftar(data, "zeta-conversations-v2").filter((c) =>
            ((c.members as string[] | undefined) ?? []).includes(akun.id),
          )
        : [],
    [akun, data],
  );

  if (!akun) {
    return (
      <DetailDrawer open={userId !== null} onClose={onClose} title="Profil pengguna">
        <EmptyState
          title="Pengguna tidak ditemukan"
          message="Akun mungkin sudah berubah — tutup lalu buka lagi dari daftar."
        />
      </DetailDrawer>
    );
  }

  const gmv = jumlahFare(pesananGmv(pesananSaya.filter((o) => o.customerId === akun.id)));
  const selesai = pesananSaya.filter((o) => o.status === "completed").length;
  const batal = pesananSaya.filter((o) => o.status === "cancelled").length;

  return (
    <DetailDrawer
      open={userId !== null}
      onClose={onClose}
      title={akun.name}
      subtitle={`${LABEL_PERAN[akun.role] ?? akun.role}${akun.storeName ? ` · ${akun.storeName}` : ""}`}
    >
      <div className="space-y-5">
        <ProfileCard
          name={akun.name}
          roleLabel={`${LABEL_PERAN[akun.role] ?? akun.role}${akun.storeName ? ` · ${akun.storeName}` : ""}`}
          email={akun.email}
          phone={akun.phone}
          avatarUrl={akun.avatarUrl}
          initials={akun.avatarInitials}
          accountStatus={akun.accountStatus}
          stats={[
            { label: "Saldo ZetaPay", value: formatRupiah(Number(akun.zetaPayBalance) || 0) },
            { label: "Poin", value: formatAngka(Number(akun.zetaPoints) || 0) },
            { label: "Pesanan selesai", value: formatAngka(selesai) },
            { label: "Pesanan batal", value: formatAngka(batal) },
          ]}
          bank={
            akun.bankName || akun.bankAccountLast4
              ? {
                  bankName: akun.bankName,
                  holder: akun.bankAccountHolder,
                  last4: akun.bankAccountLast4,
                }
              : undefined
          }
          actions={
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate("/dashboard/admin/suspend");
              }}
              className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm font-semibold text-[#1A1A1A] hover:bg-[var(--dash-page)]"
            >
              Kelola status akun
            </button>
          }
        />
        <p className="text-sm text-[var(--dash-label)]">
          Terdaftar: {formatTanggal(akun.createdAt)}
          {akun.role === "merchant" ? ` · Toko ${akun.storeOpen === false ? "tutup" : "buka"}` : ""}
          {akun.role === "driver" && akun.vehicleModel ? ` · ${akun.vehicleModel} (${akun.vehiclePlate ?? ""})` : ""}
          {akun.membershipTier ? ` · ${akun.membershipTier}` : ""}
        </p>

        <FormEditAkun key={akun.id} akun={akun} refresh={refresh} />

        <section>
          <h3 className="text-sm font-semibold text-[#1A1A1A]">
            Riwayat pesanan ({formatAngka(pesananSaya.length)})
            {akun.role === "buyer" ? ` · GMV ${formatRupiah(gmv)}` : ""}
          </h3>
          {pesananSaya.length === 0 ? (
            <p className="mt-1 text-sm text-[var(--dash-label)]">Belum ada pesanan terkait akun ini.</p>
          ) : (
            <ul className="mt-2 divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB]">
              {[...pesananSaya]
                .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")))
                .slice(0, 10)
                .map((o) => (
                  <li key={String(o.id)} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="font-medium">{String(o.code ?? o.id)}</span>
                      <span className="block text-xs text-[var(--dash-label)]">
                        {labelLayanan(o.type)} · {formatTanggalJam(o.createdAt)}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <StatusBadge status={String(o.status ?? "pending")} />
                      <span className="font-semibold">{formatRupiah(Number(o.fare) || 0)}</span>
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </section>

        <section>
          <h3 className="text-sm font-semibold text-[#1A1A1A]">
            Transaksi dompet ({formatAngka(txSaya.length)})
          </h3>
          {txSaya.length === 0 ? (
            <p className="mt-1 text-sm text-[var(--dash-label)]">Belum ada transaksi dompet untuk akun ini.</p>
          ) : (
            <ul className="mt-2 divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB]">
              {[...txSaya]
                .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")))
                .slice(0, 10)
                .map((t) => (
                  <li key={String(t.id)} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span>
                      {String(t.kind)}
                      <span className="block text-xs text-[var(--dash-label)]">{formatTanggalJam(t.createdAt)}</span>
                    </span>
                    <span className={`font-semibold ${Number(t.amount) < 0 ? "text-[#DC2626]" : ""}`}>
                      {formatRupiah(Number(t.amount) || 0)}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </section>

        <section>
          <h3 className="text-sm font-semibold text-[#1A1A1A]">
            Ulasan ({formatAngka(reviewSaya.length)}) · Retur ({formatAngka(returSaya.length)})
          </h3>
          {reviewSaya.length === 0 ? (
            <p className="mt-1 text-sm text-[var(--dash-label)]">Belum ada ulasan terkait akun ini.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {reviewSaya.slice(0, 5).map((o) => {
                const r = o.review as ZetaRecord;
                return (
                  <li key={String(o.id)} className="rounded-xl border border-[#E5E7EB] p-3 text-sm">
                    <span className="font-semibold">{"★".repeat(Number(r.rating) || 0)}</span>
                    <span className="text-[var(--dash-label)]"> · {String(o.code ?? o.id)}</span>
                    <p className="mt-1">{String(r.comment ?? "")}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <h3 className="text-sm font-semibold text-[#1A1A1A]">
            Chat diikuti ({formatAngka(chatSaya.length)})
          </h3>
          {chatSaya.length === 0 ? (
            <p className="mt-1 text-sm text-[var(--dash-label)]">Akun ini belum mengikuti percakapan apa pun.</p>
          ) : (
            <ul className="mt-2 divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB]">
              {chatSaya.slice(0, 5).map((c) => (
                <li key={String(c.id)} className="px-3 py-2 text-sm">
                  {((c.members as string[] | undefined) ?? [])
                    .filter((m) => m !== akun.id)
                    .map((m) => namaAkun(accounts, m))
                    .join(", ") || "Percakapan"}
                  <span className="block text-xs text-[var(--dash-label)]">
                    {formatAngka(((c.messages as unknown[]) ?? []).length)} pesan
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </DetailDrawer>
  );
};
