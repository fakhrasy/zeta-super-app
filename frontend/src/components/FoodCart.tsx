import { DeliveryLocation } from "./DeliveryLocation";
import { useDeliveryLocation } from "../utils/useDeliveryLocation";
import { storePoint } from "../utils/inventory";
import { rideDistance, validateRide } from "../utils/locations";
import React, { useEffect, useMemo, useState } from "react";
import { UtensilsCrossed } from "lucide-react";
import type { MenuItem, UnifiedOrder, UserProfile } from "../types";
import { FoodCartItem, foodGroups } from "../utils/foodCart";
import { Voucher, voucherDiscount } from "../utils/operations";
import { serverState } from "../utils/server";
import {
  findCheckoutGroup,
  formatPaymentCountdown,
  paymentRemainingMs,
} from "../utils/cart";
import {
  payOrderById,
  payOrdersSequentially,
} from "../hooks/useOrderActions";
import {
  formatRupiah as rp,
  calculateFare,
  generateBookingCode,
} from "../utils/pricing";

/** Hitung mundur batas bayar 30 menit satu pesanan (berdetak tiap detik). */
const FoodPaymentCountdown: React.FC<{ order: UnifiedOrder }> = ({ order }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const remaining = paymentRemainingMs(order, now);
  return <span>{formatPaymentCountdown(remaining)}</span>;
};
export function FoodCart({
  items,
  menu,
  user,
  vouchers,
  onQuantity,
  onCheckout,
  onBrowseFood,
}: {
  items: FoodCartItem[];
  menu: MenuItem[];
  user: UserProfile | null;
  vouchers: Voucher[];
  onQuantity: (id: string, q: number) => void;
  onCheckout: (o: UnifiedOrder, storeId: string) => Promise<boolean | undefined>;
  /** Dipanggil saat pengguna menekan "Lihat Menu Makanan" di empty state. */
  onBrowseFood?: () => void;
}) {
  const location = useDeliveryLocation(user?.id || "guest");
  const [method, setMethod] = useState<UnifiedOrder["paymentMethod"]>("qris");
  const [address, setAddress] = useState(user?.address || "");
  const [notes, setNotes] = useState("");
  const [voucherIds, setVoucherIds] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  // Layar sukses checkout gabungan: kode grup + pesanan-pesanan hasil
  // split server (satu per resto), disinkronkan dari snapshot server.
  const [foodSuccessCode, setFoodSuccessCode] = useState("");
  const [foodSuccessOrders, setFoodSuccessOrders] = useState<
    UnifiedOrder[] | null
  >(null);
  const [isPayingAllFood, setIsPayingAllFood] = useState(false);
  const [payingFoodOrderId, setPayingFoodOrderId] = useState<string | null>(
    null,
  );
  const [foodPayError, setFoodPayError] = useState("");
  const [foodPayInfo, setFoodPayInfo] = useState("");
  const groups = foodGroups(
    items.map((x) => ({
      ...x,
      item: menu.find((m) => m.id === x.item.id) || x.item,
    })),
  );
  // Ringkasan per grup resto (subtotal + ongkir + voucher grup itu) —
  // dipakai kartu grup, tombol checkout gabungan, dan pembuatan order.
  const groupSummaries = groups.map((g) => {
    const subtotal = g.items.reduce(
      (n, x) => n + x.quantity * x.item.price,
      0,
    );
    const restaurant = storePoint(g.id, g.name);
    const distance = location.point
      ? rideDistance(restaurant, location.point)
      : NaN;
    const invalid = location.point
      ? validateRide(restaurant, location.point, location.ready)
      : "Pilih lokasi pengantaran dahulu.";
    const delivery = Number.isFinite(distance)
      ? calculateFare("food", distance)
      : 0;
    const total = subtotal + delivery;
    const eligible = vouchers.filter(
      (v) => voucherDiscount(v, user?.id || "", [g.id], total) > 0,
    );
    const selected = eligible.find((v) => v.id === voucherIds[g.id]);
    const discount = selected
      ? voucherDiscount(selected, user?.id || "", [g.id], total)
      : 0;
    return {
      group: g,
      subtotal,
      restaurant,
      distance,
      invalid,
      delivery,
      total,
      eligible,
      selected,
      discount,
      /** Total yang dibayar untuk resto ini (setelah voucher grup). */
      payable: total - discount,
    };
  });
  const combinedTotal = groupSummaries.reduce(
    (n, s) => n + s.payable,
    0,
  );

  // Penetapan voucher per pesanan di layar sukses: voucher yang dipilih
  // untuk resto itu (voucherIds keyed by resto id), bila masih berlaku
  // untuk tarif pesanan itu (voucherDiscount = cerminan aturan server:
  // voucher toko hanya bila storeIds == [toko voucher], minimum, belum
  // dipakai, belum kedaluwarsa). Satu voucher hanya untuk satu pesanan —
  // voucher sekali pakai; pesanan pertama yang mengklaim menang. Dipakai
  // tampilan total DAN pembayaran, supaya yang ditampilkan = yang ditagih.
  const foodVoucherByOrder = useMemo(() => {
    const map = new Map<string, string>();
    const claimed = new Set<string>();
    for (const o of foodSuccessOrders ?? []) {
      if (o.paymentState !== "pending" || o.status === "cancelled") continue;
      const storeId = o.storeIds?.[0];
      const v = storeId
        ? vouchers.find((x) => x.id === voucherIds[storeId])
        : undefined;
      if (!v || claimed.has(v.id)) continue;
      if (
        voucherDiscount(v, user?.id || "", o.storeIds ?? [], o.fare) <= 0
      )
        continue;
      claimed.add(v.id);
      map.set(o.id, v.id);
    }
    return map;
  }, [foodSuccessOrders, voucherIds, vouchers, user?.id]);

  /** Tarif yang benar-benar ditagih untuk satu pesanan: fare server
   * dikurangi diskon vouchernya (bila ada); pesanan yang sudah dibayar
   * memakai fare-nya apa adanya (server sudah memotong diskon di situ). */
  const foodOrderPayable = (order: UnifiedOrder): number => {
    if (order.paymentState !== "pending") return order.fare || 0;
    const vid = foodVoucherByOrder.get(order.id);
    if (!vid) return order.fare || 0;
    const v = vouchers.find((x) => x.id === vid);
    if (!v) return order.fare || 0;
    return (
      (order.fare || 0) -
      voucherDiscount(v, user?.id || "", order.storeIds ?? [], order.fare)
    );
  };

  // Saat layar sukses terbuka, ikuti pembaruan snapshot server: bila
  // server memecah pesanan multi-resto, saudaranya bisa tiba lewat
  // polling 4 detik setelah patch pertama. Bila layar sukses sudah
  // memegang daftar pesanan (jalur fallback per resto — tiap pesanan
  // berkode sendiri tanpa groupId), sinkronkan dari kode-kode itu;
  // bila belum, cari grup lewat kode gabungan.
  useEffect(() => {
    if (!foodSuccessCode) return;
    const sync = () => {
      const orders = serverState().data["zeta-orders-v2"] as
        | UnifiedOrder[]
        | undefined;
      const knownCodes = (foodSuccessOrders ?? []).map((o) => o.code);
      const group =
        knownCodes.length > 0
          ? (orders ?? [])
              .filter((o) => knownCodes.includes(o.code))
              .sort(
                (a, b) =>
                  knownCodes.indexOf(a.code) - knownCodes.indexOf(b.code),
              )
          : findCheckoutGroup(orders, foodSuccessCode);
      if (group.length > 0) {
        setFoodSuccessOrders((prev) =>
          JSON.stringify(prev) === JSON.stringify(group) ? prev : group,
        );
      }
    };
    sync();
    window.addEventListener("zeta-server-data", sync);
    return () => window.removeEventListener("zeta-server-data", sync);
  }, [foodSuccessCode, foodSuccessOrders]);

  // Order satu resto (jalur lama — dipakai sebagai fallback bila request
  // gabungan gagal). Item membawa productId supaya server mencocokkan
  // menu secara pasti (bukan hanya nama).
  const buildGroupOrder = (s: (typeof groupSummaries)[number]): UnifiedOrder => ({
    id: crypto.randomUUID(),
    code: generateBookingCode("FOOD"),
    type: "food",
    title: `ZetaFood: ${s.group.name}`,
    storeIds: [s.group.id],
    pickupLocation: s.group.name,
    destinationLocation: address.trim(),
    pickupCoordinates: s.restaurant,
    destinationCoordinates: location.point!,
    distanceKm: s.distance,
    fare: s.total,
    status: "pending",
    createdAt: new Date().toISOString(),
    customerName: user?.name || "",
    customerPhone: user?.phone || "",
    paymentMethod: method,
    voucherId: s.selected?.id,
    notes: notes.trim(),
    foodDetails: {
      restaurantName: s.group.name,
      items: s.group.items.map((x) => ({
        name: x.item.name,
        quantity: x.quantity,
        price: x.item.price,
        productId: x.item.id,
      })),
    },
  });

  // SATU request berisi semua item dari semua grup resto, dengan storeIds
  // = semua id resto (KONTRAK: server menghapus penolakan 422 multi-resto
  // dan memecah jadi satu order per resto seperti split market).
  const buildCombinedOrder = (): UnifiedOrder => ({
    id: crypto.randomUUID(),
    code: generateBookingCode("FOOD"),
    type: "food",
    title: `ZetaFood: ${groups.length} resto`,
    storeIds: groups.map((g) => g.id),
    pickupLocation: groups[0].name,
    destinationLocation: address.trim(),
    pickupCoordinates: groupSummaries[0].restaurant,
    destinationCoordinates: location.point!,
    distanceKm: Math.max(...groupSummaries.map((s) => s.distance)),
    fare: groupSummaries.reduce((n, s) => n + s.total, 0),
    status: "pending",
    createdAt: new Date().toISOString(),
    customerName: user?.name || "",
    customerPhone: user?.phone || "",
    paymentMethod: method,
    notes: notes.trim(),
    foodDetails: {
      restaurantName: `${groups.length} resto`,
      items: groupSummaries.flatMap((s) =>
        s.group.items.map((x) => ({
          name: x.item.name,
          quantity: x.quantity,
          price: x.item.price,
          productId: x.item.id,
        })),
      ),
    },
  });

  const handleCombinedCheckout = async () => {
    if (isCheckingOut) return;
    if (!address.trim()) {
      setError("Isi alamat pengantaran dahulu.");
      return;
    }
    const blocked = groupSummaries.find((s) => s.invalid);
    if (blocked) {
      setError(blocked.invalid);
      return;
    }
    if (
      groupSummaries.some((s) =>
        s.group.items.some(
          (x) => x.quantity > x.item.stock || x.item.stock < 1,
        ),
      )
    ) {
      setError("Stok berubah. Sesuaikan jumlah makanan dahulu.");
      return;
    }
    setError("");
    setIsCheckingOut(true);
    const combined = buildCombinedOrder();
    let ok = false;
    try {
      ok = (await onCheckout(combined, groups[0].id)) === true;
    } catch {
      ok = false;
    }
    if (ok) {
      // AppModals sudah menghapus grup resto pertama dari keranjang;
      // hapus grup-grup sisanya supaya keranjang bersih.
      for (const s of groupSummaries.slice(1))
        for (const x of s.group.items) onQuantity(x.item.id, 0);
      setIsCheckingOut(false);
      // Layar sukses grup bila checkout ini berisi >1 resto (saudara
      // split menyusul lewat polling bila belum tiba). Satu resto tetap
      // memakai modal bayar otomatis seperti sebelumnya.
      if (groups.length > 1) {
        setFoodSuccessCode(combined.code);
        const snap = findCheckoutGroup(
          serverState().data["zeta-orders-v2"] as UnifiedOrder[] | undefined,
          combined.code,
        );
        if (snap.length > 0) setFoodSuccessOrders(snap);
      }
      return;
    }
    // Request gabungan gagal — tetapi patch server BISA saja sudah
    // berhasil sementara flush-nya yang gagal (handleCreateOrder
    // mengembalikan false setelah setOrders). Cek snapshot dulu: bila
    // grup pesanan sudah ada, JANGAN retry per resto (hindari duplikat)
    // — tampilkan layar sukses grup.
    const existing = findCheckoutGroup(
      serverState().data["zeta-orders-v2"] as UnifiedOrder[] | undefined,
      combined.code,
    );
    if (existing.length > 0) {
      // Keranjang belum dibersihkan (wrapper onCheckout tidak jalan saat
      // flush gagal) — bersihkan semua grup resto.
      for (const s of groupSummaries)
        for (const x of s.group.items) onQuantity(x.item.id, 0);
      setIsCheckingOut(false);
      setFoodSuccessCode(combined.code);
      setFoodSuccessOrders(existing);
      return;
    }
    // Fallback: request gabungan gagal — checkout per resto seperti
    // perilaku lama, satu grup demi satu grup.
    const createdCodes: string[] = [];
    for (const s of groupSummaries) {
      const single = buildGroupOrder(s);
      let done = false;
      try {
        done = (await onCheckout(single, s.group.id)) === true;
      } catch {
        done = false;
      }
      if (!done) {
        // Sama seperti di atas: pesanan bisa saja sudah tercipta di
        // server walau flush gagal — cek snapshot sebelum menyatakan
        // gagal, supaya retry tidak menduplikasi resto ini.
        const snap = findCheckoutGroup(
          serverState().data["zeta-orders-v2"] as UnifiedOrder[] | undefined,
          single.code,
        );
        if (snap.length > 0) {
          createdCodes.push(single.code);
          continue;
        }
        setIsCheckingOut(false);
        setError(
          "Sebagian pesanan gagal dibuat. Grup resto yang tersisa masih di keranjang — coba lagi.",
        );
        return;
      }
      createdCodes.push(single.code);
    }
    // Fallback berhasil: tampilkan layar sukses grup + "Bayar semua"
    // (sebelumnya tidak pernah dipanggil — pengguna tidak punya jalan
    // bayar selain modal bayar per resto yang tertimpa-timpa).
    setIsCheckingOut(false);
    setFoodSuccessCode(combined.code);
    const snapOrders = serverState().data["zeta-orders-v2"] as
      | UnifiedOrder[]
      | undefined;
    const created = (snapOrders ?? []).filter((o) =>
      createdCodes.includes(o.code),
    );
    if (created.length > 0) setFoodSuccessOrders(created);
  };

  // Bayar satu pesanan food dari layar sukses (metode yang dipilih di
  // keranjang), lewat alur bayar yang sama (POST /api/pay) — dengan
  // voucher yang dipilih untuk resto itu, supaya yang ditagih sama
  // dengan total setelah diskon yang ditampilkan.
  const payFoodOrder = async (order: UnifiedOrder) => {
    if (!user || payingFoodOrderId || isPayingAllFood) return;
    setPayingFoodOrderId(order.id);
    setFoodPayError("");
    setFoodPayInfo("");
    const vid = foodVoucherByOrder.get(order.id);
    const r = await payOrderById(order.id, method, user, vid);
    setPayingFoodOrderId(null);
    if (!r.success) {
      setFoodPayError(
        `Pembayaran ${order.code} gagal${r.error ? `: ${r.error}` : ""}.`,
      );
      return;
    }
    // Voucher dipilih untuk resto ini tapi tidak bisa dipakai (mis.
    // sudah dipakai / di bawah minimum) — pesanan dibayar penuh, beri tahu.
    if (voucherIds[order.storeIds?.[0] ?? ""] && !vid)
      setFoodPayInfo(
        `Pesanan ${order.code} dibayar tanpa voucher — voucher yang dipilih tidak berlaku untuk pesanan ini.`,
      );
  };

  // "Bayar semua": bayar tiap pesanan food yang belum dibayar secara
  // berurutan, masing-masing dengan voucher restonya (bila ada);
  // pesanan tanpa voucher yang cocok dibayar penuh dan dilaporkan;
  // bila penerapan voucher satu pesanan gagal, pesanan lain tetap
  // dibayar dan yang gagal dilaporkan — jangan gagalkan semuanya.
  const payAllFood = async () => {
    if (!user || isPayingAllFood) return;
    const unpaid = (foodSuccessOrders ?? []).filter(
      (o) => o.paymentState === "pending" && o.status !== "cancelled",
    );
    if (unpaid.length === 0) return;
    setIsPayingAllFood(true);
    setFoodPayError("");
    setFoodPayInfo("");
    // Pesanan yang restonya dipilihkan voucher tapi voucher itu tidak
    // kebagian / tidak berlaku untuk tarifnya: dibayar tanpa voucher.
    const noVoucherCodes = unpaid
      .filter(
        (o) =>
          voucherIds[o.storeIds?.[0] ?? ""] &&
          !foodVoucherByOrder.has(o.id),
      )
      .map((o) => o.code);
    const res = await payOrdersSequentially(
      unpaid.map((o) => o.id),
      method,
      user,
      {
        voucherIdFor: (id) => foodVoucherByOrder.get(id),
        continueOnError: true,
      },
    );
    setIsPayingAllFood(false);
    if (noVoucherCodes.length > 0)
      setFoodPayInfo(
        `Pesanan ${noVoucherCodes.join(", ")} dibayar tanpa voucher — voucher yang dipilih tidak berlaku untuk pesanan itu (sudah dipakai / di bawah minimum / kedaluwarsa).`,
      );
    if (res.failed.length > 0) {
      const failedCodes = res.failed.map(
        (f) =>
          (foodSuccessOrders ?? []).find((o) => o.id === f.orderId)?.code ??
          "pesanan",
      );
      setFoodPayError(
        `Pembayaran gagal untuk: ${failedCodes.join(", ")}${res.failed[0]?.error ? ` (${res.failed[0].error})` : ""}. ` +
          (res.paid.length > 0
            ? `${res.paid.length} pesanan sudah dibayar; yang gagal bisa dibayar satu per satu.`
            : "Pesanan lainnya belum dibayar — coba bayar satu per satu."),
      );
    }
  };
  // Layar sukses checkout gabungan: semua pesanan food segrup, tiap
  // pesanan punya tombol bayar sendiri + hitung mundur, plus "Bayar semua".
  if (foodSuccessCode) {
    const orders = foodSuccessOrders ?? [];
    const unpaid = orders.filter(
      (o) => o.paymentState === "pending" && o.status !== "cancelled",
    );
    // Total grup = jumlah tarif yang benar-benar ditagih (fare dikurangi
    // diskon voucher tiap pesanan) — sama dengan yang dibayar.
    const groupTotal = orders.reduce((n, o) => n + foodOrderPayable(o), 0);
    return (
      <div className="ops z-food-cart">
        <h2>
          Pesanan dibuat —{" "}
          {orders.length > 0
            ? `${orders.length} pesanan, satu per resto`
            : "menyiapkan pesanan…"}
        </h2>
        <p>
          Makanan dipisah per resto, masing-masing dengan ongkir dan status
          sendiri. Bayar tiap pesanan sebelum batas 30 menitnya habis.
        </p>
        {orders.length > 0 && (
          <p>
            Total grup: <strong>{rp(groupTotal)}</strong>
          </p>
        )}
        {unpaid.length > 0 ? (
          <button
            type="button"
            className="z-food-checkout"
            disabled={isPayingAllFood}
            onClick={payAllFood}
          >
            {isPayingAllFood
              ? "Membayar pesanan…"
              : `Bayar semua · ${rp(unpaid.reduce((n, o) => n + foodOrderPayable(o), 0))}${
                  unpaid.length < orders.length
                    ? ` (${unpaid.length} tersisa)`
                    : ""
                }`}
          </button>
        ) : orders.length > 0 ? (
          <p>
            <strong>Semua pesanan sudah dibayar ✓</strong>
          </p>
        ) : null}
        {foodPayInfo && (
          <p role="status" className="ops-notice">
            {foodPayInfo}
          </p>
        )}
        {foodPayError && (
          <p role="alert" className="ops-notice">
            {foodPayError}
          </p>
        )}
        {orders.length === 0 ? (
          <p>Menyiapkan pesanan…</p>
        ) : (
          orders.map((o, i) => (
            <section className="ops-card" key={o.id}>
              <h3>
                Pesanan {o.groupIndex ?? i + 1} dari{" "}
                {o.groupCount ?? orders.length} ·{" "}
                {o.foodDetails?.restaurantName || o.pickupLocation}
              </h3>
              <p>
                {o.code}
                {o.foodDetails?.items?.length
                  ? ` · ${o.foodDetails.items
                      .map((it) => `${it.name} × ${it.quantity}`)
                      .join(" · ")}`
                  : ""}
              </p>
              <div className="ops-toolbar">
                <dl className="ops-summary">
                  {(o.fare || 0) > foodOrderPayable(o) && (
                    <div>
                      <dt>Diskon voucher</dt>
                      <dd className="ops-summary-discount">
                        -{rp((o.fare || 0) - foodOrderPayable(o))}
                      </dd>
                    </div>
                  )}
                  <div className="ops-summary-total">
                    <dt>Total yang dibayar</dt>
                    <dd>{rp(foodOrderPayable(o))}</dd>
                  </div>
                </dl>
                {o.paymentState === "pending" ? (
                  <span>
                    Sisa waktu bayar <FoodPaymentCountdown order={o} />
                  </span>
                ) : (
                  <span>
                    {o.paymentState === "paid"
                      ? "Sudah dibayar"
                      : o.paymentState === "cod"
                        ? "COD — bayar saat terima"
                        : "Menunggu bayar"}
                  </span>
                )}
                {o.paymentState === "pending" &&
                  o.status !== "cancelled" && (
                    <button
                      type="button"
                      className="z-food-checkout"
                      disabled={
                        payingFoodOrderId === o.id || isPayingAllFood
                      }
                      onClick={() => payFoodOrder(o)}
                    >
                      {payingFoodOrderId === o.id
                        ? "Membayar…"
                        : `Bayar ${rp(foodOrderPayable(o))}`}
                    </button>
                  )}
              </div>
            </section>
          ))
        )}
        <button
          type="button"
          onClick={() => {
            setFoodSuccessCode("");
            setFoodSuccessOrders(null);
            setFoodPayError("");
            setFoodPayInfo("");
          }}
        >
          Selesai &amp; Lanjut
        </button>
      </div>
    );
  }

  return (
    <div className="ops z-food-cart">
      <h2>Keranjang Pesanan Makanan</h2>
      <p>
        Makanan dikelompokkan per restoran. Setiap restoran memiliki pesanan dan
        ongkir sendiri.
      </p>
      {!items.length ? (
        /* Empty state: dibuat sejajar dengan empty state keranjang belanja
           (ikon + judul + teks + tombol, konten di tengah panel) supaya
           panel setinggi modal tidak menyisakan area putih kosong yang
           tinggi dengan teks menempel di atas. */
        <div className="flex min-h-[320px] flex-col items-center justify-center px-4 py-10 text-center sm:min-h-[420px]">
          <div className="w-24 h-24 rounded-full bg-[var(--accent-soft)] text-[var(--brand)] flex items-center justify-center mb-4">
            <UtensilsCrossed className="w-12 h-12" />
          </div>
          <h3 className="text-lg font-bold text-slate-900 mb-1">
            Keranjang makanan masih kosong
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mb-6 leading-relaxed">
            Tambahkan menu dari halaman Makanan — makanan dikelompokkan per
            restoran, masing-masing dengan ongkir sendiri.
          </p>
          {onBrowseFood && (
            <button
              type="button"
              onClick={onBrowseFood}
              className="px-8 py-2.5 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white font-bold text-xs uppercase tracking-wider rounded-xs shadow-sm transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
            >
              Lihat Menu Makanan
            </button>
          )}
        </div>
      ) : (
        <>
          <DeliveryLocation location={location} />
          <label>
            Detail alamat pengantaran
            <textarea
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Alamat lengkap penerima makanan"
              required
            />
          </label>
          <div className="ops-form">
            <label>
              Metode pembayaran makanan
              <select
                value={method}
                onChange={(e) =>
                  setMethod(e.target.value as UnifiedOrder["paymentMethod"])
                }
              >
                <option value="qris">QRIS</option>
                <option value="transfer">Transfer Bank</option>
                <option value="cod">Bayar di tempat (COD)</option>
                <option value="zetapay">ZetaPay</option>
              </select>
            </label>
            <label>
              Catatan untuk restoran
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="tidak pedas"
              />
            </label>
          </div>
          {error && (
            <p role="alert" className="ops-notice">
              {error}
            </p>
          )}
          {groupSummaries.map((s) => {
            const {
              group: g,
              subtotal,
              invalid,
              delivery,
              total,
              eligible,
              selected,
              discount,
            } = s;
            return (
              <section className="ops-card" key={g.id}>
                <h3>{g.name}</h3>
                {invalid && (
                  <p role="alert" className="z-route-warning">
                    {invalid}
                  </p>
                )}
                {g.items.map(({ item, quantity }) => (
                  <div className="z-food-line" key={item.id}>
                    {item.imageUrl && (
                      <img src={item.imageUrl} alt={item.name} />
                    )}
                    <div>
                      <strong>{item.name}</strong>
                      <p>
                        {rp(item.price)} · Stok {item.stock}
                      </p>
                      <label>
                        Jumlah {item.name}
                        <input
                          type="number"
                          min="1"
                          max={item.stock}
                          step="1"
                          value={quantity}
                          onChange={(e) =>
                            onQuantity(item.id, Number(e.target.value))
                          }
                        />
                      </label>
                      <button
                        type="button"
                        className="ops-danger"
                        onClick={() => onQuantity(item.id, 0)}
                      >
                        Hapus {item.name}
                      </button>
                    </div>
                    <strong>{rp(item.price * quantity)}</strong>
                  </div>
                ))}
                <label>
                  Voucher {g.name}
                  <select
                    value={selected?.id || ""}
                    onChange={(e) =>
                      setVoucherIds((old) => ({
                        ...old,
                        [g.id]: e.target.value,
                      }))
                    }
                  >
                    <option value="">Tanpa voucher</option>
                    {eligible.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.code} · {rp(v.amount)}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="ops-toolbar">
                  <dl className="ops-summary">
                    <div>
                      <dt>Subtotal makanan</dt>
                      <dd>{rp(subtotal)}</dd>
                    </div>
                    <div>
                      <dt>Ongkir pengantaran</dt>
                      <dd>{rp(delivery)}</dd>
                    </div>
                    {discount > 0 && (
                      <div>
                        <dt>Diskon voucher</dt>
                        <dd className="ops-summary-discount">
                          -{rp(discount)}
                        </dd>
                      </div>
                    )}
                    <div className="ops-summary-total">
                      <dt>Total yang dibayar</dt>
                      <dd>{rp(total - discount)}</dd>
                    </div>
                  </dl>
                </div>
              </section>
            );
          })}
          {/* v2.6.24 — checkout multi-resto sekali jalan: SATU tombol
              membuat satu pesanan per resto (server memecah request
              gabungan seperti split market). Bila request gabungan gagal,
              checkout per resto (perilaku lama) dipakai sebagai fallback. */}
          <section className="ops-card">
            <h3>Checkout semua resto</h3>
            <p>
              Satu ketukan membuat satu pesanan per resto — masing-masing
              dengan ongkir dan pembayaran sendiri.
            </p>
            <dl className="ops-summary">
              {groupSummaries.map((s) => (
                <div key={s.group.id}>
                  <dt>{s.group.name}</dt>
                  <dd>{rp(s.payable)}</dd>
                </div>
              ))}
              <div className="ops-summary-total">
                <dt>Total grup ({groups.length} resto)</dt>
                <dd>{rp(combinedTotal)}</dd>
              </div>
            </dl>
            <button
              type="button"
              className="z-food-checkout"
              disabled={isCheckingOut}
              onClick={handleCombinedCheckout}
            >
              {isCheckingOut
                ? "Membuat pesanan…"
                : `Buat Pesanan (${groups.length} resto) · ${rp(combinedTotal)}`}
            </button>
          </section>
        </>
      )}
    </div>
  );
}
