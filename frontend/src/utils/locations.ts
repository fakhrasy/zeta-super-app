export interface RidePoint {
  lat: number;
  lng: number;
  name?: string;
  address?: string;
}
export function rideDistance(a: RidePoint, b: RidePoint) {
  const r = Math.PI / 180;
  const dlat = (b.lat - a.lat) * r,
    dlng = (b.lng - a.lng) * r;
  const h =
    Math.sin(dlat / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dlng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, h))) * 1.3;
}
export function validateRide(a: RidePoint, b: RidePoint, ready = true) {
  if (!ready)
    return "Pilih hasil pencarian untuk kedua lokasi terlebih dahulu.";
  if (![a.lat, a.lng, b.lat, b.lng].every(Number.isFinite))
    return "Koordinat lokasi tidak valid.";
  const distance = rideDistance(a, b);
  if (distance < 0.05) return "Titik penjemputan dan tujuan harus berbeda.";
  if (distance > 30)
    return `Jarak perjalanan ${distance.toFixed(1)} km melebihi batas maksimal 30 km. Pilih tujuan yang lebih dekat.`;
  return "";
}
export function photonPoints(data: any): RidePoint[] {
  return (data?.features || [])
    .filter(
      (f: any) =>
        String(f.properties?.countrycode).toUpperCase() === "ID" &&
        f.geometry?.type === "Point" &&
        f.geometry.coordinates.every(Number.isFinite),
    )
    .map((f: any) => ({
      lat: f.geometry.coordinates[1],
      lng: f.geometry.coordinates[0],
      name: f.properties.name || f.properties.street || f.properties.city,
      address: [
        f.properties.street,
        f.properties.housenumber,
        f.properties.district,
        f.properties.city,
        f.properties.state,
        f.properties.country,
      ]
        .filter(Boolean)
        .join(", "),
    }));
}

export function isWithinLocalLimit(distanceKm: number) {
  return Number.isFinite(distanceKm) && distanceKm > 0 && distanceKm <= 30;
}

// ---------------------------------------------------------------------------
// Fallback lokal: tempat-tempat Jakarta yang sudah dikenal aplikasi.
// 6 pertama dari JAKARTA_LOCATIONS (utils/pricing.ts); sisanya koordinatnya
// diverifikasi lewat Photon/OSM pada 2026-11-08. Dipakai supaya pencarian
// tidak pernah mati: hasil lokal tampil instan walau Photon sedang tidak
// terjangkau, dan pencarian online dipakai untuk tempat di luar daftar ini.
// ---------------------------------------------------------------------------
export const LOCAL_PLACES: RidePoint[] = [
  { lat: -6.2018, lng: 106.8236, name: "Stasiun Sudirman", address: "Jl. Kendal No. 1, Menteng" },
  { lat: -6.1754, lng: 106.8272, name: "Monumen Nasional (Monas)", address: "Gambir, Jakarta Pusat" },
  { lat: -6.1953, lng: 106.8208, name: "Grand Indonesia Mall", address: "Jl. M.H. Thamrin No. 1" },
  { lat: -6.2443, lng: 106.7979, name: "Blok M Hub", address: "Jl. Melawai Raya, Kebayoran Baru" },
  { lat: -6.2241, lng: 106.8296, name: "Kuningan City", address: "Jl. Prof. Dr. Satrio Kav. 18" },
  { lat: -6.2372, lng: 106.8524, name: "Tebet Eco Park", address: "Jl. Tebet Barat Raya, Jakarta Selatan" },
  { lat: -6.1781, lng: 106.8315, name: "Stasiun Gambir", address: "Jalan Medan Merdeka Timur, Gambir, Jakarta" },
  { lat: -6.1919, lng: 106.823, name: "Bundaran HI", address: "Jalan M.H. Thamrin, Menteng, Jakarta Pusat" },
  { lat: -6.2273, lng: 106.7972, name: "Senayan City", address: "Jl. Asia Afrika Lot 19, Senayan, Jakarta Pusat" },
  { lat: -6.1312, lng: 106.8107, name: "Kota Tua Jakarta", address: "Jalan Kali Besar Timur 5, Taman Sari, Jakarta" },
  { lat: -6.1834, lng: 106.811, name: "Stasiun Tanah Abang", address: "Jalan Jatibaru Raya, Gambir, Jakarta" },
  { lat: -6.2397, lng: 106.8113, name: "Pasar Santa", address: "Jalan Cisanggiri I, Kebayoran Baru, Jakarta" },
  { lat: -6.2255, lng: 106.858, name: "Stasiun Tebet", address: "Jalan K. Haji Abdul Syafi'ie, Tebet, Jakarta" },
  { lat: -6.2255, lng: 106.8037, name: "FX Sudirman", address: "Jalan Jenderal Sudirman, Tanah Abang, Jakarta" },
  { lat: -6.1273, lng: 106.6525, name: "Bandara Soekarno-Hatta", address: "Jalan Raya Bandara, Tangerang" },
  { lat: -6.1747, lng: 106.8443, name: "Stasiun Pasar Senen", address: "Jalan Bungur Besar Raya, Senen, Jakarta" },
  { lat: -6.3026, lng: 106.8953, name: "Taman Mini Indonesia Indah", address: "Cipayung, Jakarta" },
  { lat: -6.2618, lng: 106.7842, name: "Pondok Indah Mall", address: "Kebayoran Lama, Jakarta" },
  { lat: -6.1576, lng: 106.9074, name: "Kelapa Gading Mall", address: "Jl. Boulevard Kelapa Gading, Jakarta" },
  { lat: -6.2102, lng: 106.8499, name: "Stasiun Manggarai", address: "Jalan Manggarai Utara I, Tebet, Jakarta" },
];

// Kata pengisi yang diabaikan saat mencocokkan, supaya "Grand Indonesia Mall
// Jakarta" tetap menemukan Grand Indonesia Mall walau alamatnya tidak memuat
// kata "Jakarta".
const LOCAL_STOPWORDS = new Set([
  "jakarta", "indonesia", "jl", "jln", "jalan", "no", "kota", "dki",
  "pusat", "selatan", "utara", "barat", "timur",
]);

export function searchLocalPlaces(term: string, limit = 8): RidePoint[] {
  const tokens = term
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !LOCAL_STOPWORDS.has(t));
  if (!tokens.length) return [];
  const scored = LOCAL_PLACES.map((p) => {
    const name = (p.name || "").toLowerCase();
    const address = (p.address || "").toLowerCase();
    let score = 0;
    for (const t of tokens) {
      if (name.startsWith(t)) score += 3;
      else if (name.includes(t)) score += 2;
      else if (address.includes(t)) score += 1;
      else return null;
    }
    return { p, score };
  }).filter((x): x is { p: RidePoint; score: number } => x !== null);
  scored.sort(
    (a, b) => b.score - a.score || (a.p.name || "").localeCompare(b.p.name || ""),
  );
  return scored.slice(0, limit).map((x) => x.p);
}
