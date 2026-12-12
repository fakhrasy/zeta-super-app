/**
 * Pengaturan toko — Fase 4.
 * Buka/tutup toko, dekorasi (banner, logo, deskripsi), jam operasional &
 * pengumuman toko. Banner/logo diunggah via /api/upload (kind product).
 * Semua tersimpan di profil merchant via POST /api/account.
 *
 * v2.6.20 (paritas panel Kendali lama): bagian "Profil akun" di bawah
 * memindahkan kontrol akun merchant dari panel lama ke sini — nama,
 * email, telepon, alamat, bio, nama toko, jenis toko, foto profil,
 * dan ganti kata sandi — supaya tidak ada fungsi yang hilang saat
 * panel Kendali lama dihapus. Riwayat transaksi ZetaPay ada di layar
 * Keuangan → Riwayat saldo; rekening bank diatur di layar Penarikan.
 */
import React, { useState } from "react";
import { ImagePlus, Store, UserRound } from "lucide-react";
import { FotoProfilPicker } from "../../../components/dashboard/FotoProfilPicker";
import { ProfileCard } from "../../../components/dashboard/ProfileCard";
import { ToggleSwitch } from "../../../components/dashboard/ToggleSwitch";
import { useToast } from "../../../components/dashboard/Toast";
import { ubahProfilToko, uploadFoto, useToko } from "./helpers";

export const PengaturanScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [sibuk, setSibuk] = useState(false);
  const [uploadSibuk, setUploadSibuk] = useState<"banner" | "logo" | "avatar" | null>(null);

  const [deskripsi, setDeskripsi] = useState(String(toko.user.storeDescription ?? ""));
  const [jam, setJam] = useState(String(toko.user.storeHours ?? ""));
  const [pengumuman, setPengumuman] = useState(String(toko.user.storeAnnouncement ?? ""));

  // Profil akun (paritas AccountPanel lama).
  const [nama, setNama] = useState(String(toko.user.name ?? ""));
  const [email, setEmail] = useState(String(toko.user.email ?? ""));
  const [telepon, setTelepon] = useState(String(toko.user.phone ?? ""));
  const [alamat, setAlamat] = useState(String(toko.user.address ?? ""));
  const [bio, setBio] = useState(String(toko.user.bio ?? ""));
  const [namaToko, setNamaToko] = useState(String(toko.user.storeName ?? ""));
  const [jenisToko, setJenisToko] = useState<"food" | "retail">(
    (toko.user.storeType ?? "food") as "food" | "retail",
  );
  const [sandiLama, setSandiLama] = useState("");
  const [sandiBaru, setSandiBaru] = useState("");

  const simpan = async (updates: Record<string, unknown>, pesan: string) => {
    setSibuk(true);
    await ubahProfilToko(toko, updates, pesan, toast);
    setSibuk(false);
  };

  const simpanProfil = async () => {
    if (nama.trim().length < 3) {
      toast.error("Nama minimal 3 karakter.");
      return;
    }
    if (namaToko.trim().length < 3) {
      toast.error("Nama toko minimal 3 karakter.");
      return;
    }
    await simpan(
      {
        name: nama.trim(),
        email: email.trim().toLowerCase(),
        phone: telepon.trim(),
        address: alamat.trim(),
        bio: bio.trim(),
        storeName: namaToko.trim(),
        storeType: jenisToko,
      },
      "Profil akun disimpan.",
    );
  };

  const gantiSandi = async () => {
    if (sandiBaru.length < 8) {
      toast.error("Kata sandi baru minimal 8 karakter.");
      return;
    }
    if (!sandiLama) {
      toast.error("Isi kata sandi lama dulu.");
      return;
    }
    await simpan(
      { password: sandiBaru, currentPassword: sandiLama },
      "Kata sandi diganti.",
    );
    setSandiLama("");
    setSandiBaru("");
  };

  const simpanAvatar = async (file: File): Promise<boolean> => {
    setUploadSibuk("avatar");
    const hasil = await uploadFoto(file, "avatar");
    if (!hasil.ok) {
      toast.error(hasil.error);
      setUploadSibuk(null);
      return false;
    }
    const ok = await ubahProfilToko(toko, { avatarUrl: hasil.url }, "Foto profil diperbarui.", toast);
    setUploadSibuk(null);
    return ok;
  };

  const hapusAvatar = () => {
    void simpan({ avatarUrl: "" }, "Foto profil dihapus.");
  };

  const unggah = async (file: File, jenis: "banner" | "logo") => {
    setUploadSibuk(jenis);
    const hasil = await uploadFoto(file, "product");
    if (!hasil.ok) {
      toast.error(hasil.error);
      setUploadSibuk(null);
      return;
    }
    await simpan(
      jenis === "banner" ? { storeBanner: hasil.url } : { storeLogo: hasil.url },
      jenis === "banner" ? "Banner toko diperbarui." : "Logo toko diperbarui.",
    );
    setUploadSibuk(null);
  };

  const inputCls =
    "min-h-11 w-full rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20";

  return (
    <div className="space-y-5">
      <ProfileCard
        name={toko.user.name}
        roleLabel={`Merchant · ${toko.storeName}`}
        email={toko.user.email}
        phone={toko.user.phone}
        avatarUrl={toko.user.avatarUrl}
        initials={toko.user.avatarInitials}
        accountStatus={toko.user.accountStatus}
        bank={
          toko.user.bankName || toko.user.bankAccountLast4
            ? {
                bankName: toko.user.bankName,
                holder: toko.user.bankAccountHolder,
                last4: toko.user.bankAccountLast4,
              }
            : undefined
        }
        stats={[
          { label: "Pesanan", value: String(toko.orders.length) },
          { label: "Produk", value: String(toko.produk.length) },
          { label: "Saldo", value: String(toko.user.zetaPayBalance ?? 0) },
        ]}
      />

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h3 className="flex items-center gap-2 text-base font-semibold text-[#1A1A1A]">
          <UserRound className="h-5 w-5 text-[var(--dash-accent)]" aria-hidden="true" /> Profil akun
        </h3>
        <p className="mt-1 text-sm text-[var(--dash-label)]">
          Data akun pemilik toko — sama seperti yang dulu ada di panel Kendali lama.
        </p>
        <div className="mt-4">
          <FotoProfilPicker
            name={toko.user.name}
            avatarUrl={toko.user.avatarUrl}
            initials={toko.user.avatarInitials}
            sibuk={sibuk || uploadSibuk !== null}
            onSimpan={simpanAvatar}
            onHapus={hapusAvatar}
          />
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="profil-nama">Nama</label>
            <input id="profil-nama" type="text" value={nama} onChange={(e) => setNama(e.target.value)} className={`${inputCls} mt-1`} />
          </div>
          <div>
            <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="profil-email">Email</label>
            <input id="profil-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`${inputCls} mt-1`} />
          </div>
          <div>
            <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="profil-telepon">Telepon</label>
            <input id="profil-telepon" type="tel" value={telepon} onChange={(e) => setTelepon(e.target.value)} className={`${inputCls} mt-1`} />
          </div>
          <div>
            <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="profil-nama-toko">Nama toko</label>
            <input id="profil-nama-toko" type="text" value={namaToko} onChange={(e) => setNamaToko(e.target.value)} className={`${inputCls} mt-1`} />
          </div>
          <div>
            <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="profil-jenis-toko">Jenis toko</label>
            <select
              id="profil-jenis-toko"
              value={jenisToko}
              onChange={(e) => setJenisToko(e.target.value as "food" | "retail")}
              className={`${inputCls} mt-1`}
            >
              <option value="food">Toko Makanan</option>
              <option value="retail">Toko Barang (Retail)</option>
            </select>
            <p className="mt-1 text-xs text-[var(--dash-label)]">
              Mengubah ke Retail memindahkan akun ini ke Dashboard Toko (/dashboard/toko).
            </p>
          </div>
          <div>
            <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="profil-alamat">Alamat</label>
            <input id="profil-alamat" type="text" value={alamat} onChange={(e) => setAlamat(e.target.value)} placeholder="Alamat toko / domisili" className={`${inputCls} mt-1`} />
          </div>
        </div>
        <div className="mt-3">
          <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="profil-bio">Bio</label>
          <textarea id="profil-bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={2} placeholder="Perkenalan singkat pemilik toko…" className={`${inputCls} mt-1`} />
        </div>
        <button
          type="button"
          disabled={sibuk}
          onClick={() => void simpanProfil()}
          className="mt-3 min-h-11 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {sibuk ? "Menyimpan…" : "Simpan profil"}
        </button>
        <div className="mt-5 border-t border-[#E5E7EB] pt-4">
          <h4 className="text-sm font-semibold text-[#1A1A1A]">Ganti kata sandi</h4>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="profil-sandi-lama">Kata sandi lama</label>
              <input id="profil-sandi-lama" type="password" value={sandiLama} onChange={(e) => setSandiLama(e.target.value)} autoComplete="current-password" className={`${inputCls} mt-1`} />
            </div>
            <div>
              <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="profil-sandi-baru">Kata sandi baru (min. 8 karakter)</label>
              <input id="profil-sandi-baru" type="password" value={sandiBaru} onChange={(e) => setSandiBaru(e.target.value)} autoComplete="new-password" className={`${inputCls} mt-1`} />
            </div>
          </div>
          <button
            type="button"
            disabled={sibuk}
            onClick={() => void gantiSandi()}
            className="mt-3 min-h-11 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {sibuk ? "Menyimpan…" : "Ganti kata sandi"}
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h3 className="text-base font-semibold text-[#1A1A1A]">Buka / tutup toko</h3>
        <div className="mt-3">
          <ToggleSwitch
            label={toko.user.storeOpen === false ? "Toko tutup" : "Toko buka"}
            description={
              toko.user.storeOpen === false
                ? "Toko sedang tutup — pesanan baru berhenti masuk; pesanan yang sudah jalan tetap diproses."
                : "Toko sedang buka dan menerima pesanan baru."
            }
            checked={toko.user.storeOpen !== false}
            onChange={(v) => void simpan({ storeOpen: v }, v ? "Toko dibuka." : "Toko ditutup sementara.")}
            loading={sibuk}
            fullWidth
          />
        </div>
      </section>

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h3 className="flex items-center gap-2 text-base font-semibold text-[#1A1A1A]">
          <Store className="h-5 w-5 text-[var(--dash-accent)]" aria-hidden="true" /> Dekorasi toko
        </h3>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <p className="text-sm font-medium text-[#1A1A1A]">Banner toko</p>
            {toko.user.storeBanner ? (
              <img src={String(toko.user.storeBanner)} alt="Banner toko" className="mt-2 h-32 w-full rounded-xl object-cover" />
            ) : (
              <p className="mt-2 text-sm text-[var(--dash-label)]">Belum ada banner.</p>
            )}
            <label className="mt-2 block text-sm font-semibold text-[var(--dash-accent)]">
              {uploadSibuk === "banner" ? "Mengunggah…" : "Unggah banner (maks 5 MB, JPG/PNG)"}
              <input
                type="file"
                accept="image/jpeg,image/png"
                disabled={uploadSibuk !== null}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void unggah(f, "banner");
                  e.target.value = "";
                }}
                className="sr-only"
              />
            </label>
          </div>
          <div>
            <p className="text-sm font-medium text-[#1A1A1A]">Logo toko</p>
            {toko.user.storeLogo ? (
              <img src={String(toko.user.storeLogo)} alt="Logo toko" className="mt-2 h-32 w-32 rounded-xl object-cover" />
            ) : (
              <p className="mt-2 flex h-32 w-32 items-center justify-center rounded-xl bg-[var(--dash-page)] text-[var(--dash-label)]">
                <ImagePlus className="h-8 w-8" aria-hidden="true" />
              </p>
            )}
            <label className="mt-2 block text-sm font-semibold text-[var(--dash-accent)]">
              {uploadSibuk === "logo" ? "Mengunggah…" : "Unggah logo (maks 5 MB, JPG/PNG)"}
              <input
                type="file"
                accept="image/jpeg,image/png"
                disabled={uploadSibuk !== null}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void unggah(f, "logo");
                  e.target.value = "";
                }}
                className="sr-only"
              />
            </label>
          </div>
        </div>
        <div className="mt-4">
          <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="deskripsi-toko">
            Deskripsi toko
          </label>
          <textarea
            id="deskripsi-toko"
            value={deskripsi}
            onChange={(e) => setDeskripsi(e.target.value)}
            rows={3}
            placeholder="Ceritakan toko Anda supaya pembeli kenal…"
            className={`${inputCls} mt-1`}
          />
          <button
            type="button"
            disabled={sibuk}
            onClick={() => void simpan({ storeDescription: deskripsi }, "Deskripsi toko disimpan.")}
            className="mt-2 min-h-11 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            Simpan deskripsi
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h3 className="text-base font-semibold text-[#1A1A1A]">Jam operasional & pengumuman toko</h3>
        <div className="mt-3 space-y-3">
          <div>
            <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="jam-toko">
              Jam operasional
            </label>
            <input
              id="jam-toko"
              type="text"
              value={jam}
              onChange={(e) => setJam(e.target.value)}
              placeholder="Contoh: 08:00–21:00 WIB, setiap hari"
              className={`${inputCls} mt-1`}
            />
          </div>
          <div>
            <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="pengumuman-toko">
              Pengumuman toko
            </label>
            <textarea
              id="pengumuman-toko"
              value={pengumuman}
              onChange={(e) => setPengumuman(e.target.value)}
              rows={2}
              placeholder="Contoh: Libur hari Minggu, promo hari ini…"
              className={`${inputCls} mt-1`}
            />
          </div>
          <button
            type="button"
            disabled={sibuk}
            onClick={() => void simpan({ storeHours: jam, storeAnnouncement: pengumuman }, "Jam operasional & pengumuman disimpan.")}
            className="min-h-11 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {sibuk ? "Menyimpan…" : "Simpan jam & pengumuman"}
          </button>
        </div>
      </section>
    </div>
  );
};
