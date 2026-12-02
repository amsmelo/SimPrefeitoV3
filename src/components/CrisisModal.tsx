import React from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Coins,
  Landmark,
  Scale,
  ShieldAlert,
  ThumbsUp,
} from 'lucide-react';
import { ActiveCrisis, GameState } from '../types/game';
import { formatCurrency, MONTH_NAMES } from '../utils/format';

interface CrisisModalProps {
  gameState: GameState;
  crisis: ActiveCrisis;
  onChooseOption: (optionId: string) => void;
}

export const CrisisModal: React.FC<CrisisModalProps> = ({
  gameState,
  crisis,
  onChooseOption,
}) => {
  const isCritical = crisis.severity === 'critica';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/55 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crisis-modal-title"
    >
      <div className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Urgent Header */}
        <div
          className={`flex items-start justify-between gap-3 border-b px-5 py-4 sm:px-6 ${
            isCritical
              ? 'border-rose-200 bg-rose-50/90'
              : 'border-amber-200 bg-amber-50/90'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                isCritical
                  ? 'bg-rose-600 text-white'
                  : 'bg-amber-500 text-white'
              }`}
            >
              {isCritical ? (
                <AlertOctagon className="h-6 w-6" />
              ) : (
                <ShieldAlert className="h-6 w-6" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wide">
                <span className={isCritical ? 'text-rose-700' : 'text-amber-800'}>
                  Gabinete de Crise · {crisis.categoryLabel}
                </span>
                <span className="text-slate-400">·</span>
                <span className="font-mono-num text-slate-600">
                  Ano {crisis.year} · {MONTH_NAMES[crisis.month - 1]}
                </span>
              </div>
              <h2
                id="crisis-modal-title"
                className="mt-0.5 font-display text-lg font-extrabold text-slate-900 sm:text-xl"
              >
                {crisis.title}
              </h2>
            </div>
          </div>

          <span
            className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
              isCritical
                ? 'bg-rose-600 text-white'
                : 'bg-amber-500 text-white'
            }`}
          >
            {isCritical ? 'Emergência' : 'Alerta Alto'}
          </span>
        </div>

        {/* Situation & Telemetry Diagnosis */}
        <div className="space-y-4 px-5 py-4 sm:px-6">
          <p className="text-sm leading-relaxed text-slate-700">{crisis.description}</p>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <span className="font-bold text-slate-900">Diagnóstico do Município: </span>
            <span>{crisis.triggerReason}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>Escolha a resposta oficial da Prefeitura para avançar o mandato:</span>
            <span className="font-mono-num font-semibold text-slate-700">
              Caixa atual: {formatCurrency(gameState.cash, true)}
            </span>
          </div>

          {/* Decision Cards */}
          <div className="space-y-3">
            {crisis.options.map((option) => {
              const cashShortfall = Math.max(0, option.cashCost - Math.max(0, gameState.cash));
              const hasDebt = (option.extraordinaryDebt ?? 0) > 0 || cashShortfall > 0;

              return (
                <div
                  key={option.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-sky-300 hover:bg-sky-50/30"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-sm font-bold text-slate-900">
                          {option.label}
                        </h3>
                        <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          {option.tag}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {option.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onChooseOption(option.id)}
                      className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-sky-700 active:scale-[0.99] whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Executar Decisão</span>
                    </button>
                  </div>

                  {/* Trade-offs Grid */}
                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 text-[11px] sm:grid-cols-4">
                    <div className="flex items-center gap-1.5">
                      <Coins className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <div className="min-w-0">
                        <div className="text-[10px] text-slate-500">Custo / Caixa</div>
                        <div
                          className={`truncate font-mono-num font-bold ${
                            option.cashCost > 0 || hasDebt ? 'text-slate-900' : 'text-emerald-700'
                          }`}
                        >
                          {option.cashCost > 0
                            ? `-${formatCurrency(option.cashCost, true)}`
                            : option.extraordinaryDebt
                              ? `Créd. ${formatCurrency(option.extraordinaryDebt, true)}`
                              : 'R$ 0'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Scale className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <div className="min-w-0">
                        <div className="text-[10px] text-slate-500">LRF / Fiscal</div>
                        <div className="truncate font-semibold text-slate-800" title={option.lrfImpactLabel}>
                          {option.lrfImpactLabel}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <ThumbsUp className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <div>
                        <div className="text-[10px] text-slate-500">Aprovação</div>
                        <div
                          className={`font-mono-num font-bold ${
                            option.approvalDelta > 0
                              ? 'text-emerald-700'
                              : option.approvalDelta < 0
                                ? 'text-rose-600'
                                : 'text-slate-600'
                          }`}
                        >
                          {option.approvalDelta > 0 ? `+${option.approvalDelta}%` : `${option.approvalDelta}%`}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Landmark className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <div>
                        <div className="text-[10px] text-slate-500">Câmara</div>
                        <div
                          className={`font-mono-num font-bold ${
                            option.chamberDelta > 0
                              ? 'text-emerald-700'
                              : option.chamberDelta < 0
                                ? 'text-rose-600'
                                : 'text-slate-600'
                          }`}
                        >
                          {option.chamberDelta > 0 ? `+${option.chamberDelta}%` : `${option.chamberDelta}%`}
                        </div>
                      </div>
                    </div>
                  </div>

                  {cashShortfall > 0 && (
                    <div className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                      Caixa atual cobre {formatCurrency(Math.max(0, gameState.cash), true)}; a diferença de{' '}
                      <strong className="font-mono-num">{formatCurrency(cashShortfall, true)}</strong>{' '}
                      será lançada como Crédito Extraordinário na Dívida Consolidada.
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
