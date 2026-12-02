import { BUILDING_BY_ID, BUILDING_CATALOG, PUBLIC_POLICIES } from '../data/catalog';
import { GameState, PpaPlan } from '../types/game';

export const SPECIAL_CREDIT_MULTIPLIER = 1.35;
export const PPA_OVERBUDGET_TOLERANCE = 1.15; // Até +15% sobre a projeção quadrienal

export type GovernabilityTier = 'popular' | 'estavel' | 'impopular';

export interface GovernabilityProfile {
  tier: GovernabilityTier;
  label: string;
  shortDesc: string;
  voteBonusPct: number; // +15 se >=65%, -20 se <45%, 0 caso contrário
  wearMultiplier: number; // 0.5 se popular, 1.0 se estável/impopular
  tceChamberMultiplier: number; // 2.0 se impopular, 0.5 se popular, 1.0 se estável
  monthlyChamberErosion: number; // -2 se impopular, 0 caso contrário
}

export function getGovernabilityProfile(approval: number): GovernabilityProfile {
  if (approval >= 65) {
    return {
      tier: 'popular',
      label: 'Prefeito Popular',
      shortDesc: '+15% chance na Câmara · desgaste político pela metade',
      voteBonusPct: 15,
      wearMultiplier: 0.5,
      tceChamberMultiplier: 0.5,
      monthlyChamberErosion: 0,
    };
  }
  if (approval < 45) {
    return {
      tier: 'impopular',
      label: 'Prefeito Impopular',
      shortDesc: '-2% Câmara/mês · -20% em votações · rigor em dobro no TCE',
      voteBonusPct: -20,
      wearMultiplier: 1.0,
      tceChamberMultiplier: 2.0,
      monthlyChamberErosion: -2,
    };
  }
  return {
    tier: 'estavel',
    label: 'Governabilidade Estável',
    shortDesc: 'Votações regulares na Câmara · desgaste político padrão',
    voteBonusPct: 0,
    wearMultiplier: 1.0,
    tceChamberMultiplier: 1.0,
    monthlyChamberErosion: 0,
  };
}

export type BillType = 'ppa' | 'special_credit' | 'ldo_revision' | 'iptu_revision' | 'loa_budget';

/**
 * Calcula a chance transparente (0..100%) de aprovação de um projeto de lei na Câmara Municipal.
 */
export function calculateLegislativeChance(params: {
  chamberSupport: number;
  approval: number;
  billType: BillType;
  fiscalBonus?: number;
}): {
  chance: number;
  base: number;
  popularityDelta: number;
  difficultyDelta: number;
  profile: GovernabilityProfile;
} {
  const profile = getGovernabilityProfile(params.approval);
  const difficultyMap: Record<BillType, number> = {
    ppa: 15, // PPA tem forte apelo institucional
    loa_budget: 14, // LOA é lei obrigatória de funcionamento do município
    special_credit: 4, // Crédito especial enfrenta questionamentos por falta de planejamento
    ldo_revision: 8,
    iptu_revision: -6, // Revisão da PGV de IPTU é politicamente sensível
  };

  const difficultyDelta = difficultyMap[params.billType] + (params.fiscalBonus ?? 0);
  const raw = params.chamberSupport + difficultyDelta + profile.voteBonusPct;
  const chance = Math.max(8, Math.min(96, Math.round(raw)));

  return {
    chance,
    base: params.chamberSupport,
    popularityDelta: profile.voteBonusPct,
    difficultyDelta,
    profile,
  };
}

/**
 * Calcula o custo político real (perda de apoio na Câmara) aplicando o redutor de Prefeito Popular.
 */
export function getSpecialCreditChamberCost(approval: number): number {
  const profile = getGovernabilityProfile(approval);
  // Base -5% de apoio na Câmara; metade (-2.5% -> -3%) se Prefeito Popular (>=65%)
  return Math.max(2, Math.round(5 * profile.wearMultiplier));
}

/**
 * Projeção realista de capacidade de investimentos para o quadriênio (4 anos) do Novo PPA.
 * Baseia-se na margem livre anual projetada + crescimento estimado + parcela do caixa atual,
 * garantindo um piso viável baseado na RCL anualizada.
 */
export function calculateProjected4YearInvestmentBudget(state: GameState): number {
  const annualFree = Math.max(0, state.fiscal.freeInvestmentMarginAnnual);
  const rclFloor = state.fiscal.rclAnnualized * 0.92;
  const projected = Math.max(rclFloor, annualFree * 4.2 + Math.max(0, state.cash) * 0.75);
  // Arredonda para múltiplos de R$ 50 mil para leitura limpa
  return Math.round(projected / 50_000) * 50_000;
}

export function calculatePpaPlanCost(plan: PpaPlan): {
  buildingsCost: number;
  policiesCost: number;
  totalCost: number;
  totalBuildingUnits: number;
  totalPolicies: number;
} {
  let buildingsCost = 0;
  let totalBuildingUnits = 0;
  for (const spec of BUILDING_CATALOG) {
    const qty = Math.max(0, plan.buildingTargets[spec.id] ?? 0);
    if (qty > 0) {
      buildingsCost += qty * spec.capex;
      totalBuildingUnits += qty;
    }
  }

  let policiesCost = 0;
  let totalPolicies = 0;
  for (const policy of PUBLIC_POLICIES) {
    if (plan.policyTargets[policy.id]) {
      policiesCost += policy.setupCost;
      totalPolicies += 1;
    }
  }

  return {
    buildingsCost,
    policiesCost,
    totalCost: buildingsCost + policiesCost,
    totalBuildingUnits,
    totalPolicies,
  };
}

export function getBuildingPpaRemaining(plan: PpaPlan, specId: string): number {
  const target = plan.buildingTargets[specId] ?? 0;
  const done = plan.buildingExecuted[specId] ?? 0;
  return Math.max(0, target - done);
}

export function isPolicyInPpaAvailable(plan: PpaPlan, policyId: string): boolean {
  return Boolean(plan.policyTargets[policyId]) && !plan.policyExecuted[policyId];
}

export function getEffectiveBuildingCost(
  plan: PpaPlan,
  specId: string,
  discountSuspended = false
): {
  inPpa: boolean;
  remaining: number;
  baseCost: number;
  effectiveCost: number;
  discountSuspended: boolean;
} {
  const spec = BUILDING_BY_ID[specId];
  const baseCost = spec ? spec.capex : 0;
  const remaining = getBuildingPpaRemaining(plan, specId);
  const inPpa = !discountSuspended && remaining > 0;
  const effectiveCost = inPpa ? baseCost : Math.round(baseCost * SPECIAL_CREDIT_MULTIPLIER);
  return { inPpa, remaining, baseCost, effectiveCost, discountSuspended };
}

export function getEffectivePolicyCost(
  plan: PpaPlan,
  policyId: string,
  discountSuspended = false
): {
  inPpa: boolean;
  baseCost: number;
  effectiveCost: number;
  discountSuspended: boolean;
} {
  const policy = PUBLIC_POLICIES.find((p) => p.id === policyId);
  const baseCost = policy ? policy.setupCost : 0;
  const inPpa = !discountSuspended && isPolicyInPpaAvailable(plan, policyId);
  const effectiveCost = inPpa ? baseCost : Math.round(baseCost * SPECIAL_CREDIT_MULTIPLIER);
  return { inPpa, baseCost, effectiveCost, discountSuspended };
}
