import { useEffect, useState, useRef } from "react";
import { useSaved } from "./operations";
import type { RidePoint } from "./locations";
export function useDeliveryLocation(userId: string) {
  const [locations, setLocations] = useSaved<Record<string, RidePoint>>(
    "zeta-delivery-locations-v1",
    {},
  );
  // Pilihan pengguna dipegang juga di state lokal: bila penyimpanan ke server
  // gagal (mis. tamu belum masuk sehingga /api/patch 401 dan flush() mengembalikan
  // state.data ke versi server), pilihan yang baru saja dipilih tidak boleh hilang
  // dari layar — field, peta, dan jarak harus tetap menampilkan pilihan itu.
  const [override, setOverride] = useState<RidePoint | null>(null);
  const point = override ?? locations[userId] ?? null;
  const generation = useRef(0);
  const [ready, setReady] = useState(!!point);
  const [message, setMessage] = useState("");
  const select = (p: RidePoint) => {
    generation.current++;
    setOverride(p);
    setLocations((old) => ({ ...old, [userId]: p }));
    setReady(true);
    setMessage("Lokasi pengantaran dipilih.");
  };
  const locate = () => {
    if (!navigator.geolocation) {
      setMessage("Lokasi perangkat tidak tersedia. Cari alamat pengantaran.");
      return;
    }
    setMessage("Mencari lokasi Anda…");
    const token = ++generation.current;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (token !== generation.current) return;
        select({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          name: "Lokasi saya",
          address: "Lokasi perangkat pemesan",
        });
      },
      () =>
        setMessage(
          "Lokasi belum diizinkan atau tidak tersedia. Cari alamat untuk melanjutkan.",
        ),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };
  useEffect(() => {
    setOverride(null);
    setReady(!!point);
    if (!point) locate();
  }, [userId]);
  useEffect(() => {
    if (point) setReady(true);
  }, [point?.lat, point?.lng]);
  const clear = () => {
    generation.current++;
    setOverride(null);
    setLocations((old) => {
      const next = { ...old };
      delete next[userId];
      return next;
    });
    setReady(false);
    setMessage("Lokasi tersimpan dihapus. Pilih tujuan sebelum checkout.");
  };
  return { point, ready, setReady, select, locate, message, clear };
}
