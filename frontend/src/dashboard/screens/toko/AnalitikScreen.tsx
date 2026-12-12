/**
 * Analitik & reputasi toko — Fase 3 + Fase 4 (skor performa, kecepatan
 * masak, target penjualan).
 * Ringkasan penjualan, tren, terlaris, per kategori, tingkat pembatalan,
 * pelanggan setia & baru vs repeat, jam sibuk. Skor performa dihitung
 * transparan dari data asli (rumus tertulis di layar).
 */
import React, { useMemo, useState } from "react";
import { ChartCard } from "../../../components/dashboard/ChartCard";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { HeatmapCard } from "../../../components/dashboard/HeatmapCard";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { LeaderboardCard } from "../../../components/dashboard/LeaderboardCard";
import { ProgressBar } from "../../../components/dashboard/ProgressBar";
import { useToast } from "../../../components/dashboard/Toast";
import { formatAngka, formatRupiah } from "../../format";
import {
  bulanIniWib,
  durasiMenit,
  hariIniWib,
  orderItems,
  tambahHariYmd,
  ubahProfilToko,
  useToko,
  wibJam,
  wibYmd,
} from "./helpers";

export const AnalitikScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [targetBaru, setTargetBaru] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const stat = useMemo(() => {
    const hariIni = hariIniWib();
    const kemarin = tambahHariYmd(hariIni, -1);
    const selesai = toko.orders.filter((o) => o.status === "completed");
    const omzet = selesai.reduce((s, o) => s + Number(o.subtotal ?? 0), 0);
    const pesananHariIni = toko.orders.filter((o) => wibYmd(o.createdAt) === hariIni);
    const pesananKemarin = toko.orders.filter((o) => wibYmd(o.createdAt) === kemarin);
    const rataNilai = selesai.length ? omzet / selesai.length : 0;

    // Tren 14 hari (omzet + jumlah pesanan selesai).
    const trenOmzet: Array<{ label: string; value: number }> = [];
    const trenPesanan: Array<{ label: string; value: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const hari = tambahHariYmd(hariIni, -i);
      const hariOrders = selesai.filter((o) => wibYmd(o.createdAt) === hari);
      trenOmzet.push({
        label: hari.slice(5),
        value: hariOrders.reduce((s, o) => s + Number(o.subtotal ?? 0), 0),
      });
      trenPesanan.push({ label: hari.slice(5), value: hariOrders.length });
    }

    // Terlaris + per kategori.
    const perProduk = new Map<string, { nama: string; qty: number; omzet: number }>();
    const perKategori = new Map<string, number>();
    selesai.forEach((o) => {
      orderItems(o).forEach((it) => {
        const cur = perProduk.get(it.productId) ?? { nama: it.name, qty: 0, omzet: 0 };
        cur.qty += it.quantity;
        cur.omzet += it.price * it.quantity;
        perProduk.set(it.productId, cur);
        const kat = String(toko.cariProduk(it.productId)?.category ?? "Lainnya");
        perKategori.set(kat, (perKategori.get(kat) ?? 0) + it.price * it.quantity);
      });
    });
    const terlaris = [...perProduk.entries()]
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 10);

    // Pembatalan.
    const batal = toko.orders.filter((o) => o.status === "cancelled").length;
    const tingkatBatal = toko.orders.length ? (batal / toko.orders.length) * 100 : 0;

    // Pelanggan.
    const perPelanggan = new Map<string, { jumlah: number; belanja: number; pertama: string }>();
    toko.orders.forEach((o) => {
      const id = String(o.customerId ?? "");
      if (!id) return;
      const cur = perPelanggan.get(id) ?? { jumlah: 0, belanja: 0, pertama: wibYmd(o.createdAt) };
      cur.jumlah += 1;
      cur.belanja += Number(o.fare ?? o.subtotal ?? 0);
      const ymd = wibYmd(o.createdAt);
      if (ymd && (!cur.pertama || ymd < cur.pertama)) cur.pertama = ymd;
      perPelanggan.set(id, cur);
    });
    const setia = [...perPelanggan.entries()]
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.jumlah - a.jumlah)
      .slice(0, 10);
    const tujuhHariLalu = tambahHariYmd(hariIni, -6);
    const baru = [...perPelanggan.values()].filter((v) => v.pertama >= tujuhHariLalu).length;
    const repeat = [...perPelanggan.values()].filter((v) => v.jumlah > 1 && v.pertama < tujuhHariLalu).length;

    // Jam sibuk.
    const perJam = new Map<number, number>();
    toko.orders.forEach((o) => {
      const j = wibJam(o.createdAt);
      if (j >= 0) perJam.set(j, (perJam.get(j) ?? 0) + 1);
    });
    const jamSibuk = [...perJam.entries()].map(([hour, value]) => ({ hour, value }));

    // Kecepatan masak (Fase 4): pending -> food_ready (food) / pending -> packed (market).
    const durasi: number[] = [];
    toko.orders.forEach((o) => {
      const target = o.type === "food" ? "food_ready" : "packed";
      const d = durasiMenit(o, "pending", target);
      if (d !== null) durasi.push(d);
    });
    const rataMasak = durasi.length ? durasi.reduce((a, b) => a + b, 0) / durasi.length : null;
    const slaSiap = typeof toko.settings.slaPrepareMinutes === "number" ? (toko.settings.slaPrepareMinutes as number) : 30;
    const tepatWaktu = durasi.length ? durasi.filter((d) => d <= slaSiap).length / durasi.length : null;

    // Skor performa (Fase 4): rating 40 + (1 - tingkat batal) 30 + tepat-waktu masak 30.
    const ratings = toko.orders
      .filter((o) => o.review && typeof o.review.rating === "number")
      .map((o) => Number(o.review.rating));
    const rataRating = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;
    const skorRating = rataRating === null ? null : (rataRating / 5) * 40;
    const skorBatal = (1 - tingkatBatal / 100) * 30;
    const skorWaktu = tepatWaktu === null ? null : tepatWaktu * 30;
    const skor =
      skorRating !== null && skorWaktu !== null
        ? Math.round(skorRating + skorBatal + skorWaktu)
        : null;
    const labelSkor =
      skor === null ? "Belum bisa dihitung" : skor >= 80 ? "Baik" : skor >= 60 ? "Perlu perhatian" : "Buruk";

    // Target penjualan bulan ini (Fase 4).
    const target = typeof toko.user.salesTargetMonthly === "number" ? toko.user.salesTargetMonthly : null;
    const bulanIni = bulanIniWib();
    const realisasiBulanIni = toko.walletTx
      .filter((t) => t.kind === "payout_merchant" && wibYmd(t.createdAt).slice(0, 7) === bulanIni)
      .reduce((s, t) => s + Number(t.amount ?? 0), 0);

    return {
      selesai,
      omzet,
      pesananHariIni,
      pesananKemarin,
      rataNilai,
      trenOmzet,
      trenPesanan,
      terlaris,
      perKategori: [...perKategori.entries()].map(([label, value]) => ({ label, value })),
      tingkatBatal,
      batal,
      setia,
      baru,
      repeat,
      jamSibuk,
      rataMasak,
      durasiCount: durasi.length,
      slaSiap,
      tepatWaktu,
      rataRating,
      skor,
      labelSkor,
      skorRating,
      skorBatal,
      skorWaktu,
      target,
      realisasiBulanIni,
    };
  }, [toko.orders, toko.walletTx, toko.produk, toko.settings, toko.user.salesTargetMonthly]);

  const simpanTarget = async () => {
    const nilai = Number(targetBaru);
    if (!Number.isInteger(nilai) || nilai < 0) {
      toast.error("Target harus bilangan bulat 0 atau lebih (0 = hapus target).");
      return;
    }
    setSibuk(true);
    const ok = await ubahProfilToko(
      toko,
      { salesTargetMonthly: nilai === 0 ? null : nilai },
      nilai === 0 ? "Target penjualan dihapus." : "Target penjualan disimpan.",
      toast,
    );
    setSibuk(false);
    if (ok) setTargetBaru("");
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          label="Jumlah pesanan (selesai)"
          value={formatAngka(stat.selesai.length)}
          subtext={`dari ${formatAngka(toko.orders.length)} pesanan toko`}
        />
        <KpiCard label="Omzet (pesanan selesai)" value={formatRupiah(stat.omzet)} subtext="Jumlah subtotal pesanan selesai" />
        <KpiCard
          label="Rata-rata nilai pesanan"
          value={formatRupiah(stat.rataNilai)}
          subtext="Omzet dibagi pesanan selesai"
        />
        <KpiCard
          label="Pesanan hari ini vs kemarin"
          value={`${formatAngka(stat.pesananHariIni.length)} vs ${formatAngka(stat.pesananKemarin.length)}`}
          subtext="Jumlah pesanan (semua status)"
        />
        <KpiCard
          label="Tingkat pembatalan toko"
          value={`${stat.tingkatBatal.toFixed(1)}%`}
          subtext={`${formatAngka(stat.batal)} dari ${formatAngka(toko.orders.length)} pesanan batal`}
          tone={stat.tingkatBatal > 10 ? "bad" : "brand"}
        />
        <KpiCard
          label="Kecepatan masak rata-rata"
          value={stat.rataMasak === null ? "—" : `${Math.round(stat.rataMasak)} mnt`}
          subtext={
            stat.rataMasak === null
              ? "Belum ada pesanan selesai dengan riwayat status"
              : `dari ${stat.durasiCount} pesanan · SLA ${stat.slaSiap} mnt`
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="Tren penjualan 14 hari — omzet"
          subtitle="Subtotal pesanan selesai per hari"
          data={stat.trenOmzet}
          type="line"
          formatValue={formatRupiah}
        />
        <ChartCard
          title="Tren penjualan 14 hari — jumlah pesanan"
          subtitle="Pesanan selesai per hari"
          data={stat.trenPesanan}
          type="bar"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <LeaderboardCard
          title="Produk & makanan terlaris toko"
          subtitle="Top 10 berdasarkan jumlah terjual"
          rows={stat.terlaris.map((p) => ({
            id: p.id,
            name: p.nama,
            value: `${formatAngka(p.qty)} terjual · ${formatRupiah(p.omzet)}`,
            initials: p.nama.slice(0, 2).toUpperCase(),
          }))}
          emptyTitle="Belum ada penjualan"
          emptyMessage="Produk terlaris akan muncul setelah ada pesanan selesai."
        />
        <ChartCard
          title="Penjualan per kategori"
          subtitle="Omzet pesanan selesai per kategori produk"
          data={stat.perKategori}
          type="bar"
          formatValue={formatRupiah}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <LeaderboardCard
          title="Pelanggan setia & repeat order"
          subtitle="Pembeli paling sering order di toko ini"
          rows={stat.setia.map((p) => ({
            id: p.id,
            name: toko.namaAkun(p.id) ?? p.id,
            value: `${formatAngka(p.jumlah)} order · ${formatRupiah(p.belanja)}`,
            subtitle: `Pelanggan sejak ${p.pertama || "—"}`,
            initials: (toko.namaAkun(p.id) ?? "?").slice(0, 2).toUpperCase(),
          }))}
          emptyTitle="Belum ada pelanggan"
          emptyMessage="Pembeli yang order di toko ini akan muncul di sini."
        />
        <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <h3 className="text-base font-semibold text-[#1A1A1A]">Pelanggan baru vs repeat (7 hari)</h3>
          <p className="mt-0.5 text-sm text-[var(--dash-label)]">
            Baru = pelanggan pertama kali order dalam 7 hari terakhir; repeat = pelanggan lama yang
            order lagi.
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-[var(--dash-page)] p-3">
              <dt className="text-[var(--dash-label)]">Pelanggan baru</dt>
              <dd className="mt-1 text-2xl font-bold">{formatAngka(stat.baru)}</dd>
            </div>
            <div className="rounded-lg bg-[var(--dash-page)] p-3">
              <dt className="text-[var(--dash-label)]">Repeat order</dt>
              <dd className="mt-1 text-2xl font-bold">{formatAngka(stat.repeat)}</dd>
            </div>
          </dl>
          {stat.baru === 0 && stat.repeat === 0 ? (
            <EmptyState title="Belum ada pelanggan 7 hari terakhir" message="Tidak ada order dalam 7 hari terakhir." className="mt-4 border-none py-6" />
          ) : null}
        </section>
      </div>

      <HeatmapCard
        title="Jam sibuk toko"
        subtitle="Jumlah pesanan per jam (WIB)"
        data={stat.jamSibuk}
      />

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h3 className="text-base font-semibold text-[#1A1A1A]">
          Skor performa toko: {stat.skor === null ? "—" : `${stat.skor}/100 · ${stat.labelSkor}`}
        </h3>
        <p className="mt-1 text-sm text-[var(--dash-label)]">
          Rumus: rating rata-rata (maks 40) + tingkat tidak batal (maks 30) + masak tepat waktu
          sesuai SLA (maks 30). Dihitung dari data asli toko ini.
        </p>
        {stat.skor === null ? (
          <EmptyState
            title="Skor belum bisa dihitung"
            message="Butuh ulasan pembeli dan pesanan selesai dengan riwayat status agar skor bisa dihitung."
            className="mt-4 border-none py-6"
          />
        ) : (
          <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-lg bg-[var(--dash-page)] p-3">
              <dt className="text-[var(--dash-label)]">Rating ({stat.rataRating?.toFixed(1) ?? "—"}/5)</dt>
              <dd className="mt-1 text-lg font-bold">{stat.skorRating?.toFixed(0) ?? "—"} / 40</dd>
            </div>
            <div className="rounded-lg bg-[var(--dash-page)] p-3">
              <dt className="text-[var(--dash-label)]">Tidak batal ({(100 - stat.tingkatBatal).toFixed(1)}%)</dt>
              <dd className="mt-1 text-lg font-bold">{stat.skorBatal.toFixed(0)} / 30</dd>
            </div>
            <div className="rounded-lg bg-[var(--dash-page)] p-3">
              <dt className="text-[var(--dash-label)]">
                Masak tepat waktu ({stat.tepatWaktu === null ? "—" : `${Math.round(stat.tepatWaktu * 100)}%`})
              </dt>
              <dd className="mt-1 text-lg font-bold">{stat.skorWaktu?.toFixed(0) ?? "—"} / 30</dd>
            </div>
          </dl>
        )}
      </section>

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h3 className="text-base font-semibold text-[#1A1A1A]">Target penjualan & meter pencapaian</h3>
        {stat.target === null ? (
          <EmptyState
            title="Target penjualan belum diatur"
            message="Pasang target omzet bulanan toko di bawah — meter pencapaian baru muncul setelah target diisi."
            className="mt-4 border-none py-6"
          />
        ) : (
          <div className="mt-4">
            <ProgressBar
              value={stat.realisasiBulanIni}
              target={stat.target}
              formatValue={formatRupiah}
              label="Realisasi bulan ini vs target"
            />
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <input
            type="number"
            min={0}
            step={100000}
            value={targetBaru}
            onChange={(e) => setTargetBaru(e.target.value)}
            placeholder={stat.target === null ? "Target omzet bulanan (Rp)" : `Target saat ini ${formatRupiah(stat.target)} — isi 0 untuk menghapus`}
            aria-label="Target omzet bulanan"
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
          />
          <button
            type="button"
            disabled={sibuk}
            onClick={() => void simpanTarget()}
            className="min-h-11 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {sibuk ? "Menyimpan…" : "Simpan target"}
          </button>
        </div>
      </section>
    </div>
  );
};
