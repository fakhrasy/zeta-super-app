import React, { useEffect, useRef, useState } from "react";
import { Search, MapPin } from "lucide-react";
import {
  photonPoints,
  searchLocalPlaces,
  RidePoint,
} from "../../utils/locations";

// Cache hasil pencarian online per kata kunci (di memori, selama sesi).
const remoteCache = new Map<string, RidePoint[]>();

function dedupe(points: RidePoint[]): RidePoint[] {
  const seen = new Set<string>();
  return points.filter((p) => {
    const key = `${(p.name || "").toLowerCase()}|${p.lat.toFixed(4)}|${p.lng.toFixed(4)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Pencarian online, dua jalur berurutan:
// 1) proxy backend sendiri (/api/geocode) — server yang memanggil Photon,
//    jadi tidak bergantung pada jaringan perangkat pengguna ke photon.komoot.io;
// 2) langsung ke Photon bila proxy gagal (mis. preview tanpa backend).
async function fetchRemote(
  term: string,
  signal: AbortSignal,
): Promise<RidePoint[]> {
  const key = term.toLowerCase();
  const cached = remoteCache.get(key);
  if (cached) return cached;
  const directUrl = new URL(
    import.meta.env.VITE_GEOCODER_URL || "https://photon.komoot.io/api/",
  );
  directUrl.search = new URLSearchParams({
    q: term,
    countrycode: "ID",
    limit: "8",
  }).toString();
  const attempts: Array<() => Promise<Response>> = [
    () =>
      fetch(`/api/geocode?q=${encodeURIComponent(term)}`, {
        signal,
        credentials: "same-origin",
      }),
    () => fetch(directUrl, { signal }),
  ];
  let lastError: unknown = null;
  for (const attempt of attempts) {
    try {
      const response = await attempt();
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      // Proxy mengembalikan {success, features}; Photon langsung {features}.
      const points = photonPoints(await response.json());
      remoteCache.set(key, points);
      return points;
    } catch (e) {
      if ((e as Error)?.name === "AbortError") throw e;
      lastError = e;
    }
  }
  throw lastError ?? new Error("Pencarian online gagal.");
}

export function LocationSearch({
  label,
  value,
  onSelect,
  onDirty,
  autoSearch = true,
}: {
  autoSearch?: boolean;
  label: string;
  value: RidePoint;
  onSelect: (p: RidePoint) => void;
  onDirty: () => void;
}) {
  const [query, setQuery] = useState(value.name || "");
  const [results, setResults] = useState<RidePoint[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const request = useRef<AbortController | null>(null);
  const version = useRef(0);
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Kunci titik terakhir yang disinkronkan: render ulang parent dengan objek
  // baru yang isinya sama TIDAK boleh meng-abort pencarian yang sedang jalan.
  const lastValueKey = useRef("");
  useEffect(() => {
    const key = `${value.lat}|${value.lng}|${value.name || ""}`;
    if (key === lastValueKey.current) return;
    lastValueKey.current = key;
    clearTimeout(debounce.current);
    request.current?.abort();
    version.current++;
    setQuery(value.name || "");
    setResults([]);
    setBusy(false);
    setNotice("");
  }, [value]);
  useEffect(
    () => () => {
      clearTimeout(debounce.current);
      request.current?.abort();
      version.current++;
    },
    [],
  );
  async function search(term = query) {
    clearTimeout(debounce.current);
    const clean = term.trim();
    if (clean.length < 3) {
      setNotice("Ketik minimal 3 karakter, sertakan nama kota.");
      return;
    }
    request.current?.abort();
    const n = ++version.current;
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 10000);
    setBusy(true);
    // 1) Hasil lokal tampil langsung — pencarian tidak pernah kosong total
    //    walau layanan online sedang mati.
    const local = searchLocalPlaces(clean);
    setResults(local);
    setNotice("");
    try {
      const remote = await fetchRemote(clean, controller.signal);
      if (version.current !== n) return;
      const merged = dedupe([...local, ...remote]).slice(0, 8);
      setResults(merged);
      setNotice(
        merged.length
          ? "Pilih lokasi yang sesuai dari hasil di bawah."
          : "Tidak ditemukan, coba kata lain.",
      );
    } catch (e) {
      if (version.current !== n) return;
      // Abort karena ketikan baru: diam saja, pencarian baru sedang jalan.
      if ((e as Error)?.name === "AbortError") return;
      // 2) Online gagal: tetap tampilkan hasil lokal, jangan pernah
      //    menampilkan "belum tersedia" sebagai jalan buntu.
      if (local.length) {
        setNotice(
          "Pencarian online tidak tersedia — menampilkan lokasi yang dikenal di Jakarta.",
        );
      } else {
        setResults([]);
        setNotice("Tidak ditemukan, coba kata lain.");
      }
    } finally {
      clearTimeout(timer);
      if (version.current === n) setBusy(false);
    }
  }
  return (
    <div className="z-location-search">
      <label>
        {label}
        <div className="z-location-row">
          <MapPin size={19} />
          <input
            aria-label={label}
            value={query}
            placeholder="Nama jalan, tempat, atau kota di Indonesia"
            onChange={(e) => {
              version.current++;
              request.current?.abort();
              setBusy(false);
              setQuery(e.target.value);
              setResults([]);
              setNotice("");
              onDirty();
              clearTimeout(debounce.current);
              const term = e.target.value;
              if (autoSearch && term.trim().length >= 3)
                debounce.current = setTimeout(() => search(term), 600);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                search();
              }
            }}
          />
          <button
            type="button"
            aria-label={`Cari ${label.toLowerCase()}`}
            disabled={busy}
            style={{ minHeight: 44, padding: "12px 14px" }}
            onClick={() => search()}
          >
            <Search size={17} />
            {busy ? "Mencari…" : "Cari"}
          </button>
        </div>
      </label>
      {notice && <p role="status">{notice}</p>}
      {results.length > 0 && (
        <ul aria-label={`Hasil ${label}`} className="z-location-results">
          {results.map((p, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => {
                  onSelect(p);
                  setResults([]);
                  setQuery(p.name || "");
                  setNotice("Lokasi dipilih.");
                }}
              >
                <strong>{p.name}</strong>
                <small>{p.address}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
