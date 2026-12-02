import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  ShieldAlert,
  X,
} from 'lucide-react';
import { ActiveBudgetDeadline } from '../engine/budgetCalendar';
import { GabineteTab } from '../types/game';

interface ChiefOfStaffBannerProps {
  deadlines: ActiveBudgetDeadline[];
  onOpenPiece: (tab: GabineteTab) => void;
  onDismiss: () => void;
}

export const ChiefOfStaffBanner: React.FC<ChiefOfStaffBannerProps> = ({
  deadlines,
  onOpenPiece,
  onDismiss,
}) => {
  const [selectedIdx, setSelectedIdx] = useState(0);

  if (deadlines.length === 0) return null;

  const safeIdx = selectedIdx < deadlines.length ? selectedIdx : 0;
  const active = deadlines[safeIdx];

  const isOverdue = active.severity === 'overdue';
  const isUrgent = active.severity === 'urgent';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-auto mx-auto w-full max-w-2xl rounded-xl border bg-white/95 px-3.5 py-2.5 shadow-lg backdrop-blur-xs transition-opacity ${
        isOverdue
          ? 'border-rose-300'
          : isUrgent
            ? 'border-amber-300'
            : 'border-sky-200'
      }`}
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2.5">
          <div
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
              isOverdue
                ? 'bg-rose-100 text-rose-700'
                : isUrgent
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-sky-100 text-sky-700'
            }`}
          >
            {isOverdue ? (
              <ShieldAlert className="h-4 w-4" />
            ) : isUrgent ? (
              <AlertTriangle className="h-4 w-4" />
            ) : (
              <CalendarClock className="h-4 w-4" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-medium text-slate-500">
              <span
                className={`font-bold ${
                  isOverdue
                    ? 'text-rose-700'
                    : isUrgent
                      ? 'text-amber-700'
                      : 'text-sky-700'
                }`}
              >
                Chefe de Gabinete
              </span>
              <span aria-hidden="true">·</span>
              <span>{active.label}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">Prazo: {active.deadlineLabel}</span>
            </div>
            <p className="mt-0.5 text-xs font-bold leading-snug text-slate-900 sm:text-[13px]">
              Atenção Prefeito: {active.headline}
            </p>
            <p className="mt-0.5 hidden text-[11px] leading-relaxed text-slate-600 sm:block">
              {active.detail}
            </p>

            {/* Multi-piece selector when >1 piece is in window (e.g., LDO + PPA in Jan-Apr Year 1) */}
            {deadlines.length > 1 && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                {deadlines.map((d, idx) => (
                  <button
                    key={d.piece + d.label}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      idx === safeIdx
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenPiece(active.tab)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0 ${
              isOverdue
                ? 'bg-rose-600 hover:bg-rose-700'
                : isUrgent
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-sky-600 hover:bg-sky-700'
            }`}
          >
            <span>Abrir Peça Agora</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Fechar aviso deste mês"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
