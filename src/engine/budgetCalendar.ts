import {
  BudgetCalendarState,
  BudgetPieceId,
  GabineteTab,
  GameState,
  LdoState,
} from '../types/game';
import { MONTH_NAMES } from '../utils/format';

export const PPA_DEADLINE_MONTH = 8; // Agosto do Ano 1
export const LDO_DEADLINE_MONTH = 4; // Abril de cada ano (Jan-Abr)
export const LOA_WINDOW_START_MONTH = 7; // Julho de cada ano (Jul-Out)
export const LOA_DEADLINE_MONTH = 10; // Outubro de cada ano

export interface ActiveBudgetDeadline {
  piece: BudgetPieceId;
  tab: GabineteTab;
  label: string;
  deadlineLabel: string;
  /** Meses restantes contando o mês atual (0 = último mês / vence no fim deste turno; < 0 = atrasado) */
  monthsRemaining: number;
  severity: 'info' | 'urgent' | 'overdue';
  headline: string;
  detail: string;
}

export function createInitialBudgetCalendar(): BudgetCalendarState {
  return {
    ppaLatePenaltyApplied: false,
    ldoSubmittedYears: {},
    ldoLatePenaltyYears: {},
    loaSubmittedYears: {},
    loaLatePenaltyYears: {},
    duodecimoActive: false,
  };
}

/**
 * Verdadeiro quando o PPA passou do prazo legal (Agosto/Ano 1) e ainda não foi regularizado.
 * Enquanto estiver pendente, o município perde o desconto de planejamento nas obras.
 */
export function isPpaDiscountSuspended(state: GameState): boolean {
  return state.budgetCalendar.ppaLatePenaltyApplied && state.ppaDraftStatus !== 'approved';
}

/**
 * Retorna uma LDO restritiva padrão imposta quando o prefeito perde o prazo de Abril.
 */
export function createRestrictiveLdo(base: LdoState, year: number): LdoState {
  return {
    ...base,
    year,
    sanctionedForYear: year,
    priorityDimensions: ['saude'],
    allowSalaryRaise: false,
    allowCreatePositions: false,
    allowPublicExam: false,
    updateIptuPgv: false,
    voluntaryTransfers: 'rigorosa',
  };
}

/**
 * Avalia todas as peças orçamentárias constitucionais (PPA, LDO, LOA) que estão
 * na janela legal de envio ou em atraso/duodécimos no mês atual.
 */
export function getActiveBudgetDeadlines(state: GameState): ActiveBudgetDeadline[] {
  const { year, month, ppaDraftStatus, budgetCalendar } = state;
  const list: ActiveBudgetDeadline[] = [];

  // 1. Regime de Duodécimos (LOA atrasada bloqueando novas obras — prioridade máxima!)
  if (budgetCalendar.duodecimoActive) {
    list.push({
      piece: 'loa',
      tab: 'loa',
      label: 'LOA em Duodécimos',
      deadlineLabel: `Regularização imediata (Ano ${year})`,
      monthsRemaining: -1,
      severity: 'overdue',
      headline: `Regime de Duodécimos ativo no Ano ${year}: novas obras bloqueadas!`,
      detail:
        'A LOA não foi aprovada no prazo legal. Protocolize e aprove a LOA tardia no Gabinete → LOA para destravar investimentos.',
    });
  }

  // 2. PPA — Prazo Agosto (Mês 8) do Ano 1
  if (ppaDraftStatus !== 'approved') {
    if (year === 1 && month <= PPA_DEADLINE_MONTH) {
      const remaining = PPA_DEADLINE_MONTH - month;
      const severity = remaining <= 1 ? 'urgent' : 'info';
      const remainingText =
        remaining === 0
          ? 'Último mês! Envie o PPA à Câmara antes de encerrar Agosto/Ano 1'
          : remaining === 1
            ? 'Resta 1 mês para enviar o PPA à Câmara (Prazo: Agosto/Ano 1)'
            : `Restam ${remaining} meses para enviar o PPA à Câmara (Prazo: Agosto/Ano 1)`;
      list.push({
        piece: 'ppa',
        tab: 'ppa',
        label: 'PPA (4 Anos)',
        deadlineLabel: 'Agosto/Ano 1',
        monthsRemaining: remaining,
        severity,
        headline: remainingText,
        detail:
          'Monte as metas físicas de obras e programas contínuos e submeta à votação na Câmara para evitar infração no TCE e perda do desconto de planejamento.',
      });
    } else if (budgetCalendar.ppaLatePenaltyApplied) {
      list.push({
        piece: 'ppa',
        tab: 'ppa',
        label: 'PPA em Atraso',
        deadlineLabel: 'Venceu em Agosto/Ano 1',
        monthsRemaining: -1,
        severity: 'overdue',
        headline: 'PPA em atraso constitucional: obras sem desconto de planejamento!',
        detail:
          'O prazo de Agosto/Ano 1 foi ultrapassado. Regularize e aprove o Novo PPA no Gabinete → PPA para restabelecer o custo base (100%).',
      });
    }
  }

  // 3. LDO — Prazo Abril (Mês 4) de cada ano (Jan a Abr)
  const ldoSubmittedThisYear = Boolean(budgetCalendar.ldoSubmittedYears[year]);
  if (!ldoSubmittedThisYear && month <= LDO_DEADLINE_MONTH) {
    const remaining = LDO_DEADLINE_MONTH - month;
    const severity = remaining <= 1 ? 'urgent' : 'info';
    const remainingText =
      remaining === 0
        ? `Último mês! Protocolize a LDO do Ano ${year} até o fim de Abril`
        : remaining === 1
          ? `Resta 1 mês para enviar a LDO à Câmara (Prazo: Abril/Ano ${year})`
          : `Restam ${remaining} meses para enviar a LDO à Câmara (Prazo: Abril/Ano ${year})`;
    list.push({
      piece: 'ldo',
      tab: 'ldo',
      label: `LDO Ano ${year}`,
      deadlineLabel: `Abril/Ano ${year}`,
      monthsRemaining: remaining,
      severity,
      headline: remainingText,
      detail:
        'Defina as 7 diretrizes fiscais e envie à Câmara até Abril. Se perder o prazo, será imposta LDO restritiva (veto a concursos e reajustes) e -4% de apoio.',
    });
  }

  // 4. LOA — Janela Julho (Mês 7) a Outubro (Mês 10) de cada ano
  const loaSubmittedThisYear = Boolean(budgetCalendar.loaSubmittedYears[year]);
  if (!loaSubmittedThisYear && month >= LOA_WINDOW_START_MONTH && month <= LOA_DEADLINE_MONTH) {
    const remaining = LOA_DEADLINE_MONTH - month;
    const severity = remaining <= 1 ? 'urgent' : 'info';
    const targetYearLabel = year < 4 ? `Ano ${year + 1}` : 'próximo exercício';
    const remainingText =
      remaining === 0
        ? `Último mês! Envie a LOA (${targetYearLabel}) à Câmara até o fim de Outubro`
        : remaining === 1
          ? `Resta 1 mês para enviar a LOA à Câmara (Prazo: Outubro/Ano ${year})`
          : `Restam ${remaining} meses para enviar a LOA à Câmara (Prazo: Outubro/Ano ${year})`;
    list.push({
      piece: 'loa',
      tab: 'loa',
      label: `LOA (${targetYearLabel})`,
      deadlineLabel: `Outubro/Ano ${year}`,
      monthsRemaining: remaining,
      severity,
      headline: remainingText,
      detail:
        'Protocolize a Lei Orçamentária Anual na Câmara até Outubro para evitar alerta no TCE, -5% de apoio e bloqueio por duodécimos no ano seguinte.',
    });
  } else if (
    !loaSubmittedThisYear &&
    month > LOA_DEADLINE_MONTH &&
    budgetCalendar.loaLatePenaltyYears[year] &&
    !budgetCalendar.duodecimoActive
  ) {
    list.push({
      piece: 'loa',
      tab: 'loa',
      label: 'LOA em Atraso',
      deadlineLabel: `Venceu em Outubro/Ano ${year}`,
      monthsRemaining: -1,
      severity: 'overdue',
      headline: `LOA do Ano ${year} atrasada! Regularize antes de Janeiro para evitar Duodécimos.`,
      detail:
        'Se o exercício virar sem LOA aprovada, novas obras ficarão bloqueadas em regime de duodécimos até a aprovação tardia.',
    });
  }

  // Sort by highest urgency first (overdue -> urgent -> info, then fewest months left)
  const rank = { overdue: 0, urgent: 1, info: 2 };
  list.sort((a, b) => {
    if (rank[a.severity] !== rank[b.severity]) return rank[a.severity] - rank[b.severity];
    return a.monthsRemaining - b.monthsRemaining;
  });

  return list;
}

export function getBudgetMonthLabel(month: number, year: number): string {
  return `${MONTH_NAMES[month - 1]}/Ano ${year}`;
}
