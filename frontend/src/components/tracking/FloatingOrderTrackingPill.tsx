import React from "react";
import {
  Radio,
  Navigation,
  Clock,
  ChevronRight,
  X,
  ShieldCheck,
} from "lucide-react";
import type { UnifiedOrder } from "../../types/index.ts";
import { formatRupiah } from "../../utils/pricing";

interface FloatingOrderTrackingPillProps {
  activeOrder: UnifiedOrder | null;
  onOpenTracking: (orderId: string) => void;
}

export const FloatingOrderTrackingPill: React.FC<
  FloatingOrderTrackingPillProps
> = ({ activeOrder, onOpenTracking }) => {
  const [isDismissed, setIsDismissed] = React.useState(false);

  if (!activeOrder || isDismissed) return null;

  return (
    <div className="fixed bottom-24 right-4 sm:right-6 z-40 animate-in slide-in-from-bottom-4 duration-300">
      <div className="bg-slate-900/95 backdrop-blur-md text-white rounded-2xl shadow-2xl border border-slate-700/80 p-3 max-w-sm w-full flex items-center justify-between gap-3 hover:border-emerald-500 transition-all group">
        {/* Pulsing GPS icon */}
        <div
          onClick={() => onOpenTracking(activeOrder.id)}
          className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[var(--brand)] to-[var(--brand)] p-0.5 flex items-center justify-center shrink-0">
            <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center">
              <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                Live Tracking GPS
              </span>
              <span className="text-xs text-slate-400 font-mono">
                {activeOrder.code}
              </span>
            </div>
            <p className="text-xs font-bold text-white truncate group-hover:text-emerald-300 transition-colors">
              {activeOrder.title}
            </p>
            <div className="flex items-center gap-2 text-xs text-slate-300 mt-0.5">
              <span>
                {activeOrder.driverName
                  ? `Driver: ${activeOrder.driverName}`
                  : "Mencari Mitra"}
              </span>
              <span>•</span>
              <span className="text-amber-400 font-mono font-bold">
                {formatRupiah(activeOrder.fare)}
              </span>
            </div>
          </div>
        </div>

        {/* Action button */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => onOpenTracking(activeOrder.id)}
            aria-label={`Buka pelacakan pesanan ${activeOrder.code}`}
            className="px-2.5 py-1.5 min-h-11 bg-[var(--brand)] hover:bg-emerald-600 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1"
          >
            <span>Buka</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setIsDismissed(true)}
            aria-label="Tutup pelacakan"
            className="p-1 min-h-11 min-w-11 flex items-center justify-center text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
            title="Tutup Widget Sementara"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
