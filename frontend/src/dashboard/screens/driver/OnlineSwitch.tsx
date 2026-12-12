/**
 * Saklar online/offline driver (Fase 2) + mode istirahat.
 *
 * Dipasang di slot `topSlot` DashboardLayout oleh Shell DashboardApp
 * (hanya saat peran driver), sehingga menempel di header semua halaman
 * driver — layar-layar driver TIDAK lagi merender saklar ini sendiri
 * (duplikat dihapus pada fix round v2.6.18).
 *
 * Menulis DUA tempat sekaligus dalam satu patch (dispatch server
 * menghormati keduanya — ZetaStore::pickSimDriver):
 * 1. zeta-driver-availability-v2 (MAP, key = id driver) -> boolean
 * 2. zeta-drivers-v2 (roster, hanya field isOnline yang boleh diubah driver)
 *
 * Mode istirahat: offline sementara + timer kembali online otomatis.
 * Batas waktunya disimpan di perangkat ini (localStorage) karena tidak
 * ada field server untuk jeda — dilabeli begitu di UI. Timer berjalan
 * selama dashboard terbuka; bila dashboard ditutup, status dipulihkan
 * otomatis saat dashboard dibuka lagi setelah waktunya habis.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Coffee } from "lucide-react";
import { ToggleSwitch } from "../../../components/dashboard/ToggleSwitch";
import { useToast } from "../../../components/dashboard/Toast";
import { formatJam } from "../../format";
import {
  bacaIstirahatSampai,
  simpanIstirahatSampai,
  simpanPatch,
  useDriver,
} from "./helpers";

const ISTIRAHAT_OPSI = [
  { menit: 15, label: "15 menit" },
  { menit: 30, label: "30 menit" },
  { menit: 60, label: "1 jam" },
];

export const DriverOnlineSwitch: React.FC = () => {
  const d = useDriver();
  const toast = useToast();
  const [sibuk, setSibuk] = useState(false);
  const [istirahatSampai, setIstirahatSampai] = useState<string | null>(() =>
    bacaIstirahatSampai(d.user.id),
  );
  const timerRef = useRef<number | null>(null);

  const aturOnline = useCallback(
    async (next: boolean): Promise<boolean> => {
      setSibuk(true);
      try {
        const changes: Array<{
          key: string;
          id: string;
          before: unknown;
          after: unknown;
        }> = [];
        if (d.roster) {
          changes.push({
            key: "zeta-drivers-v2",
            id: d.user.id,
            before: d.roster,
            after: { ...d.roster, isOnline: next },
          });
        }
        changes.push({
          key: "zeta-driver-availability-v2",
          id: d.user.id,
          before: d.availabilityValue ?? null,
          after: next,
        });
        const ok = await simpanPatch(
          d,
          changes,
          next
            ? "Anda online — siap menerima order."
            : "Anda offline — order tidak akan ditugaskan.",
          toast,
        );
        return ok;
      } finally {
        setSibuk(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d.roster, d.availabilityValue, d.user.id],
  );

  // Pulihkan otomatis bila waktu istirahat sudah habis (saat layar dibuka).
  useEffect(() => {
    if (!istirahatSampai) return;
    const sampai = Date.parse(istirahatSampai);
    if (Number.isNaN(sampai)) {
      simpanIstirahatSampai(d.user.id, null);
      setIstirahatSampai(null);
      return;
    }
    const sisa = sampai - Date.now();
    if (sisa <= 0) {
      // Waktu habis saat dashboard tidak terbuka — pulihkan sekarang.
      simpanIstirahatSampai(d.user.id, null);
      setIstirahatSampai(null);
      if (!d.isOnline) void aturOnline(true);
      return;
    }
    timerRef.current = window.setTimeout(() => {
      simpanIstirahatSampai(d.user.id, null);
      setIstirahatSampai(null);
      void aturOnline(true);
    }, sisa);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [istirahatSampai]);

  const mulaiIstirahat = async (menit: number) => {
    const sampai = new Date(Date.now() + menit * 60000).toISOString();
    const ok = await aturOnline(false);
    if (!ok) return;
    simpanIstirahatSampai(d.user.id, sampai);
    setIstirahatSampai(sampai);
    toast.info(`Istirahat ${menit} menit — online lagi otomatis pukul ${formatJam(sampai)}.`);
  };

  const akhiriIstirahat = async () => {
    simpanIstirahatSampai(d.user.id, null);
    setIstirahatSampai(null);
    await aturOnline(true);
  };

  const onToggle = async (checked: boolean) => {
    if (checked && istirahatSampai) {
      // Menyalakan lagi saat istirahat = akhiri istirahat.
      await akhiriIstirahat();
      return;
    }
    if (!checked && istirahatSampai) {
      simpanIstirahatSampai(d.user.id, null);
      setIstirahatSampai(null);
    }
    await aturOnline(checked);
  };

  const sedangIstirahat =
    istirahatSampai !== null && Date.parse(istirahatSampai) > Date.now();

  return (
    <section aria-label="Status online" className="space-y-2">
      <ToggleSwitch
        label={d.isOnline ? "Online — menerima order" : "Offline"}
        description={
          sedangIstirahat
            ? `Istirahat sampai ${formatJam(istirahatSampai)} — tidak menerima order, online lagi otomatis.`
            : d.isOnline
              ? "Order baru bisa ditugaskan ke Anda."
              : "Aktifkan untuk mulai menerima order."
        }
        checked={d.isOnline}
        onChange={(v) => void onToggle(v)}
        loading={sibuk}
        fullWidth
      />
      {d.isOnline && !sedangIstirahat ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm text-[var(--dash-label)]">
            <Coffee className="h-4 w-4" aria-hidden="true" />
            Istirahat sebentar:
          </span>
          {ISTIRAHAT_OPSI.map((o) => (
            <button
              key={o.menit}
              type="button"
              disabled={sibuk}
              onClick={() => void mulaiIstirahat(o.menit)}
              className="min-h-11 rounded-full border border-[#E5E7EB] bg-white px-4 text-sm font-semibold text-[#1A1A1A] transition-colors hover:border-[var(--dash-accent)] hover:text-[var(--dash-accent)] disabled:opacity-50"
            >
              {o.label}
            </button>
          ))}
        </div>
      ) : null}
      {sedangIstirahat ? (
        <button
          type="button"
          onClick={() => void akhiriIstirahat()}
          className="min-h-14 w-full rounded-xl bg-[var(--dash-accent)] text-base font-semibold text-white transition-colors hover:bg-[var(--dash-accent-hover)]"
        >
          Akhiri istirahat — online lagi
        </button>
      ) : null}
    </section>
  );
};
