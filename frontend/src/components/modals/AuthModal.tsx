import { useDialogFocus } from '../../utils/useDialogFocus';
import React, { useState, useEffect } from 'react';
import {
  X,
  Mail,
  Lock,
  Phone,
  User,
  Eye,
  EyeOff,
  Store,
  Bike,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { UserRole, UserProfile } from '../../types';
import { authAction, serverState } from '../../utils/server';
import {
  registerAccount,
  loginWithCredentials,
  saveActiveSession,
  toUserProfile,
  RegisterFormData,
  INITIAL_DEMO_ACCOUNTS,
} from '../../utils/auth';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'login' | 'register';
  onLoginSuccess: (user: UserProfile) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'login',
  onLoginSuccess,
}) => {
  useDialogFocus(isOpen, onClose, 'AuthModal Zeta');
  const [activeTab, setActiveTab] = useState<'login' | 'register'>(initialTab);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotInput, setForgotInput] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState(false);

  // MASUK CEPAT hanya tampil saat mode demo aktif (flag `demo` dari bootstrap server).
  const [demoEnabled, setDemoEnabled] = useState(() => serverState().demo === true);
  useEffect(() => {
    const syncDemo = () => setDemoEnabled(serverState().demo === true);
    window.addEventListener('zeta-server-data', syncDemo);
    return () => window.removeEventListener('zeta-server-data', syncDemo);
  }, []);

  // Login form state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);

  // Register form state
  const [registerData, setRegisterData] = useState<RegisterFormData>({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    role: 'buyer',
    storeName: '',
    vehicleInfo: '',
    agreeTerms: true,
  });

  useEffect(() => {
    setActiveTab(initialTab);
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowForgotPassword(false);
    setForgotSuccess(false);
  }, [initialTab, isOpen]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoading(true);

    setTimeout(async () => {
      const res = await loginWithCredentials(loginIdentifier, loginPassword);
      setIsLoading(false);
      if (res.success && res.user) {
        setSuccessMsg(`Selamat datang kembali, ${res.user.name}!`);
        setTimeout(async () => {
          onLoginSuccess(res.user!);
          onClose();
        }, 600);
      } else {
        setErrorMsg(res.error || 'Gagal masuk. Periksa kembali email dan kata sandi Anda.');
      }
    }, 400);
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoading(true);

    setTimeout(async () => {
      const res = await registerAccount(registerData);
      setIsLoading(false);
      if (res.success && res.user) {
        setSuccessMsg(`Akun berhasil dibuat! Bonus saldo ZetaPay Rp 100.000 telah ditambahkan.`);
        setTimeout(async () => {
          onLoginSuccess(res.user!);
          onClose();
        }, 900);
      } else {
        setErrorMsg(res.error || 'Pendaftaran gagal. Mohon periksa kembali isian formulir.');
      }
    }, 500);
  };

  // K1: Masuk cepat TIDAK memakai kata sandi dari bundle browser dan TIDAK
  // memanggil login(). Sesi diganti server lewat demo-switch, yang hanya
  // lolos bila Zeta::demo() benar (zeta.demo + loopback + non-production).
  // Bila mode demo mati, blok ini tidak dirender dan pemanggilan ini gagal
  // dengan pesan server — tidak ada jalan pintas ke akun admin.
  const handleSelectDemoAccount = async (acc: (typeof INITIAL_DEMO_ACCOUNTS)[0]) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsLoading(true);
    const res = await saveActiveSession(toUserProfile(acc));
    setIsLoading(false);
    if (res?.success && res.user) {
      onLoginSuccess(res.user);
      onClose();
    } else {
      setErrorMsg(res?.error || 'Masuk cepat tidak tersedia.');
    }
  };

  // Lupa password: reset kata sandi dinonaktifkan di salinan publik.
  // Reset yang aman memerlukan verifikasi kepemilikan email (token
  // sekali pakai), jadi endpoint-nya mengembalikan pesan tidak tersedia.
  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotInput || !forgotInput.trim()) {
      setErrorMsg('Masukkan email atau no. handphone Anda.');
      return;
    }
    setErrorMsg(null);
    setIsLoading(true);
    setTimeout(async () => {
      const res = await authAction('reset-password', { identifier: forgotInput.trim() });
      setIsLoading(false);
      if (res.success) {
        setForgotSuccess(true);
      } else {
        setErrorMsg(res.error || 'Reset kata sandi gagal. Coba lagi.');
      }
    }, 500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-900 max-h-[90vh] flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            {/* Lockup wordmark v2.6.4: [logo Z] + "eta" hijau tebal = "Zeta" */}
            <span className="z-wordmark z-wordmark--sm">
              <img src="/images/zeta-logo.png" alt="Zeta" className="zeta-brand-logo" /><span className="zeta-brand-name" aria-hidden="true">eta</span>
            </span>
            <div>
              <p className="text-xs text-slate-500 font-medium">
                Satu akun untuk semua layanan Zeta
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-11 h-11 shrink-0 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
            aria-label="Tutup modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher: Masuk vs Buat Akun Baru */}
        <div className="grid grid-cols-2 p-1.5 m-4 mb-2 bg-slate-100 rounded-xl text-xs font-bold border border-slate-200">
          <button
            type="button"
            onClick={() => {
              setActiveTab('login');
              setShowForgotPassword(false);
              setErrorMsg(null);
            }}
            className={`min-h-11 py-3 rounded-lg transition-all cursor-pointer ${
              activeTab === 'login' && !showForgotPassword
                ? 'bg-[var(--surface)] text-[var(--brand)] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Masuk ke Akun
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('register');
              setShowForgotPassword(false);
              setErrorMsg(null);
            }}
            className={`min-h-11 py-3 rounded-lg transition-all cursor-pointer ${
              activeTab === 'register' && !showForgotPassword
                ? 'bg-[var(--surface)] text-[var(--brand)] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daftar Akun Baru
          </button>
        </div>

        {/* Scrollable Form Body */}
        <div className="flex-1 overflow-y-auto px-6 py-3 space-y-4">
          {/* Notification Banners */}
          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* FORGOT PASSWORD SUB-VIEW */}
          {showForgotPassword ? (
            <div className="space-y-4 py-2">
              <div className="text-left">
                <h3 className="font-bold text-slate-800 text-sm">Pemulihan Kata Sandi Akun</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Reset kata sandi tidak tersedia di salinan publik. Verifikasi email diperlukan untuk reset yang aman.
                </p>
              </div>

              {forgotSuccess ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-3">
                  <div className="flex items-center gap-2 text-emerald-700 font-bold text-xs">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Reset Kata Sandi</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Reset kata sandi tidak tersedia di salinan publik.
                  </p>
                  <p className="text-xs text-slate-500">
                    Akun: <span className="font-semibold text-slate-800">{forgotInput}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgotPassword(false);
                      setForgotSuccess(false);
                    }}
                    className="w-full min-h-11 py-3 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--on-brand)] rounded-xl text-xs font-bold transition-colors"
                  >
                    Kembali ke Halaman Masuk
                  </button>
                </div>
              ) : (
                <form onSubmit={handleForgotSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Email atau No. Handphone
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                      <input
                        type="text"
                        value={forgotInput}
                        onChange={(e) => setForgotInput(e.target.value)}
                        placeholder="fakhrirasyid@gmail.com"
                        className="w-full pl-9 pr-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[var(--brand)] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowForgotPassword(false)}
                      className="flex-1 min-h-11 py-3 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="flex-1 min-h-11 py-3 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--on-brand)] rounded-xl text-xs font-bold transition-colors disabled:opacity-60"
                    >
                      {isLoading ? 'Mereset kata sandi...' : 'Reset kata sandi'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : activeTab === 'login' ? (
            /* TAB: LOGIN */
            <form onSubmit={handleLoginSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Email atau Nomor Handphone
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <input
                    type="text"
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    placeholder="fakhrirasyid@gmail.com atau 0812..."
                    required
                    className="w-full pl-9 pr-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[var(--brand)] focus:outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    Kata Sandi
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowForgotPassword(true)}
                    className="min-h-11 px-2 -my-2 inline-flex items-center text-xs text-[var(--brand)] hover:underline font-semibold"
                  >
                    Lupa Kata Sandi?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Masukkan kata sandi akun"
                    required
                    className="w-full pl-9 pr-12 py-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[var(--brand)] focus:outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-600 pt-0.5">
                <label className="flex min-h-11 items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded text-[var(--brand)] focus:ring-[var(--brand)] border-slate-300"
                  />
                  <span>Ingat sesi masuk ini</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-11 py-3.5 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--on-brand)] rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isLoading ? (
                  <span>Memverifikasi akun...</span>
                ) : (
                  <>
                    <span>Masuk ke Akun ZETA</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {/* Quick 1-Click Demo Accounts Selector — hanya saat mode demo aktif */}
              {demoEnabled && (
              <div className="pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Masuk Cepat
                  </span>
                  <span className="text-xs text-[var(--brand)] font-semibold bg-[var(--brand-soft)] px-2 py-0.5 rounded-md">
                    1 Klik Masuk
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-left">
                  {INITIAL_DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => handleSelectDemoAccount(acc)}
                      className="p-2 border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 rounded-xl transition-all flex items-start gap-2 text-left group"
                    >
                      <div className="w-6 h-6 rounded-md bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        {acc.avatarInitials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-800 truncate group-hover:text-blue-700">
                          {acc.name}
                        </div>
                        <div className="text-xs text-slate-500 capitalize">
                          {acc.role === 'buyer'
                            ? 'Pembeli'
                            : acc.role === 'merchant'
                            ? 'Penjual Resto'
                            : acc.role === 'driver'
                            ? 'Mitra Driver'
                            : 'Super Admin'}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
              )}
            </form>
          ) : (
            /* TAB: REGISTER (BUAT AKUN SENDIRI) */
            <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
              {/* Role Selection */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Pilih Peran Akun yang Dibuat
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setRegisterData({ ...registerData, role: 'buyer' })}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      registerData.role === 'buyer'
                        ? 'border-blue-600 bg-blue-50/60 ring-1 ring-blue-600'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <User className={`w-4 h-4 mb-1 ${registerData.role === 'buyer' ? 'text-blue-600' : 'text-slate-500'}`} />
                    <div className="font-bold text-xs text-slate-900">Pembeli</div>
                    <div className="text-xs text-slate-500 leading-tight">Belanja & pesan</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRegisterData({ ...registerData, role: 'merchant' })}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      registerData.role === 'merchant'
                        ? 'border-blue-600 bg-blue-50/60 ring-1 ring-blue-600'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <Store className={`w-4 h-4 mb-1 ${registerData.role === 'merchant' ? 'text-blue-600' : 'text-slate-500'}`} />
                    <div className="font-bold text-xs text-slate-900">Penjual Resto</div>
                    <div className="text-xs text-slate-500 leading-tight">Buka toko Dapur</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRegisterData({ ...registerData, role: 'driver' })}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      registerData.role === 'driver'
                        ? 'border-blue-600 bg-blue-50/60 ring-1 ring-blue-600'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <Bike className={`w-4 h-4 mb-1 ${registerData.role === 'driver' ? 'text-blue-600' : 'text-slate-500'}`} />
                    <div className="font-bold text-xs text-slate-900">Mitra Driver</div>
                    <div className="text-xs text-slate-500 leading-tight">Motor & mobil</div>
                  </button>
                </div>
              </div>

              {/* Full Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Lengkap
                </label>
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <input
                    type="text"
                    value={registerData.name}
                    onChange={(e) => setRegisterData({ ...registerData, name: e.target.value })}
                    placeholder="Fakhri Rasyid"
                    required
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[var(--brand)] focus:outline-none"
                  />
                </div>
              </div>

              {/* Email & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Alamat Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                    <input
                      type="email"
                      value={registerData.email}
                      onChange={(e) => setRegisterData({ ...registerData, email: e.target.value })}
                      placeholder="nama@domain.com"
                      required
                      className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[var(--brand)] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    No. Handphone / WA
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                    <input
                      type="tel"
                      value={registerData.phone}
                      onChange={(e) => setRegisterData({ ...registerData, phone: e.target.value })}
                      placeholder="0812-xxxx-xxxx"
                      required
                      className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[var(--brand)] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Role specific fields */}
              {registerData.role === 'merchant' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Toko atau Restoran
                  </label>
                  <div className="relative">
                    <Store className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                    <input
                      type="text"
                      value={registerData.storeName || ''}
                      onChange={(e) => setRegisterData({ ...registerData, storeName: e.target.value })}
                      placeholder="Dapur Rasa Nusantara"
                      required
                      className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[var(--brand)] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {registerData.role === 'driver' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tipe & Plat Nomor Kendaraan
                  </label>
                  <div className="relative">
                    <Bike className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                    <input
                      type="text"
                      value={registerData.vehicleInfo || ''}
                      onChange={(e) => setRegisterData({ ...registerData, vehicleInfo: e.target.value })}
                      placeholder="Honda Beat Street (B 5421 ZTX)"
                      required
                      className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[var(--brand)] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Passwords */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={registerData.password}
                      onChange={(e) => setRegisterData({ ...registerData, password: e.target.value })}
                      placeholder="Min. 8 karakter"
                      required
                      className="w-full pl-9 pr-12 py-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[var(--brand)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-slate-400 hover:text-slate-600"
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Konfirmasi Sandi
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={registerData.confirmPassword}
                      onChange={(e) => setRegisterData({ ...registerData, confirmPassword: e.target.value })}
                      placeholder="Ulangi sandi"
                      required
                      className="w-full pl-9 pr-12 py-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-[var(--brand)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-slate-400 hover:text-slate-600"
                      aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi sandi' : 'Tampilkan konfirmasi sandi'}
                      tabIndex={-1}
                    >
                      {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Bonus Notification */}
              <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 flex items-center gap-2 text-xs text-blue-900">
                <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
                <span>
                  Bonus registrasi: Saldo <span className="font-bold">ZetaPay Rp 100.000</span> langsung aktif setelah pendaftaran!
                </span>
              </div>

              {/* Terms Checkbox */}
              <div>
                <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={registerData.agreeTerms}
                    onChange={(e) => setRegisterData({ ...registerData, agreeTerms: e.target.checked })}
                    className="w-4 h-4 mt-0.5 rounded text-[var(--brand)] focus:ring-[var(--brand)] border-slate-300"
                  />
                  <span>
                    Saya menyetujui <span className="text-blue-600 font-semibold underline">Syarat & Ketentuan Layanan ZETA.</span>
                  </span>
                </label>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-11 py-3.5 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-[var(--on-brand)] rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isLoading ? (
                  <span>Mendaftarkan akun Anda...</span>
                ) : (
                  <>
                    <span>Daftar Akun ZETA Sekarang</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        {/* Modal Footer: Trust badge */}
        <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 text-xs text-slate-500 flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Masuk atau daftar untuk mulai belanja</span>
          </span>
        </div>
      </div>
    </div>
  );
};
