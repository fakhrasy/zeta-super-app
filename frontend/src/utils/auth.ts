import {serverState,authAction} from './server';
import { UserProfile, UserRole, MenuItem, MarketProduct, DriverPartner } from "../types";

export interface StoredUserAccount {
  storeId?: string;
  storeType?: "food" | "retail";
  id: string;
  name: string;
  email: string;
  phone: string;
  // K1: akun demo TIDAK membawa kata sandi di bundle browser. Masuk cepat
  // memakai endpoint demo-switch server (Zeta::switchDemo), bukan login
  // dengan kredensial yang tertanam di frontend.
  password?: string;
  role: UserRole;
  avatarInitials: string;
  avatarUrl?: string;
  address?: string;
  bio?: string;
  membershipTier: string;
  zetaPayBalance: number;
  zetaPoints: number;
  isVerified: boolean;
  storeName?: string;
  vehicleInfo?: string;
  createdAt: string;
}

export interface RegisterFormData {
  name: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  role: UserRole;
  storeName?: string;
  vehicleInfo?: string;
  agreeTerms: boolean;
}

export const INITIAL_DEMO_ACCOUNTS: StoredUserAccount[] = [
  {
    id: "user-buyer-1",
    name: "Fakhri Rasyid",
    email: "fakhrirasyid@gmail.com",
    phone: "0812-4411-9022",
    role: "buyer",
    avatarInitials: "FR",
    membershipTier: "Member Platinum",
    zetaPayBalance: 350000,
    zetaPoints: 4250,
    isVerified: true,
    createdAt: "Januari 2026",
  },
  {
    id: "user-merchant-1",
    storeId: "resto-1",
    storeType: "food",
    name: "Chef Budi Santoso",
    email: "resto.budizeta@gmail.com",
    phone: "0813-8822-1100",
    role: "merchant",
    avatarInitials: "BS",
    membershipTier: "Mitra Penjual Resmi",
    zetaPayBalance: 1850000,
    zetaPoints: 8900,
    isVerified: true,
    storeName: "Dapur Zeta Spesial",
    createdAt: "Februari 2026",
  },
  {
    id: "user-driver-1",
    name: "Rahmat Hidayat",
    email: "rahmat.driver@gmail.com",
    phone: "0821-5544-3321",
    role: "driver",
    avatarInitials: "RH",
    membershipTier: "Mitra Pengemudi Star",
    zetaPayBalance: 420000,
    zetaPoints: 2150,
    isVerified: true,
    vehicleInfo: "Honda Vario 160 (B 4821 TZA)",
    createdAt: "Maret 2026",
  },
  {
    id: "user-admin-1",
    name: "Super Admin ZETA",
    email: "admin.pusat@zeta.id",
    phone: "0811-0099-8877",
    role: "admin",
    avatarInitials: "ZA",
    membershipTier: "Super Administrator",
    zetaPayBalance: 9500000,
    zetaPoints: 99999,
    isVerified: true,
    createdAt: "Desember 2025",
  },
];

const STORAGE_USERS_KEY = "zeta_registered_accounts_v1";
const STORAGE_SESSION_KEY = "zeta_active_session_v1";

export function getInitials(name: string): string {
  if (!name || !name.trim()) return "Z";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].substring(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function validateEmail(email: string): boolean {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email.trim());
}

export function validatePhone(phone: string): boolean {
  const cleaned = phone.replace(/[^0-9]/g, "");
  return cleaned.length >= 9 && cleaned.length <= 15;
}

export function validateRegistration(data: RegisterFormData): {
  isValid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  if (!data.name || data.name.trim().length < 3) {
    errors.name = "Nama lengkap minimal 3 karakter.";
  }

  if (!data.email || !validateEmail(data.email)) {
    errors.email = "Format email tidak valid.";
  }

  if (!data.phone || !validatePhone(data.phone)) {
    errors.phone = "Nomor ponsel minimal 9 digit angka.";
  }

  if (!data.password || data.password.length < 8) {
    errors.password = "Kata sandi minimal 8 karakter.";
  }

  if (data.password !== data.confirmPassword) {
    errors.confirmPassword = "Konfirmasi kata sandi tidak cocok.";
  }

  if (!data.agreeTerms) {
    errors.agreeTerms = "Anda harus menyetujui Ketentuan Layanan ZETA.";
  }

  if (
    data.role === "merchant" &&
    (!data.storeName || data.storeName.trim().length < 3)
  ) {
    errors.storeName =
      "Nama restoran atau toko wajib diisi (minimal 3 karakter).";
  }

  if (
    data.role === "driver" &&
    (!data.vehicleInfo || data.vehicleInfo.trim().length < 3)
  ) {
    errors.vehicleInfo =
      "Tipe dan plat kendaraan wajib diisi.";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function getStoredAccounts():StoredUserAccount[]{return serverState().accounts;}
export function saveStoredAccounts(_accounts:StoredUserAccount[]):void { /* Seeding dan perubahan akun hanya melalui server. */ }
export function toUserProfile(account: StoredUserAccount): UserProfile {
  return {
    id: account.id,
    storeId: account.storeId,
    storeType: account.storeType,
    name: account.name,
    email: account.email,
    phone: account.phone,
    role: account.role,
    avatarInitials: account.avatarInitials || getInitials(account.name),
    avatarUrl: account.avatarUrl,
    address: account.address,
    bio: account.bio,
    membershipTier: account.membershipTier,
    zetaPayBalance: account.zetaPayBalance,
    zetaPoints: account.zetaPoints,
    isVerified: account.isVerified,
    storeName: account.storeName,
    vehicleInfo: account.vehicleInfo,
    createdAt: account.createdAt,
  };
}


// Akun toko dijamin ada dari server; parameter katalog hanya penanda kompatibilitas.
export function ensureStoreAccounts(
  food: MenuItem[],
  products: MarketProduct[],
  drivers: DriverPartner[] = [],
) {
  return getStoredAccounts().map(toUserProfile);
}

// v2.6.20: URL dashboard per peran setelah login berhasil. Buyer (dan
// peran lain) tidak punya dashboard -> null = tetap di halaman home.
// Merchant dibedakan dari storeType: 'retail' -> /dashboard/toko,
// 'food' (juga default bila storeType kosong, sesuai ZetaStore) ->
// /dashboard/toko-makanan. Hanya dipakai pada aksi login (handleLoginSuccess
// di App.tsx); TIDAK ada redirect paksa saat halaman dimuat atau saat sesi
// dipulihkan dari bootstrap.
export function dashboardUrlForUser(user: UserProfile): string | null {
  if (user.role === 'admin') return '/dashboard/admin';
  if (user.role === 'driver') return '/dashboard/driver';
  if (user.role === 'merchant') return user.storeType === 'retail' ? '/dashboard/toko' : '/dashboard/toko-makanan';
  return null;
}

export function getActiveSession():UserProfile|null{return serverState().user;}
export async function saveActiveSession(user:UserProfile|null){if(!user)return authAction('logout');if(serverState().user?.id!==user.id){if(serverState().demo!==true)return {success:false,error:'Ganti akun hanya tersedia saat mode demo aktif.'};return authAction('demo-switch',{id:user.id});}return {success:true,user};}
export async function registerAccount(data:RegisterFormData){return authAction('register',data);}
export async function loginWithCredentials(identifier:string,password:string){return authAction('login',{identifier,password});}
export async function topUpBalance(id:string,amount:number):Promise<{success:boolean;user?:UserProfile|null;error?:string}>{const r=await authAction('topup',{id,amount});return r.success?{success:true,user:r.user}:{success:false,error:r.error||'Top-up gagal. Coba lagi.'};}
export async function updateUserProfile(id:string,updates:Partial<UserProfile>){return authAction('account',{id,updates});}
export async function editAccount(_actor:UserProfile,id:string,updates:any){return authAction('account',{id,updates});}
