import { test } from "node:test";
import assert from "node:assert/strict";
import { seedEmptyStores, scopedCatalog, canManageProduct } from "./inventory";
import { INITIAL_DEMO_ACCOUNTS, toUserProfile } from "./auth";
const base = toUserProfile(INITIAL_DEMO_ACCOUNTS[1]);
const a = { ...base, id: "a", storeId: "a", storeType: "food" as const },
  b = { ...base, id: "b", storeId: "b", storeType: "food" as const },
  r = { ...base, id: "r", storeId: "r", storeType: "retail" as const };
test("every empty demo store receives three stable products without overwriting existing stock", () => {
  const x = seedEmptyStores([a, b, r], [], []);
  assert.equal(x.food.length, 6);
  assert.equal(x.retail.length, 3);
  x.food[0].stock = 1;
  const y = seedEmptyStores([a, b, r], x.food, x.retail);
  assert.equal(y.food.length, 6);
  assert.equal(y.food[0].stock, 1);
  assert.equal(new Set(y.food.map((x) => x.id)).size, 6);
});
test("merchant catalog and edits cannot cross store IDs; admin sees all", () => {
  const x = seedEmptyStores([a, b, r], [], []);
  assert.equal(scopedCatalog(a, x.food).length, 3);
  assert.ok(scopedCatalog(a, x.food).every((x) => x.restaurantId === "a"));
  assert.equal(scopedCatalog(a, x.retail).length, 0);
  assert.equal(canManageProduct(b, x.food[0]), false);
  const admin = { ...base, role: "admin" as const };
  assert.equal(canManageProduct(admin, x.food[0]), true);
  assert.equal(scopedCatalog(admin, x.food).length, 6);
});
