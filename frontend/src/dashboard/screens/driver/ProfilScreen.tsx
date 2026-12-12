/**
 * Profil & kendaraan driver (Fase 2 + dokumen, jadwal, kontak darurat,
 * peringatan akun & rekening Fase 4).
 *
 * Semua edit profil lewat POST /api/account (ubahProfil). Nomor rekening
 * lengkap tidak pernah ditampilkan — hanya bank + holder + 4 digit
 * terakhir. Pengaturan notifikasi order masuk disimpan di perangkat ini
 * (tidak ada field server) dan dilabeli begitu.
 */
import React, { useMemo, useState } from "react";
import {
  Camera,
  CheckCircle2,
  FileText,
  IdCard,
  MapPin,
  ShieldAlert,
} from "lucide-react";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { FotoProfilPicker } from "../../../components/dashboard/FotoProfilPicker";
import { ProfileCard } from "../../../components/dashboard/ProfileCard";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { ToggleSwitch } from "../../../components/dashboard/ToggleSwitch";
import { useToast } from "../../../components/dashboard/Toast";
import { formatTanggal, formatTanggalJam } from "../../format";
import { DriverMap } from "../../DriverMap";
import {
  HARI_NAMA,
  LABEL_LAYANAN,
  LAYANAN_OPSI,
  bacaNotifPref,
  buatRecord,
  idBaru,
  patchSatu,
  simpanNotifPref,
  simpanPatch,
  ubahProfil,
  uploadFoto,
  useDriver,
  type NotifPref,
} from "./helpers";
import type { DriverPosition } from "../../types";
import type { ZetaRecord } from "../../types";

const inputCls =
  "min-h-14 w-full rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm text-[#1A1A1A] outline-none placeholder:text-[var(--dash-label)] focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20";

function Seksi({
  judul,
  children,
}: {
  judul: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={judul}>
      <h2 className="text-base font-semibold text-[#1A1A1A]">{judul}</h2>
      <div className="mt-2 rounded-xl border border-[#E5E7EB] bg-white p-4">
        {children}
      </div>
    </section>
  );
}

function TombolSimpan({
  label = "Simpan",
  sibuk,
  onClick,
}: {
  label?: string;
  sibuk?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={sibuk}
      onClick={onClick}
      className="mt-3 min-h-14 w-full rounded-xl bg-[var(--dash-accent)] text-base font-semibold text-white transition-colors hover:bg-[var(--dash-accent-hover)] disabled:opacity-40"
    >
      {label}
    </button>
  );
}

function KartuDokumen({
  docType,
  dok,
  sibuk,
  onUnggah,
}: {
  docType: "SIM" | "STNK";
  dok: ZetaRecord | undefined;
  sibuk: boolean;
  onUnggah: (docType: "SIM" | "STNK", file: File) => void;
}) {
  const status = String(dok?.status ?? "");
  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-[var(--dash-page)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-semibold text-[#1A1A1A]">
          <IdCard className="h-5 w-5 text-[var(--dash-accent)]" aria-hidden="true" />
          {docType}
        </p>
        {dok ? (
          <StatusBadge
            status={status}
            label={
              status === "verified"
                ? "Terverifikasi"
                : status === "rejected"
                  ? "Ditolak"
                  : "Menunggu verifikasi"
            }
          />
        ) : (
          <span className="text-sm text-[var(--dash-label)]">Belum diunggah</span>
        )}
      </div>
      {dok?.uploadedAt ? (
        <p className="mt-1 text-sm text-[var(--dash-label)]">
          Diunggah {formatTanggalJam(dok.uploadedAt)}
          {dok.verifiedAt ? ` · diverifikasi ${formatTanggalJam(dok.verifiedAt)}` : ""}
        </p>
      ) : null}
      {dok?.fileUrl ? (
        <a
          href={String(dok.fileUrl)}
          target="_blank"
          rel="noreferrer"
          className="mt-1 inline-block text-sm font-semibold text-[var(--dash-accent)] hover:underline"
        >
          Lihat file
        </a>
      ) : null}
      {status === "verified" ? (
        <p className="mt-2 text-sm text-[#15803D]">
          Dokumen terverifikasi — tidak bisa diubah driver.
        </p>
      ) : (
        <label className="mt-3 flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--dash-accent)] text-sm font-semibold text-white">
          <Camera className="h-5 w-5" aria-hidden="true" />
          {dok ? "Ganti file" : "Unggah dokumen"}
          <input
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            className="sr-only"
            disabled={sibuk}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUnggah(docType, f);
              e.target.value = "";
            }}
          />
        </label>
      )}
      <p className="mt-2 text-xs text-[var(--dash-label)]">
        Maks 5 MB, JPG/PNG/PDF. Status verifikasi diubah admin.
      </p>
    </div>
  );
}

export const ProfilScreen: React.FC = () => {
  const d = useDriver();
  const toast = useToast();
  const [sibuk, setSibuk] = useState(false);

  // --- Profil dasar (v2.6.20 F-D1: paritas toko — email/alamat/bio/sandi) ---
  const [nama, setNama] = useState(d.user.name ?? "");
  const [telepon, setTelepon] = useState(d.user.phone ?? "");
  const [email, setEmail] = useState(d.user.email ?? "");
  const [alamat, setAlamat] = useState(d.user.address ?? "");
  const [bio, setBio] = useState(d.user.bio ?? "");
  const [sandiLama, setSandiLama] = useState("");
  const [sandiBaru, setSandiBaru] = useState("");
  const [fotoSibuk, setFotoSibuk] = useState(false);

  // --- Kendaraan ---
  const [vehicleType, setVehicleType] = useState<"motor" | "car">(
    (d.user.vehicleType ?? "motor") as "motor" | "car",
  );
  const [vehicleModel, setVehicleModel] = useState(d.user.vehicleModel ?? "");
  const [vehiclePlate, setVehiclePlate] = useState(d.user.vehiclePlate ?? "");

  // --- Layanan & zona ---
  const [layanan, setLayanan] = useState<string[]>(
    Array.isArray(d.user.servicePreferences) ? d.user.servicePreferences : [],
  );
  const [zona, setZona] = useState<string[]>(
    Array.isArray(d.user.workZones) ? d.user.workZones : [],
  );
  const [zonaBaru, setZonaBaru] = useState("");

  // --- Jadwal online ---
  const [jadwal, setJadwal] = useState<Array<{ day: string; start: string; end: string }>>(
    Array.isArray(d.user.onlineSchedule)
      ? (d.user.onlineSchedule as Array<{ day: string; start: string; end: string }>)
      : [],
  );
  const [jadwalHari, setJadwalHari] = useState("Senin");
  const [jadwalMulai, setJadwalMulai] = useState("08:00");
  const [jadwalSelesai, setJadwalSelesai] = useState("17:00");

  // --- Kontak darurat ---
  const kontak = d.user.emergencyContact as
    | { name?: string; phone?: string }
    | string
    | null
    | undefined;
  const [kontakNama, setKontakNama] = useState(
    typeof kontak === "string" ? kontak : (kontak?.name ?? ""),
  );
  const [kontakTelepon, setKontakTelepon] = useState(
    typeof kontak === "string" ? "" : (kontak?.phone ?? ""),
  );

  // --- Rekening bank ---
  const [bankName, setBankName] = useState(d.user.bankName ?? "");
  const [bankHolder, setBankHolder] = useState(d.user.bankAccountHolder ?? "");
  const [bankNumber, setBankNumber] = useState("");

  // --- Notifikasi (perangkat) ---
  const [notifPref, setNotifPref] = useState<NotifPref>(() =>
    bacaNotifPref(d.user.id),
  );

  // --- Dokumen ---
  const [dokSibuk, setDokSibuk] = useState(false);

  const dokSIM = d.docs.find((x) => x.docType === "SIM");
  const dokSTNK = d.docs.find((x) => x.docType === "STNK");

  const kelengkapan = useMemo(() => {
    const cek: Array<{ label: string; ok: boolean }> = [
      { label: "Nama terisi", ok: Boolean(d.user.name) },
      { label: "Nomor HP terisi", ok: Boolean(d.user.phone) },
      { label: "Foto profil", ok: Boolean(d.user.avatarUrl) },
      { label: "Plat kendaraan", ok: Boolean(d.user.vehiclePlate) },
      { label: "Rekening bank", ok: Boolean(d.user.bankName && d.user.bankAccountLast4) },
      { label: "Kontak darurat", ok: Boolean(d.user.emergencyContact) },
      { label: "Layanan dipilih", ok: (d.user.servicePreferences ?? []).length > 0 },
      { label: "Zona kerja", ok: (d.user.workZones ?? []).length > 0 },
      { label: "Dokumen SIM diunggah", ok: Boolean(dokSIM) },
      { label: "Dokumen STNK diunggah", ok: Boolean(dokSTNK) },
    ];
    const ok = cek.filter((c) => c.ok).length;
    return { cek, persen: Math.round((ok / cek.length) * 100) };
  }, [d.user, dokSIM, dokSTNK]);

  const posisi: DriverPosition[] = useMemo(() => {
    const t = d.myLocation;
    if (!t || typeof t.lat !== "number" || typeof t.lng !== "number") return [];
    return [
      {
        driverId: d.user.id,
        driverName: d.user.name,
        lat: Number(t.lat),
        lng: Number(t.lng),
        vehicleType: (d.user.vehicleType ?? "motor") as "motor" | "car",
        updatedAt: t.updatedAt ? formatTanggalJam(t.updatedAt) : undefined,
      },
    ];
  }, [d.myLocation, d.user]);

  const simpan = async (updates: Record<string, unknown>, pesan: string) => {
    setSibuk(true);
    try {
      await ubahProfil(d, updates, pesan, toast);
    } finally {
      setSibuk(false);
    }
  };

  const simpanAvatar = async (file: File): Promise<boolean> => {
    setFotoSibuk(true);
    try {
      const up = await uploadFoto(file, "avatar");
      if (!up.ok) {
        toast.error(up.error);
        return false;
      }
      return await ubahProfil(d, { avatarUrl: up.url }, "Foto profil tersimpan.", toast);
    } finally {
      setFotoSibuk(false);
    }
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

  const unggahDokumen = async (docType: "SIM" | "STNK", file: File) => {
    setDokSibuk(true);
    try {
      const up = await uploadFoto(file, "driver-doc");
      if (!up.ok) {
        toast.error(up.error);
        return;
      }
      const lama = docType === "SIM" ? dokSIM : dokSTNK;
      if (lama && ["pending", "rejected"].includes(String(lama.status ?? ""))) {
        await patchSatu(
          d,
          "zeta-driver-docs-v1",
          lama,
          { ...lama, fileUrl: up.url },
          `Dokumen ${docType} diperbarui — menunggu verifikasi admin.`,
          toast,
        );
      } else if (lama) {
        toast.error(`Dokumen ${docType} sudah terverifikasi dan tidak bisa diubah.`);
      } else {
        await buatRecord(
          d,
          "zeta-driver-docs-v1",
          { id: idBaru("doc"), driverId: d.user.id, docType, fileUrl: up.url },
          `Dokumen ${docType} diunggah — menunggu verifikasi admin.`,
          toast,
        );
      }
    } finally {
      setDokSibuk(false);
    }
  };

  const perbaruiLokasi = () => {
    if (!navigator.geolocation) {
      toast.error("Perangkat ini tidak mendukung lokasi.");
      return;
    }
    setSibuk(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        void simpanPatch(
          d,
          [
            {
              key: "zeta-delivery-locations-v1",
              id: d.user.id,
              before: d.myLocationRaw ?? null,
              after: {
                lat: p.coords.latitude,
                lng: p.coords.longitude,
                name: "Lokasi saya",
                address: "Lokasi perangkat driver",
                updatedAt: new Date().toISOString(),
              },
            },
          ],
          "Lokasi terkini tersimpan.",
          toast,
        ).finally(() => setSibuk(false));
      },
      () => {
        toast.error("Lokasi tidak bisa dibaca — periksa izin lokasi.");
        setSibuk(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };

  const ubahNotif = (next: NotifPref) => {
    setNotifPref(next);
    simpanNotifPref(d.user.id, next);
  };

  return (
    <div className="space-y-4">
      {/* Status persetujuan akun */}
      <section aria-label="Status persetujuan akun">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#1A1A1A]">
              Status persetujuan akun
            </h2>
            <StatusBadge
              status={d.roster?.isVerified ? "verified" : "pending"}
              label={d.roster?.isVerified ? "Disetujui admin" : "Menunggu persetujuan"}
              tone={d.roster?.isVerified ? "ok" : "wait"}
            />
          </div>
          <p className="mt-1 text-sm text-[var(--dash-label)]">
            {d.roster?.isVerified
              ? "Akun kemitraan Anda sudah disetujui admin."
              : "Akun Anda masih menunggu persetujuan admin. Pastikan dokumen SIM/STNK sudah diunggah di bawah."}
            {d.roster?.joinedDate ? ` Bergabung: ${String(d.roster.joinedDate)}.` : ""}
          </p>
          <p className="mt-1 text-xs text-[var(--dash-label)]">
            Waktu dan nama admin yang menyetujui tidak tercatat di sistem.
          </p>
        </div>
      </section>

      {/* Profil */}
      <ProfileCard
        name={d.user.name}
        roleLabel="Driver"
        email={d.user.email}
        phone={d.user.phone}
        avatarUrl={d.user.avatarUrl}
        initials={d.user.avatarInitials}
        accountStatus={d.user.accountStatus}
        bank={
          d.user.bankName || d.user.bankAccountLast4
            ? {
                bankName: d.user.bankName,
                holder: d.user.bankAccountHolder,
                last4: d.user.bankAccountLast4,
              }
            : undefined
        }
      />

      <Seksi judul="Profil driver">
        <div className="space-y-2">
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Nama</span>
            <input type="text" value={nama} onChange={(e) => setNama(e.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Nomor HP</span>
            <input type="tel" value={telepon} onChange={(e) => setTelepon(e.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Alamat</span>
            <input type="text" value={alamat} onChange={(e) => setAlamat(e.target.value)} placeholder="Alamat domisili" className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Bio</span>
            <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={2} placeholder="Perkenalan singkat…" className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Tanggal bergabung</span>
            <input type="text" value={d.user.createdAt ? formatTanggal(d.user.createdAt) : "—"} disabled className={`${inputCls} mt-1 opacity-60`} />
          </label>
          <TombolSimpan
            sibuk={sibuk}
            onClick={() => {
              if (nama.trim().length < 3) {
                toast.error("Nama minimal 3 karakter.");
                return;
              }
              void simpan(
                {
                  name: nama.trim(),
                  email: email.trim().toLowerCase(),
                  phone: telepon.trim(),
                  address: alamat.trim(),
                  bio: bio.trim(),
                },
                "Profil tersimpan.",
              );
            }}
          />
        </div>
      </Seksi>

      {/* Ganti kata sandi (v2.6.20 F-D1 — paritas toko) */}
      <Seksi judul="Ganti kata sandi">
        <div className="space-y-2">
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Kata sandi lama</span>
            <input type="password" value={sandiLama} onChange={(e) => setSandiLama(e.target.value)} autoComplete="current-password" className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Kata sandi baru (min. 8 karakter)</span>
            <input type="password" value={sandiBaru} onChange={(e) => setSandiBaru(e.target.value)} autoComplete="new-password" className={`${inputCls} mt-1`} />
          </label>
          <TombolSimpan
            label="Ganti kata sandi"
            sibuk={sibuk}
            onClick={() => void gantiSandi()}
          />
        </div>
      </Seksi>

      {/* Foto profil & kelengkapan */}
      <Seksi judul="Foto profil & kelengkapan profil">
        <FotoProfilPicker
          name={d.user.name}
          avatarUrl={d.user.avatarUrl}
          initials={d.user.avatarInitials}
          sibuk={sibuk || fotoSibuk}
          onSimpan={simpanAvatar}
          onHapus={() => void simpan({ avatarUrl: "" }, "Foto profil dihapus.")}
        />
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-sm">
            <span className="font-semibold text-[#1A1A1A]">
              Profil {kelengkapan.persen}% lengkap
            </span>
            <span className="block text-[var(--dash-label)]">
              Lengkapi item di bawah supaya akun terlihat terpercaya.
            </span>
          </p>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[#E5E7EB]">
          <div
            className="h-full rounded-full bg-[var(--dash-accent)]"
            style={{ width: `${kelengkapan.persen}%` }}
          />
        </div>
        <ul className="mt-3 space-y-1.5">
          {kelengkapan.cek.map((c) => (
            <li key={c.label} className="flex items-center gap-2 text-sm">
              {c.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
              ) : (
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[#E5E7EB] text-[10px] text-[var(--dash-label)]">
                  •
                </span>
              )}
              <span className={c.ok ? "text-[#1A1A1A]" : "text-[var(--dash-label)]"}>
                {c.label}
              </span>
            </li>
          ))}
        </ul>
      </Seksi>

      {/* Data kendaraan */}
      <Seksi judul="Data kendaraan">
        <div className="space-y-2">
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Jenis kendaraan</span>
            <select
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value as "motor" | "car")}
              className={`${inputCls} mt-1`}
            >
              <option value="motor">Motor</option>
              <option value="car">Mobil</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Model kendaraan</span>
            <input type="text" value={vehicleModel} onChange={(e) => setVehicleModel(e.target.value)} placeholder="Mis. Honda Vario" className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Plat nomor</span>
            <input type="text" value={vehiclePlate} onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())} placeholder="Mis. B 1234 ABC" className={`${inputCls} mt-1`} />
          </label>
          <TombolSimpan
            sibuk={sibuk}
            onClick={() =>
              void simpan(
                { vehicleType, vehicleModel: vehicleModel.trim(), vehiclePlate: vehiclePlate.trim() },
                "Data kendaraan tersimpan.",
              )
            }
          />
        </div>
      </Seksi>

      {/* Layanan yang dilayani */}
      <Seksi judul="Layanan yang dilayani">
        <div className="flex flex-wrap gap-2">
          {LAYANAN_OPSI.map((l) => {
            const aktif = layanan.includes(l);
            return (
              <button
                key={l}
                type="button"
                aria-pressed={aktif}
                onClick={() =>
                  setLayanan((cur) =>
                    cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l],
                  )
                }
                className={`min-h-14 rounded-full border px-5 text-sm font-semibold transition-colors ${
                  aktif
                    ? "border-[var(--dash-accent)] bg-[var(--dash-accent)] text-white"
                    : "border-[#E5E7EB] bg-white text-[#1A1A1A] hover:border-[var(--dash-accent)] hover:text-[var(--dash-accent)]"
                }`}
              >
                {LABEL_LAYANAN[l]}
              </button>
            );
          })}
        </div>
        <TombolSimpan
          sibuk={sibuk}
          onClick={() => void simpan({ servicePreferences: layanan }, "Preferensi layanan tersimpan.")}
        />
      </Seksi>

      {/* Zona / area kerja */}
      <Seksi judul="Zona / area kerja">
        <div className="flex flex-wrap gap-2">
          {zona.length === 0 ? (
            <p className="text-sm text-[var(--dash-label)]">
              Belum ada zona kerja — tambahkan area operasi Anda di bawah.
            </p>
          ) : (
            zona.map((z) => (
              <span
                key={z}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#E5E7EB] bg-[var(--dash-page)] px-4 text-sm font-medium"
              >
                <MapPin className="h-4 w-4 text-[var(--dash-accent)]" aria-hidden="true" />
                {z}
                <button
                  type="button"
                  aria-label={`Hapus zona ${z}`}
                  onClick={() => setZona((cur) => cur.filter((x) => x !== z))}
                  className="text-[#DC2626]"
                >
                  ×
                </button>
              </span>
            ))
          )}
        </div>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const z = zonaBaru.trim();
            if (z && !zona.includes(z)) setZona((cur) => [...cur, z]);
            setZonaBaru("");
          }}
        >
          <label className="min-w-0 flex-1">
            <span className="sr-only">Tambah zona</span>
            <input
              type="text"
              value={zonaBaru}
              onChange={(e) => setZonaBaru(e.target.value)}
              placeholder="Mis. Menteng, Jakarta Pusat"
              className={inputCls}
            />
          </label>
          <button
            type="submit"
            className="min-h-14 shrink-0 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold"
          >
            Tambah
          </button>
        </form>
        <TombolSimpan
          sibuk={sibuk}
          onClick={() => void simpan({ workZones: zona }, "Zona kerja tersimpan.")}
        />
      </Seksi>

      {/* Jadwal online */}
      <Seksi judul="Jadwal online">
        {jadwal.length === 0 ? (
          <EmptyState
            title="Belum ada jadwal online"
            message="Atur jam kerja rutin Anda — jadwal ini hanya catatan; status online tetap dikendalikan saklar di atas."
            className="border-none py-6"
          />
        ) : (
          <ul className="space-y-2">
            {jadwal.map((j, i) => (
              <li
                key={`${j.day}-${j.start}-${i}`}
                className="flex items-center justify-between gap-3 rounded-lg bg-[var(--dash-page)] px-3 py-2.5 text-sm"
              >
                <span className="font-medium text-[#1A1A1A]">{j.day}</span>
                <span className="text-[var(--dash-label)]">
                  {j.start}–{j.end}
                </span>
                <button
                  type="button"
                  aria-label={`Hapus jadwal ${j.day}`}
                  onClick={() => setJadwal((cur) => cur.filter((_, x) => x !== i))}
                  className="text-sm font-semibold text-[#DC2626]"
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <select
            value={jadwalHari}
            onChange={(e) => setJadwalHari(e.target.value)}
            aria-label="Hari"
            className="min-h-14 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm"
          >
            {HARI_NAMA.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1 text-sm">
            <input
              type="time"
              value={jadwalMulai}
              onChange={(e) => setJadwalMulai(e.target.value)}
              className="min-h-14 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm"
            />
            –
            <input
              type="time"
              value={jadwalSelesai}
              onChange={(e) => setJadwalSelesai(e.target.value)}
              className="min-h-14 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              if (jadwalMulai >= jadwalSelesai) {
                toast.error("Jam selesai harus setelah jam mulai.");
                return;
              }
              setJadwal((cur) => [
                ...cur,
                { day: jadwalHari, start: jadwalMulai, end: jadwalSelesai },
              ]);
            }}
            className="min-h-14 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold"
          >
            Tambah jadwal
          </button>
        </div>
        <TombolSimpan
          sibuk={sibuk}
          onClick={() => void simpan({ onlineSchedule: jadwal }, "Jadwal online tersimpan.")}
        />
      </Seksi>

      {/* Kontak darurat */}
      <Seksi judul="Kontak darurat">
        <div className="space-y-2">
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Nama kontak darurat</span>
            <input type="text" value={kontakNama} onChange={(e) => setKontakNama(e.target.value)} placeholder="Mis. Istri / Orang tua" className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Nomor HP kontak darurat</span>
            <input type="tel" value={kontakTelepon} onChange={(e) => setKontakTelepon(e.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <TombolSimpan
            sibuk={sibuk}
            onClick={() =>
              void simpan(
                { emergencyContact: { name: kontakNama.trim(), phone: kontakTelepon.trim() } },
                "Kontak darurat tersimpan.",
              )
            }
          />
        </div>
      </Seksi>

      {/* Peringatan & status akun */}
      <section aria-label="Peringatan dan status akun">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Peringatan &amp; status akun
        </h2>
        <div className="mt-2">
          {d.user.accountStatus && d.user.accountStatus !== "aktif" ? (
            <AlertBanner
              tone="error"
              title={`Akun ${d.user.accountStatus}`}
              message="Akun Anda sedang ditangguhkan/diblokir oleh admin — order tidak akan ditugaskan. Hubungi admin ZETA untuk penjelasan."
            />
          ) : (
            <AlertBanner
              tone="info"
              title="Akun aktif"
              message="Tidak ada peringatan dari admin saat ini. Teguran atau penangguhan dari admin akan tampil di sini."
            />
          )}
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[var(--dash-label)]">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            Status akun:
            <StatusBadge status={String(d.user.accountStatus ?? "aktif")} />
          </p>
        </div>
      </section>

      {/* Lokasi terkini */}
      <section aria-label="Lokasi terkini saat online">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Lokasi terkini saat online
        </h2>
        <div className="mt-2">
          <DriverMap drivers={posisi} />
          <button
            type="button"
            disabled={sibuk}
            onClick={perbaruiLokasi}
            className="mt-2 flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-[var(--dash-accent)] text-base font-semibold text-white disabled:opacity-40"
          >
            <MapPin className="h-5 w-5" aria-hidden="true" />
            Perbarui lokasi saya
          </button>
          <p className="mt-2 text-sm text-[var(--dash-label)]">
            Lokasi dipakai untuk penugasan order terdekat dan dibagikan ke
            pembeli saat Anda mengantar.
          </p>
        </div>
      </section>

      {/* Dokumen mitra */}
      <section aria-label="Dokumen mitra">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Dokumen mitra (SIM/STNK)
        </h2>
        <div className="mt-2 space-y-3">
          <KartuDokumen
            docType="SIM"
            dok={dokSIM}
            sibuk={dokSibuk}
            onUnggah={(t, f) => void unggahDokumen(t, f)}
          />
          <KartuDokumen
            docType="STNK"
            dok={dokSTNK}
            sibuk={dokSibuk}
            onUnggah={(t, f) => void unggahDokumen(t, f)}
          />
        </div>
      </section>

      {/* Riwayat verifikasi dokumen */}
      <section aria-label="Riwayat verifikasi dokumen">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Riwayat verifikasi dokumen
        </h2>
        {d.docs.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Belum ada dokumen"
            message="Riwayat unggah dan verifikasi SIM/STNK akan tampil di sini."
            className="mt-2"
          />
        ) : (
          <ul className="mt-2 space-y-2">
            {d.docs.map((doc) => (
              <li
                key={String(doc.id)}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white p-4"
              >
                <div>
                  <p className="font-semibold text-[#1A1A1A]">
                    {String(doc.docType ?? "Dokumen")}
                  </p>
                  <p className="text-sm text-[var(--dash-label)]">
                    Diunggah {doc.uploadedAt ? formatTanggalJam(doc.uploadedAt) : "—"}
                    {doc.verifiedAt ? ` · diverifikasi ${formatTanggalJam(doc.verifiedAt)}` : ""}
                  </p>
                </div>
                <StatusBadge
                  status={String(doc.status ?? "pending")}
                  label={
                    String(doc.status ?? "") === "verified"
                      ? "Terverifikasi"
                      : String(doc.status ?? "") === "rejected"
                        ? "Ditolak"
                        : "Menunggu verifikasi"
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Rekening bank */}
      <Seksi judul="Rekening bank (untuk penarikan)">
        <div className="space-y-2">
          <p className="text-sm text-[var(--dash-label)]">
            {d.user.bankName && d.user.bankAccountLast4
              ? `Tersimpan: ${d.user.bankName} · ${d.user.bankAccountHolder ?? ""} · ••••${d.user.bankAccountLast4}. Nomor lengkap tidak pernah ditampilkan.`
              : "Belum ada rekening tersimpan — isi untuk mengajukan penarikan saldo."}
          </p>
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Nama bank</span>
            <input type="text" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Mis. BCA" className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Nama pemilik rekening</span>
            <input type="text" value={bankHolder} onChange={(e) => setBankHolder(e.target.value)} className={`${inputCls} mt-1`} />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Nomor rekening</span>
            <input
              type="password"
              autoComplete="off"
              value={bankNumber}
              onChange={(e) => setBankNumber(e.target.value.replace(/\D/g, ""))}
              placeholder="Isi untuk mengubah rekening"
              className={`${inputCls} mt-1`}
            />
          </label>
          <TombolSimpan
            label="Simpan rekening"
            sibuk={sibuk}
            onClick={() => {
              const updates: Record<string, unknown> = {
                bankName: bankName.trim(),
                bankAccountHolder: bankHolder.trim(),
              };
              if (bankNumber.trim()) updates.bankAccountNumber = bankNumber.trim();
              void simpan(updates, "Rekening tersimpan.").then(() => setBankNumber(""));
            }}
          />
        </div>
      </Seksi>

      {/* Pengaturan notifikasi order masuk */}
      <section aria-label="Pengaturan notifikasi order masuk">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Pengaturan notifikasi order masuk
        </h2>
        <div className="mt-2 space-y-2 rounded-xl border border-[#E5E7EB] bg-white p-4">
          <ToggleSwitch
            label="Bunyi notifikasi"
            description="Bunyi saat ada order baru ditugaskan."
            checked={notifPref.bunyi}
            onChange={(v) => ubahNotif({ ...notifPref, bunyi: v })}
          />
          <ToggleSwitch
            label="Getar"
            description="Getar saat ada order baru ditugaskan."
            checked={notifPref.getar}
            onChange={(v) => ubahNotif({ ...notifPref, getar: v })}
          />
          <ToggleSwitch
            label="Mode senyap"
            description="Matikan bunyi & getar notifikasi order masuk."
            checked={notifPref.modeSenyap}
            onChange={(v) => ubahNotif({ ...notifPref, modeSenyap: v })}
          />
          <p className="text-sm text-[var(--dash-label)]">
            Pengaturan ini tersimpan di perangkat ini dan berlaku untuk
            dashboard yang dibuka di perangkat ini.
          </p>
        </div>
      </section>
    </div>
  );
};
