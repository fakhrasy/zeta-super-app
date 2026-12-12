/**
 * Pengaturan platform (Fase 4) — tulis ke zeta-settings-v1 lewat
 * POST /api/settings (admin, CSRF). Nilai saat ini dibaca dari
 * settings bootstrap; komisi ditampilkan 0% dan tidak bisa diubah
 * (server menolak nilai selain 0).
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { useToast } from "../../../components/dashboard/Toast";
import { dashboardPost } from "../../api";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { ToggleSwitch } from "../../../components/dashboard/ToggleSwitch";
import { formatRupiah } from "../../format";
import { pengaturan } from "./helpers";

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="block text-sm font-semibold text-[#1A1A1A]">{label}</span>
      <span className="mt-1 block">{children}</span>
      {hint ? <span className="mt-1 block text-xs text-[var(--dash-label)]">{hint}</span> : null}
    </label>
  );
}

const inputCls =
  "w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#1A1A1A] focus:border-[var(--dash-accent)] focus:outline-none";

export const PengaturanAdmin: React.FC = () => {
  const { data, refresh } = useDashboard();
  const toast = useToast();
  const set = useMemo(() => pengaturan(data), [data]);

  const [targetGmv, setTargetGmv] = useState<string>(
    set.targetGmvMonthly === null || set.targetGmvMonthly === undefined
      ? ""
      : String(set.targetGmvMonthly),
  );
  const [topupMaxPerCall, setTopupMaxPerCall] = useState<string>(String(set.topupMaxPerCall ?? 10000000));
  const [topupMaxBalance, setTopupMaxBalance] = useState<string>(String(set.topupMaxBalance ?? 10000000));
  const [slaPrepare, setSlaPrepare] = useState<string>(String(set.slaPrepareMinutes ?? 30));
  const [slaDeliver, setSlaDeliver] = useState<string>(String(set.slaDeliverMinutes ?? 60));
  const [withdrawalMin, setWithdrawalMin] = useState<string>(String(set.withdrawalMinAmount ?? 50000));
  const [withdrawalFee, setWithdrawalFee] = useState<string>(String(set.withdrawalFee ?? 0));
  const [withdrawalMode, setWithdrawalMode] = useState<string>(
    String(set.withdrawalMode ?? "manual") === "auto" ? "auto" : "manual",
  );
  const [withdrawalAutoMax, setWithdrawalAutoMax] = useState<string>(
    String(set.withdrawalAutoMax ?? 3000000),
  );
  // FIX 11: ongkir minimum driver per pengiriman (default Rp8.000).
  const [driverMinFee, setDriverMinFee] = useState<string>(String(set.driverMinFee ?? 8000));
  const [incentiveActive, setIncentiveActive] = useState<boolean>(Boolean(set.incentiveActive));
  const [incentiveMinOrders, setIncentiveMinOrders] = useState<string>(
    set.incentiveMinOrders === null || set.incentiveMinOrders === undefined
      ? ""
      : String(set.incentiveMinOrders),
  );
  const [incentiveBonus, setIncentiveBonus] = useState<string>(
    set.incentiveBonusAmount === null || set.incentiveBonusAmount === undefined
      ? ""
      : String(set.incentiveBonusAmount),
  );
  const [memproses, setMemproses] = useState(false);

  async function simpan() {
    const n = (v: string) => Number(v);
    if (targetGmv !== "" && (n(targetGmv) <= 0 || Number.isNaN(n(targetGmv)))) {
      toast.error("Target GMV bulanan harus angka positif atau dikosongkan.");
      return;
    }
    if (n(topupMaxPerCall) < 1000 || n(topupMaxPerCall) > 100000000) {
      toast.error("Batas top-up per panggilan harus 1.000–100.000.000.");
      return;
    }
    if (n(topupMaxBalance) < 1000 || n(topupMaxBalance) > 100000000) {
      toast.error("Batas saldo maksimal harus 1.000–100.000.000.");
      return;
    }
    if (n(slaPrepare) < 1 || n(slaPrepare) > 1440 || n(slaDeliver) < 1 || n(slaDeliver) > 1440) {
      toast.error("Batas SLA harus 1–1440 menit.");
      return;
    }
    if (n(withdrawalMin) < 0 || n(withdrawalFee) < 0) {
      toast.error("Minimal penarikan dan biaya admin tidak boleh negatif.");
      return;
    }
    if (withdrawalMode !== "auto" && withdrawalMode !== "manual") {
      toast.error("Mode pencairan tidak valid.");
      return;
    }
    if (n(withdrawalAutoMax) < 0 || Number.isNaN(n(withdrawalAutoMax))) {
      toast.error("Batas auto-approve tidak boleh negatif.");
      return;
    }
    if (n(driverMinFee) < 0 || Number.isNaN(n(driverMinFee))) {
      toast.error("Ongkir minimum driver tidak boleh negatif.");
      return;
    }
    if (incentiveActive) {
      if (incentiveMinOrders !== "" && (n(incentiveMinOrders) < 1 || Number.isNaN(n(incentiveMinOrders)))) {
        toast.error("Minimal order insentif harus ≥1 atau dikosongkan.");
        return;
      }
      if (incentiveBonus !== "" && (n(incentiveBonus) < 0 || Number.isNaN(n(incentiveBonus)))) {
        toast.error("Bonus insentif tidak boleh negatif.");
        return;
      }
    }

    setMemproses(true);
    try {
      await dashboardPost("settings", {
        settings: {
          targetGmvMonthly: targetGmv === "" ? null : n(targetGmv),
          topupMaxPerCall: n(topupMaxPerCall),
          topupMaxBalance: n(topupMaxBalance),
          slaPrepareMinutes: n(slaPrepare),
          slaDeliverMinutes: n(slaDeliver),
          withdrawalMinAmount: n(withdrawalMin),
          withdrawalFee: n(withdrawalFee),
          withdrawalMode,
          withdrawalAutoMax: n(withdrawalAutoMax),
          driverMinFee: n(driverMinFee),
          incentiveActive,
          incentiveMinOrders: incentiveMinOrders === "" ? null : n(incentiveMinOrders),
          incentiveBonusAmount: incentiveBonus === "" ? null : n(incentiveBonus),
        },
      });
      toast.success("Pengaturan platform tersimpan.");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal menyimpan pengaturan.");
    } finally {
      setMemproses(false);
    }
  }

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title="Nilai saat ini"
        message="Form di bawah sudah terisi nilai yang sedang berlaku. Kosongkan Target GMV, Min. order insentif, atau Bonus insentif bila belum ditetapkan."
      />

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-[#E5E7EB] bg-white p-5">
          <h2 className="text-base font-semibold text-[#1A1A1A]">Target & uang</h2>
          <Field label="Target GMV bulanan (Rp)" hint="Kosongkan bila belum ditetapkan — meter pencapaian akan tampil 'belum diatur'.">
            <input type="number" min={0} className={inputCls} value={targetGmv} onChange={(e) => setTargetGmv(e.target.value)} placeholder="Belum diatur" />
          </Field>
          <Field label="Batas top-up per panggilan (Rp)" hint="1.000–100.000.000.">
            <input type="number" min={1000} max={100000000} className={inputCls} value={topupMaxPerCall} onChange={(e) => setTopupMaxPerCall(e.target.value)} />
          </Field>
          <Field label="Batas saldo maksimal (Rp)" hint="1.000–100.000.000.">
            <input type="number" min={1000} max={100000000} className={inputCls} value={topupMaxBalance} onChange={(e) => setTopupMaxBalance(e.target.value)} />
          </Field>
          <Field label="Komisi platform" hint="Komisi belum ditetapkan (0%). Server menolak nilai selain 0.">
            <input type="text" className={`${inputCls} bg-[#F3F4F6] text-[var(--dash-label)]`} value="0%" disabled />
          </Field>
        </div>

        <div className="space-y-4 rounded-xl border border-[#E5E7EB] bg-white p-5">
          <h2 className="text-base font-semibold text-[#1A1A1A]">SLA & penarikan</h2>
          <Field label="Batas disiapkan (menit)" hint="1–1440 menit. Saat ini dipakai monitor pesanan terlambat.">
            <input type="number" min={1} max={1440} className={inputCls} value={slaPrepare} onChange={(e) => setSlaPrepare(e.target.value)} />
          </Field>
          <Field label="Batas diantar (menit)" hint="1–1440 menit.">
            <input type="number" min={1} max={1440} className={inputCls} value={slaDeliver} onChange={(e) => setSlaDeliver(e.target.value)} />
          </Field>
          <Field label="Minimal penarikan (Rp)" hint={`≥ 0. Saat ini: ${formatRupiah(Number(set.withdrawalMinAmount ?? 0))}.`}>
            <input type="number" min={0} className={inputCls} value={withdrawalMin} onChange={(e) => setWithdrawalMin(e.target.value)} />
          </Field>
          <Field label="Biaya admin penarikan (Rp)" hint="≥ 0.">
            <input type="number" min={0} className={inputCls} value={withdrawalFee} onChange={(e) => setWithdrawalFee(e.target.value)} />
          </Field>
          <Field
            label="Mode pencairan penarikan"
            hint={
              withdrawalMode === "auto"
                ? "Otomatis: pengajuan yang memenuhi aturan (akun aktif + terverifikasi, rekening atas nama sendiri, jumlah ≤ batas auto-approve) langsung disetujui saat diajukan. Yang tidak memenuhi aturan tetap menunggu keputusan manual."
                : "Manual: setiap pengajuan menunggu keputusan admin (perilaku saat ini)."
            }
          >
            <select className={inputCls} value={withdrawalMode} onChange={(e) => setWithdrawalMode(e.target.value)}>
              <option value="manual">Manual — admin menyetujui tiap pengajuan</option>
              <option value="auto">Otomatis — pengajuan yang memenuhi aturan langsung disetujui</option>
            </select>
          </Field>
          <Field label="Batas auto-approve (Rp)" hint="Hanya berlaku saat mode Otomatis. Pengajuan di atas jumlah ini tetap menunggu keputusan manual.">
            <input type="number" min={0} className={inputCls} value={withdrawalAutoMax} onChange={(e) => setWithdrawalAutoMax(e.target.value)} />
          </Field>
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h2 className="text-base font-semibold text-[#1A1A1A]">Insentif driver</h2>
        <Field label="Ongkir minimum driver (Rp)" hint="Setiap pengiriman dengan driver yang ditugaskan membayar driver minimal jumlah ini; kekurangannya diambil dari bagian merchant (gratis ongkir adalah promo merchant). Berlaku untuk pesanan baru.">
          <input type="number" min={0} className={inputCls} value={driverMinFee} onChange={(e) => setDriverMinFee(e.target.value)} />
        </Field>
        <div className="flex items-center gap-3">
          <ToggleSwitch label="Insentif driver aktif" checked={incentiveActive} onChange={setIncentiveActive} />
          <span className="text-sm font-semibold text-[#1A1A1A]">
            Insentif driver {incentiveActive ? "aktif" : "tidak aktif"}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Minimal order insentif" hint="≥1, atau kosongkan bila belum ditetapkan.">
            <input type="number" min={1} className={inputCls} value={incentiveMinOrders} onChange={(e) => setIncentiveMinOrders(e.target.value)} placeholder="Belum diatur" disabled={!incentiveActive} />
          </Field>
          <Field label="Bonus insentif (Rp)" hint="≥0, atau kosongkan bila belum ditetapkan.">
            <input type="number" min={0} className={inputCls} value={incentiveBonus} onChange={(e) => setIncentiveBonus(e.target.value)} placeholder="Belum diatur" disabled={!incentiveActive} />
          </Field>
        </div>
      </div>

      <button
        type="button"
        onClick={() => void simpan()}
        disabled={memproses}
        className="rounded-lg bg-[var(--dash-accent)] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
      >
        {memproses ? "Menyimpan…" : "Simpan pengaturan"}
      </button>
    </div>
  );
};
