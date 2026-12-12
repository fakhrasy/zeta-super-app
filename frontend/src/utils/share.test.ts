import test from "node:test";
import assert from "node:assert/strict";
import { shareProductLink } from "./share.ts";

const URL = "https://zetaapp.my.id/belanja";

function mockNavigator(nav: unknown) {
  Object.defineProperty(globalThis, "navigator", {
    value: nav,
    configurable: true,
    writable: true,
  });
}

test("clipboard berhasil -> 'copied' dan URL yang disalin benar", async () => {
  let copied = "";
  mockNavigator({
    clipboard: { writeText: async (t: string) => void (copied = t) },
  });
  assert.equal(await shareProductLink(URL, "Kopi Tubruk"), "copied");
  assert.equal(copied, URL);
});

test("clipboard gagal -> Web Share dipakai -> 'shared'", async () => {
  let shared: unknown = null;
  mockNavigator({
    clipboard: { writeText: async () => { throw new Error("denied"); } },
    share: async (d: unknown) => void (shared = d),
  });
  assert.equal(await shareProductLink(URL, "Kopi Tubruk"), "shared");
  assert.equal((shared as { url: string }).url, URL);
});

test("pengguna menutup lembar berbagi -> 'cancelled', bukan error", async () => {
  const abort = new DOMException("Share canceled", "AbortError");
  mockNavigator({
    clipboard: undefined,
    share: async () => {
      throw abort;
    },
  });
  assert.equal(await shareProductLink(URL, "Kopi Tubruk"), "cancelled");
});

test("tidak ada clipboard maupun share -> melempar Error", async () => {
  mockNavigator({});
  await assert.rejects(shareProductLink(URL, "Kopi Tubruk"), /tidak mendukung/);
});

test("clipboard gagal dan share gagal -> melempar Error", async () => {
  mockNavigator({
    clipboard: { writeText: async () => { throw new Error("denied"); } },
    share: async () => { throw new Error("gagal"); },
  });
  await assert.rejects(shareProductLink(URL, "Kopi Tubruk"), /Berbagi gagal/);
});
