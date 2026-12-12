/**
 * Profil saya (admin) — v2.6.20.
 *
 * Sebelumnya admin TIDAK punya layar profil sama sekali (paritas F-A6):
 * foto profil hanya tampil lewat ProfileCard, tidak bisa diubah. Layar ini
 * memindahkan kontrol akun admin ke dashboard — nama, email, telepon,
 * alamat, bio, foto profil, dan ganti kata sandi — sama seperti "Profil
 * akun" di Pengaturan toko. Semua tersimpan via POST /api/account
 * (avatar diunggah dulu via /api/upload kind avatar, maks 5 MB JPG/PNG).
 */
import React, { useState } from "react";
import { UserRound } from "lucide-react";
import { ProfileCard } from "../../../components/dashboard/ProfileCard";
import { FotoProfilPicker } from "../../../components/dashboard/FotoProfilPicker";
import { useToast } from "../../../components/dashboard/Toast";
import { useDashboard } from "../../DashboardContext";
import { ubahProfilAdmin, uploadFoto } from "./helpers";

export const ProfilSayaAdmin: React.FC = () => {
  const { user, refresh } = useDashboard();
  const toast = useToast();
  const [sibuk, setSibuk] = useState(false);
  const [uploadSibuk, setUploadSibuk] = useState(false);

  const [nama, setNama] = useState(String(user.name ?? ""));
  const [email, setEmail] = useState(String(user.email ?? ""));
  const [telepon, setTelepon] = useState(String(user.phone ?? ""));
  const [alamat, setAlamat] = useState(String(user.address ?? ""));
  const [bio, setBio] = useState(String(user.bio ?? ""));
  const [sandiLama, setSandiLama] = useState("");
  const [sandiBaru, setSandiBaru] = useState("");

  const simpan = async (updates: Record<string, unknown>, pesan: string) => {
    setSibuk(true);
    await ubahProfilAdmin(user.id, refresh, updates, pesan, toast);
    setSibuk(false);
  };

  const simpanProfil = async () => {
    if (nama.trim().length < 3) {
      toast.error("Nama minimal 3 karakter.");
      return;
    }
    await simpan(
      {
        name: nama.trim(),
        email: email.trim().toLowerCase(),
        phone: telepon.trim(),
        address: alamat.trim(),
        bio: bio.trim(),
      },
      "Profil disimpan.",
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
    setUploadSibuk(true);
    const hasil = await uploadFoto(file, "avatar");
    if (!hasil.ok) {
      toast.error(hasil.error);
      setUploadSibuk(false);
      return false;
    }
    const ok = await ubahProfilAdmin(
      user.id,
      refresh,
      { avatarUrl: hasil.url },
      "Foto profil diperbarui.",
      toast,
    );
    setUploadSibuk(false);
    return ok;
  };

  const hapusAvatar = () => {
    void simpan({ avatarUrl: "" }, "Foto profil dihapus.");
  };

  const inputCls =
    "min-h-11 w-full rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20";

  return (
    <div className="space-y-5">
      <ProfileCard
        name={user.name}
        roleLabel="Admin Pusat"
        email={user.email}
        phone={user.phone}
        avatarUrl={user.avatarUrl}
        initials={user.avatarInitials}
        accountStatus={user.accountStatus}
      />

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h3 className="flex items-center gap-2 text-base font-semibold text-[#1A1A1A]">
          <UserRound className="h-5 w-5 text-[var(--dash-accent)]" aria-hidden="true" /> Profil saya
        </h3>
        <p className="mt-1 text-sm text-[var(--dash-label)]">
          Data akun admin pusat — foto profil tampil di header &amp; sidebar
          dashboard setelah disimpan.
        </p>
        <div className="mt-4">
          <FotoProfilPicker
            name={user.name}
            avatarUrl={user.avatarUrl}
            initials={user.avatarInitials}
            sibuk={sibuk || uploadSibuk}
            onSimpan={simpanAvatar}
            onHapus={hapusAvatar}
          />
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="admin-nama">Nama</label>
            <input id="admin-nama" type="text" value={nama} onChange={(e) => setNama(e.target.value)} className={`${inputCls} mt-1`} />
          </div>
          <div>
            <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="admin-email">Email</label>
            <input id="admin-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`${inputCls} mt-1`} />
          </div>
          <div>
            <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="admin-telepon">Telepon</label>
            <input id="admin-telepon" type="tel" value={telepon} onChange={(e) => setTelepon(e.target.value)} className={`${inputCls} mt-1`} />
          </div>
          <div>
            <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="admin-alamat">Alamat</label>
            <input id="admin-alamat" type="text" value={alamat} onChange={(e) => setAlamat(e.target.value)} placeholder="Alamat domisili" className={`${inputCls} mt-1`} />
          </div>
        </div>
        <div className="mt-3">
          <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="admin-bio">Bio</label>
          <textarea id="admin-bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={2} placeholder="Perkenalan singkat…" className={`${inputCls} mt-1`} />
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
              <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="admin-sandi-lama">Kata sandi lama</label>
              <input id="admin-sandi-lama" type="password" value={sandiLama} onChange={(e) => setSandiLama(e.target.value)} autoComplete="current-password" className={`${inputCls} mt-1`} />
            </div>
            <div>
              <label className="text-sm font-medium text-[#1A1A1A]" htmlFor="admin-sandi-baru">Kata sandi baru (min. 8 karakter)</label>
              <input id="admin-sandi-baru" type="password" value={sandiBaru} onChange={(e) => setSandiBaru(e.target.value)} autoComplete="new-password" className={`${inputCls} mt-1`} />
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
    </div>
  );
};
