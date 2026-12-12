import test from "node:test";
import assert from "node:assert/strict";
import {
  CITY_STORAGE_KEY,
  DEFAULT_CITY,
  readSavedCity,
  readSelectedCity,
  writeSelectedCity,
} from "./cityPreference.ts";

function mockLocalStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  const fake = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => void store.clear(),
  };
  (globalThis as Record<string, unknown>).window = { localStorage: fake };
  return store;
}

test("kunci belum ada -> kota default Menteng", () => {
  mockLocalStorage();
  assert.equal(DEFAULT_CITY, "Menteng, Jakarta Pusat");
  assert.equal(readSelectedCity(), DEFAULT_CITY);
});

test("tulis lalu baca kembali -> nilai yang sama", () => {
  const store = mockLocalStorage();
  writeSelectedCity("Bandung, Jawa Barat");
  assert.equal(store.get(CITY_STORAGE_KEY), "Bandung, Jawa Barat");
  assert.equal(readSelectedCity(), "Bandung, Jawa Barat");
});

test("nilai tersimpan kosong -> kota default", () => {
  mockLocalStorage({ [CITY_STORAGE_KEY]: "" });
  assert.equal(readSelectedCity(), DEFAULT_CITY);
});

test("kunci v2: nilai v1 lama yang tercemar diabaikan", () => {
  // Simulasi browser owner: kunci v1 memegang default hasil
  // tulis-otomatis patch v1, kunci v2 belum ada sama sekali.
  const store = mockLocalStorage({
    "zeta-selected-city-v1": "Menteng, Jakarta Pusat",
  });
  assert.equal(CITY_STORAGE_KEY, "zeta-selected-city-v2");
  assert.equal(readSavedCity(), null);
  assert.equal(readSelectedCity(), DEFAULT_CITY);
  assert.equal(store.has("zeta-selected-city-v2"), false);
  // Setelah memilih, nilai tersimpan di kunci v2 dan kunci v1 tak tersentuh.
  writeSelectedCity("Blok M Hub");
  assert.equal(store.get("zeta-selected-city-v2"), "Blok M Hub");
  assert.equal(store.get("zeta-selected-city-v1"), "Menteng, Jakarta Pusat");
  assert.equal(readSavedCity(), "Blok M Hub");
});

test("belum ada preferensi -> readSavedCity null, sudah ada -> nilainya", () => {
  mockLocalStorage();
  assert.equal(readSavedCity(), null);
  mockLocalStorage({ [CITY_STORAGE_KEY]: "Blok M Hub" });
  assert.equal(readSavedCity(), "Blok M Hub");
  mockLocalStorage({ [CITY_STORAGE_KEY]: "" });
  assert.equal(readSavedCity(), null);
});
