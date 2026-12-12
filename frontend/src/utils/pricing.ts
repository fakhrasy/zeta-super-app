/**
 * Pure calculation logic for ZETA services
 * Decoupled from React UI for deterministic unit testing.
 */

export interface LocationPoint {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export type ServiceType = 'ride' | 'car' | 'food' | 'send';

export const JAKARTA_LOCATIONS: LocationPoint[] = [
  { id: 'sudirman', name: 'Stasiun Sudirman', address: 'Jl. Kendal No. 1, Menteng', lat: -6.2018, lng: 106.8236 },
  { id: 'monas', name: 'Monumen Nasional (Monas)', address: 'Gambir, Jakarta Pusat', lat: -6.1754, lng: 106.8272 },
  { id: 'gi', name: 'Grand Indonesia Mall', address: 'Jl. M.H. Thamrin No. 1', lat: -6.1953, lng: 106.8208 },
  { id: 'blokm', name: 'Blok M Hub', address: 'Jl. Melawai Raya, Kebayoran Baru', lat: -6.2443, lng: 106.7979 },
  { id: 'kuningan', name: 'Kuningan City', address: 'Jl. Prof. Dr. Satrio Kav. 18', lat: -6.2241, lng: 106.8296 },
  { id: 'tebet', name: 'Tebet Eco Park', address: 'Jl. Tebet Barat Raya, Jakarta Selatan', lat: -6.2372, lng: 106.8524 },
];

/** Kota katalog untuk satu lokasi layanan header: tiap titik Jakarta
 * dipetakan ke kota produknya (mis. Stasiun Sudirman -> Jakarta Pusat),
 * supaya pilihan lokasi di header benar-benar memfilter katalog.
 * Label lama ("Menteng, Jakarta Pusat") dikenali lewat substring kota. */
const LOCATION_CATALOG_CITY: Record<string, string> = {
  sudirman: "Jakarta Pusat",
  monas: "Jakarta Pusat",
  gi: "Jakarta Pusat",
  blokm: "Jakarta Selatan",
  kuningan: "Jakarta Selatan",
  tebet: "Jakarta Selatan",
};

/** Kota-kota yang memang ada di katalog (lihat catalogCities) — untuk
 * pengenalan label lokasi yang bukan nama titik JAKARTA_LOCATIONS. */
const KNOWN_CATALOG_CITIES = [
  "Jakarta Pusat",
  "Jakarta Barat",
  "Jakarta Selatan",
  "Jakarta Utara",
  "Jakarta Timur",
  "Bandung",
  "Surabaya",
  "Tangerang",
  "Kota Malang",
  "Kota Mataram",
  "Kota Surakarta",
];

export function locationToCatalogCity(selectedCity: string): string {
  const loc = JAKARTA_LOCATIONS.find((l) => l.name === selectedCity);
  if (loc) return LOCATION_CATALOG_CITY[loc.id] ?? "Semua";
  return KNOWN_CATALOG_CITIES.find((c) => selectedCity.includes(c)) ?? "Semua";
}

/**
 * Calculates straight line distance (Haversine formula) multiplied by 1.3 road winding factor,
 * matching ZETA Super-App specification.
 */
export function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  if (lat1 === lat2 && lon1 === lon2) return 0.5; // minimum base distance
  
  const R = 6371; // Earth radius in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const rawDistance = R * c;
  
  // Multiply by 1.3 factor according to urban routing guidelines
  const roadFactorDistance = rawDistance * 1.3;
  return Math.max(1.0, Math.round(roadFactorDistance * 10) / 10);
}

/**
 * Calculates fare according to service type and distance.
 */
export function calculateFare(serviceType: ServiceType, distanceKm: number, weightKg: number = 1, carClass: 'standard' | 'xl' = 'standard'): number {
  switch (serviceType) {
    case 'ride': {
      // ZetaRide: Base Rp 9.000 (first 2 km), then Rp 2.500/km
      const baseFare = 9000;
      if (distanceKm <= 2) return baseFare;
      const extraKm = distanceKm - 2;
      return baseFare + Math.round(extraKm * 2500);
    }
    case 'car': {
      // ZetaCar Standard: Base Rp 18.000 (first 2 km), then Rp 5.000/km.
      // ZetaCar XL (MPV, 6 penumpang): Base Rp 27.000, then Rp 7.500/km.
      const baseFare = carClass === 'xl' ? 27000 : 18000;
      const perKm = carClass === 'xl' ? 7500 : 5000;
      if (distanceKm <= 2) return baseFare;
      const extraKm = distanceKm - 2;
      return baseFare + Math.round(extraKm * perKm);
    }
    case 'food': {
      // ZetaFood Delivery: Flat Rp 8.000 up to 3 km, then Rp 2.000/km
      const baseFare = 8000;
      if (distanceKm <= 3) return baseFare;
      const extraKm = distanceKm - 3;
      return baseFare + Math.round(extraKm * 2000);
    }
    case 'send': {
      // ZetaSend: Base Rp 10.000 up to 3 km + Rp 2.500/km + Rp 2.000/kg over 1kg
      const baseFare = 10000;
      const distCost = distanceKm <= 3 ? 0 : Math.round((distanceKm - 3) * 2500);
      const weightCost = weightKg > 1 ? Math.round((weightKg - 1) * 2000) : 0;
      return baseFare + distCost + weightCost;
    }
  }
}

/**
 * Formats a number to Indonesian Rupiah standard format (e.g. Rp 24.500)
 */
export function formatRupiah(amount: number): string {
  const parts = Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `Rp ${parts}`;
}

/**
 * Validates booking parameters.
 */
export function validateBooking(pickupId: string, dropoffId: string): { valid: boolean; error?: string } {
  if (!pickupId) return { valid: false, error: 'Silakan pilih lokasi jemput' };
  if (!dropoffId) return { valid: false, error: 'Silakan pilih lokasi tujuan' };
  if (pickupId === dropoffId) return { valid: false, error: 'Lokasi jemput dan tujuan tidak boleh sama' };
  return { valid: true };
}

/**
 * Generates an official booking reference code
 */
export function generateBookingCode(prefix: string): string {
  const dateStr = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${dateStr}-${randomSuffix}`;
}

/**
 * Resolves location name to LocationPoint with latitude and longitude coordinates
 */
export function resolveLocationPoint(nameOrAddress: string, fallbackIndex = 0): LocationPoint {
  if (!nameOrAddress) return JAKARTA_LOCATIONS[fallbackIndex % JAKARTA_LOCATIONS.length];
  const query = nameOrAddress.toLowerCase();
  const matched = JAKARTA_LOCATIONS.find(
    (loc) => loc.name.toLowerCase().includes(query) || query.includes(loc.name.toLowerCase())
  );
  if (matched) return matched;
  const fallback = JAKARTA_LOCATIONS[fallbackIndex % JAKARTA_LOCATIONS.length];
  return {
    id: `custom-${fallbackIndex}`,
    name: nameOrAddress,
    address: nameOrAddress,
    lat: fallback.lat,
    lng: fallback.lng,
  };
}

export interface PromoResult {
  valid: boolean;
  discountAmount: number;
  message?: string;
}

export function applyPromoCode(code: string, fare: number): PromoResult {
  const normalized = code.trim().toUpperCase();
  if (normalized === 'ZETAPROMO') {
    return {
      valid: true,
      discountAmount: Math.min(10000, fare),
      message: 'Voucher hemat ZETAPROMO berhasil digunakan (Diskon Rp 10.000)',
    };
  }
  if (normalized === 'DISKON50') {
    return {
      valid: true,
      discountAmount: Math.round(fare * 0.5),
      message: 'Voucher DISKON50 berhasil digunakan (Diskon 50%)',
    };
  }
  return {
    valid: false,
    discountAmount: 0,
    message: 'Kode promo tidak ditemukan atau sudah tidak berlaku',
  };
}

/**
 * Satu pesanan = SATU diskon (voucher toko bisa diketik / dipilih, 19 Nov
 * 2026). Slot diskon checkout hanya memegang satu pilihan: kode platform
 * (ZETAPROMO / DISKON50 / GRATISONGKIR) ATAU voucher toko — tidak pernah
 * keduanya. Pilihan terakhir yang menang; pilihan sebelumnya dilepas, dan
 * pilihan yang sama dua kali tidak menggandakan apa pun (idempotent).
 * Dipakai CartDrawer untuk menjaga appliedVoucher dan savedVoucherId
 * saling lepas; server (ZetaStore::payOrder) mengunci aturan yang sama.
 */
export interface DiscountSlot {
  platformCode: string | null;
  storeVoucherId: string | null;
}

export const EMPTY_DISCOUNT_SLOT: DiscountSlot = {
  platformCode: null,
  storeVoucherId: null,
};

/** Voucher toko dipakai (diketik kodenya / dipilih dari daftar): kode
 *  platform yang sedang terpasang dilepas. Voucher yang sama dua kali
 *  menghasilkan slot yang sama — diskon tetap sekali. */
export function slotAfterStoreVoucher(
  current: DiscountSlot,
  voucherId: string,
): DiscountSlot {
  if (current.storeVoucherId === voucherId && current.platformCode === null)
    return current;
  return { platformCode: null, storeVoucherId: voucherId };
}

/** Kode platform dipakai: voucher toko yang sedang terpilih dilepas. */
export function slotAfterPlatformCode(
  current: DiscountSlot,
  code: string,
): DiscountSlot {
  if (current.platformCode === code && current.storeVoucherId === null)
    return current;
  return { platformCode: code, storeVoucherId: null };
}
