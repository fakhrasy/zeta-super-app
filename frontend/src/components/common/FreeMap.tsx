import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { createPortal } from "react-dom";
import { useDialogFocus } from "../../utils/useDialogFocus";
import {
  MapPin,
  Navigation,
  Maximize2,
  Minimize2,
  Crosshair,
  Bike,
  Car,
  MapPinOff,
  RefreshCw,
} from "lucide-react";

const escapeMapText = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

export interface MapPoint {
  lat: number;
  lng: number;
  name?: string;
  address?: string;
}

export interface FreeMapProps {
  allowFullscreen?: boolean;
  pickup: MapPoint;
  dropoff?: MapPoint | null;
  driverLocation?: {
    lat: number;
    lng: number;
    name?: string;
    vehicleType?: "motor" | "car";
  } | null;
  onSelectLocation?: (
    type: "pickup" | "dropoff",
    lat: number,
    lng: number,
    name?: string,
  ) => void;
  height?: string;
  interactive?: boolean;
  showControls?: boolean;
  className?: string;
  /** Teks jarak rute, mis. "3,2 km" — ditampilkan di panel cadangan saat peta gagal dimuat. */
  distanceText?: string;
  /** Teks perkiraan waktu, mis. "±12 menit" — ditampilkan di panel cadangan saat peta gagal dimuat. */
  etaText?: string;
}

export const FreeMap: React.FC<FreeMapProps> = ({
  allowFullscreen = true,
  pickup,
  dropoff,
  driverLocation,
  onSelectLocation,
  height = "320px",
  interactive = true,
  showControls = true,
  className = "",
  distanceText,
  etaText,
}) => {
  const [controlsOpen, setControlsOpen] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  // "Memuat peta…" tampil sampai tile pertama berhasil dimuat (atau
  // sampai semua sumber tile habis dicoba) — sebelumnya area peta diam
  // abu-abu tanpa penjelasan selama tile dimuat.
  const [mapLoading, setMapLoading] = useState(true);
  // Indeks sumber tile aktif di dalam rantai fallback varian terpilih
  // (0 = Esri, 1 = OSM, 2 = CARTO). Dipakai juga untuk atribusi.
  const [tileSourceIdx, setTileSourceIdx] = useState(0);
  // Naikkan untuk memaksa pasang ulang tile tanpa ganti varian/sumber
  // (dipakai tombol "Muat ulang peta").
  const [tileNonce, setTileNonce] = useState(0);
  // Map Leaflet selesai dibuat — efek tile baru jalan setelah ini.
  const [mapReady, setMapReady] = useState(false);
  const tileSourceIdxRef = useRef(0);
  // Penanda satu percobaan sudah pindah ke sumber berikut — mencegah
  // tileerror yang beruntun memajukan rantai dua langkah sekaligus.
  const advancedRef = useRef(false);
  // Status deteksi tile placeholder per percobaan sumber (direset di
  // armTileWatch): confirmedReal = satu tile asli sudah terlihat (sumber
  // terbukti hidup — berhenti memeriksa); placeholders = jumlah tile
  // placeholder yang terdeteksi; samplingOff = canvas tidak bisa membaca
  // piksel (mis. CORS) — jangan paksa pindah sumber buta-buta.
  const tileConfirmRef = useRef({
    confirmedReal: false,
    placeholders: 0,
    samplingOff: false,
  });
  // Canvas kecil (16x16) untuk mencicipi piksel tile — dibuat sekali.
  const probeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const tileStatsRef = useRef({ loaded: 0, failed: 0 });
  const tileWatchTimerRef = useRef<number | null>(null);
  const tileWatchGenRef = useRef(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const pickupMarkerRef = useRef<L.Marker | null>(null);
  const dropoffMarkerRef = useRef<L.Marker | null>(null);
  const driverMarkerRef = useRef<L.Marker | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  // Lapisan putih di bawah garis rute: menjaga garis tetap terbaca di
  // basemap terang maupun satelit.
  const routeCasingRef = useRef<L.Polyline | null>(null);

  const [activeSelectMode, setActiveSelectMode] = useState<
    "pickup" | "dropoff"
  >("pickup");
  const [isFullscreen, setIsFullscreen] = useState(false);
  useDialogFocus(isFullscreen, () => setIsFullscreen(false), "Peta diperbesar");
  // --- Sumber tile + rantai fallback ----------------------------------
  // Tiga varian Esri (tanpa API key, tanpa subdomain {s}):
  // "light" = Canvas World_Light_Gray_Base + World_Light_Gray_Reference
  //   (default: paling bersih & ringan, label tetap terbaca via layer
  //   Reference di atas Base),
  // "street" = World_Street_Map (jalan),
  // "satellite" = World_Imagery (satelit).
  // Esri adalah sumber UTAMA, tapi bukan satu-satunya: bila Esri gagal
  // total (mis. diblokir jaringan/proxy — ERR_TUNNEL_CONNECTION_FAILED
  // di VM ini, 15 Nov 2026), peta otomatis pindah ke sumber berikut di
  // rantai, bukan langsung menampilkan panel "Peta belum bisa dimuat".
  //
  // BUG v2.6.20 (laporan fakhri, 15 Nov 2026 — peta admin "Peta live
  // driver" abu-abu semua, "Map data not yet available"): Esri
  // World_Light_Gray_Base TIDAK punya tile di atas zoom 16 — di z17+
  // ia mengembalikan gambar placeholder abu-abu "Map data not yet
  // available" dengan HTTP 200 (terbukti via curl + cek piksel:
  // tile z17/z18 byte-identik, rata-rata RGB ~205, nyaris seragam).
  // Karena Leaflet menganggap tile 200 itu BERHASIL dimuat, rantai
  // fallback lama (yang hanya bereaksi pada tileerror) TIDAK PERNAH
  // jalan — peta diam abu-abu dengan atribusi Esri. Perbaikan 2 lapis:
  //  (1) maxNativeZoom: 16 untuk varian terang — di atas zoom 16 Leaflet
  //      memakai ulang tile z16 (diperbesar) alih-alih meminta tile
  //      z17+ yang tidak ada; dan
  //  (2) deteksi placeholder lewat piksel (lihat sampleTilePlaceholder):
  //      tile yang terdeteksi sebagai placeholder dihitung sebagai
  //      gagal dan memajukan rantai — jadi sumber yang mengembalikan
  //      placeholder di zoom berapa pun tetap berujung pada tile asli.
  // Perhatian pola URL: Esri memakai {z}/{y}/{x}, OSM memakai
  // {z}/{x}/{y} — jangan disamakan.
  //
  // Status penyedia cadangan (diverifikasi 15 Nov 2026 via curl):
  //  - tile.openstreetmap.org: mengembalikan tile asli dari jaringan
  //    normal; DARI IP egress datacenter (VM ini) ia menjawab 418
  //    "Access blocked" (kebijakan pemakaian OSM) — itu BUKAN error
  //    HTTP biasa di <img> (tileerror tetap jalan, rantai maju).
  //  - basemaps.cartocdn.com (CARTO) SUDAH TIDAK BISA dipakai tanpa
  //    API key: kini mengembalikan tile "API KEY REQUIRED" dengan
  //    HTTP 200 — klaim lama "CARTO butuh API key sudah TIDAK benar"
  //    sudah TIDAK berlaku. CARTO DIHAPUS dari rantai 15 Nov 2026,
  //    diganti tile.openstreetmap.de (FOSSGIS, tanpa key, tile gaya
  //    OSM asli, Access-Control-Allow-Origin: *).
  //  - Esri World_Street_Map & World_Imagery terverifikasi tile asli
  //    sampai z19 — keduanya aman sebagai cadangan dalam satu CDN.
  const [mapLayer, setMapLayer] = useState<"light" | "street" | "satellite">(
    "light",
  );

  interface TileSource {
    id: string;
    urls: string[];
    attribution: string;
    /** Zoom tile asli tertinggi yang dimiliki penyedia ini — di atas
        ini Leaflet memakai ulang tile zoom tersebut (diperbesar),
        bukan meminta tile yang tidak ada (placeholder abu-abu). */
    maxNativeZoom: number;
  }
  const TILE_SOURCES: Record<string, TileSource> = {
    "esri-light": {
      id: "esri-light",
      urls: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
      ],
      attribution:
        'Tiles &copy; Esri &mdash; Source: Esri, HERE, Garmin, FAO, NOAA, USGS, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, and the GIS User Community',
      // Bukti: tile asli z13–z16, placeholder "Map data not yet
      // available" di z17+ (Jakarta, via curl 15 Nov 2026).
      maxNativeZoom: 16,
    },
    "esri-street": {
      id: "esri-street",
      urls: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      ],
      attribution:
        'Tiles &copy; Esri &mdash; Source: Esri, HERE, Garmin, FAO, NOAA, USGS, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, and the GIS User Community',
      // Bukti: tile asli sampai z19 (Jakarta, via curl 15 Nov 2026).
      maxNativeZoom: 19,
    },
    "esri-satellite": {
      id: "esri-satellite",
      urls: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      ],
      attribution:
        'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, and the GIS User Community',
      // Bukti: tile asli sampai z19 (Jakarta, via curl 15 Nov 2026).
      maxNativeZoom: 19,
    },
    osm: {
      id: "osm",
      urls: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxNativeZoom: 19,
    },
    osmde: {
      id: "osmde",
      urls: ["https://tile.openstreetmap.de/{z}/{x}/{y}.png"],
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &middot; openstreetmap.de',
      maxNativeZoom: 19,
    },
  };
  // Rantai fallback per varian pilihan pengguna. "Terang" jatuh dulu ke
  // Esri Street (satu CDN yang sama — pulih instan bila hanya Base
  // terang yang mengembalikan placeholder), lalu ke OSM, lalu ke
  // openstreetmap.de. Ganti varian = kembali ke awal rantai.
  const tileChain: TileSource[] =
    mapLayer === "light"
      ? [
          TILE_SOURCES["esri-light"],
          TILE_SOURCES["esri-street"],
          TILE_SOURCES.osm,
          TILE_SOURCES.osmde,
        ]
      : mapLayer === "street"
        ? [TILE_SOURCES["esri-street"], TILE_SOURCES.osm, TILE_SOURCES.osmde]
        : [
            TILE_SOURCES["esri-satellite"],
            TILE_SOURCES.osm,
            TILE_SOURCES.osmde,
          ];
  const activeSource = tileChain[tileSourceIdx] ?? tileChain[0];

  // --- Deteksi kegagalan tile peta -------------------------------------
  // Kalau tidak ada satu pun tile yang berhasil dimuat (mis. tile belum
  // tersedia / lambat / diblokir), peta Leaflet hanya menampilkan
  // kotak abu-abu tanpa penjelasan. Karena itu kami menghitung tile yang
  // berhasil vs gagal per percobaan sumber: gagal (>= 4 tile error tanpa
  // satu pun berhasil, atau 0 berhasil setelah ~6 detik) berarti PINDAH
  // ke sumber berikut di rantai; panel cadangan "Peta belum bisa dimuat"
  // baru tampil kalau SEMUA sumber sudah dicoba dan gagal.
  // Tambahan v2.6.21: "berhasil" HTTP 200 belum tentu tile asli —
  // Esri mengembalikan placeholder abu-abu dengan 200 (lihat
  // sampleTilePlaceholder); 3 tile placeholder tanpa satu pun tile asli
  // juga memajukan rantai.
  const clearTileWatch = () => {
    if (tileWatchTimerRef.current !== null) {
      window.clearTimeout(tileWatchTimerRef.current);
      tileWatchTimerRef.current = null;
    }
  };

  const armTileWatch = () => {
    clearTileWatch();
    const gen = ++tileWatchGenRef.current;
    tileStatsRef.current = { loaded: 0, failed: 0 };
    tileConfirmRef.current = {
      confirmedReal: false,
      placeholders: 0,
      samplingOff: false,
    };
    advancedRef.current = false;
    tileWatchTimerRef.current = window.setTimeout(() => {
      if (tileWatchGenRef.current !== gen) return;
      if (tileStatsRef.current.loaded === 0) advanceTileSource();
    }, 6000);
  };

  // --- Deteksi tile placeholder ("Map data not yet available") --------
  // Esri mengembalikan placeholder abu-abu itu dengan HTTP 200, jadi
  // Leaflet menganggap tile BERHASIL dan tileerror tidak pernah jalan
  // (inilah bug v2.6.20). Satu-satunya cara membedakannya adalah isi
  // pikselnya — semua penyedia di rantai mengirim
  // Access-Control-Allow-Origin: *, jadi canvas boleh membacanya
  // (bila CORS gagal, getImageData melempar dan kami diam-diam berhenti
  // memeriksa, bukan memaksa pindah sumber).
  // Tile digambar mengecil ke canvas 16x16 lalu dihitung dari 256
  // sampel: placeholder Esri itu abu-abu nyaris seragam (rata-rata
  // ~205, lihat validasi korpus di bawah) sementara tile asli Esri
  // terang paling gelap pun rata-rata ~232; tile jalan/satelit/OSM
  // asli penuh warna (grayfrac rendah) atau jauh lebih gelap/terang.
  // Validasi ambang terhadap korpus tile asli (18 tile grid Esri
  // terang z15/z16 + Esri jalan z13–z19 + satelit z17–z19 + OSM):
  // placeholder = grayfrac 1.00, mean 205.2, stddev 7.2; tile asli
  // terang terdekat = mean 232.1 — jarak aman >20 poin. Tile Esri
  // yang warnanya seragam sempurna (stddev < 2, mis. placeholder
  // solid laut di varian jalan) juga dihitung placeholder — tile JPEG
  // asli selalu punya noise (stddev >= 8 di korpus).
  // Aturan: (a) abu-abu seragam + mean 185–222 + stddev < 25, ATAU
  // (b) khusus Esri: stddev < 2. Mengembalikan null bila piksel tidak
  // bisa dibaca.
  const sampleTilePlaceholder = (
    img: HTMLImageElement,
    sourceId: string,
  ): boolean | null => {
    try {
      let canvas = probeCanvasRef.current;
      if (!canvas) {
        canvas = document.createElement("canvas");
        canvas.width = 16;
        canvas.height = 16;
        probeCanvasRef.current = canvas;
      }
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, 16, 16);
      const data = ctx.getImageData(0, 0, 16, 16).data;
      let gray = 0;
      let sum = 0;
      let sumSq = 0;
      const n = 256;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (Math.abs(r - g) < 10 && Math.abs(g - b) < 10) gray += 1;
        const m = (r + g + b) / 3;
        sum += m;
        sumSq += m * m;
      }
      const mean = sum / n;
      const stddev = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
      const grayfrac = gray / n;
      const placeholderGray =
        grayfrac >= 0.95 && mean >= 185 && mean <= 222 && stddev < 25;
      const esriSolidFill = sourceId.startsWith("esri-") && stddev < 2;
      return placeholderGray || esriSolidFill;
    } catch {
      return null;
    }
  };

  // Cicipi satu tile dari layer dasar (BUKAN layer Reference yang
  // transparan). Tile asli pertama mengonfirmasi sumber itu hidup dan
  // pemeriksaan berhenti; 3 tile placeholder tanpa satu pun tile asli
  // memajukan rantai seperti halnya tileerror.
  const noteTileSample = (img: HTMLImageElement, sourceId: string) => {
    const conf = tileConfirmRef.current;
    if (conf.confirmedReal || conf.samplingOff) return;
    const result = sampleTilePlaceholder(img, sourceId);
    if (result === null) {
      conf.samplingOff = true;
      return;
    }
    if (result) {
      conf.placeholders += 1;
      if (conf.placeholders >= 3) advanceTileSource();
    } else {
      conf.confirmedReal = true;
    }
  };

  // Pindah ke sumber tile berikut, atau nyatakan peta gagal bila rantai
  // sudah habis. Dijaga advancedRef supaya satu percobaan yang gagal
  // hanya memajukan rantai sekali.
  const advanceTileSource = () => {
    if (advancedRef.current) return;
    advancedRef.current = true;
    const next = tileSourceIdxRef.current + 1;
    if (next < tileChain.length) {
      tileSourceIdxRef.current = next;
      setTileSourceIdx(next);
    } else {
      setMapLoading(false);
      setMapFailed(true);
    }
  };

  const removeTileLayers = (map: L.Map) => {
    map.eachLayer((layer) => {
      if (layer instanceof L.TileLayer) {
        map.removeLayer(layer);
      }
    });
  };

  const attachTileLayer = (map: L.Map, source: TileSource) => {
    const makeLayer = (tileUrl: string, isBase: boolean) => {
      const layer = L.tileLayer(tileUrl, {
        maxZoom: 19,
        // Jangan minta tile di atas zoom asli penyedia (Esri terang
        // hanya sampai z16 — di atas itu Leaflet memakai ulang tile
        // z16 yang diperbesar, bukan placeholder abu-abu).
        maxNativeZoom: source.maxNativeZoom,
        // Wajib untuk deteksi placeholder: semua penyedia rantai
        // mengirim Access-Control-Allow-Origin: * sehingga canvas
        // boleh membaca piksel tile.
        crossOrigin: true,
        attribution: source.attribution,
      });
      layer.on("tileload", (ev: L.TileEvent) => {
        tileStatsRef.current.loaded += 1;
        // Tile akhirnya berhasil dimuat (mis. setelah retry / pindah
        // sumber): pulihkan peta dan matikan status memuat.
        setMapLoading(false);
        setMapFailed(false);
        // HTTP 200 belum tentu tile asli — Esri mengembalikan
        // placeholder abu-abu dengan 200. Cicipi hanya layer dasar
        // (layer Reference transparan tidak dicicipi).
        if (isBase) noteTileSample(ev.tile, source.id);
      });
      layer.on("tileerror", () => {
        tileStatsRef.current.failed += 1;
        if (
          tileStatsRef.current.loaded === 0 &&
          tileStatsRef.current.failed >= 4
        ) {
          advanceTileSource();
        }
      });
      layer.addTo(map);
      return layer;
    };

    // Varian terang Esri memakai dua layer berpasangan (Base + Reference
    // di atasnya — Base saja tidak menampilkan nama tempat); sumber lain
    // satu layer. Hanya layer pertama (Base) yang dicicipi placeholder.
    const layers = source.urls.map((u, i) => makeLayer(u, i === 0));
    tileLayerRef.current = layers[0] ?? null;
    return layers;
  };

  // Pasang ulang tile dari awal rantai (dipakai tombol "Muat ulang peta"
  // dan saat pengguna mengganti varian basemap).
  const reloadTileLayer = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    setMapFailed(false);
    setMapLoading(true);
    tileSourceIdxRef.current = 0;
    setTileSourceIdx(0);
    // Bila idx sudah 0, efek tile tidak jalan ulang — paksa lewat nonce.
    setTileNonce((n) => n + 1);
    map.invalidateSize();
  };

  const handleRetryMap = () => {
    reloadTileLayer();
  };

  // Custom DivIcon creator for crisp SVG markers without external image dependencies
  // labelAbove: label digambar DI ATAS ikon, bukan di bawah — dipakai untuk
  // marker driver saat ia berada tepat di titik jemput, supaya label driver
  // tidak menimpa label titik jemput (keduanya berpusat di koordinat sama
  // saat progress 0%; sebelumnya "Mitra Driver ZETA" menutupi
  // "Monumen Nasional (Monas)" menjadi "Mo... Mitra Driver ZETA ...as)").
  const createCustomIcon = (
    type: "pickup" | "dropoff" | "driver",
    label?: string,
    vehicleType?: "motor" | "car",
    labelAbove?: boolean,
  ) => {
    // Warna marker mengikuti tema ZETA lewat token --dash-* (fallback
    // hijau/oranye ZETA — FreeMap juga dipakai halaman layanan tamu yang
    // tidak selalu mendefinisikan token dashboard): jemput hijau daun,
    // tujuan oranye aksen, driver gelap. TIDAK ada biru (bekas Kosku).
    let markerBg = "var(--dash-accent, #0E6B4F)";
    let markerRing = "rgba(14, 107, 79, 0.35)";
    let iconSvg =
      '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>';

    if (type === "dropoff") {
      markerBg = "var(--dash-accent-hover, #C2410C)";
      markerRing = "rgba(194, 65, 12, 0.35)";
      iconSvg =
        '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="3 11 22 2 13 21 11 13 3 11"></polygon></svg>';
    } else if (type === "driver") {
      markerBg = "var(--dash-text, #0F172A)";
      markerRing = "rgba(15, 23, 42, 0.35)";
      iconSvg =
        vehicleType === "car"
          ? '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.5 3c-.1.2-.1.5-.1.7V16c0 .6.4 1 1 1h2"></path><circle cx="7" cy="17" r="2"></circle><path d="M9 17h6"></path><circle cx="17" cy="17" r="2"></circle></svg>'
          : '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18.5" cy="17.5" r="3.5"></circle><circle cx="5.5" cy="17.5" r="3.5"></circle><circle cx="15" cy="5" r="1"></circle><path d="M12 17.5V14l-3-3 4-3 2 3h2"></path></svg>';
    }

    const html = `
      <div class="relative flex flex-col items-center group -translate-x-1/2 -translate-y-full">
        <div class="flex items-center justify-center w-8 h-8 rounded-full text-white shadow-lg transition-transform group-hover:scale-110" style="background:${markerBg};box-shadow:0 0 0 4px ${markerRing}">
          ${iconSvg}
        </div>
        ${
          label
            ? `
          <div class="absolute ${labelAbove ? "bottom-9" : "top-9"} px-2 py-0.5 text-white text-xs font-bold rounded-md whitespace-nowrap shadow-md pointer-events-none" style="background:var(--dash-text, #0F172A)">
            ${escapeMapText(label)}
          </div>
        `
            : ""
        }
      </div>
    `;

    return L.divIcon({
      html,
      className: "custom-leaflet-marker",
      iconSize: [32, 32],
      iconAnchor: [16, 32],
      popupAnchor: [0, -32],
    });
  };

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    const initialLat = pickup?.lat || -6.2018;
    const initialLng = pickup?.lng || 106.8236;

    const map = L.map(mapContainerRef.current, {
      center: [initialLat, initialLng],
      zoom: 14,
      zoomControl: false,
      attributionControl: false,
      // Interaksi peta aktif saat interactive: drag, scroll-wheel zoom,
      // double-click zoom, dan pinch/touch zoom.
      dragging: interactive,
      scrollWheelZoom: interactive,
      doubleClickZoom: interactive,
      touchZoom: interactive,
      boxZoom: interactive,
      keyboard: interactive,
    });

    // Tile dipasang efek terpisah (di bawah) supaya pergantian varian /
    // sumber fallback tidak membuat ulang peta — dulu init + efek
    // mapLayer sama-sama memasang tile saat mount (tile dimuat 2x).
    setMapReady(true);

    // Zoom control on top-right
    L.control.zoom({ position: "topright" }).addTo(map);

    // Click handler for location placement. Klik peta langsung memilih
    // lokasi — kontrol peta HANYA dibuka lewat tombol "Atur peta", bukan
    // lewat klik di peta (klik pertama dulu menelan klik dan tidak
    // memilih lokasi).
    if (onSelectLocation) {
      map.on("click", (e: L.LeafletMouseEvent) => {
        const { lat, lng } = e.latlng;
        const approximateName = `Titik GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
        onSelectLocation(activeSelectMode, lat, lng, approximateName);
      });
    }

    mapInstanceRef.current = map;
    const observer = new ResizeObserver(() =>
      map.invalidateSize({ pan: false }),
    );
    observer.observe(mapContainerRef.current);

    return () => {
      observer.disconnect();
      clearTileWatch();
      map.remove();
      mapInstanceRef.current = null;
      tileLayerRef.current = null;
      setMapReady(false);
    };
  }, []);

  // Pasang / ganti layer tile: saat peta siap, saat varian basemap
  // diganti, saat rantai fallback pindah sumber, atau saat tombol
  // "Muat ulang peta" ditekan (tileNonce). Selalu mulai dari status
  // memuat; tile pertama yang berhasil mematikan status itu.
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!mapReady || !map) return;
    removeTileLayers(map);
    setMapFailed(false);
    setMapLoading(true);
    armTileWatch();
    attachTileLayer(map, activeSource);
    return () => {
      clearTileWatch();
    };
    // activeSource diturunkan dari mapLayer + tileSourceIdx — sengaja
    // tidak dimasukkan sebagai dep agar efek tidak jalan dua kali.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, mapLayer, tileSourceIdx, tileNonce]);

  // Update click event mode
  useEffect(() => {
    if (!mapInstanceRef.current || !onSelectLocation) return;
    mapInstanceRef.current.off("click");
    mapInstanceRef.current.on("click", (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      const approximateName = `Titik GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
      onSelectLocation(activeSelectMode, lat, lng, approximateName);
    });
  }, [activeSelectMode, onSelectLocation]);

  // Update Markers and Route Polyline
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // 1. Pickup Marker
    if (pickupMarkerRef.current) {
      pickupMarkerRef.current.remove();
    }
    if (pickup && pickup.lat && pickup.lng) {
      const pMarker = L.marker([pickup.lat, pickup.lng], {
        icon: createCustomIcon("pickup", pickup.name || "Jemput"),
      }).addTo(map);

      pMarker.bindPopup(`
        <div class="text-xs">
          <strong class="block text-sm" style="color:var(--dash-accent, #0E6B4F)">${escapeMapText(pickup.name || "Titik Jemput")}</strong>
          <span class="text-xs" style="color:var(--dash-label, #5F6B7A)">${escapeMapText(pickup.address || "Lokasi Terpilih")}</span>
        </div>
      `);
      pickupMarkerRef.current = pMarker;
    }

    // 2. Dropoff Marker
    if (dropoffMarkerRef.current) {
      dropoffMarkerRef.current.remove();
    }
    if (dropoff && dropoff.lat && dropoff.lng) {
      const dMarker = L.marker([dropoff.lat, dropoff.lng], {
        icon: createCustomIcon("dropoff", dropoff.name || "Tujuan"),
      }).addTo(map);

      dMarker.bindPopup(`
        <div class="text-xs">
          <strong class="block text-sm" style="color:var(--dash-accent-hover, #C2410C)">${escapeMapText(dropoff.name || "Titik Tujuan")}</strong>
          <span class="text-xs" style="color:var(--dash-label, #5F6B7A)">${escapeMapText(dropoff.address || "Lokasi Tujuan Terpilih")}</span>
        </div>
      `);
      dropoffMarkerRef.current = dMarker;
    }

    // 3. Driver Marker
    if (driverMarkerRef.current) {
      driverMarkerRef.current.remove();
    }
    if (driverLocation && driverLocation.lat && driverLocation.lng) {
      // Label driver di atas ikon bila ia masih menempel di titik jemput
      // (< ~65 m): label jemput ada di bawah ikonnya, label driver di atas
      // ikonnya, jadi keduanya terbaca penuh meski koordinatnya sama.
      const driverNearPickup =
        !!pickup?.lat &&
        !!pickup?.lng &&
        Math.hypot(driverLocation.lat - pickup.lat, driverLocation.lng - pickup.lng) < 0.0006;
      const drvMarker = L.marker([driverLocation.lat, driverLocation.lng], {
        icon: createCustomIcon(
          "driver",
          driverLocation.name || "Mitra Driver",
          driverLocation.vehicleType,
          driverNearPickup,
        ),
        zIndexOffset: 100,
      }).addTo(map);

      drvMarker.bindPopup(`
        <div class="text-xs">
          <strong class="block text-sm" style="color:var(--dash-text, #0F172A)">${escapeMapText(driverLocation.name || "Mitra Driver ZETA")}</strong>
          <span class="font-semibold text-xs" style="color:var(--dash-accent-hover, #C2410C)">Sedang dalam perjalanan</span>
        </div>
      `);
      driverMarkerRef.current = drvMarker;
    }

    // 4. Polyline Route
    if (polylineRef.current) {
      polylineRef.current.remove();
    }
    if (routeCasingRef.current) {
      routeCasingRef.current.remove();
    }

    if (
      pickup &&
      dropoff &&
      pickup.lat &&
      pickup.lng &&
      dropoff.lat &&
      dropoff.lng
    ) {
      // Rute digambar dari koordinat ASLI jemput & tujuan (garis lurus
      // dengan sedikit lengkung visual — bukan routing jalan, karena
      // tidak ada layanan routing; jangan diklaim sebagai rute jalan).
      const routePoints: [number, number][] = [
        [pickup.lat, pickup.lng],
        // Intermediate slight curve point for realistic route visual
        [
          (pickup.lat + dropoff.lat) / 2 + 0.0015,
          (pickup.lng + dropoff.lng) / 2 - 0.002,
        ],
        [dropoff.lat, dropoff.lng],
      ];

      const brand =
        getComputedStyle(document.documentElement)
          .getPropertyValue("--dash-accent")
          .trim() || "#0E6B4F";
      // Casing putih di bawah garis supaya rute tetap kontras di basemap
      // abu-abu muda maupun citra satelit.
      const casing = L.polyline(routePoints, {
        color: "#ffffff",
        weight: 9,
        opacity: 0.85,
        dashArray: "8, 8",
      }).addTo(map);
      routeCasingRef.current = casing;
      const line = L.polyline(routePoints, {
        color: brand,
        weight: 5,
        opacity: 0.95,
        dashArray: "8, 8",
      }).addTo(map);

      polylineRef.current = line;

      // Fit map bounds to contain both points
      const bounds = L.latLngBounds([
        [pickup.lat, pickup.lng],
        [dropoff.lat, dropoff.lng],
      ]);
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
    } else if (pickup && pickup.lat && pickup.lng) {
      map.setView([pickup.lat, pickup.lng], 15);
    }
  }, [pickup, dropoff, driverLocation]);

  const handleFitRoute = () => {
    if (!mapInstanceRef.current) return;
    if (pickup && dropoff) {
      const bounds = L.latLngBounds([
        [pickup.lat, pickup.lng],
        [dropoff.lat, dropoff.lng],
      ]);
      mapInstanceRef.current.fitBounds(bounds, {
        padding: [50, 50],
        maxZoom: 16,
      });
    } else if (pickup) {
      mapInstanceRef.current.setView([pickup.lat, pickup.lng], 15);
    }
  };

  return (
    <div
      ref={wrapperRef}
      className={`z-map-wrap relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 shadow-sm transition-all ${""} ${className}`}
    >
      {isFullscreen &&
        createPortal(
          <div
            className="z-map-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Peta diperbesar"
          >
            <div className="z-map-expanded">
              <div className="z-map-expanded-heading">
                <strong>Peta pelacakan</strong>
                <button
                  type="button"
                  aria-label="Perkecil peta"
                  onClick={() => setIsFullscreen(false)}
                  className="min-h-11 px-4 py-2.5"
                >
                  Perkecil peta
                </button>
              </div>
              <FreeMap
                pickup={pickup}
                dropoff={dropoff}
                driverLocation={driverLocation}
                onSelectLocation={onSelectLocation}
                height="calc(100dvh - 100px)"
                interactive={interactive}
                showControls={showControls}
                allowFullscreen={false}
                distanceText={distanceText}
                etaText={etaText}
              />
            </div>
          </div>,
          document.body,
        )}
      {/* Tombol "Atur peta" (kontrol tertutup): dipindah ke kanan atas,
          tepat di bawah tombol zoom +/- Leaflet, supaya tidak menutupi
          label marker / garis rute di kiri atas. Kontrol hanya dibuka
          lewat tombol ini, bukan lewat klik di peta. Posisi di sini
          (top-[92px] right-2.5) sengaja diduplikasi di aturan CSS
          .z-map-activate (index.css — dipindah dari operations.css di
          v2.6.6 karena peta dipakai halaman layanan tamu) — JANGAN tambah
          left di CSS itu: left + right sekaligus membuat tombol absolute
          meregang selebar peta (bar putih, bug v2.6.4). */}
      {showControls && !controlsOpen && !mapFailed && (
        <button
          type="button"
          aria-label="Atur peta"
          className="z-map-activate absolute top-[92px] right-2.5 z-[450]"
          style={{ minHeight: 44, padding: "12px 14px" }}
          onClick={(e) => {
            e.stopPropagation();
            setControlsOpen(true);
          }}
        >
          Atur peta
        </button>
      )}
      {showControls && controlsOpen && !mapFailed && (
        <div className="absolute top-2.5 left-2.5 right-14 z-[400] flex flex-wrap items-center justify-between gap-1.5 pointer-events-none">
          <button
            type="button"
            aria-label="Sembunyikan kontrol peta"
            className="z-map-collapse pointer-events-auto"
            style={{ minHeight: 44, padding: "12px 14px", fontSize: 12 }}
            onClick={(e) => {
              e.stopPropagation();
              setControlsOpen(false);
            }}
          >
            Sembunyikan
          </button>
          {/* Location Selection Mode Switcher (if onSelectLocation provided) */}
          {onSelectLocation && (
            <div className="pointer-events-auto flex items-center bg-white/90 backdrop-blur-xs rounded-xl shadow-xs border border-slate-200 p-0.5 text-xs">
              <button
                type="button"
                aria-pressed={activeSelectMode === "pickup"}
                onClick={() => setActiveSelectMode("pickup")}
                className={`flex min-h-11 items-center gap-1 px-2.5 py-3 rounded-lg font-bold text-xs transition-colors ${
                  activeSelectMode === "pickup"
                    ? "text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
                style={
                  activeSelectMode === "pickup"
                    ? { background: "var(--dash-accent, #0E6B4F)" }
                    : undefined
                }
              >
                <MapPin
                  className="w-3 h-3"
                  style={{ color: "var(--dash-accent, #0E6B4F)" }}
                />
                <span>Pilih Jemput</span>
              </button>
              <button
                type="button"
                aria-pressed={activeSelectMode === "dropoff"}
                onClick={() => setActiveSelectMode("dropoff")}
                className={`flex min-h-11 items-center gap-1 px-2.5 py-3 rounded-lg font-bold text-xs transition-colors ${
                  activeSelectMode === "dropoff"
                    ? "text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
                style={
                  activeSelectMode === "dropoff"
                    ? { background: "var(--dash-accent-hover, #C2410C)" }
                    : undefined
                }
              >
                <Navigation
                  className="w-3 h-3"
                  style={{ color: "var(--dash-accent-hover, #C2410C)" }}
                />
                <span>Pilih Tujuan</span>
              </button>
            </div>
          )}

          {/* Map Layer and Reset Controls */}
          <div className="pointer-events-auto flex items-center gap-1">
            <button
              type="button"
              aria-label="Fokuskan ke rute"
              onClick={handleFitRoute}
              className="flex min-h-11 min-w-11 items-center justify-center p-3.5 bg-white/90 hover:bg-white text-slate-700 rounded-lg shadow-xs border border-slate-200 text-xs transition-colors"
              title="Fokuskan ke Rute"
            >
              <Crosshair
                className="w-4 h-4"
                style={{ color: "var(--dash-accent, #0E6B4F)" }}
              />
            </button>
            {/* Pemilih basemap 3 opsi: Terang (default) / Jalan / Satelit */}
            <div
              role="group"
              aria-label="Pilih tampilan peta"
              className="flex min-h-11 items-center gap-0.5 rounded-lg bg-white/90 p-1 shadow-xs border border-slate-200 text-xs"
            >
              {(
                [
                  { value: "light", label: "Terang" },
                  { value: "street", label: "Jalan" },
                  { value: "satellite", label: "Satelit" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={mapLayer === opt.value}
                  onClick={() => setMapLayer(opt.value)}
                  className={`min-h-9 rounded-md px-2.5 py-2 text-xs font-bold transition-colors ${
                    mapLayer === opt.value
                      ? "text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                  style={
                    mapLayer === opt.value
                      ? { background: "var(--dash-accent, #0E6B4F)" }
                      : undefined
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-label="Perbesar peta ke layar penuh"
              onClick={() => setIsFullscreen(true)}
              className="flex min-h-11 min-w-11 items-center justify-center p-3.5 bg-white/90 hover:bg-white text-slate-700 rounded-lg shadow-xs border border-slate-200 text-xs transition-colors"
              title="Layar Penuh"
              hidden={!allowFullscreen}
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      )}

      {/* Actual Leaflet Container */}
      <div
        ref={mapContainerRef}
        style={{ height, width: "100%" }}
        className="z-0"
      />

      {/* Status memuat: pil kecil di tengah atas, tidak menutupi marker.
          Hilang begitu tile pertama berhasil dimuat. */}
      {mapLoading && !mapFailed && (
        <div
          data-testid="map-loading"
          className="pointer-events-none absolute left-1/2 top-2.5 z-[350] -translate-x-1/2"
        >
          <p
            className="flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold shadow-md"
            style={{
              background: "var(--dash-card, #FFFFFF)",
              color: "var(--dash-text, #0F172A)",
            }}
          >
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            Memuat peta…
          </p>
        </div>
      )}

      {/* Panel cadangan saat tile peta gagal dimuat: menggantikan kotak
          abu-abu tanpa penjelasan. Daftar lokasi di sini membawa info
          yang sama dengan marker/rute di peta, jadi pemesanan tetap
          bisa dilanjutkan walau peta belum tampil. */}
      {mapFailed && (
        <div
          data-testid="map-fallback"
          role="status"
          className="absolute inset-0 z-[300] flex flex-col overflow-hidden bg-[#F6F1E7]"
        >
          <div className="flex min-h-0 flex-1 overflow-y-auto p-2.5">
          <div className="m-auto w-full max-w-sm rounded-2xl border border-emerald-900/10 bg-white p-3 shadow-sm">
            <div className="flex items-start gap-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                style={{
                  background: "rgba(14, 107, 79, 0.1)",
                  color: "var(--dash-accent, #0E6B4F)",
                }}
              >
                <MapPinOff className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900">
                  Peta belum bisa dimuat
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                  Semua sumber peta tidak bisa dijangkau dari jaringan ini.
                  Coba muat ulang peta, atau ganti tampilan peta di bawah.
                  Pemesanan tetap bisa dilanjutkan.
                </p>
              </div>
            </div>

            <ul className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5">
              <li className="flex items-start gap-2.5">
                <span
                  className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: "var(--dash-accent, #0E6B4F)" }}
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Titik jemput
                  </p>
                  <p className="break-words leading-relaxed text-sm font-semibold text-slate-900">
                    {pickup?.name || "Titik Jemput"}
                  </p>
                  {pickup?.address && (
                    <p className="break-words leading-relaxed text-xs text-slate-500">
                      {pickup.address}
                    </p>
                  )}
                </div>
              </li>
              {dropoff && (
                <>
                  <li
                    aria-hidden="true"
                    className="ml-[4px] h-3 w-0 border-l-2 border-dashed border-slate-300"
                  />
                  <li className="flex items-start gap-2.5">
                    <span
                      className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: "var(--dash-accent-hover, #C2410C)" }}
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Tujuan
                      </p>
                      <p className="break-words leading-relaxed text-sm font-semibold text-slate-900">
                        {dropoff.name || "Tujuan"}
                      </p>
                      {dropoff.address && (
                        <p className="break-words leading-relaxed text-xs text-slate-500">
                          {dropoff.address}
                        </p>
                      )}
                    </div>
                  </li>
                </>
              )}
              {driverLocation && (
                <li className="flex items-start gap-2.5">
                  <span
                    className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: "var(--dash-text, #0F172A)" }}
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Mitra driver
                    </p>
                    <p className="break-words leading-relaxed text-sm font-semibold text-slate-900">
                      {driverLocation.name || "Mitra Driver"}
                    </p>
                    <p className="text-xs text-slate-500">
                      Sedang dalam perjalanan
                    </p>
                  </div>
                </li>
              )}
            </ul>

            {(distanceText || etaText) && (
              <p
                className="mt-2.5 rounded-lg px-3 py-1.5 text-center text-xs font-semibold"
                style={{
                  background: "rgba(14, 107, 79, 0.07)",
                  color: "var(--dash-accent, #0E6B4F)",
                }}
              >
                {[distanceText, etaText].filter(Boolean).join(" · ")}
              </p>
            )}

          </div>
          </div>
          {/* Tombol aksi tetap terlihat di bawah panel, walau daftar
              lokasinya lebih tinggi dari area peta dan harus di-scroll. */}
          <div className="shrink-0 border-t border-emerald-900/10 bg-white px-3 py-2">
            <button
              type="button"
              data-testid="map-retry"
              aria-label="Muat ulang peta"
              onClick={(e) => {
                e.stopPropagation();
                handleRetryMap();
              }}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors"
              style={{ background: "var(--dash-accent, #0E6B4F)" }}
            >
              <RefreshCw className="h-4 w-4" />
              Muat ulang peta
            </button>
            <div
              role="group"
              aria-label="Pilih tampilan peta"
              className="mt-2 flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1"
            >
              <button
                type="button"
                data-testid="map-layer-alt"
                aria-pressed={mapLayer === "light"}
                onClick={(e) => {
                  e.stopPropagation();
                  setMapLayer("light");
                }}
                className={`min-h-11 flex-1 rounded-lg px-3 py-2.5 text-xs font-bold transition-colors ${
                  mapLayer === "light"
                    ? "bg-white shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
                style={
                  mapLayer === "light"
                    ? { color: "var(--dash-accent, #0E6B4F)" }
                    : undefined
                }
              >
                Terang
              </button>
              <button
                type="button"
                aria-pressed={mapLayer === "street"}
                onClick={(e) => {
                  e.stopPropagation();
                  setMapLayer("street");
                }}
                className={`min-h-11 flex-1 rounded-lg px-3 py-2.5 text-xs font-bold transition-colors ${
                  mapLayer === "street"
                    ? "bg-white shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
                style={
                  mapLayer === "street"
                    ? { color: "var(--dash-accent, #0E6B4F)" }
                    : undefined
                }
              >
                Jalan
              </button>
              <button
                type="button"
                aria-pressed={mapLayer === "satellite"}
                onClick={(e) => {
                  e.stopPropagation();
                  setMapLayer("satellite");
                }}
                className={`min-h-11 flex-1 rounded-lg px-3 py-2.5 text-xs font-bold transition-colors ${
                  mapLayer === "satellite"
                    ? "bg-white shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
                style={
                  mapLayer === "satellite"
                    ? { color: "var(--dash-accent, #0E6B4F)" }
                    : undefined
                }
              >
                Satelit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Atribusi tile minimal (wajib dipertahankan — tile gratis
          mensyaratkan kredit): teks 10px semi-transparan tanpa latar,
          border, atau shadow, di pojok kanan bawah, pointer-events-none
          supaya tidak pernah menghalangi klik peta. Isi mengikuti sumber
          tile yang sedang aktif (Esri / OSM / CARTO). */}
      {!mapFailed && (
        <div
          data-testid="map-attribution"
          className="pointer-events-none absolute bottom-1 right-2 z-[400] text-[10px] leading-none text-slate-600/80"
          style={{ textShadow: "0 1px 2px rgba(255,255,255,0.85)" }}
          dangerouslySetInnerHTML={{ __html: activeSource.attribution }}
        />
      )}
    </div>
  );
};
