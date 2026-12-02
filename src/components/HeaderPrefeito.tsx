import React from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  FastForward,
  Landmark,
  ShieldAlert,
  Users,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { GameState, LrfStatus } from '../types/game';
import { formatCurrency, formatPct, MONTH_NAMES } from '../utils/format';

interface HeaderPrefeitoProps {
  gameState: GameState;
  muted: boolean;
  onToggleMute: () => void;
  onAdvanceMonth: () => void;
  onOpenLrfInfo: () => void;
}

function getLrfVisual(status: LrfStatus) {
  switch (status) {
    case 'Normal':
      return {
        textClass: 'text-emerald-700',
        bgClass: 'bg-emerald-50 border-emerald-200',
        Icon: CheckCircle2,
      };
    case 'Alerta':
      return {
        textClass: 'text-amber-700',
        bgClass: 'bg-amber-50 border-amber-200',
        Icon: AlertTriangle,
      };
    case 'Prudencial':
      return {
        textClass: 'text-orange-700',
        bgClass: 'bg-orange-50 border-orange-200',
        Icon: AlertTriangle,
      };
    case 'Excedido':
      return {
        textClass: 'text-rose-700',
        bgClass: 'bg-rose-50 border-rose-200',
        Icon: ShieldAlert,
      };
  }
}

export const HeaderPrefeito: React.FC<HeaderPrefeitoProps> = ({
  gameState,
  muted,
  onToggleMute,
  onAdvanceMonth,
  onOpenLrfInfo,
}) => {
  const { cityName, year, month, cash, approval, chamberSupport, fiscal } = gameState;
  const lrfVis = getLrfVisual(fiscal.lrfStatus);
  const LrfIcon = lrfVis.Icon;

  return (
    <header className="relative z-30 flex w-full items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 shadow-xs sm:px-5">
      {/* Left: Municipality & Mandate Clock */}
      <div className="flex min-w-0 items-center gap-2.5 shrink-0">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-600 text-white">
          <Building2 className="h-4.5 w-4.5" />
        </div>
        <div className="min-w-0 leading-tight">
          <div className="truncate font-display text-sm font-bold text-slate-900 sm:text-base max-w-[140px] sm:max-w-[200px]">
            {cityName}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 whitespace-nowrap">
            <span>Ano {year}/4</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              {MONTH_NAMES[month - 1]} ({month}/12)
            </span>
          </div>
        </div>
      </div>

      {/* Center: Compact Live Municipal Telemetry (Unboxed clean separators, tabular-nums) */}
      <div className="flex items-center gap-3 overflow-x-auto py-0.5 sm:gap-5">
        {/* Caixa */}
        <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
          <Wallet className={`h-4 w-4 ${cash < 0 ? 'text-rose-600' : 'text-emerald-600'}`} />
          <div className="leading-tight">
            <div className="hidden text-[10px] font-medium text-slate-500 md:block">Caixa</div>
            <div
              className={`font-mono-num text-xs font-bold sm:text-sm ${
                cash < 0 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {formatCurrency(cash, true)}
            </div>
          </div>
        </div>

        <span className="hidden h-5 w-px bg-slate-200 sm:block" aria-hidden="true" />

        {/* Aprovação Popular */}
        <div
          className="flex items-center gap-1.5 whitespace-nowrap shrink-0"
          title={
            approval >= 65
              ? 'Prefeito Popular: +15% nas votações da Câmara e metade do desgaste político'
              : approval < 45
                ? 'Prefeito Impopular: -2%/mês na Câmara, -20% em votações e rigor dobrado do TCE'
                : 'Governabilidade Estável'
          }
        >
          <Users
            className={`h-4 w-4 ${
              approval >= 65 ? 'text-emerald-600' : approval >= 45 ? 'text-sky-600' : 'text-rose-600'
            }`}
          />
          <div className="leading-tight">
            <div className="hidden text-[10px] font-medium text-slate-500 md:block">
              Aprovação{' '}
              {approval >= 65 ? (
                <span className="font-semibold text-emerald-700">· Popular</span>
              ) : approval < 45 ? (
                <span className="font-semibold text-rose-600">· Impopular</span>
              ) : null}
            </div>
            <div className="font-mono-num text-xs font-bold text-slate-900 sm:text-sm">
              {approval}%
            </div>
          </div>
        </div>

        <span className="hidden h-5 w-px bg-slate-200 sm:block" aria-hidden="true" />

        {/* Apoio na Câmara */}
        <div className="hidden items-center gap-1.5 whitespace-nowrap shrink-0 sm:flex">
          <Landmark
            className={`h-4 w-4 ${
              chamberSupport >= 55
                ? 'text-indigo-600'
                : chamberSupport >= 35
                  ? 'text-amber-600'
                  : 'text-rose-600'
            }`}
          />
          <div className="leading-tight">
            <div className="hidden text-[10px] font-medium text-slate-500 md:block">Câmara</div>
            <div className="font-mono-num text-xs font-bold text-slate-900 sm:text-sm">
              {chamberSupport}%
            </div>
          </div>
        </div>

        <span className="hidden h-5 w-px bg-slate-200 lg:block" aria-hidden="true" />

        {/* Status LRF Button (Interactive -> jumps to LOA/LRF panel) */}
        <button
          type="button"
          onClick={onOpenLrfInfo}
          title="Abrir painel da Lei de Responsabilidade Fiscal no Gabinete"
          className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-left transition-colors hover:brightness-95 whitespace-nowrap shrink-0 ${lrfVis.bgClass}`}
        >
          <LrfIcon className={`h-3.5 w-3.5 shrink-0 ${lrfVis.textClass}`} />
          <div className="leading-none">
            <span className={`text-[11px] font-semibold ${lrfVis.textClass}`}>
              LRF {fiscal.lrfStatus}
            </span>
            <span className={`ml-1.5 font-mono-num text-[11px] font-bold ${lrfVis.textClass}`}>
              {formatPct(fiscal.lrfPersonnelPct)}
            </span>
          </div>
        </button>
      </div>

      {/* Right: Mute + Advance Month CTA */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Ativar som' : 'Silenciar som'}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onAdvanceMonth}
          className="flex h-9 items-center gap-1.5 rounded-lg bg-sky-600 px-3 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-sky-700 active:scale-[0.98] sm:px-4 sm:text-sm whitespace-nowrap shrink-0"
        >
          <FastForward className="h-4 w-4" />
          <span>Avançar Mês</span>
        </button>
      </div>
    </header>
  );
};
