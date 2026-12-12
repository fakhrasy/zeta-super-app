/**
 * Deteksi bonus registrasi di-farming (Fase 4) — akun-akun baru yang
 * dibuat beruntun dalam waktu singkat dari IP atau perangkat yang
 * sama (registeredIp / registeredDevice). Hanya yang tanggal
 * daftarnya bisa diurai yang dihitung; sisanya dijelaskan jujur.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { formatAngka, formatTanggalJam } from "../../format";
import { parseTanggal } from "./helpers";
import { UserDetailDrawer } from "./UserDetailDrawer";

interface Kelompok {
  id: string;
  kunci: string;
  jenis: string;
  akun: Array<{ id: string; nama: string; email: string; dibuat: string | null }>;
}

export const FarmingAdmin: React.FC = () => {
  const { accounts, lastUpdated } = useDashboard();
  const [detailId, setDetailId] = useState<string | null>(null);

  const kelompok: Kelompok[] = useMemo(() => {
    const out: Kelompok[] = [];
    const denganTanggal = accounts
      .map((a) => ({ a, d: parseTanggal(a.createdAt) }))
      .filter((x): x is { a: (typeof accounts)[number]; d: Date } => x.d !== null)
      .sort((x, y) => x.d.getTime() - y.d.getTime());

    // Kelompokkan per IP: ≥3 akun dalam 24 jam.
    const perIp = new Map<string, typeof denganTanggal>();
    for (const x of denganTanggal) {
      const ip = String(x.a.registeredIp ?? "").trim();
      if (!ip) continue;
      if (!perIp.has(ip)) perIp.set(ip, []);
      perIp.get(ip)!.push(x);
    }
    for (const [ip, list] of perIp) {
      const sorted = [...list].sort((a, b) => a.d.getTime() - b.d.getTime());
      for (let i = 0; i < sorted.length; i++) {
        const jendela = sorted.filter(
          (x) => x.d.getTime() - sorted[i].d.getTime() <= 24 * 3600 * 1000,
        );
        if (jendela.length >= 3) {
          out.push({
            id: `ip-${ip}`,
            kunci: ip,
            jenis: "IP sama",
            akun: jendela.map((x) => ({
              id: x.a.id,
              nama: x.a.name,
              email: x.a.email ?? "",
              dibuat: formatTanggalJam(x.d),
            })),
          });
          break;
        }
      }
    }

    // Kelompokkan per perangkat: ≥3 akun dalam 24 jam.
    const perDevice = new Map<string, typeof denganTanggal>();
    for (const x of denganTanggal) {
      const dev = String(x.a.registeredDevice ?? "").trim();
      if (!dev) continue;
      if (!perDevice.has(dev)) perDevice.set(dev, []);
      perDevice.get(dev)!.push(x);
    }
    for (const [dev, list] of perDevice) {
      const sorted = [...list].sort((a, b) => a.d.getTime() - b.d.getTime());
      for (let i = 0; i < sorted.length; i++) {
        const jendela = sorted.filter(
          (x) => x.d.getTime() - sorted[i].d.getTime() <= 24 * 3600 * 1000,
        );
        if (jendela.length >= 3) {
          out.push({
            id: `dev-${dev.slice(0, 24)}`,
            kunci: dev.length > 40 ? `${dev.slice(0, 40)}…` : dev,
            jenis: "Perangkat sama",
            akun: jendela.map((x) => ({
              id: x.a.id,
              nama: x.a.name,
              email: x.a.email ?? "",
              dibuat: formatTanggalJam(x.d),
            })),
          });
          break;
        }
      }
    }
    return out;
  }, [accounts]);

  const tanpaTanggal = useMemo(
    () => accounts.filter((a) => parseTanggal(a.createdAt) === null).length,
    [accounts],
  );
  const tanpaIp = useMemo(
    () => accounts.filter((a) => !String(a.registeredIp ?? "").trim()).length,
    [accounts],
  );

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title="Yang diperiksa"
        message="Akun baru yang dibuat beruntun (≥3 akun dalam 24 jam) dari IP atau perangkat yang sama. Akun lama tanpa IP/device tercatat tidak bisa diperiksa dan tidak ditandai."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Kelompok mencurigakan" value={formatAngka(kelompok.length)} subtext="IP/perangkat yang sama, ≥3 akun/24 jam" tone={kelompok.length > 0 ? "bad" : undefined} updatedAt={lastUpdated} />
        <KpiCard label="Akun tanpa tanggal terurai" value={formatAngka(tanpaTanggal)} subtext="tidak bisa diperiksa" updatedAt={lastUpdated} />
        <KpiCard label="Akun tanpa IP tercatat" value={formatAngka(tanpaIp)} subtext="biasanya akun lama (seed)" updatedAt={lastUpdated} />
      </div>

      {kelompok.length === 0 ? (
        <EmptyState
          title="Tidak ada pola farming terdeteksi"
          message="Tidak ditemukan ≥3 akun baru dalam 24 jam dari IP atau perangkat yang sama pada data saat ini."
        />
      ) : (
        <div className="space-y-4">
          {kelompok.map((k) => (
            <section key={k.id} className="rounded-xl border border-[#DC2626]/30 bg-white p-5">
              <h2 className="text-base font-semibold text-[#1A1A1A]">
                {k.jenis}: {k.kunci}
              </h2>
              <p className="mt-1 text-sm text-[var(--dash-label)]">
                {formatAngka(k.akun.length)} akun dibuat dalam 24 jam — tinjau
                manual sebelum dibiarkan (cek bonus/poin yang diklaim).
              </p>
              <ul className="mt-3 divide-y divide-[#E5E7EB]">
                {k.akun.map((a) => (
                  <li key={a.id} className="py-2 text-sm">
                    <button
                      type="button"
                      onClick={() => setDetailId(a.id)}
                      className="font-semibold text-[var(--dash-accent)] hover:underline"
                    >
                      {a.nama}
                    </button>
                    <span className="text-[var(--dash-label)]"> · {a.email} · {a.dibuat ?? "—"}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <UserDetailDrawer userId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
