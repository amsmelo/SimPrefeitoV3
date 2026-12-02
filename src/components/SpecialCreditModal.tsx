import React from 'react';
import {
  AlertTriangle,
  Gavel,
  Landmark,
  ShieldAlert,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import {
  calculateLegislativeChance,
  getSpecialCreditChamberCost,
} from '../engine/politicsEngine';
import { GameState, SpecialCreditProposal } from '../types/game';
import { formatCurrency } from '../utils/format';

interface SpecialCreditModalProps {
  gameState: GameState;
  proposal: SpecialCreditProposal;
  voteResult: { approved: boolean; roll: number; chance: number } | null;
  onSubmitToChamber: () => void;
  onClose: () => void;
  onJumpToPpa: () => void;
}

export const SpecialCreditModal: React.FC<SpecialCreditModalProps> = ({
  gameState,
  proposal,
  voteResult,
  onSubmitToChamber,
  onClose,
  onJumpToPpa,
}) => {
  const odds = calculateLegislativeChance({
    chamberSupport: gameState.chamberSupport,
    approval: gameState.approval,
    billType: 'special_credit',
  });
  const chamberWear = getSpecialCreditChamberCost(gameState.approval);
  const surchargeAmount = proposal.emergencyCost - proposal.baseCost;
  const hasCash = gameState.cash >= proposal.emergencyCost;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="special-credit-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Gavel className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-amber-700">
                Ação Fora do PPA Vigente · Crédito Adicional Especial
              </div>
              <h3
                id="special-credit-title"
                className="mt-0.5 font-display text-lg font-extrabold text-slate-900"
              >
                Projeto de Lei de Crédito Especial
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-600 sm:text-sm">
          <strong className="text-slate-900">{proposal.title}</strong> ({proposal.dimensionLabel}) não possui meta física disponível no PPA vigente. Para executar no improviso, é obrigatório aprovar uma lei de crédito especial na Câmara com{' '}
          <strong className="text-amber-800">+35% de sobrecusto emergencial</strong>.
        </p>

        {/* Financial Comparison */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
          <div className="flex items-center justify-between py-1">
            <span className="text-slate-600">Custo Planejado (se estivesse no PPA)</span>
            <span className="font-mono-num font-semibold text-slate-700">
              {formatCurrency(proposal.baseCost)}
            </span>
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-amber-800">Sobrecusto Emergencial (+35%)</span>
            <span className="font-mono-num font-bold text-amber-700">
              +{formatCurrency(surchargeAmount)}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between border-t border-slate-200 pt-2 text-sm">
            <span className="font-bold text-slate-900">Custo Total da Obra / Ação</span>
            <span
              className={`font-mono-num font-extrabold ${
                hasCash ? 'text-slate-900' : 'text-rose-600'
              }`}
            >
              {formatCurrency(proposal.emergencyCost)}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
            <span>Custeio + Folha Mensal Permanente</span>
            <span className="font-mono-num font-semibold">
              +{formatCurrency(proposal.monthlyRecurringCost)}/mês
            </span>
          </div>
        </div>

        {/* Legislative Odds & Political Impact */}
        <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <Landmark className="h-4 w-4 text-sky-600" />
              <span>Previsão de Votação na Câmara</span>
            </div>
            <span
              className={`font-mono-num text-sm font-extrabold ${
                odds.chance >= 65
                  ? 'text-emerald-700'
                  : odds.chance >= 40
                    ? 'text-amber-700'
                    : 'text-rose-600'
              }`}
            >
              {odds.chance}% de aprovação
            </span>
          </div>

          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full transition-all ${
                odds.chance >= 65
                  ? 'bg-emerald-500'
                  : odds.chance >= 40
                    ? 'bg-amber-500'
                    : 'bg-rose-500'
              }`}
              style={{ width: `${odds.chance}%` }}
            />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
            <span>
              Apoio Câmara: <strong className="font-mono-num text-slate-800">{odds.base}%</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {odds.profile.label}:{' '}
              <strong
                className={`font-mono-num ${
                  odds.popularityDelta > 0
                    ? 'text-emerald-700'
                    : odds.popularityDelta < 0
                      ? 'text-rose-600'
                      : 'text-slate-700'
                }`}
              >
                {odds.popularityDelta > 0
                  ? `+${odds.popularityDelta}%`
                  : `${odds.popularityDelta}%`}
              </strong>
            </span>
          </div>

          <div className="mt-2.5 space-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
            <div className="flex items-center gap-1.5 text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>
                Se aprovado: desgaste de{' '}
                <strong className="font-mono-num">-{chamberWear}%</strong> no Apoio na Câmara
                {odds.profile.tier === 'popular' ? ' (reduzido pela metade por alta popularidade)' : ''} e apontamento preventivo no TCE.
              </span>
            </div>
            {!hasCash && (
              <div className="flex items-center gap-1.5 text-rose-700 font-semibold">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                <span>Caixa insuficiente para cobrir o valor emergencial de {formatCurrency(proposal.emergencyCost, true)}.</span>
              </div>
            )}
          </div>
        </div>

        {/* Rejected Vote Feedback */}
        {voteResult && !voteResult.approved && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <div className="font-bold">Projeto de Crédito Especial Rejeitado pela Câmara!</div>
              <p className="mt-0.5 text-[11px] leading-relaxed">
                A base aliada não alcançou maioria suficiente (chance era {voteResult.chance}%). A obra foi barrada. Amplie sua popularidade, negocie Emendas na LDO ou inclua a meta no Novo PPA.
              </p>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={onJumpToPpa}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <TrendingUp className="h-3.5 w-3.5 text-sky-600" />
            <span>Ver / Planejar PPA</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:flex-none"
            >
              {voteResult && !voteResult.approved ? 'Fechar' : 'Cancelar'}
            </button>
            {(!voteResult || voteResult.approved) && (
              <button
                type="button"
                disabled={!hasCash}
                onClick={onSubmitToChamber}
                className="flex-1 rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-amber-700 disabled:cursor-not-allowed disabled:bg-slate-300 sm:flex-none"
              >
                Submeter à Câmara ({odds.chance}%)
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
