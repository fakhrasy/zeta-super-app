import { useDialogFocus } from '../../utils/useDialogFocus';
import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  Mail,
  Phone,
  MapPin,
  Camera,
  Check,
  ShieldCheck,
  Store,
  Bike,
  Sparkles,
  Info,
  Save,
  CheckCircle2,
} from 'lucide-react';
import { UserProfile } from '../../types';
import { updateUserProfile } from '../../utils/auth';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile | null;
  onProfileUpdated: (updatedUser: UserProfile) => void;
}

const PRESET_AVATARS = [
  {
    id: 'avatar-1',
    name: 'Kasual Modern',
    url: '/images/avatar_1534528741775-53994a69daeb.jpg',
  },
  {
    id: 'avatar-2',
    name: 'Profesional',
    url: '/images/avatar_1507003211169-0a1dd7228f2d.jpg',
  },
  {
    id: 'avatar-3',
    name: 'Kreatif Trendi',
    url: '/images/avatar_1517841905240-472988babdf9.jpg',
  },
  {
    id: 'avatar-4',
    name: 'Gaya Santai',
    url: '/images/avatar_1500648767791-00dcc994a43e.jpg',
  },
  {
    id: 'avatar-5',
    name: 'Energik',
    url: '/images/avatar_1494790108377-be9c29b29330.jpg',
  },
  {
    id: 'avatar-6',
    name: 'Tech Enthusiast',
    url: '/images/avatar_1522075469751-3a6694fb2f61.jpg',
  },
];

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onProfileUpdated,
}) => {
  useDialogFocus(isOpen, onClose, 'EditProfileModal Zeta');
  const [activeTab, setActiveTab] = useState<'profile' | 'address'>('profile');
  const [name, setName] = useState(currentUser?.name || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [bio, setBio] = useState(currentUser?.bio || 'Pengguna setia super-app ZETA Indonesia');
  const [avatarUrl, setAvatarUrl] = useState<string>(currentUser?.avatarUrl || '');
  const [customAvatarInput, setCustomAvatarInput] = useState('');
  const [address, setAddress] = useState(
    currentUser?.address || 'Jl. Kemang Raya No. 12B, Mampang Prapatan, Jakarta Selatan 12730'
  );
  const [storeName, setStoreName] = useState(currentUser?.storeName || '');
  const [vehicleInfo, setVehicleInfo] = useState(currentUser?.vehicleInfo || '');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (currentUser) {
      setName(currentUser.name);
      setEmail(currentUser.email);
      setPhone(currentUser.phone);
      setBio(currentUser.bio || 'Pengguna setia super-app ZETA Indonesia');
      setAvatarUrl(currentUser.avatarUrl || '');
      setAddress(currentUser.address || 'Jl. Kemang Raya No. 12B, Mampang Prapatan, Jakarta Selatan 12730');
      setStoreName(currentUser.storeName || '');
      setVehicleInfo(currentUser.vehicleInfo || '');
      setErrorMsg(null);
      setSuccessToast(null);
    }
  }, [currentUser, isOpen]);

  if (!isOpen || !currentUser) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Harap pilih file gambar (JPG, PNG, WEBP).');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg('Ukuran file maksimal 2 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessToast(null);
    setIsSaving(true);

    setTimeout(async () => {
      const res = await updateUserProfile(currentUser.id, {
        name,
        email,
        phone,
        avatarUrl: avatarUrl || undefined,
        address,
        bio,
        storeName: currentUser.role === 'merchant' ? storeName : undefined,
        vehicleInfo: currentUser.role === 'driver' ? vehicleInfo : undefined,
      });

      setIsSaving(false);

      if (res.success && res.user) {
        setSuccessToast('Profil Anda berhasil diperbarui dan tersimpan.');
        onProfileUpdated(res.user);
        setTimeout(async () => {
          onClose();
        }, 800);
      } else {
        setErrorMsg(res.error || 'Gagal menyimpan pembaruan profil.');
      }
    }, 400);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div
        className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-900 max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-200 my-auto"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Top Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-100 bg-white">
          <div className="flex items-center gap-2.5">
            <img src="/images/zeta-logo.png" alt="ZETA" className="h-9 w-9 shrink-0 object-contain" />
            <div>
              <h3 className="font-extrabold text-base sm:text-lg text-slate-900">
                Pengaturan & Edit Profil
              </h3>
              <p className="text-xs text-slate-500">
                Kelola identitas, foto profil, dan alamat pengiriman Anda di ZETA
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            aria-label="Tutup formulir"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 bg-slate-50/70 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
              activeTab === 'profile'
                ? 'border-[var(--brand)] text-[var(--brand)] bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Data Diri & Foto Profil</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('address')}
            className={`py-3 px-4 text-xs font-bold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
              activeTab === 'address'
                ? 'border-[var(--brand)] text-[var(--brand)] bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <MapPin className="w-4 h-4" />
            <span>Alamat Pengiriman Utama</span>
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
              <Info className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successToast && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--brand)]" />
              <span>{successToast}</span>
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="space-y-6">
              {/* Avatar Selector Section */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80">
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-3">
                  Pilih Foto Profil / Avatar Anda
                </label>
                
                <div className="flex flex-col sm:flex-row items-center gap-5">
                  {/* Current Avatar Preview */}
                  <div className="relative group shrink-0">
                    <div className="w-20 h-20 rounded-full border-3 border-emerald-500 overflow-hidden shadow-md bg-emerald-600 flex items-center justify-center text-white text-2xl font-black">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        currentUser.avatarInitials
                      )}
                    </div>
                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setAvatarUrl('')}
                        className="absolute -top-1 -right-1 bg-rose-600 text-white rounded-full p-1 shadow-xs hover:bg-rose-700 text-xs"
                        title="Gunakan Inisial"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* Preset Avatar Grid */}
                  <div className="flex-1 w-full">
                    <span className="text-xs font-medium text-slate-500 mb-2 block">
                      Pilihan Avatar Cepat:
                    </span>
                    <div className="grid grid-cols-6 gap-2">
                      {PRESET_AVATARS.map((av) => (
                        <button
                          key={av.id}
                          type="button"
                          onClick={() => {
                            setAvatarUrl(av.url);
                            setErrorMsg(null);
                          }}
                          className={`relative rounded-full aspect-square overflow-hidden border-2 transition-all cursor-pointer ${
                            avatarUrl === av.url
                              ? 'border-[var(--brand)] ring-2 ring-emerald-200 scale-105'
                              : 'border-slate-200 hover:border-slate-400 opacity-80 hover:opacity-100'
                          }`}
                          title={av.name}
                        >
                          <img
                            src={av.url}
                            alt={av.name}
                            className="w-full h-full object-cover"
                          />
                          {avatarUrl === av.url && (
                            <div className="absolute inset-0 bg-emerald-600/30 flex items-center justify-center">
                              <Check className="w-3.5 h-3.5 text-white stroke-[3]" />
                            </div>
                          )}
                        </button>
                      ))}
                    </div>

                    {/* Custom URL or File Upload */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:border-[var(--brand)] rounded-lg text-xs font-semibold text-slate-700 hover:text-[var(--brand)] shadow-2xs transition-colors">
                        <Camera className="w-3.5 h-3.5 text-[var(--brand)]" />
                        <span>Unggah Foto dari Perangkat</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleFileUpload}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => {
                          const url = prompt('Masukkan tautan URL foto gambar Anda:');
                          if (url && url.trim()) {
                            setAvatarUrl(url.trim());
                          }
                        }}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-lg transition-colors cursor-pointer"
                      >
                        Gunakan Link URL
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Name, Email, Phone Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Lengkap <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nama lengkap Anda"
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:border-[var(--brand)] focus:ring-2 focus:ring-emerald-100 transition-all font-medium text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nomor Handphone / WhatsApp <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0812-xxxx-xxxx"
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:border-[var(--brand)] focus:ring-2 focus:ring-emerald-100 transition-all font-medium text-slate-900"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Alamat Email Akun <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@email.com"
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:border-[var(--brand)] focus:ring-2 focus:ring-emerald-100 transition-all font-medium text-slate-900"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Bio / Status Singkat
                  </label>
                  <textarea
                    rows={2}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Pecinta kuliner lokal dan penggemar diskon ZETA"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:border-[var(--brand)] focus:ring-2 focus:ring-emerald-100 transition-all font-medium text-slate-900"
                  />
                </div>

                {/* Role Specific Fields */}
                {currentUser.role === 'merchant' && (
                  <div className="sm:col-span-2 p-3 bg-amber-50 rounded-xl border border-amber-200">
                    <label className="block text-xs font-bold text-amber-900 mb-1 flex items-center gap-1.5">
                      <Store className="w-4 h-4 text-amber-700" />
                      <span>Nama Toko atau Restoran Mitra ZETA</span>
                    </label>
                    <input
                      type="text"
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      placeholder="Nama gerai / resto"
                      className="w-full px-3 py-2 text-xs border border-amber-300 rounded-xl bg-white font-medium text-slate-900"
                    />
                  </div>
                )}

                {currentUser.role === 'driver' && (
                  <div className="sm:col-span-2 p-3 bg-[var(--brand-soft)] rounded-xl border border-[var(--line-strong)]">
                    <label className="block text-xs font-bold text-[var(--brand)] mb-1 flex items-center gap-1.5">
                      <Bike className="w-4 h-4 text-[var(--brand)]" />
                      <span>Informasi Kendaraan & Plat Nomor</span>
                    </label>
                    <input
                      type="text"
                      value={vehicleInfo}
                      onChange={(e) => setVehicleInfo(e.target.value)}
                      placeholder="Honda Vario 160 (B 1234 ZTA)"
                      className="w-full px-3 py-2 text-xs border border-[var(--brand)] rounded-xl bg-white font-medium text-slate-900"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'address' && (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-200/80 flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[var(--brand)] shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700">
                  <div className="font-bold text-slate-900">Alamat Pengiriman Utama</div>
                  <div>
                    Alamat ini digunakan otomatis untuk perhitungan tarif ongkir marketplace, pengantaran makanan ZetaFood, dan penjemputan ZetaRide.
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Detail Alamat Lengkap & Patokan
                </label>
                <textarea
                  rows={4}
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Nama jalan, nomor rumah, RT/RW, kelurahan, kecamatan, kota, kode pos, dan patokan (misal: samping minimarket)"
                  className="w-full px-3 py-2.5 text-xs border border-slate-300 rounded-xl focus:outline-hidden focus:border-[var(--brand)] focus:ring-2 focus:ring-emerald-100 transition-all font-medium text-slate-900 leading-relaxed"
                />
              </div>

              {/* Address Quick Presets */}
              <div>
                <span className="text-xs font-semibold text-slate-500 mb-2 block">
                  Pilih Wilayah Cepat Jakarta & Sekitarnya:
                </span>
                <div className="flex flex-wrap gap-2">
                  {[
                    'Jakarta Selatan (Kemang / Senopati)',
                    'Jakarta Pusat (Menteng / Thamrin)',
                    'Jakarta Barat (Tanjung Duren)',
                    'Jakarta Timur (Rawamangun)',
                    'Jakarta Utara (Kelapa Gading)',
                    'Tangerang Selatan (BSD City)',
                  ].map((loc, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setAddress(`Jl. Utama No. ${i + 15}, Kawasan ${loc}`);
                      }}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-emerald-50 hover:text-[var(--brand)] text-slate-700 text-xs rounded-lg transition-colors cursor-pointer"
                    >
                      {loc}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Account Summary & Membership Badge */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--brand)]" />
              <span className="text-slate-600">Status Keanggotaan:</span>
              <span className="font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 shadow-2xs">
                {currentUser.membershipTier}
              </span>
            </div>
            <div className="text-slate-500 text-xs">
              Terdaftar sejak: <strong className="text-slate-700">{currentUser.createdAt}</strong>
            </div>
          </div>

          {/* Modal Actions Footer */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Batal
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Simpan Perubahan Profil</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
