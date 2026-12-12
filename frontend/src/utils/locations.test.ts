import { test } from "node:test";
import assert from "node:assert/strict";
import { rideDistance, validateRide, photonPoints } from "./locations";
import { LOCAL_PLACES, searchLocalPlaces } from "./locations";
import { unreadCount } from "./chat";
const origin = { lat: 0, lng: 110 };
const atKm = (km: number) => ({
  lat: km / (((6371 * Math.PI) / 180) * 1.3),
  lng: 110,
});
test("ride limit uses unrounded coordinates and blocks routes above 30km", () => {
  assert.ok(rideDistance(origin, atKm(29.999)) < 30);
  assert.equal(validateRide(origin, atKm(29.999)), "");
  assert.match(validateRide(origin, atKm(30.001)), /30 km/);
  assert.match(validateRide(origin, origin), /berbeda/);
  assert.match(validateRide(origin, atKm(2), false), /Pilih hasil/);
  assert.match(validateRide(origin, { lat: NaN, lng: 110 }), /tidak valid/);
});
test("Indonesian location parsing excludes foreign and malformed results", () => {
  const feature = (code: string, coords: number[]) => ({
    properties: { countrycode: code, name: "Tempat", city: "Bandung" },
    geometry: { type: "Point", coordinates: coords },
  });
  const results = photonPoints({
    features: [
      feature("ID", [107.6, -6.9]),
      feature("SG", [103, 1]),
      feature("ID", [NaN, 0]),
    ],
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].lng, 107.6);
  assert.equal(results[0].lat, -6.9);
});
test("unread counts include incoming photos but exclude own messages; reading clears count", () => {
  const c = {
    id: "t",
    members: ["a", "b"],
    messages: [
      { id: "1", sender: "b", text: "Hai", at: "2026-10-21" },
      { id: "2", sender: "a", text: "Ya", at: "2026-10-21" },
      { id: "3", sender: "b", text: "", image: "photo", at: "2026-10-21" },
    ],
  };
  assert.equal(unreadCount(c, "a", 0), 2);
  assert.equal(unreadCount(c, "a", 1), 1);
  assert.equal(unreadCount(c, "a", 3), 0);
  assert.equal(unreadCount(c, "admin", 0), 3);
});

import { isWithinLocalLimit } from "./locations";
test("local shipping accepts 30km exactly but rejects invalid and over-limit distances", () => {
  assert.equal(isWithinLocalLimit(30), true);
  assert.equal(isWithinLocalLimit(0.5), true);
  for (const d of [30.0001, 155.5, 0, -1, NaN, Infinity])
    assert.equal(isWithinLocalLimit(d), false);
});

test("local place fallback finds known Jakarta places without network", () => {
  // Semua entri punya nama, alamat, dan koordinat valid di sekitar Jakarta.
  assert.ok(LOCAL_PLACES.length >= 10);
  for (const p of LOCAL_PLACES) {
    assert.ok((p.name || "").length > 0);
    assert.ok((p.address || "").length > 0);
    assert.ok(Number.isFinite(p.lat) && p.lat > -6.5 && p.lat < -6.0);
    assert.ok(Number.isFinite(p.lng) && p.lng > 106.5 && p.lng < 107.0);
  }
  const names = (ps: { name?: string }[]) => ps.map((p) => p.name || "");
  assert.ok(names(searchLocalPlaces("grand indonesia")).includes("Grand Indonesia Mall"));
  assert.ok(names(searchLocalPlaces("MONAS")).includes("Monumen Nasional (Monas)"));
  assert.ok(names(searchLocalPlaces("tebet")).includes("Tebet Eco Park"));
  // Kata pengisi ("Jakarta") tidak menggagalkan pencarian.
  assert.ok(names(searchLocalPlaces("grand indonesia mall jakarta")).includes("Grand Indonesia Mall"));
  // "stasiun" mengembalikan beberapa stasiun, bukan kosong.
  assert.ok(searchLocalPlaces("stasiun").length >= 3);
  assert.ok(searchLocalPlaces("stasiun").every((p) => (p.name || "").toLowerCase().includes("stasiun")));
  // Tidak ada yang cocok -> kosong (bukan error).
  assert.deepEqual(searchLocalPlaces("xyzqqq tidak ada"), []);
  assert.deepEqual(searchLocalPlaces("zx"), []);
});
