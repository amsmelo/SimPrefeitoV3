import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Landmark,
  Minus,
  Plus,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  BUILDING_CATALOG,
  getBuildingsByCategory,
  PPA_DIMENSION_META,
  PUBLIC_CATEGORIES,
  PUBLIC_POLICIES,
} from '../data/catalog';
import {
  calculateLegislativeChance,
  calculatePpaPlanCost,
  calculateProjected4YearInvestmentBudget,
  getGovernabilityProfile,
  PPA_OVERBUDGET_TOLERANCE,
} from '../engine/politicsEngine';
import { GameState, PpaPlan } from '../types/game';
import { formatCurrency } from '../utils/format';

interface PpaBuilderPanelProps {
  gameState: GameState;
  onUpdatePpaDraft: (nextDraft: PpaPlan) => void;
  onSubmitNewPpa: () => void;
}

export const PpaBuilderPanel: React.FC<PpaBuilderPanelProps> = ({
  gameState,
  onUpdatePpaDraft,
  onSubmitNewPpa,
}) => {
  const canAuthorNewPpa =
    gameState.year === 1 ||
    gameState.ppaActive.origin === 'emergency' ||
    gameState.budgetCalendar.ppaLatePenaltyApplied;

  // Default to the PPA Authoring view in Year 1 or if overdue and not yet approved
  const [subMode, setSubMode] = useState<'active' | 'draft'>(
    canAuthorNewPpa && gameState.ppaDraftStatus !== 'approved' ? 'draft' : 'active'
  );

  const { ppaActive, ppaDraft, ppaDraftStatus } = gameState;
  const projected4Y = calculateProjected4YearInvestmentBudget(gameState);
  const maxAllowedBudget = Math.round(projected4Y * PPA_OVERBUDGET_TOLERANCE);
  const draftCost = calculatePpaPlanCost(ppaDraft);
  const activeCost = calculatePpaPlanCost(ppaActive);

  const budgetRatio = projected4Y > 0 ? draftCost.totalCost / projected4Y : 0;
  const isOverLimit = draftCost.totalCost > maxAllowedBudget;
  const isWarningZone = !isOverLimit && draftCost.totalCost > projected4Y;
  const isEmptyDraft = draftCost.totalBuildingUnits === 0 && draftCost.totalPolicies === 0;

  const fiscalBonus = draftCost.totalCost <= projected4Y * 0.95 ? 5 : 0;
  const voteOdds = calculateLegislativeChance({
    chamberSupport: gameState.chamberSupport,
    approval: gameState.approval,
    billType: 'ppa',
    fiscalBonus,
  });
  const gov = getGovernabilityProfile(gameState.approval);

  const adjustBuildingQty = (specId: string, delta: number) => {
    const current = ppaDraft.buildingTargets[specId] ?? 0;
    const maxCap = specId.startsWith('viario_') ? 40 : 8;
    const nextVal = Math.max(0, Math.min(maxCap, current + delta));
    onUpdatePpaDraft({
      ...ppaDraft,
      buildingTargets: {
        ...ppaDraft.buildingTargets,
        [specId]: nextVal,
      },
    });
  };

  const toggleDraftPolicy = (policyId: string) => {
    onUpdatePpaDraft({
      ...ppaDraft,
      policyTargets: {
        ...ppaDraft.policyTargets,
        [policyId]: !ppaDraft.policyTargets[policyId],
      },
    });
  };

  // Compute active PPA physical goal progress list
  const activeBuildingGoals = BUILDING_CATALOG.filter(
    (spec) => (ppaActive.buildingTargets[spec.id] ?? 0) > 0
  );
  const activePolicyGoals = PUBLIC_POLICIES.filter((p) => Boolean(ppaActive.policyTargets[p.id]));

  const totalPlannedTargets =
    activeBuildingGoals.reduce((acc, s) => acc + (ppaActive.buildingTargets[s.id] ?? 0), 0) +
    activePolicyGoals.length;
  const totalCompletedTargets =
    activeBuildingGoals.reduce(
      (acc, s) =>
        acc + Math.min(ppaActive.buildingTargets[s.id] ?? 0, ppaActive.buildingExecuted[s.id] ?? 0),
      0
    ) + activePolicyGoals.filter((p) => Boolean(ppaActive.policyExecuted[p.id])).length;

  return (
    <div className="mt-6 space-y-5">
      {/* Top Calendar & Mode Switcher Banner */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
            <CalendarClock className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-sky-700">
              <span>Ciclo do PPA · Ano {gameState.year}/4</span>
              <span aria-hidden="true">·</span>
              <span>
                {gameState.year === 1
                  ? 'Prazo Constitucional: Agosto (Mês 8) do Ano 1'
                  : ppaActive.origin === 'authored'
                    ? 'Executando Seu Novo PPA (Anos 2–4)'
                    : 'Regime de PPA Emergencial'}
              </span>
            </div>
            <h3 className="mt-0.5 font-display text-lg font-extrabold text-slate-900">
              {subMode === 'draft'
                ? 'Elaboração do Novo PPA — Metas Físicas e Programas (4 Anos)'
                : `${ppaActive.title} — Progresso das Metas`}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {gameState.budgetCalendar.ppaLatePenaltyApplied && ppaDraftStatus !== 'approved'
                ? 'Atenção: o prazo legal de Agosto/Ano 1 expirou. O desconto de planejamento está suspenso (+35% nas obras) até você aprovar o Novo PPA na Câmara.'
                : subMode === 'draft'
                  ? 'Monte as metas físicas por porte e programas contínuos que vigorarão nos Anos 2, 3 e 4 (+ Ano 1 seguinte) e envie à Câmara até Agosto/Ano 1.'
                  : `Vigência: ${ppaActive.validPeriodLabel}. Obras dentro do PPA custam 100% e dão +2% de aprovação; fora do PPA custam 135% e exigem Lei de Crédito Especial.`}
            </p>
          </div>
        </div>

        {/* Segmented Mode Control */}
        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 shrink-0">
          <button
            type="button"
            onClick={() => setSubMode('active')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
              subMode === 'active'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>
              PPA Vigente ({totalCompletedTargets}/{totalPlannedTargets})
            </span>
          </button>

          {canAuthorNewPpa && (
            <button
              type="button"
              onClick={() => setSubMode('draft')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                subMode === 'draft'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-sky-700 hover:bg-white/70'
              }`}
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>
                {ppaDraftStatus === 'approved' ? 'Novo PPA Aprovado' : 'Elaborar Novo PPA'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* ===================== SUBMODE A: ACTIVE PPA EXECUTION PROGRESS ===================== */}
      {subMode === 'active' && (
        <div className="space-y-5">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Metas Físicas e Programas</div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-mono-num text-xl font-extrabold text-slate-900">
                  {totalCompletedTargets} / {totalPlannedTargets}
                </span>
                <span className="text-xs font-semibold text-emerald-700">
                  {totalPlannedTargets > 0
                    ? `${Math.round((totalCompletedTargets / totalPlannedTargets) * 100)}% entregue`
                    : '0%'}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{
                    width: `${
                      totalPlannedTargets > 0
                        ? Math.min(100, (totalCompletedTargets / totalPlannedTargets) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Volume Planejado (PPA Vigente)</div>
              <div className="mt-1 font-mono-num text-xl font-extrabold text-slate-900">
                {formatCurrency(activeCost.totalCost, true)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {activeCost.totalBuildingUnits} obras/trechos · {activeCost.totalPolicies} programas contínuos
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Execuções Fora do PPA (Improviso)</div>
              <div className="mt-1 flex items-baseline justify-between">
                <span
                  className={`font-mono-num text-xl font-extrabold ${
                    ppaActive.offPlanExecutions > 0 ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {ppaActive.offPlanExecutions}
                </span>
                <span className="text-[11px] text-slate-500">Créditos Especiais</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {ppaActive.offPlanExecutions === 0
                  ? 'Gestão 100% aderente ao planejamento'
                  : 'Cada improviso custou +35% e gerou desgaste na Câmara'}
              </div>
            </div>
          </div>

          {/* Physical Building Goals Progress Grid */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-base font-bold text-slate-900">
                  Metas Físicas de Obras e Infraestrutura
                </h4>
                <p className="text-xs text-slate-500">
                  Cada unidade entregue dentro da meta abate 1 saldo e gera +2% de Aprovação Popular.
                </p>
              </div>
              {canAuthorNewPpa && ppaDraftStatus !== 'approved' && (
                <button
                  type="button"
                  onClick={() => setSubMode('draft')}
                  className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700"
                >
                  Montar Novo PPA (Ano 2–4)
                </button>
              )}
            </div>

            {activeBuildingGoals.length === 0 ? (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                Nenhuma obra física prevista neste PPA.
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {activeBuildingGoals.map((spec) => {
                  const target = ppaActive.buildingTargets[spec.id] ?? 0;
                  const done = ppaActive.buildingExecuted[spec.id] ?? 0;
                  const pct = target > 0 ? Math.min(100, (done / target) * 100) : 0;
                  const completed = done >= target;
                  const unitLabel = spec.category === 'viario' ? 'trechos' : 'concluídas';
                  const dimMeta = PPA_DIMENSION_META[spec.ppaDimension];

                  return (
                    <div
                      key={spec.id}
                      className={`rounded-xl border p-3.5 ${
                        completed
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : 'border-slate-200 bg-slate-50/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-500">
                            {dimMeta.shortLabel} · Porte {spec.size}
                          </div>
                          <div className="truncate font-display text-sm font-bold text-slate-900">
                            {spec.name}
                          </div>
                        </div>
                        <span
                          className={`font-mono-num text-xs font-extrabold whitespace-nowrap ${
                            completed ? 'text-emerald-700' : 'text-sky-700'
                          }`}
                        >
                          {done}/{target} {unitLabel}
                        </span>
                      </div>

                      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: completed ? '#10b981' : dimMeta.color,
                          }}
                        />
                      </div>

                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                        <span>Base: {formatCurrency(spec.capex, true)}/un</span>
                        <span className={completed ? 'font-semibold text-emerald-700' : 'text-slate-600'}>
                          {completed
                            ? 'Meta cumprida'
                            : `${Math.max(0, target - done)} restante(s)`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Continuous Public Policy Programs in Active PPA */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h4 className="font-display text-base font-bold text-slate-900">
              Programas de Políticas Públicas Previstos no PPA Vigente
            </h4>
            <p className="mt-0.5 text-xs text-slate-500">
              Programas incluídos no PPA podem ser implantados na aba <strong>Políticas Públicas</strong> pelo valor base (100%) e sem precisar de lei extra.
            </p>
            {activePolicyGoals.length === 0 ? (
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
                Nenhum programa contínuo previsto neste PPA.
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {activePolicyGoals.map((policy) => {
                  const delivered = Boolean(ppaActive.policyExecuted[policy.id]);
                  return (
                    <div
                      key={policy.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-3.5 ${
                        delivered
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : 'border-slate-200 bg-slate-50/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-slate-500">
                          {PPA_DIMENSION_META[policy.dimension].shortLabel}
                        </div>
                        <div className="truncate text-xs font-bold text-slate-900">
                          {policy.name}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-bold whitespace-nowrap ${
                          delivered ? 'text-emerald-700' : 'text-sky-700'
                        }`}
                      >
                        {delivered ? 'Implantado' : 'Previsto'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== SUBMODE B: AUTHOR NEW PPA (YEAR 1) ===================== */}
      {subMode === 'draft' && canAuthorNewPpa && (
        <div className="space-y-5">
          {/* Fiscal Projection & Validation Bar */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <ShieldCheck className="h-4 w-4 text-sky-600" />
                  <span>Validação Fiscal Quadrienal do Novo PPA</span>
                </div>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span
                    className={`font-mono-num text-2xl font-extrabold ${
                      isOverLimit
                        ? 'text-rose-600'
                        : isWarningZone
                          ? 'text-amber-700'
                          : 'text-slate-900'
                    }`}
                  >
                    {formatCurrency(draftCost.totalCost, true)}
                  </span>
                  <span className="text-xs text-slate-500">
                    de projeção estimada{' '}
                    <strong className="font-mono-num text-slate-800">
                      {formatCurrency(projected4Y, true)}
                    </strong>{' '}
                    (teto máximo +15%:{' '}
                    <strong className="font-mono-num text-slate-800">
                      {formatCurrency(maxAllowedBudget, true)}
                    </strong>
                    )
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
                {ppaDraftStatus === 'approved' ? (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      {gameState.year === 1
                        ? 'Novo PPA Aprovado! Entra em vigor no Ano 2'
                        : 'Novo PPA em Vigor'}
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isOverLimit || isEmptyDraft}
                    onClick={onSubmitNewPpa}
                    className="flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300 whitespace-nowrap"
                  >
                    <Send className="h-4 w-4" />
                    <span>
                      Enviar Novo PPA à Câmara ({voteOdds.chance}% chance)
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Visual Budget Capacity Meter */}
            <div className="relative mt-4 h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full transition-all ${
                  isOverLimit
                    ? 'bg-rose-600'
                    : isWarningZone
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, (budgetRatio / 1.3) * 100)}%` }}
              />
              {/* 100% projected line */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-slate-700"
                style={{ left: `${(1 / 1.3) * 100}%` }}
                title="100% da projeção quadrienal"
              />
              {/* 115% hard block limit */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-rose-700"
                style={{ left: `${(1.15 / 1.3) * 100}%` }}
                title="Limite máximo +15%"
              />
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <div className="flex items-center gap-2">
                <Landmark className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  Apoio Câmara <strong className="font-mono-num text-slate-800">{gameState.chamberSupport}%</strong>
                  {' · '}
                  {gov.label} (
                  <strong
                    className={`font-mono-num ${
                      gov.voteBonusPct > 0
                        ? 'text-emerald-700'
                        : gov.voteBonusPct < 0
                          ? 'text-rose-600'
                          : 'text-slate-700'
                    }`}
                  >
                    {gov.voteBonusPct > 0 ? `+${gov.voteBonusPct}%` : `${gov.voteBonusPct}%`}
                  </strong>
                  )
                </span>
              </div>
              <div className="font-mono-num font-semibold text-slate-700">
                {draftCost.totalBuildingUnits} obras/trechos · {draftCost.totalPolicies} programas ·{' '}
                {Math.round(budgetRatio * 100)}% da projeção
              </div>
            </div>

            {isOverLimit && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div>
                  <strong>Bloqueio Fiscal do PPA:</strong> o plano selecionado ultrapassa em mais de{' '}
                  <strong>15%</strong> a capacidade de investimento projetada para os 4 anos. Reduza metas ou programas em{' '}
                  <strong className="font-mono-num">
                    {formatCurrency(draftCost.totalCost - maxAllowedBudget, true)}
                  </strong>{' '}
                  para liberar o envio à Câmara.
                </div>
              </div>
            )}

            {ppaDraftStatus === 'rejected' && !isOverLimit && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <strong>Última votação rejeitada na Câmara:</strong> ajuste o plano, negocie Emendas Impositivas na aba LDO ou eleve sua Aprovação Popular e envie novamente.
                </div>
              </div>
            )}
          </div>

          {/* 1. Physical Building Targets Picker */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h4 className="font-display text-base font-bold text-slate-900">
                  1. Metas Físicas por Unidade e Porte (P / M / G)
                </h4>
                <p className="text-xs text-slate-500">
                  Defina a quantidade exata de cada equipamento ou trecho viário que sua gestão pretende construir nos próximos 4 anos.
                </p>
              </div>
              <span className="font-mono-num text-xs font-bold text-slate-700">
                Subtotal Obras: {formatCurrency(draftCost.buildingsCost, true)}
              </span>
            </div>

            <div className="mt-4 space-y-4">
              {PUBLIC_CATEGORIES.map((cat) => {
                const items = getBuildingsByCategory(cat.id);
                return (
                  <div key={cat.id} className="border-t border-slate-100 pt-3 first:border-t-0 first:pt-0">
                    <div className="mb-2 text-xs font-bold text-slate-700">{cat.label}</div>
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                      {items.map((spec) => {
                        const qty = ppaDraft.buildingTargets[spec.id] ?? 0;
                        const locked = ppaDraftStatus === 'approved';
                        return (
                          <div
                            key={spec.id}
                            className={`flex items-center justify-between gap-2 rounded-xl border p-3 transition-colors ${
                              qty > 0
                                ? 'border-sky-300 bg-sky-50/60'
                                : 'border-slate-200 bg-slate-50/50'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-xs font-bold text-slate-900">
                                  {spec.shortName}
                                </span>
                                <span className="font-mono-num text-[10px] font-bold text-sky-700">
                                  {spec.size}
                                </span>
                              </div>
                              <div className="mt-0.5 font-mono-num text-[11px] text-slate-500">
                                {formatCurrency(spec.capex, true)}/un
                                {qty > 0 && (
                                  <strong className="ml-1.5 text-slate-800">
                                    = {formatCurrency(qty * spec.capex, true)}
                                  </strong>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={locked || qty <= 0}
                                onClick={() => adjustBuildingQty(spec.id, -1)}
                                aria-label={`Diminuir meta de ${spec.name}`}
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-35"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-7 text-center font-mono-num text-xs font-extrabold text-slate-900">
                                {qty}
                              </span>
                              <button
                                type="button"
                                disabled={locked}
                                onClick={() => adjustBuildingQty(spec.id, 1)}
                                aria-label={`Aumentar meta de ${spec.name}`}
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-35"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Continuous Public Policy Programs Picker */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h4 className="font-display text-base font-bold text-slate-900">
                  2. Programas de Políticas Públicas Contínuas
                </h4>
                <p className="text-xs text-slate-500">
                  Inclua programas finalísticos de Saúde (15% CF) e Educação (25% MDE) — além de Segurança, Social e Lazer — para implantá-los pelo valor base (100%) e cumprir os mínimos constitucionais.
                </p>
              </div>
              <span className="font-mono-num text-xs font-bold text-slate-700">
                Subtotal Programas: {formatCurrency(draftCost.policiesCost, true)}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-4">
              {PUBLIC_POLICIES.map((policy) => {
                const selected = Boolean(ppaDraft.policyTargets[policy.id]);
                const locked = ppaDraftStatus === 'approved';
                const isConstitutional =
                  policy.dimension === 'saude' || policy.dimension === 'educacao';
                return (
                  <button
                    key={policy.id}
                    type="button"
                    disabled={locked}
                    onClick={() => toggleDraftPolicy(policy.id)}
                    className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? 'border-sky-500 bg-sky-50/70 text-slate-900'
                        : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:bg-slate-100'
                    } disabled:cursor-default`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 text-[10px] font-semibold text-slate-500">
                        <span
                          className={
                            policy.dimension === 'saude'
                              ? 'text-rose-700 font-bold'
                              : policy.dimension === 'educacao'
                                ? 'text-amber-700 font-bold'
                                : ''
                          }
                        >
                          {PPA_DIMENSION_META[policy.dimension].shortLabel}
                          {policy.dimension === 'saude'
                            ? ' · 15% CF'
                            : policy.dimension === 'educacao'
                              ? ' · 25% MDE'
                              : ''}
                        </span>
                        <span className={selected ? 'text-sky-700 font-bold' : ''}>
                          {selected ? 'Incluído' : 'Fora'}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-bold text-slate-900">{policy.name}</div>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-1 font-mono-num text-[11px] font-semibold text-slate-600">
                      <span>Implantação: {formatCurrency(policy.setupCost, true)}</span>
                      {isConstitutional && (
                        <span className="text-[10px] text-sky-700">3 níveis</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
