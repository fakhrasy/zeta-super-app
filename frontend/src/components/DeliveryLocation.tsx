import React from "react";
import { LocationSearch } from "./common/LocationSearch";
import { useDeliveryLocation } from "../utils/useDeliveryLocation";
const empty = { lat: 0, lng: 0, name: "" };
export function DeliveryLocation({
  location,
}: {
  location: ReturnType<typeof useDeliveryLocation>;
}) {
  return (
    <div>
      <LocationSearch
        autoSearch
        label="Lokasi pengantaran makanan"
        value={location.point || empty}
        onDirty={() => location.setReady(false)}
        onSelect={location.select}
      />
      {/* Dua tombol aksi lokasi: dibungkus flex + gap supaya tidak
          menempel tanpa jarak di lebar sempit (sebelumnya dua <button>
          polos berdampingan tanpa spasi di dalam <div> biasa). */}
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={location.locate}>
          Gunakan lokasi saya
        </button>
        {location.point && (
          <button type="button" onClick={location.clear}>
            Hapus lokasi tersimpan
          </button>
        )}
      </div>
      <p role="status">{location.message}</p>
      <small>
        Izinkan lokasi untuk menampilkan titik Anda otomatis. Atau pilih alamat
        melalui pencarian. Batas 30 km dihitung dari restoran. Data lokasi ©{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          OpenStreetMap
        </a>
        , pencarian oleh Photon.
      </small>
    </div>
  );
}
