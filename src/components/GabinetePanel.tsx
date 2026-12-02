import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Coins,
  FileText,
  Gavel,
  HeartPulse,
  Landmark,
  Lightbulb,
  Lock,
  Scale,
  Send,
  Shield,
  Sparkles,
  Trees,
  Users,
} from 'lucide-react';
import {
  CONTINGENCY_LABELS,
  POLICY_INTENSITY_META,
  POLICY_INTENSITY_ORDER,
  PPA_DIMENSION_META,
  PUBLIC_POLICIES,
} from '../data/catalog';
import { GABINETE_TUTORIALS } from '../data/gabineteTips';
import {
  getActiveBudgetDeadlines,
  isPpaDiscountSuspended,
  LDO_DEADLINE_MONTH,
  LOA_WINDOW_START_MONTH,
} from '../engine/budgetCalendar';
import {
  CONSTITUTIONAL_EDUCATION_MIN,
  CONSTITUTIONAL_HEALTH_MIN,
  LRF_ALERT_LIMIT,
  LRF_MAX_LIMIT,
  LRF_PRUDENTIAL_LIMIT,
} from '../engine/fiscalEngine';
import {
  calculateLegislativeChance,
  getEffectivePolicyCost,
  getGovernabilityProfile,
} from '../engine/politicsEngine';
import { soundEngine } from '../engine/sound';
import {
  ContingencyItemId,
  GabineteTab,
  GameState,
  LdoState,
  PolicyIntensity,
  PpaDimension,
  PpaPlan,
  TaxCompensationMeasure,
  VoluntaryTransferRule,
} from '../types/game';
import { formatCurrency, formatPct } from '../utils/format';
import { ContextualTipBanner } from './ContextualTipBanner';
import { PpaBuilderPanel } from './PpaBuilderPanel';

interface GabinetePanelProps {
  gameState: GameState;
  activeTab: GabineteTab;
  seenTips: Partial<Record<GabineteTab, boolean>>;
  onDismissTip: (tab: GabineteTab) => void;
  onChangeTab: (tab: GabineteTab) => void;
  onUpdatePpaDraft: (nextDraft: PpaPlan) => void;
  onSubmitNewPpa: () => void;
  onSubmitLoa: () => void;
  onUpdateLdoDraft: (nextDraft: LdoState) => void;
  onApplyLdoImmediate: () => void;
  onTogglePolicy: (policyId: string) => void;
  onChangePolicyLevel: (policyId: string, level: PolicyIntensity) => void;
}

const TABS: { id: GabineteTab; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'loa', label: 'LOA & Fiscal', Icon: Coins },
  { id: 'ppa', label: 'PPA (4 Anos)', Icon: ClipboardList },
  { id: 'ldo', label: 'LDO (7 Diretrizes)', Icon: Scale },
  { id: 'politicas', label: 'Políticas Públicas', Icon: Shield },
];

export const GabinetePanel: React.FC<GabinetePanelProps> = ({
  gameState,
  activeTab,
  seenTips,
  onDismissTip,
  onChangeTab,
  onUpdatePpaDraft,
  onSubmitNewPpa,
  onSubmitLoa,
  onUpdateLdoDraft,
  onApplyLdoImmediate,
  onTogglePolicy,
  onChangePolicyLevel,
}) => {
  const [manualTipOpen, setManualTipOpen] = useState<boolean>(false);

  // Reset manual tip reopen when switching tabs so unseen tabs auto-show and seen tabs stay clean
  useEffect(() => {
    setManualTipOpen(false);
  }, [activeTab]);

  const isFirstVisit = !seenTips[activeTab];
  const showTip = isFirstVisit || manualTipOpen;
  const activeTutorial = GABINETE_TUTORIALS[activeTab];

  const handleDismissCurrentTip = () => {
    if (isFirstVisit) {
      onDismissTip(activeTab);
    } else {
      soundEngine.playClick();
    }
    setManualTipOpen(false);
  };

  const handleToggleTipButton = () => {
    if (showTip) {
      handleDismissCurrentTip();
    } else {
      soundEngine.playClick();
      setManualTipOpen(true);
    }
  };

  const govProfile = getGovernabilityProfile(gameState.approval);
  const ldoBillType =
    gameState.ldoDraft.updateIptuPgv && !gameState.ldoActive.updateIptuPgv
      ? 'iptu_revision'
      : 'ldo_revision';
  const ldoVoteOdds = calculateLegislativeChance({
    chamberSupport: gameState.chamberSupport,
    approval: gameState.approval,
    billType: ldoBillType,
  });
  const loaVoteOdds = calculateLegislativeChance({
    chamberSupport: gameState.chamberSupport,
    approval: gameState.approval,
    billType: 'loa_budget',
  });

  const activeDeadlines = getActiveBudgetDeadlines(gameState);
  const discountSuspended = isPpaDiscountSuspended(gameState);
  const { fiscal, metrics, ldoActive, ldoDraft, activePolicies, budgetCalendar } = gameState;
  const loaSubmittedThisYear = Boolean(budgetCalendar.loaSubmittedYears[gameState.year]);
  const ldoSubmittedThisYear = Boolean(budgetCalendar.ldoSubmittedYears[gameState.year]);
  const canSubmitLoaNow =
    budgetCalendar.duodecimoActive ||
    (!loaSubmittedThisYear && gameState.month >= LOA_WINDOW_START_MONTH);
  const lrfBlockedPersonnel =
    fiscal.lrfStatus === 'Prudencial' || fiscal.lrfStatus === 'Excedido';

  // LOA Annualized Waterfall rows
  const grossAnnual = fiscal.grossCurrentRevenue * 12;
  const fundebAnnual = fiscal.fundebDeduction * 12;
  const rclAnnual = fiscal.rclAnnualized;
  const personnelAnnual = fiscal.personnelTotal * 12;
  const opexAnnual = fiscal.opexTotal * 12;
  const mandatoryOtherAnnual =
    (fiscal.debtService + fiscal.amendmentsCost + fiscal.voluntaryTransfersCost) * 12;
  const freeMarginAnnual = fiscal.freeInvestmentMarginAnnual;

  const waterfallMax = Math.max(1, grossAnnual);

  const waterfallSteps = [
    {
      label: 'Receita Corrente Bruta (Anual)',
      value: grossAnnual,
      startPct: 0,
      widthPct: 100,
      barColor: 'bg-sky-600',
      textColor: 'text-sky-700',
      sign: '',
    },
    {
      label: '(-) Dedução Legal Fundeb (20%)',
      value: -fundebAnnual,
      startPct: (rclAnnual / waterfallMax) * 100,
      widthPct: (fundebAnnual / waterfallMax) * 100,
      barColor: 'bg-slate-400',
      textColor: 'text-slate-600',
      sign: '-',
    },
    {
      label: '(=) Receita Corrente Líquida (RCL)',
      value: rclAnnual,
      startPct: 0,
      widthPct: (rclAnnual / waterfallMax) * 100,
      barColor: 'bg-sky-500',
      textColor: 'text-slate-900 font-bold',
      sign: '',
    },
    {
      label: `(-) Folha de Pessoal (${formatPct(fiscal.lrfPersonnelPct)} RCL)`,
      value: -personnelAnnual,
      startPct: Math.max(0, ((rclAnnual - personnelAnnual) / waterfallMax) * 100),
      widthPct: Math.min(100, (personnelAnnual / waterfallMax) * 100),
      barColor: fiscal.lrfStatus === 'Excedido' ? 'bg-rose-500' : 'bg-amber-500',
      textColor: 'text-amber-700',
      sign: '-',
    },
    {
      label: '(-) Custeio Operacional e Serviços',
      value: -opexAnnual,
      startPct: Math.max(
        0,
        ((rclAnnual - personnelAnnual - opexAnnual) / waterfallMax) * 100
      ),
      widthPct: Math.min(100, (opexAnnual / waterfallMax) * 100),
      barColor: 'bg-orange-400',
      textColor: 'text-orange-700',
      sign: '-',
    },
    {
      label: '(-) Dívida, Emendas Impositivas e ONGs',
      value: -mandatoryOtherAnnual,
      startPct: Math.max(0, (Math.max(0, freeMarginAnnual) / waterfallMax) * 100),
      widthPct: Math.min(100, (mandatoryOtherAnnual / waterfallMax) * 100),
      barColor: 'bg-indigo-400',
      textColor: 'text-indigo-700',
      sign: '-',
    },
    {
      label: '(=) Margem Livre Anual de Investimento',
      value: freeMarginAnnual,
      startPct: 0,
      widthPct: Math.min(100, (Math.abs(freeMarginAnnual) / waterfallMax) * 100),
      barColor: freeMarginAnnual >= 0 ? 'bg-emerald-500' : 'bg-rose-600',
      textColor: freeMarginAnnual >= 0 ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold',
      sign: freeMarginAnnual >= 0 ? '+' : '',
    },
  ];

  // LDO Helpers
  const togglePriorityDim = (dim: PpaDimension) => {
    const exists = ldoDraft.priorityDimensions.includes(dim);
    if (exists) {
      if (ldoDraft.priorityDimensions.length <= 1) return;
      onUpdateLdoDraft({
        ...ldoDraft,
        priorityDimensions: ldoDraft.priorityDimensions.filter((d) => d !== dim),
      });
    } else {
      if (ldoDraft.priorityDimensions.length >= 3) return;
      onUpdateLdoDraft({
        ...ldoDraft,
        priorityDimensions: [...ldoDraft.priorityDimensions, dim],
      });
    }
  };

  const moveContingencyItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= ldoDraft.contingencyOrder.length) return;
    const next = [...ldoDraft.contingencyOrder];
    const tmp = next[index];
    next[index] = next[target];
    next[target] = tmp;
    onUpdateLdoDraft({ ...ldoDraft, contingencyOrder: next });
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-slate-50 pt-14 pb-24 sm:pt-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Gabinete Header & Tab Navigation */}
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">
              Gabinete do Prefeito · Exercício Ano {gameState.year}
            </div>
            <h2 className="mt-0.5 font-display text-2xl font-extrabold tracking-tight text-slate-900">
              Planejamento Orçamentário e Gestão Fiscal
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1">
              {TABS.map(({ id, label, Icon }) => {
                const tabDeadline = activeDeadlines.find((d) => d.tab === id);
                const urgentTab =
                  tabDeadline &&
                  (tabDeadline.severity === 'overdue' || tabDeadline.severity === 'urgent');
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeTab(id)}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      activeTab === id
                        ? 'bg-sky-600 text-white'
                        : urgentTab
                          ? tabDeadline.severity === 'overdue'
                            ? 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                            : 'bg-amber-50 text-amber-900 hover:bg-amber-100'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                    {urgentTab && (
                      <span
                        className={`rounded px-1 py-0.5 text-[10px] font-extrabold ${
                          activeTab === id
                            ? 'bg-white/20 text-white'
                            : tabDeadline.severity === 'overdue'
                              ? 'bg-rose-600 text-white'
                              : 'bg-amber-500 text-white'
                        }`}
                      >
                        {tabDeadline.severity === 'overdue' ? 'Atraso' : 'Prazo'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleToggleTipButton}
              aria-expanded={showTip}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                showTip
                  ? 'border-sky-300 bg-sky-50 text-sky-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Lightbulb className="h-3.5 w-3.5" />
              <span>{showTip ? 'Ocultar Dica' : 'Dicas'}</span>
            </button>
          </div>
        </div>

        {/* Contextual First-Visit / On-Demand Tutorial Banner */}
        {showTip && activeTutorial && (
          <ContextualTipBanner
            tutorial={activeTutorial}
            isFirstVisit={isFirstVisit}
            onDismiss={handleDismissCurrentTip}
          />
        )}

        {/* ===================== TAB 1: LOA & FISCAL ===================== */}
        {activeTab === 'loa' && (
          <div className="mt-6 space-y-6">
            {/* Constitutional LOA Submission Card (Deadline: October / Month 10) */}
            <div
              className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                budgetCalendar.duodecimoActive
                  ? 'border-rose-300 bg-rose-50'
                  : loaSubmittedThisYear
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : canSubmitLoaNow
                      ? 'border-amber-200 bg-amber-50/70'
                      : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    budgetCalendar.duodecimoActive
                      ? 'bg-rose-100 text-rose-700'
                      : loaSubmittedThisYear
                        ? 'bg-emerald-100 text-emerald-700'
                        : canSubmitLoaNow
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-sky-100 text-sky-700'
                  }`}
                >
                  {budgetCalendar.duodecimoActive ? (
                    <Lock className="h-4.5 w-4.5" />
                  ) : loaSubmittedThisYear ? (
                    <CheckCircle2 className="h-4.5 w-4.5" />
                  ) : (
                    <CalendarClock className="h-4.5 w-4.5" />
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900">
                    <span>
                      {budgetCalendar.duodecimoActive
                        ? `Regime de Duodécimos Ativo (Ano ${gameState.year}) — Obras Bloqueadas`
                        : loaSubmittedThisYear
                          ? `LOA do Ano ${gameState.year} Protocolada e Aprovada na Câmara`
                          : `Calendário Constitucional da LOA · Prazo: Outubro/Ano ${gameState.year}`}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {budgetCalendar.duodecimoActive
                      ? 'A LOA anterior não foi aprovada antes da virada do ano. Aprove a LOA tardia na Câmara agora para destravar investimentos.'
                      : loaSubmittedThisYear
                        ? 'Orçamento anual regularizado dentro das exigências constitucionais, garantindo a continuidade das obras no próximo exercício.'
                        : canSubmitLoaNow
                          ? `Janela aberta (Julho a Outubro). Envie a LOA para votação antes do fim de Outubro para evitar -5% Câmara, alerta no TCE e regime de duodécimos.`
                          : `A janela legal de envio da LOA à Câmara abre em Julho (Mês 7) e encerra em Outubro (Mês 10). Mantenha RCL, Saúde (15%) e Educação (25%) equilibrados.`}
                  </p>
                </div>
              </div>

              {canSubmitLoaNow && (
                <button
                  type="button"
                  onClick={onSubmitLoa}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0 ${
                    budgetCalendar.duodecimoActive
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-sky-600 hover:bg-sky-700'
                  }`}
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    {budgetCalendar.duodecimoActive
                      ? `Regularizar LOA Agora (${loaVoteOdds.chance}%)`
                      : `Protocolar LOA na Câmara (${loaVoteOdds.chance}%)`}
                  </span>
                </button>
              )}
            </div>
            {/* Top 3 Constitutional & LRF Gauges */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* LRF Pessoal */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">LRF · Despesa com Pessoal</span>
                  <span
                    className={`font-mono-num font-bold ${
                      fiscal.lrfStatus === 'Normal'
                        ? 'text-emerald-700'
                        : fiscal.lrfStatus === 'Alerta'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                    }`}
                  >
                    {fiscal.lrfStatus} · {formatPct(fiscal.lrfPersonnelPct)}
                  </span>
                </div>
                <div className="relative mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full transition-all ${
                      fiscal.lrfStatus === 'Excedido'
                        ? 'bg-rose-600'
                        : fiscal.lrfStatus === 'Prudencial'
                          ? 'bg-orange-500'
                          : fiscal.lrfStatus === 'Alerta'
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, (fiscal.lrfPersonnelPct / 60) * 100)}%` }}
                  />
                  {/* Threshold markers: 48.6%, 51.3%, 54.0% on a 0..60 scale */}
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-amber-600/80"
                    style={{ left: `${(LRF_ALERT_LIMIT / 60) * 100}%` }}
                    title="Alerta 48,6%"
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-orange-600/80"
                    style={{ left: `${(LRF_PRUDENTIAL_LIMIT / 60) * 100}%` }}
                    title="Prudencial 51,3%"
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-rose-700"
                    style={{ left: `${(LRF_MAX_LIMIT / 60) * 100}%` }}
                    title="Máximo 54,0%"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Alerta 48,6%</span>
                  <span>Prudencial 51,3%</span>
                  <span>Máximo 54%</span>
                </div>
              </div>

              {/* Saúde >= 15% */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Mínimo Constitucional · Saúde</span>
                  <span
                    className={`font-mono-num font-bold ${
                      fiscal.healthSpendPct >= CONSTITUTIONAL_HEALTH_MIN
                        ? 'text-emerald-700'
                        : 'text-rose-600'
                    }`}
                  >
                    {formatPct(fiscal.healthSpendPct)} ({fiscal.healthSpendPct >= 15 ? 'Cumprido' : 'Abaixo'})
                  </span>
                </div>
                <div className="relative mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full ${
                      fiscal.healthSpendPct >= CONSTITUTIONAL_HEALTH_MIN
                        ? 'bg-emerald-500'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.min(100, (fiscal.healthSpendPct / 30) * 100)}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-slate-800"
                    style={{ left: '50%' }}
                    title="Mínimo 15%"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Obrigatório: 15,0% da base</span>
                  <span className="font-mono-num font-semibold text-rose-700">
                    Programas: +{formatPct(fiscal.healthPoliciesContributionPct)}
                  </span>
                </div>
              </div>

              {/* Educação >= 25% */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Mínimo Constitucional · Educação</span>
                  <span
                    className={`font-mono-num font-bold ${
                      fiscal.educationSpendPct >= CONSTITUTIONAL_EDUCATION_MIN
                        ? 'text-emerald-700'
                        : 'text-rose-600'
                    }`}
                  >
                    {formatPct(fiscal.educationSpendPct)} ({fiscal.educationSpendPct >= 25 ? 'Cumprido' : 'Abaixo'})
                  </span>
                </div>
                <div className="relative mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full ${
                      fiscal.educationSpendPct >= CONSTITUTIONAL_EDUCATION_MIN
                        ? 'bg-sky-500'
                        : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.min(100, (fiscal.educationSpendPct / 40) * 100)}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-slate-800"
                    style={{ left: `${(25 / 40) * 100}%` }}
                    title="Mínimo 25%"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Obrigatório: 25,0% da base</span>
                  <span className="font-mono-num font-semibold text-amber-700">
                    Programas: +{formatPct(fiscal.educationPoliciesContributionPct)}
                  </span>
                </div>
              </div>
            </div>

            {/* Active Economic Shock Notice */}
            {gameState.revenueShockMonths > 0 && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <strong>Choque Econômico em Curso:</strong> Repasses de FPM e ICMS estão reduzidos em{' '}
                  <strong className="font-mono-num">
                    {Math.round((1 - gameState.revenueShockFactor) * 100)}%
                  </strong>{' '}
                  pelos próximos <strong className="font-mono-num">{gameState.revenueShockMonths}</strong>{' '}
                  mês(es). Acompanhe o contingenciamento da LDO abaixo.
                </div>
              </div>
            )}

            {/* Constitutional Programs Contribution Strip (15% Health / 25% Education) */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Programas Finalísticos nos Mínimos Constitucionais (Saúde 15% · Educação 25%)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Custeio finalístico em Saúde e Educação computa 100% nos pisos da Constituição mesmo em anos sem grandes obras físicas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeTab('politicas')}
                  className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100 whitespace-nowrap"
                >
                  Ajustar Programas e Intensidade
                </button>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                {/* Saúde Programs */}
                <div className="rounded-lg border border-rose-100 bg-rose-50/40 p-3">
                  <div className="flex items-center justify-between text-xs font-bold text-rose-900">
                    <span>Saúde (Art. 198 CF · Piso 15%)</span>
                    <span className="font-mono-num">
                      +{formatPct(fiscal.healthPoliciesContributionPct)} via programas
                    </span>
                  </div>
                  <div className="mt-2 space-y-1 text-xs">
                    {PUBLIC_POLICIES.filter((p) => p.dimension === 'saude').map((p) => {
                      const active = activePolicies.includes(p.id);
                      const level = gameState.policyLevels[p.id] ?? 'basico';
                      const pct = fiscal.policyConstitutionalPctById[p.id] ?? 0;
                      return (
                        <div key={p.id} className="flex items-center justify-between gap-2">
                          <span className={`truncate ${active ? 'font-medium text-slate-800' : 'text-slate-400'}`}>
                            {p.name}
                            {active && (
                              <span className="ml-1 text-[10px] font-semibold text-rose-700">
                                ({POLICY_INTENSITY_META[level].shortLabel})
                              </span>
                            )}
                          </span>
                          <span
                            className={`font-mono-num shrink-0 font-bold ${
                              active ? 'text-rose-700' : 'text-slate-400'
                            }`}
                          >
                            {active ? `+${formatPct(pct)}` : 'Inativo'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Educação Programs */}
                <div className="rounded-lg border border-amber-100 bg-amber-50/40 p-3">
                  <div className="flex items-center justify-between text-xs font-bold text-amber-900">
                    <span>Educação (Art. 212 CF · Piso 25% MDE)</span>
                    <span className="font-mono-num">
                      +{formatPct(fiscal.educationPoliciesContributionPct)} via programas
                    </span>
                  </div>
                  <div className="mt-2 space-y-1 text-xs">
                    {PUBLIC_POLICIES.filter((p) => p.dimension === 'educacao').map((p) => {
                      const active = activePolicies.includes(p.id);
                      const level = gameState.policyLevels[p.id] ?? 'basico';
                      const pct = fiscal.policyConstitutionalPctById[p.id] ?? 0;
                      return (
                        <div key={p.id} className="flex items-center justify-between gap-2">
                          <span className={`truncate ${active ? 'font-medium text-slate-800' : 'text-slate-400'}`}>
                            {p.name}
                            {active && (
                              <span className="ml-1 text-[10px] font-semibold text-amber-800">
                                ({POLICY_INTENSITY_META[level].shortLabel})
                              </span>
                            )}
                          </span>
                          <span
                            className={`font-mono-num shrink-0 font-bold ${
                              active ? 'text-amber-700' : 'text-slate-400'
                            }`}
                          >
                            {active ? `+${formatPct(pct)}` : 'Inativo'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Cascata Orçamentária (LOA) */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Cascata da LOA — Rigidez Orçamentária Anualizada
                  </h3>
                  <p className="text-xs text-slate-500">
                    Quanto da receita municipal já está comprometida com deduções, folha e custeio antes da margem livre de investimento.
                  </p>
                </div>
                <div className="text-xs text-slate-600">
                  Dívida Consolidada:{' '}
                  <strong className="font-mono-num text-slate-900">
                    {formatPct(fiscal.debtPctRcl)} RCL
                  </strong>{' '}
                  (Meta LDO: {ldoActive.debtLimitPct}%)
                </div>
              </div>

              <div className="mt-5 space-y-3">
                {waterfallSteps.map((step) => (
                  <div key={step.label} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-12">
                    <div className="text-xs font-medium text-slate-700 sm:col-span-4">
                      {step.label}
                    </div>
                    <div className="relative h-6 w-full rounded-md bg-slate-100 sm:col-span-6">
                      <div
                        className={`absolute top-0.5 bottom-0.5 rounded-sm ${step.barColor}`}
                        style={{
                          left: `${Math.max(0, Math.min(98, step.startPct))}%`,
                          width: `${Math.max(2, Math.min(100 - step.startPct, step.widthPct))}%`,
                        }}
                      />
                    </div>
                    <div className={`text-right font-mono-num text-xs sm:col-span-2 ${step.textColor}`}>
                      {step.sign}
                      {formatCurrency(Math.abs(step.value), true)}
                    </div>
                  </div>
                ))}
              </div>

              {fiscal.contingencyActive && (
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <strong>Contingenciamento LDO em Execução:</strong> cortes ativos em{' '}
                    {fiscal.contingencyCutItems.join(', ')}, preservando{' '}
                    <span className="font-mono-num font-bold">
                      {formatCurrency(fiscal.contingencySavingsMonthly, true)}/mês
                    </span>
                    .
                  </div>
                </div>
              )}
            </div>

            {/* Revenues & Snowball Cost Breakdown */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Receitas Mensais */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Composição das Receitas (Mensal)
                </h3>
                <div className="mt-3 divide-y divide-slate-100 text-xs">
                  {[
                    { name: 'IPTU (Próprio · PGV)', val: fiscal.iptu, cat: 'Própria' },
                    { name: 'ISS (Comércio e Serviços)', val: fiscal.iss, cat: 'Própria' },
                    { name: 'ITBI e Taxas Municipais', val: fiscal.itbi + fiscal.taxas, cat: 'Própria' },
                    { name: 'FPM (Fundo de Participação)', val: fiscal.fpm, cat: 'Transferência' },
                    { name: 'ICMS e IPVA (Cota Estadual)', val: fiscal.icms + fiscal.ipva, cat: 'Transferência' },
                    { name: 'Fundeb e SUS (Vinculadas)', val: fiscal.fundeb + fiscal.sus, cat: 'Vinculada' },
                    { name: '(-) Dedução Legal Fundeb (20%)', val: -fiscal.fundebDeduction, cat: 'Dedução' },
                  ].map((row) => (
                    <div key={row.name} className="flex items-center justify-between py-2">
                      <div>
                        <span className="font-medium text-slate-800">{row.name}</span>
                        <span className="ml-2 text-[11px] text-slate-400">· {row.cat}</span>
                      </div>
                      <span
                        className={`font-mono-num font-semibold ${
                          row.val < 0 ? 'text-rose-600' : 'text-slate-900'
                        }`}
                      >
                        {formatCurrency(row.val)}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between pt-2.5 text-sm font-bold text-sky-800">
                    <span>Receita Corrente Líquida (RCL)</span>
                    <span className="font-mono-num">{formatCurrency(fiscal.rclMonthly)}</span>
                  </div>
                </div>
              </div>

              {/* Despesas & Efeito Bola de Neve */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Efeito Bola de Neve do Custeio (Mensal)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Cada equipamento inaugurado adiciona folha de pessoal e custeio permanente ao orçamento.
                </p>
                <div className="mt-3 divide-y divide-slate-100 text-xs">
                  {[
                    { name: 'Folha Base da Administração', val: fiscal.personnelBase },
                    { name: 'Folha de Equipamentos Inaugurados', val: fiscal.personnelFacilities },
                    { name: 'Folha de Políticas Contínuas (Seg./Soc.)', val: fiscal.personnelPolicies },
                    { name: 'Custeio Operacional (Base + Obras + Políticas)', val: fiscal.opexTotal },
                    { name: 'Emendas Parlamentares Impositivas', val: fiscal.amendmentsCost },
                    { name: 'Transferências Voluntárias e Dívida', val: fiscal.voluntaryTransfersCost + fiscal.debtService },
                  ].map((row) => (
                    <div key={row.name} className="flex items-center justify-between py-2">
                      <span className="font-medium text-slate-800">{row.name}</span>
                      <span className="font-mono-num font-semibold text-slate-900">
                        {formatCurrency(row.val)}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between pt-2.5 text-sm font-bold">
                    <span className="text-slate-900">Resultado Corrente Mensal</span>
                    <span
                      className={`font-mono-num ${
                        fiscal.monthlyBalance >= 0 ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {fiscal.monthlyBalance >= 0 ? '+' : ''}
                      {formatCurrency(fiscal.monthlyBalance)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB 2: PPA (METAS FÍSICAS & ELABORAÇÃO ANO 1) ===================== */}
        {activeTab === 'ppa' && (
          <PpaBuilderPanel
            gameState={gameState}
            onUpdatePpaDraft={onUpdatePpaDraft}
            onSubmitNewPpa={onSubmitNewPpa}
          />
        )}

        {/* ===================== TAB 3: LDO (7 DECISÕES REAIS) ===================== */}
        {activeTab === 'ldo' && (
          <div className="mt-6 space-y-5">
            {/* Governability & Chamber Thermometer */}
            <div
              className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                govProfile.tier === 'popular'
                  ? 'border-emerald-200 bg-emerald-50/70'
                  : govProfile.tier === 'impopular'
                    ? 'border-rose-200 bg-rose-50/70'
                    : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-start gap-3">
                <Landmark
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    govProfile.tier === 'popular'
                      ? 'text-emerald-700'
                      : govProfile.tier === 'impopular'
                        ? 'text-rose-700'
                        : 'text-sky-600'
                  }`}
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900">
                    <span>Termômetro de Governabilidade: {govProfile.label}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">
                      Aprovação {gameState.approval}% · Câmara {gameState.chamberSupport}%
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{govProfile.shortDesc}</p>
                  <p className="mt-1 text-[11px] font-semibold text-slate-700">
                    {ldoSubmittedThisYear ? (
                      <span className="text-emerald-700">
                        LDO do Ano {gameState.year} já protocolada e aprovada dentro do calendário legal.
                      </span>
                    ) : gameState.month <= LDO_DEADLINE_MONTH ? (
                      <span className="text-amber-800">
                        Prazo legal da LDO: até Abril (Mês 4) do Ano {gameState.year} · Clique ao lado para protocolar e evitar LDO restritiva.
                      </span>
                    ) : (
                      <span className="text-rose-700">
                        Prazo de Abril ultrapassado (LDO restritiva imposta). Protocole uma nova LDO acima para regularizar.
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onApplyLdoImmediate}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0"
              >
                <FileText className="h-4 w-4" />
                <span>
                  {ldoSubmittedThisYear
                    ? `Revisar LDO Agora (${ldoVoteOdds.chance}% chance)`
                    : `Protocolar LDO na Câmara (${ldoVoteOdds.chance}% chance)`}
                </span>
              </button>
            </div>

            <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Lei de Diretrizes Orçamentárias (LDO) — As 7 Decisões Reais
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Configure abaixo as regras fiscais, de pessoal, tributos e emendas. Elas entram automaticamente na virada do ano ou passam por votação imediata na Câmara acima.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Decisão 1: Até 3 Dimensões Prioritárias do PPA */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs font-semibold text-sky-700">01. Prioridades do PPA</div>
                <h4 className="mt-0.5 font-display text-sm font-bold text-slate-900">
                  Escolha até 3 dimensões prioritárias ({ldoDraft.priorityDimensions.length}/3)
                </h4>
                <p className="mt-1 text-xs text-slate-500">
                  Dimensões prioritárias ficam protegidas contra congelamento de obras não-prioritárias e fortalecem o apoio político.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(Object.keys(PPA_DIMENSION_META) as PpaDimension[]).map((dim) => {
                    const selected = ldoDraft.priorityDimensions.includes(dim);
                    return (
                      <button
                        key={dim}
                        type="button"
                        onClick={() => togglePriorityDim(dim)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          selected
                            ? 'border-sky-600 bg-sky-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {PPA_DIMENSION_META[dim].shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Decisão 2: Metas Fiscais */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs font-semibold text-sky-700">02. Anexo de Metas Fiscais</div>
                <h4 className="mt-0.5 font-display text-sm font-bold text-slate-900">
                  Resultado Primário e Limite de Dívida Consolidada
                </h4>
                <div className="mt-3 space-y-3">
                  <div>
                    <div className="text-xs font-medium text-slate-600">
                      Meta de Resultado Primário (% da RCL)
                    </div>
                    <div className="mt-1.5 grid grid-cols-3 gap-2">
                      {[
                        { val: 3, label: 'Superávit +3%' },
                        { val: 0, label: 'Equilíbrio 0%' },
                        { val: -2, label: 'Déficit -2%' },
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() =>
                            onUpdateLdoDraft({ ...ldoDraft, primaryResultTargetPct: opt.val })
                          }
                          className={`rounded-lg border py-2 text-xs font-semibold ${
                            ldoDraft.primaryResultTargetPct === opt.val
                              ? 'border-sky-600 bg-sky-50 text-sky-800'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-600">
                      Teto da Dívida Consolidada (% da RCL)
                    </div>
                    <div className="mt-1.5 grid grid-cols-3 gap-2">
                      {[40, 60, 80].map((lim) => (
                        <button
                          key={lim}
                          type="button"
                          onClick={() => onUpdateLdoDraft({ ...ldoDraft, debtLimitPct: lim })}
                          className={`rounded-lg border py-2 font-mono-num text-xs font-semibold ${
                            ldoDraft.debtLimitPct === lim
                              ? 'border-sky-600 bg-sky-50 text-sky-800'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          Até {lim}% RCL
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Decisão 3: Ordem de Contingenciamento */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs font-semibold text-sky-700">
                  03. Contingenciamento (Limitação de Empenho)
                </div>
                <h4 className="mt-0.5 font-display text-sm font-bold text-slate-900">
                  Ordem de corte se a receita frustrar (1º ao 5º)
                </h4>
                <p className="mt-1 text-xs text-slate-500">
                  Mantenha Saúde e Educação no final da fila para não violar os mínimos constitucionais.
                </p>
                <div className="mt-3 space-y-1.5">
                  {ldoDraft.contingencyOrder.map((itemId: ContingencyItemId, idx: number) => {
                    const info = CONTINGENCY_LABELS[itemId];
                    return (
                      <div
                        key={itemId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-800">
                            <span className="mr-1.5 font-mono-num text-sky-700">{idx + 1}º</span>
                            {info.label}
                          </div>
                          <div className="truncate text-[11px] text-slate-500">
                            {info.description}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveContingencyItem(idx, -1)}
                            aria-label="Subir na fila de corte"
                            className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === ldoDraft.contingencyOrder.length - 1}
                            onClick={() => moveContingencyItem(idx, 1)}
                            aria-label="Descer na fila de corte"
                            className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Decisão 4 & 7: Transferências Voluntárias & Emendas Parlamentares */}
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="text-xs font-semibold text-sky-700">
                    04. Transferências Voluntárias a ONGs / Entidades
                  </div>
                  <h4 className="mt-0.5 font-display text-sm font-bold text-slate-900">
                    Critério de Repasses e Convênios
                  </h4>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'rigorosa', label: 'Rigorosa', note: 'Menor custo' },
                        { id: 'moderada', label: 'Moderada', note: 'Equilibrada' },
                        { id: 'flexivel', label: 'Flexível', note: '+Aprovação' },
                      ] as { id: VoluntaryTransferRule; label: string; note: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onUpdateLdoDraft({ ...ldoDraft, voluntaryTransfers: opt.id })
                        }
                        className={`rounded-lg border p-2.5 text-left transition-colors ${
                          ldoDraft.voluntaryTransfers === opt.id
                            ? 'border-sky-600 bg-sky-50 text-sky-900'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.label}</div>
                        <div className="text-[11px] text-slate-500">{opt.note}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Decisão 7: Emendas Parlamentares */}
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="text-xs font-semibold text-sky-700">
                    07. Emendas Parlamentares Impositivas
                  </div>
                  <div className="mt-0.5 flex items-center justify-between">
                    <h4 className="font-display text-sm font-bold text-slate-900">
                      Percentual reservado aos vereadores
                    </h4>
                    <span className="font-mono-num text-sm font-bold text-sky-700">
                      {formatPct(ldoDraft.parliamentaryAmendmentsPct)} RCL
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.2}
                    max={2.0}
                    step={0.2}
                    value={ldoDraft.parliamentaryAmendmentsPct}
                    onChange={(e) =>
                      onUpdateLdoDraft({
                        ...ldoDraft,
                        parliamentaryAmendmentsPct: Number(e.target.value),
                      })
                    }
                    className="mt-3 w-full accent-sky-600"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                    <span>1,2% (Mínimo legal · -0,8%/mês)</span>
                    <span>2,0% (Resgate político · +3,2%/mês)</span>
                  </div>
                  {govProfile.tier === 'impopular' && (
                    <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                      <strong>Dica de Governabilidade:</strong> Sua baixa popularidade está reduzindo o Apoio na Câmara em -2%/mês. Elevar as Emendas para 1,8%–2,0% compensa a erosão e recupera votos para aprovar leis.
                    </div>
                  )}
                </div>
              </div>

              {/* Decisão 5: Diretrizes de Pessoal */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-sky-700">05. Diretrizes de Pessoal</div>
                  {lrfBlockedPersonnel && (
                    <span className="flex items-center gap-1 text-[11px] font-bold text-rose-600">
                      <Lock className="h-3 w-3" /> Vedado (LRF &ge; 51,3%)
                    </span>
                  )}
                </div>
                <h4 className="mt-0.5 font-display text-sm font-bold text-slate-900">
                  Reajuste Salarial, Criação de Cargos e Concurso Público
                </h4>
                <p className="mt-1 text-xs text-slate-500">
                  Se vetar Concurso Público e inaugurar Hospital/UPA/Escola, o equipamento opera com déficit de equipe (55% da capacidade).
                </p>

                <div className="mt-3 space-y-2">
                  {[
                    {
                      key: 'allowSalaryRaise' as const,
                      title: 'Autorizar Reajuste Salarial (+5% folha)',
                      desc: 'Eleva aprovação e apoio, mas aumenta despesa permanente com pessoal.',
                    },
                    {
                      key: 'allowCreatePositions' as const,
                      title: 'Autorizar Criação de Cargos',
                      desc: 'Permite expandir estrutura para novas políticas públicas.',
                    },
                    {
                      key: 'allowPublicExam' as const,
                      title: 'Autorizar Concurso Público',
                      desc: 'Garante 100% de equipe em novos hospitais, UPAs, escolas e guarda.',
                    },
                  ].map((toggle) => {
                    const checked = lrfBlockedPersonnel ? false : ldoDraft[toggle.key];
                    return (
                      <label
                        key={toggle.key}
                        className={`flex items-start justify-between gap-3 rounded-lg border p-3 ${
                          lrfBlockedPersonnel
                            ? 'border-slate-200 bg-slate-100 opacity-70'
                            : 'cursor-pointer border-slate-200 bg-slate-50 hover:bg-slate-100/70'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-800">{toggle.title}</div>
                          <div className="text-[11px] text-slate-500">{toggle.desc}</div>
                        </div>
                        <input
                          type="checkbox"
                          disabled={lrfBlockedPersonnel}
                          checked={checked}
                          onChange={(e) =>
                            onUpdateLdoDraft({ ...ldoDraft, [toggle.key]: e.target.checked })
                          }
                          className="mt-0.5 h-4 w-4 rounded accent-sky-600"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Decisão 6: Alterações Tributárias */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs font-semibold text-sky-700">
                  06. Alterações na Legislação Tributária
                </div>
                <h4 className="mt-0.5 font-display text-sm font-bold text-slate-900">
                  Planta Genérica do IPTU e Incentivo Fiscal de ISS
                </h4>
                <div className="mt-3 space-y-3">
                  <label className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        Atualizar Planta Genérica de Valores (IPTU +24%)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Amplia fortemente a RCL própria e alivia a LRF, com desgaste moderado na aprovação popular.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={ldoDraft.updateIptuPgv}
                      onChange={(e) =>
                        onUpdateLdoDraft({ ...ldoDraft, updateIptuPgv: e.target.checked })
                      }
                      className="mt-0.5 h-4 w-4 rounded accent-sky-600"
                    />
                  </label>

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <label className="flex cursor-pointer items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-slate-800">
                          Conceder Incentivo Fiscal de ISS (Atrai Empresas)
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Acelera comércios e indústrias, mas exige Medida de Compensação (Art. 14 da LRF).
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={ldoDraft.issIncentive}
                        onChange={(e) =>
                          onUpdateLdoDraft({ ...ldoDraft, issIncentive: e.target.checked })
                        }
                        className="mt-0.5 h-4 w-4 rounded accent-sky-600"
                      />
                    </label>

                    {ldoDraft.issIncentive && (
                      <div className="mt-3 border-t border-slate-200 pt-2.5">
                        <label className="block text-[11px] font-semibold text-slate-700">
                          Medida de Compensação (Art. 14 LRF)
                        </label>
                        <select
                          value={ldoDraft.issCompensation}
                          onChange={(e) =>
                            onUpdateLdoDraft({
                              ...ldoDraft,
                              issCompensation: e.target.value as TaxCompensationMeasure,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
                        >
                          <option value="combate_sonegacao">
                            Combate à Sonegação e Malha Fiscal (Recomendado)
                          </option>
                          <option value="revisao_isencoes">
                            Revisão de Isenções Antigas
                          </option>
                          <option value="corte_custeio">
                            Redução Linear de 6% no Custeio
                          </option>
                          <option value="nenhuma">
                            Sem compensação (Irregularidade perante o TCE!)
                          </option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB 4: POLÍTICAS PÚBLICAS CONTÍNUAS ===================== */}
        {activeTab === 'politicas' && (
          <div className="mt-6 space-y-6">
            {/* Summary indicators (Saúde 15%, Educação 25%, Segurança, Social, Lazer/Cultura) */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-700">
                    <HeartPulse className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-medium text-slate-500">Saúde · Piso 15%</div>
                    <div
                      className={`font-mono-num text-base font-extrabold ${
                        fiscal.healthSpendPct >= CONSTITUTIONAL_HEALTH_MIN
                          ? 'text-emerald-700'
                          : 'text-rose-600'
                      }`}
                    >
                      {formatPct(fiscal.healthSpendPct)}
                    </div>
                  </div>
                </div>
                <div className="mt-1.5 font-mono-num text-[11px] text-rose-700">
                  Programas: +{formatPct(fiscal.healthPoliciesContributionPct)}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                    <BookOpen className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-medium text-slate-500">Educação · Piso 25%</div>
                    <div
                      className={`font-mono-num text-base font-extrabold ${
                        fiscal.educationSpendPct >= CONSTITUTIONAL_EDUCATION_MIN
                          ? 'text-emerald-700'
                          : 'text-rose-600'
                      }`}
                    >
                      {formatPct(fiscal.educationSpendPct)}
                    </div>
                  </div>
                </div>
                <div className="mt-1.5 font-mono-num text-[11px] text-amber-800">
                  Programas: +{formatPct(fiscal.educationPoliciesContributionPct)}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                    <Shield className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-medium text-slate-500">Segurança</div>
                    <div className="font-mono-num text-base font-extrabold text-slate-900">
                      {metrics.safetyIndex}/100
                    </div>
                  </div>
                </div>
                <div className="mt-1.5 text-[11px] text-slate-500">Índice urbano</div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-700">
                    <Users className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-medium text-slate-500">Desenv. Social</div>
                    <div className="font-mono-num text-base font-extrabold text-slate-900">
                      {metrics.socialIndex}/100
                    </div>
                  </div>
                </div>
                <div className="mt-1.5 text-[11px] text-slate-500">Proteção e emprego</div>
              </div>

              <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-3.5 lg:col-span-1">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                    <Trees className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-medium text-slate-500">Lazer e Cultura</div>
                    <div className="font-mono-num text-base font-extrabold text-slate-900">
                      {metrics.avgLeisureCoverage}%
                    </div>
                  </div>
                </div>
                <div className="mt-1.5 text-[11px] text-slate-500">Cobertura média</div>
              </div>
            </div>

            {/* Section 1: Programas Finalísticos de Saúde (15%) e Educação (25%) */}
            {[
              {
                title: 'Programas Finalísticos de Saúde (15% CF) e Educação (25% MDE)',
                subtitle:
                  'Computam 100% nos mínimos constitucionais e permitem ajustar a intensidade (Básico, Intermediário ou Pleno) para calibrar o investimento mensal e a aprovação popular.',
                items: PUBLIC_POLICIES.filter(
                  (p) => p.dimension === 'saude' || p.dimension === 'educacao'
                ),
              },
              {
                title: 'Programas de Segurança Pública, Desenvolvimento Social e Lazer/Cultura',
                subtitle:
                  'Elevam segurança, renda, atividade comercial (ISS) e bem-estar nos bairros sem exigir terrenos no mapa.',
                items: PUBLIC_POLICIES.filter(
                  (p) => p.dimension !== 'saude' && p.dimension !== 'educacao'
                ),
              },
            ].map((group) => (
              <div key={group.title} className="space-y-3">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">{group.title}</h3>
                  <p className="text-xs text-slate-500">{group.subtitle}</p>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {group.items.map((policy) => {
                    const isActive = activePolicies.includes(policy.id);
                    const costInfo = getEffectivePolicyCost(
                      gameState.ppaActive,
                      policy.id,
                      discountSuspended
                    );
                    const blockedDuodecimo = !isActive && budgetCalendar.duodecimoActive;
                    const hasCash = gameState.cash >= costInfo.effectiveCost;
                    const level: PolicyIntensity = policy.supportsIntensity
                      ? (gameState.policyLevels[policy.id] ?? 'basico')
                      : 'basico';
                    const intensityMeta = POLICY_INTENSITY_META[level];
                    const monthlyCost = Math.round(
                      (policy.opexMonthly + policy.personnelMonthly * gameState.salaryMultiplier) *
                        intensityMeta.costMultiplier
                    );
                    const isHealth = policy.dimension === 'saude';
                    const isEdu = policy.dimension === 'educacao';
                    const exactConstPct = isActive
                      ? (fiscal.policyConstitutionalPctById[policy.id] ?? 0)
                      : Number(
                          ((monthlyCost / Math.max(100_000, fiscal.constitutionalBase)) * 100).toFixed(1)
                        );

                    return (
                      <div
                        key={policy.id}
                        className={`flex flex-col justify-between rounded-xl border p-4 ${
                          isActive
                            ? 'border-emerald-300 bg-emerald-50/40'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                            <span
                              className={
                                isHealth
                                  ? 'font-bold text-rose-700'
                                  : isEdu
                                    ? 'font-bold text-amber-700'
                                    : ''
                              }
                            >
                              {PPA_DIMENSION_META[policy.dimension].shortLabel}
                              {isHealth ? ' · Art. 198 (15%)' : isEdu ? ' · Art. 212 (25%)' : ''}
                            </span>
                            {isActive ? (
                              <span className="flex items-center gap-1 text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Em execução
                              </span>
                            ) : blockedDuodecimo ? (
                              <span className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
                                Bloqueado (Duodécimos)
                              </span>
                            ) : costInfo.inPpa ? (
                              <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                No PPA: 1 restante
                              </span>
                            ) : (
                              <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                {discountSuspended
                                  ? 'PPA atrasado: +35%'
                                  : 'Fora do PPA: +35% / Lei'}
                              </span>
                            )}
                          </div>

                          <h4 className="mt-1.5 font-display text-sm font-bold text-slate-900">
                            {policy.name}
                          </h4>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">
                            {policy.description}
                          </p>

                          {/* 3-Tier Adjustable Intensity Selector for Health & Education Finalistic Programs */}
                          {policy.supportsIntensity && (
                            <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-2">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-semibold text-slate-600">
                                  Intensidade do Programa
                                </span>
                                <span
                                  className={`font-mono-num font-bold ${
                                    isHealth ? 'text-rose-700' : 'text-amber-700'
                                  }`}
                                >
                                  +{formatPct(exactConstPct)} {isHealth ? 'na Saúde' : 'na Educação'}
                                </span>
                              </div>
                              <div className="mt-1.5 grid grid-cols-3 gap-1">
                                {POLICY_INTENSITY_ORDER.map((tier) => {
                                  const selected = level === tier;
                                  return (
                                    <button
                                      key={tier}
                                      type="button"
                                      onClick={() => onChangePolicyLevel(policy.id, tier)}
                                      className={`rounded-md px-2 py-1 text-[11px] font-bold transition-colors ${
                                        selected
                                          ? isHealth
                                            ? 'bg-rose-600 text-white'
                                            : 'bg-amber-600 text-white'
                                          : 'bg-white text-slate-600 hover:bg-slate-100'
                                      }`}
                                    >
                                      {POLICY_INTENSITY_META[tier].shortLabel}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <div className="mt-3 space-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                            <div className="flex justify-between">
                              <span>
                                {costInfo.inPpa ? 'Implantação (No PPA):' : 'Implantação (+35%):'}
                              </span>
                              <strong
                                className={`font-mono-num ${
                                  !isActive && !hasCash
                                    ? 'text-rose-600'
                                    : costInfo.inPpa
                                      ? 'text-slate-900'
                                      : 'text-amber-800'
                                }`}
                              >
                                {formatCurrency(costInfo.effectiveCost, true)}
                              </strong>
                            </div>
                            <div className="flex justify-between">
                              <span>Custeio + Folha/mês:</span>
                              <strong className="font-mono-num text-slate-900">
                                {formatCurrency(monthlyCost, true)}
                              </strong>
                            </div>
                            <div className="flex justify-between">
                              <span>Impacto:</span>
                              <strong className="text-sky-700">
                                {policy.supportsIntensity
                                  ? `+${Math.round(policy.safetyOrSocialScore * intensityMeta.coverageMultiplier)}% cob. · +${formatPct(exactConstPct)} piso`
                                  : `+${policy.safetyOrSocialScore} pts · +${Math.round(policy.growthBoost * 100)}% economia`}
                              </strong>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!isActive && (!hasCash || blockedDuodecimo)}
                          onClick={() => onTogglePolicy(policy.id)}
                          className={`mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                            isActive
                              ? 'border border-rose-200 bg-white text-rose-700 hover:bg-rose-50'
                              : !hasCash || blockedDuodecimo
                                ? 'cursor-not-allowed bg-slate-200 text-slate-500'
                                : costInfo.inPpa
                                  ? 'bg-sky-600 text-white hover:bg-sky-700'
                                  : 'bg-amber-600 text-white hover:bg-amber-700'
                          }`}
                        >
                          {blockedDuodecimo ? (
                            <Lock className="h-3.5 w-3.5" />
                          ) : isActive || costInfo.inPpa ? (
                            <Sparkles className="h-3.5 w-3.5" />
                          ) : (
                            <Gavel className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {isActive
                              ? 'Suspender Programa'
                              : blockedDuodecimo
                                ? 'Bloqueado (LOA em Duodécimos)'
                                : !hasCash
                                  ? 'Caixa Insuficiente'
                                  : costInfo.inPpa
                                    ? 'Implantar Política (No PPA)'
                                    : 'Pedir Crédito Especial (+35%)'}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
