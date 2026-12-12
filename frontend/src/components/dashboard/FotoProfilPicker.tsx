/**
 * FotoProfilPicker — pilih foto profil, pratinjau dulu, baru simpan.
 * Dipakai Dashboard Admin (ProfilSaya), Toko (PengaturanScreen — dipakai
 * ulang toko-makanan), dan Driver (ProfilScreen), supaya perilaku foto
 * profil sama di semua peran (v2.6.20).
 *
 * Aturan: JPG/PNG, maks 5 MB (sama seperti POST /api/upload kind avatar).
 * Validasi berkas dilakukan di sini SEBELUM apa pun diunggah; server tetap
 * memvalidasi ulang. Pratinjau memakai object URL lokal — belum ada yang
 * terkirim ke server sampai tombol "Simpan foto" ditekan.
 */
import React, { useEffect, useState } from "react";
import { Camera } from "lucide-react";
import { AvatarCard } from "./AvatarCard";

export const FOTO_MAKS_BYTE = 5 * 1024 * 1024;

/** Validasi berkas di sisi klien; null bila lolos. */
export function validasiFotoProfil(file: File): string | null {
  const tipeOk =
    file.type === "image/jpeg" ||
    file.type === "image/png" ||
    /\.(jpe?g|png)$/i.test(file.name);
  if (!tipeOk) return "File harus berupa gambar JPG atau PNG.";
  if (file.size > FOTO_MAKS_BYTE) return "Ukuran file maksimal 5 MB.";
  return null;
}

export interface FotoProfilPickerProps {
  name: string;
  avatarUrl?: string | null;
  initials?: string;
  /** True saat unggah/simpan sedang berjalan (tombol dikunci). */
  sibuk: boolean;
  /** Dipanggil saat "Simpan foto" ditekan; kembalikan true bila tersimpan. */
  onSimpan: (file: File) => Promise<boolean>;
  /** Dipanggil saat "Hapus foto profil" ditekan (bila disediakan). */
  onHapus?: () => void;
}

export const FotoProfilPicker: React.FC<FotoProfilPickerProps> = ({
  name,
  avatarUrl,
  initials,
  sibuk,
  onSimpan,
  onHapus,
}) => {
  const [baru, setBaru] = useState<{ file: File; url: string } | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    return () => {
      if (baru) URL.revokeObjectURL(baru.url);
    };
  }, [baru]);

  const pilih = (file: File | undefined) => {
    if (!file) return;
    const cek = validasiFotoProfil(file);
    if (cek) {
      setGalat(cek);
      return;
    }
    setGalat(null);
    if (baru) URL.revokeObjectURL(baru.url);
    setBaru({ file, url: URL.createObjectURL(file) });
  };

  const batal = () => {
    if (baru) URL.revokeObjectURL(baru.url);
    setBaru(null);
    setGalat(null);
  };

  const simpan = async () => {
    if (!baru) return;
    setMenyimpan(true);
    try {
      const ok = await onSimpan(baru.file);
      if (ok) batal();
    } finally {
      setMenyimpan(false);
    }
  };

  const kunci = sibuk || menyimpan;

  return (
    <div>
      <p className="text-sm font-medium text-[#1A1A1A]">Foto profil</p>
      <div className="mt-2">
        <AvatarCard
          name={name}
          avatarUrl={baru ? baru.url : (avatarUrl ?? null)}
          initials={initials}
          subtitle={
            baru
              ? "Pratinjau foto baru — belum tersimpan"
              : avatarUrl
                ? "Foto profil saat ini"
                : "Belum ada foto profil — dipakai inisial nama"
          }
          size="lg"
        />
      </div>
      {galat ? (
        <p role="alert" className="mt-2 text-sm font-medium text-[#B91C1C]">
          {galat}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {baru ? (
          <>
            <button
              type="button"
              disabled={kunci}
              onClick={() => void simpan()}
              className="min-h-11 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {menyimpan ? "Menyimpan…" : "Simpan foto"}
            </button>
            <button
              type="button"
              disabled={kunci}
              onClick={batal}
              className="min-h-11 rounded-lg border border-[#E5E7EB] px-4 py-2.5 text-sm font-semibold text-[#1A1A1A] disabled:opacity-50"
            >
              Batal
            </button>
          </>
        ) : (
          <>
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white">
              <Camera className="h-4 w-4" aria-hidden="true" />
              {avatarUrl ? "Ganti foto" : "Unggah foto"}
              <input
                type="file"
                accept="image/jpeg,image/png"
                disabled={kunci}
                onChange={(e) => {
                  pilih(e.target.files?.[0]);
                  e.target.value = "";
                }}
                className="sr-only"
              />
            </label>
            {avatarUrl && onHapus ? (
              <button
                type="button"
                disabled={kunci}
                onClick={onHapus}
                className="text-sm font-semibold text-[#B91C1C] disabled:opacity-50"
              >
                Hapus foto profil
              </button>
            ) : null}
          </>
        )}
      </div>
      <p className="mt-2 text-xs text-[var(--dash-label)]">
        Maks 5 MB, JPG/PNG. Foto baru hanya tersimpan setelah tombol &ldquo;Simpan
        foto&rdquo; ditekan.
      </p>
    </div>
  );
};
