import React, { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Volume2, VolumeX } from "lucide-react";
import {
  callLineForOrderType,
  driverVoiceGender,
  speakTemplateLine,
} from "../../utils/driverCall";

/** Simulasi menjawab: driver/kurir "mengangkat" setelah 4 detik. */
const ANSWER_AFTER_SECONDS = 4;
/** Bila 15 detik masih berdering, panggilan dianggap tidak dijawab. */
const NO_ANSWER_AFTER_SECONDS = 15;

type CallPhase = "ringing" | "connected" | "unanswered";

interface RingTone {
  stop: () => void;
  setMuted: (muted: boolean) => void;
}

/** Nada dering telepon (dua nada 440 + 480 Hz, dering 1 detik + jeda
 * 2 detik) yang disintesis langsung dari Web Audio API — tanpa file audio
 * eksternal dan tanpa dependensi baru. */
function startRingTone(ctx: AudioContext): RingTone {
  const master = ctx.createGain();
  master.gain.value = 1;
  master.connect(ctx.destination);
  let stopped = false;
  const ringBurst = () => {
    if (stopped || ctx.state === "closed") return;
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.12, t + 0.05);
    gain.gain.setValueAtTime(0.12, t + 0.9);
    gain.gain.linearRampToValueAtTime(0, t + 1.0);
    gain.connect(master);
    for (const freq of [440, 480]) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start(t);
      osc.stop(t + 1.05);
    }
  };
  ringBurst();
  const intervalId = window.setInterval(ringBurst, 3000);
  return {
    stop: () => {
      stopped = true;
      window.clearInterval(intervalId);
      master.disconnect();
    },
    setMuted: (muted: boolean) => {
      master.gain.value = muted ? 0 : 1;
    },
  };
}

interface DriverCallScreenProps {
  driverName: string;
  driverVehicle?: string;
  /** Tipe pesanan (ride/car/food/send/market) — menentukan kalimat template
   * yang diucapkan: baris driver untuk transportasi, baris kurir untuk
   * antar barang/makanan. */
  orderType?: string;
  /** AudioContext yang dibuat dari gestur ketuk tombol Hubungi — tanpa ini
   * suara dering tidak bisa dimulai (kebijakan autoplay peramban). */
  audioContext: AudioContext | null;
  onClose: () => void;
}

/** Layar panggilan simulasi di dalam aplikasi (bukan panggilan telepon
 * sungguhan): berdering -> tersambung + timer + kalimat template yang
 * diucapkan -> akhiri; atau "Tidak dijawab" bila 15 detik tak diangkat. */
export const DriverCallScreen: React.FC<DriverCallScreenProps> = ({
  driverName,
  driverVehicle,
  orderType,
  audioContext,
  onClose,
}) => {
  const [phase, setPhase] = useState<CallPhase>("ringing");
  const [elapsed, setElapsed] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const ringRef = useRef<RingTone | null>(null);
  const line = callLineForOrderType(orderType);

  // Mulai dering saat layar dibuka; berhenti saat dilepas.
  useEffect(() => {
    if (!audioContext) return;
    if (audioContext.state === "suspended") void audioContext.resume();
    ringRef.current = startRingTone(audioContext);
    return () => {
      ringRef.current?.stop();
      ringRef.current = null;
    };
  }, [audioContext]);

  // Driver/kurir menjawab setelah beberapa detik; bila 15 detik tak ada
  // jawaban, panggilan dianggap tidak dijawab.
  useEffect(() => {
    if (phase !== "ringing") return;
    const answerId = window.setTimeout(
      () => setPhase("connected"),
      ANSWER_AFTER_SECONDS * 1000,
    );
    const noAnswerId = window.setTimeout(
      () => setPhase("unanswered"),
      NO_ANSWER_AFTER_SECONDS * 1000,
    );
    return () => {
      window.clearTimeout(answerId);
      window.clearTimeout(noAnswerId);
    };
  }, [phase]);

  // Hentikan dering begitu terhubung atau tidak dijawab.
  useEffect(() => {
    if (phase !== "ringing") ringRef.current?.stop();
  }, [phase]);

  // Timer panggilan berjalan selama terhubung.
  useEffect(() => {
    if (phase !== "connected") return;
    const id = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  // Ucapkan kalimat template sekali begitu tersambung (setelah dering
  // berhenti); suara mengikuti gender driver (Siti = perempuan, sisanya
  // laki-laki — lihat isFemaleDriverName) dan kalimat mengikuti jenis
  // pesanan; batalkan bila panggilan berakhir / layar dilepas.
  useEffect(() => {
    if (phase !== "connected") return;
    const stopSpeaking = speakTemplateLine(
      line,
      driverVoiceGender(driverName),
    );
    return () => stopSpeaking();
  }, [phase, line, driverName]);

  // Tutup AudioContext saat layar dilepas agar tidak menggantung.
  useEffect(() => {
    return () => {
      if (audioContext && audioContext.state !== "closed")
        void audioContext.close();
    };
  }, [audioContext]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    ringRef.current?.setMuted(next);
  };

  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Panggilan dengan ${driverName}`}
      className="fixed inset-0 z-[3100] flex flex-col items-center justify-between bg-slate-950/95 px-6 py-10 text-white"
      // z-3100: HARUS di atas semua lapisan (lihat hierarki di index.css).
      // Modal pelacakan di bawahnya efektif z-2300 (bukan z-50: class
      // .z-tracking-modal menimpa dengan z-index: 2300 !important), jadi
      // z-60 lama membuat layar ini tertutup backdrop modal dan tombolnya
      // tidak bisa diklik pointer (8 Des 2026). 3100 juga di atas banner
      // error global (3000) yang bisa menumpuk tombol Akhiri di bawah.
    >
      <div className="flex flex-col items-center pt-8 text-center">
        <div className="w-24 h-24 rounded-full bg-[var(--brand)] text-white text-4xl font-black flex items-center justify-center shadow-lg">
          {driverName.charAt(0) || "M"}
        </div>
        <h3 className="mt-4 text-xl font-black">{driverName}</h3>
        {driverVehicle && (
          <p className="text-sm text-slate-300 mt-1">{driverVehicle}</p>
        )}
        <p className="mt-3 text-sm text-slate-300" aria-live="polite">
          {phase === "ringing" && "Memanggil..."}
          {phase === "connected" && `Terhubung · ${mm}:${ss}`}
          {phase === "unanswered" && "Tidak dijawab"}
        </p>
        {!audioContext && (
          <p className="mt-2 text-xs text-slate-400">
            Suara dering tidak tersedia di peramban ini.
          </p>
        )}
      </div>

      {phase === "unanswered" ? (
        <button
          type="button"
          onClick={onClose}
          className="min-h-12 px-6 rounded-full bg-white text-slate-900 font-bold text-sm shadow-lg cursor-pointer"
        >
          Tutup
        </button>
      ) : (
        <div className="flex items-end gap-6 pb-4">
          <button
            type="button"
            onClick={toggleMute}
            aria-pressed={muted}
            aria-label={muted ? "Nyalakan mikrofon" : "Bisukan mikrofon"}
            className="flex flex-col items-center gap-1.5 cursor-pointer"
          >
            <span
              className={`w-14 h-14 rounded-full flex items-center justify-center ${
                muted ? "bg-white text-slate-900" : "bg-white/15 text-white"
              }`}
            >
              {muted ? (
                <MicOff className="w-6 h-6" />
              ) : (
                <Mic className="w-6 h-6" />
              )}
            </span>
            <span className="text-xs text-slate-300">
              {muted ? "Bisukan" : "Mikrofon"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSpeaker((s) => !s)}
            aria-pressed={speaker}
            aria-label={speaker ? "Matikan speaker" : "Nyalakan speaker"}
            className="flex flex-col items-center gap-1.5 cursor-pointer"
          >
            <span
              className={`w-14 h-14 rounded-full flex items-center justify-center ${
                speaker ? "bg-white text-slate-900" : "bg-white/15 text-white"
              }`}
            >
              {speaker ? (
                <VolumeX className="w-6 h-6" />
              ) : (
                <Volume2 className="w-6 h-6" />
              )}
            </span>
            <span className="text-xs text-slate-300">Speaker</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Akhiri panggilan"
            className="flex flex-col items-center gap-1.5 cursor-pointer"
          >
            <span className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center shadow-lg">
              <PhoneOff className="w-7 h-7" />
            </span>
            <span className="text-xs text-slate-300">Akhiri</span>
          </button>
        </div>
      )}
    </div>
  );
};
