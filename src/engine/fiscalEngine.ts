import {
  BUILDING_BY_ID,
  CONTINGENCY_LABELS,
  POLICY_INTENSITY_META,
  PUBLIC_POLICIES,
} from '../data/catalog';
import {
  CityMetrics,
  FiscalBreakdown,
  LdoState,
  LrfStatus,
  PolicyIntensity,
  TileData,
} from '../types/game';

export const LRF_ALERT_LIMIT = 48.6;
export const LRF_PRUDENTIAL_LIMIT = 51.3;
export const LRF_MAX_LIMIT = 54.0;
export const CONSTITUTIONAL_HEALTH_MIN = 15.0;
export const CONSTITUTIONAL_EDUCATION_MIN = 25.0;

export function getLrfStatus(pct: number): LrfStatus {
  if (pct >= LRF_MAX_LIMIT) return 'Excedido';
  if (pct >= LRF_PRUDENTIAL_LIMIT) return 'Prudencial';
  if (pct >= LRF_ALERT_LIMIT) return 'Alerta';
  return 'Normal';
}

export function calculateCityMetrics(
  grid: TileData[][],
  activePolicies: string[],
  policyLevels: Record<string, PolicyIntensity> = {}
): CityMetrics {
  let houses = 0;
  let shops = 0;
  let industries = 0;
  let population = 620; // População rural/distrital base
  let jobs = 280;

  let urbanTiles = 0;
  let sumHealth = 0;
  let sumEdu = 0;
  let sumWater = 0;
  let sumSewage = 0;
  let sumEnergy = 0;
  let sumLeisure = 0;
  let understaffedBuildings = 0;

  const popBySize = { P: 110, M: 280, G: 680 };
  const jobsComBySize = { P: 55, M: 165, G: 420 };
  const jobsIndBySize = { P: 95, M: 260, G: 640 };

  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      const tile = grid[y][x];
      if (tile.structure?.kind === 'private') {
        urbanTiles++;
        sumHealth += tile.healthCoverage;
        sumEdu += tile.educationCoverage;
        sumWater += tile.waterCoverage;
        sumSewage += tile.sewageCoverage;
        sumEnergy += tile.energyCoverage;
        sumLeisure += tile.leisureCoverage;

        if (tile.structure.zone === 'residential') {
          houses++;
          population += popBySize[tile.structure.size];
        } else if (tile.structure.zone === 'commercial') {
          shops++;
          jobs += jobsComBySize[tile.structure.size];
        } else {
          industries++;
          jobs += jobsIndBySize[tile.structure.size];
        }
      } else if (tile.structure?.kind === 'public') {
        if (tile.structure.staffingRatio < 0.99) {
          understaffedBuildings++;
        }
      }
    }
  }

  let safetyIndex = 36;
  let socialIndex = 38;
  let leisurePolicyBonus = 0;
  let healthPolicyBonus = 0;
  let educationPolicyBonus = 0;

  for (const policyId of activePolicies) {
    const p = PUBLIC_POLICIES.find((item) => item.id === policyId);
    if (!p) continue;
    const level: PolicyIntensity = p.supportsIntensity ? (policyLevels[policyId] ?? 'basico') : 'basico';
    const covMult = POLICY_INTENSITY_META[level].coverageMultiplier;
    if (p.dimension === 'seguranca') safetyIndex += p.safetyOrSocialScore;
    if (p.dimension === 'social') socialIndex += p.safetyOrSocialScore;
    if (p.dimension === 'lazer') leisurePolicyBonus += Math.round(p.safetyOrSocialScore * 0.7);
    if (p.dimension === 'saude') healthPolicyBonus += Math.round(p.safetyOrSocialScore * covMult);
    if (p.dimension === 'educacao') educationPolicyBonus += Math.round(p.safetyOrSocialScore * covMult);
  }

  const divisor = Math.max(1, urbanTiles);
  return {
    population,
    jobs,
    houses,
    shops,
    industries,
    avgHealthCoverage: Math.min(100, Math.round(sumHealth / divisor) + healthPolicyBonus),
    avgEducationCoverage: Math.min(100, Math.round(sumEdu / divisor) + educationPolicyBonus),
    avgWaterCoverage: Math.min(100, Math.round(sumWater / divisor)),
    avgSewageCoverage: Math.min(100, Math.round(sumSewage / divisor)),
    avgEnergyCoverage: Math.min(100, Math.round(sumEnergy / divisor)),
    avgLeisureCoverage: Math.min(100, Math.round(sumLeisure / divisor) + leisurePolicyBonus),
    safetyIndex: Math.min(100, Math.round(safetyIndex)),
    socialIndex: Math.min(100, Math.round(socialIndex)),
    understaffedBuildings,
  };
}

export function calculateFiscalBreakdown(params: {
  grid: TileData[][];
  metrics: CityMetrics;
  ldo: LdoState;
  activePolicies: string[];
  policyLevels?: Record<string, PolicyIntensity>;
  cash: number;
  capexThisMonth: number;
  itbiBonusMonth: number;
  salaryMultiplier: number;
  debtConsolidated?: number;
  revenueShockFactor?: number;
}): FiscalBreakdown {
  const {
    grid,
    metrics,
    ldo,
    activePolicies,
    policyLevels = {},
    cash,
    capexThisMonth,
    itbiBonusMonth,
    salaryMultiplier,
    revenueShockFactor = 1.0,
  } = params;

  // 1. RECEITAS PRÓPRIAS (mensais)
  let totalPgvValue = 0;
  let commercialScore = 0;
  let industrialScore = 0;
  let roadCount = 0;

  let personnelFacilities = 0;
  let opexFacilities = 0;
  let healthDirectSpend = 0;
  let educationDirectSpend = 0;
  let leisureSpend = 0;
  let healthCapacity = 0;
  let eduCapacity = 0;

  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      const tile = grid[y][x];
      if (tile.roadSize) {
        roadCount++;
        const roadSpec = BUILDING_BY_ID[`viario_${tile.roadSize}`];
        if (roadSpec) {
          opexFacilities += roadSpec.opexMonthly;
          personnelFacilities += roadSpec.personnelMonthly * salaryMultiplier;
        }
      }

      if (tile.structure?.kind === 'private') {
        const sizeMult =
          tile.structure.size === 'G' ? 3.4 : tile.structure.size === 'M' ? 1.85 : 1.0;
        totalPgvValue += Math.max(18, tile.landValue) * sizeMult;
        if (tile.structure.zone === 'commercial') {
          commercialScore += sizeMult * (1 + tile.landValue / 140);
        } else if (tile.structure.zone === 'industrial') {
          industrialScore += sizeMult * (1 + tile.energyCoverage / 150);
        }
      } else if (tile.structure?.kind === 'public') {
        const spec = BUILDING_BY_ID[tile.structure.specId];
        if (!spec) continue;
        // Se tem déficit de equipe por veto de concurso, gasta 65% da folha prevista, mas opera a 55% da eficiência
        const effectiveStaffPay =
          tile.structure.staffingRatio < 0.99 ? 0.65 : 1.0;
        const pCost = spec.personnelMonthly * effectiveStaffPay * salaryMultiplier;
        const oCost = spec.opexMonthly;

        personnelFacilities += pCost;
        opexFacilities += oCost;

        if (spec.category === 'saude') {
          healthDirectSpend += pCost + oCost;
          healthCapacity += spec.capacity * tile.structure.staffingRatio;
        } else if (spec.category === 'educacao') {
          educationDirectSpend += pCost + oCost;
          eduCapacity += spec.capacity * tile.structure.staffingRatio;
        } else if (spec.category === 'lazer') {
          leisureSpend += pCost + oCost;
        }
      }
    }
  }

  // Políticas Públicas Contínuas (inclui Programas Finalísticos de Saúde e Educação com 3 intensidades)
  let personnelPolicies = 0;
  let opexPolicies = 0;
  let policyGrowthMult = 1.0;
  let healthPoliciesSpend = 0;
  let educationPoliciesSpend = 0;
  const policySpendById: Record<string, number> = {};

  for (const policyId of activePolicies) {
    const policy = PUBLIC_POLICIES.find((p) => p.id === policyId);
    if (!policy) continue;
    const level: PolicyIntensity = policy.supportsIntensity
      ? (policyLevels[policyId] ?? 'basico')
      : 'basico';
    const costMult = POLICY_INTENSITY_META[level].costMultiplier;
    const pCost = policy.personnelMonthly * salaryMultiplier * costMult;
    const oCost = policy.opexMonthly * costMult;

    personnelPolicies += pCost;
    opexPolicies += oCost;
    policyGrowthMult += policy.growthBoost * 0.35;

    const totalProg = pCost + oCost;
    if (policy.dimension === 'saude') {
      healthDirectSpend += totalProg;
      healthPoliciesSpend += totalProg;
      policySpendById[policyId] = totalProg;
    } else if (policy.dimension === 'educacao') {
      educationDirectSpend += totalProg;
      educationPoliciesSpend += totalProg;
      policySpendById[policyId] = totalProg;
    } else if (policy.dimension === 'lazer') {
      leisureSpend += totalProg;
    }
  }

  // LDO Tax Rules
  const pgvMult = ldo.updateIptuPgv ? 1.24 : 1.0;
  const issIncentiveMult = ldo.issIncentive ? 0.84 : 1.0;
  const issCompensationBonus =
    ldo.issIncentive && ldo.issCompensation === 'combate_sonegacao'
      ? 1.12
      : ldo.issIncentive && ldo.issCompensation === 'revisao_isencoes'
        ? 1.1
        : 1.0;

  const iptu = Math.round((28_000 + totalPgvValue * 92) * pgvMult);
  const iss = Math.round(
    (26_000 + commercialScore * 8_800 + industrialScore * 5_600) *
      issIncentiveMult *
      issCompensationBonus *
      policyGrowthMult
  );
  const itbi = Math.round(9_500 + (metrics.houses + metrics.shops) * 420 + itbiBonusMonth);
  const taxas = Math.round(
    11_000 +
      (metrics.houses * 340 + metrics.shops * 620 + metrics.industries * 980) *
        (0.65 + (metrics.avgWaterCoverage + metrics.avgSewageCoverage) / 400)
  );

  // 2. TRANSFERÊNCIAS CONSTITUCIONAIS E LEGAIS (sujeitas a choque econômico em FPM/ICMS)
  const fpm = Math.round((135_000 + Math.sqrt(metrics.population) * 2_250) * revenueShockFactor);
  const icms = Math.round(
    (78_000 + industrialScore * 11_500 + commercialScore * 6_400 + metrics.population * 12) *
      revenueShockFactor
  );
  const ipva = Math.round(24_000 + roadCount * 360 + metrics.population * 9.5);
  const fundeb = Math.round(48_000 + Math.min(metrics.population * 0.28, eduCapacity * 0.45) * 95);
  const sus = Math.round(32_000 + Math.min(metrics.population, healthCapacity) * 16.5);

  const grossCurrentRevenue =
    iptu + iss + itbi + taxas + fpm + icms + ipva + fundeb + sus;

  // Dedução obrigatória de 20% do FUNDEB sobre FPM + ICMS + IPVA
  const fundebDeduction = Math.round((fpm + icms + ipva) * 0.2);
  const rclMonthly = Math.max(100_000, grossCurrentRevenue - fundebDeduction);
  const rclAnnualized = rclMonthly * 12;

  // 3. DESPESAS CORRENTES BASE + INSTALAÇÕES + POLÍTICAS
  // Estrutura administrativa básica da Prefeitura + Secretarias de Saúde/Educação
  const personnelBase = Math.round(94_000 * salaryMultiplier);
  const opexBase = 58_000;

  // Base institucional de saúde e educação (merenda, medicamentos, professores/agentes comunitários iniciais)
  const baseHealthAdmin = 34_000;
  const baseEducationAdmin = 56_000;

  // Transferências voluntárias a ONGs / Entidades (LDO)
  let voluntaryTransfersCost =
    ldo.voluntaryTransfers === 'rigorosa'
      ? 9_000
      : ldo.voluntaryTransfers === 'moderada'
        ? 19_000
        : 32_000;

  // Emendas Parlamentares Impositivas (% da RCL definido na LDO)
  const amendmentsCost = Math.round(rclMonthly * (ldo.parliamentaryAmendmentsPct / 100));

  // Dívida Consolidada estimada (cresce se caixa ficar negativo)
  const baseDebt = params.debtConsolidated ?? Math.round(rclAnnualized * 0.22);
  const debtConsolidated = Math.max(0, baseDebt + (cash < 0 ? Math.abs(cash) : 0));
  const debtService = Math.round(debtConsolidated * 0.0085); // Juros + amortização mensal
  const debtPctRcl = (debtConsolidated / rclAnnualized) * 100;

  let opexAdjusted = opexBase + opexFacilities + opexPolicies;
  if (ldo.issIncentive && ldo.issCompensation === 'corte_custeio') {
    opexAdjusted = Math.round(opexAdjusted * 0.94);
  }

  const personnelTotal = Math.round(
    personnelBase + personnelFacilities + personnelPolicies
  );

  // 4. CONTINGENCIAMENTO (Limitação de Empenho da LDO)
  // Ativado se o saldo corrente + meta primária ficar negativo ou caixa baixo (< 250 mil)
  const targetPrimaryMonthly = rclMonthly * (ldo.primaryResultTargetPct / 100);
  const preContingencyExpenses =
    personnelTotal + opexAdjusted + debtService + amendmentsCost + voluntaryTransfersCost;
  const projectedOperatingSurplus = rclMonthly - preContingencyExpenses;

  let contingencyActive = false;
  let contingencySavingsMonthly = 0;
  const contingencyCutItems: string[] = [];

  if (projectedOperatingSurplus < targetPrimaryMonthly || cash < 220_000) {
    contingencyActive = true;
    const shortfall = Math.max(
      targetPrimaryMonthly - projectedOperatingSurplus,
      cash < 220_000 ? 22_000 : 0
    );
    let remainingToCut = shortfall;

    for (const item of ldo.contingencyOrder) {
      if (remainingToCut <= 0) break;
      let potentialCut = 0;
      if (item === 'lazer') {
        potentialCut = Math.round(Math.max(6_000, leisureSpend * 0.35));
      } else if (item === 'obras_nao_prioritarias') {
        potentialCut = Math.round(rclMonthly * 0.025);
      } else if (item === 'transferencias_ongs') {
        potentialCut = Math.round(voluntaryTransfersCost * 0.55);
        voluntaryTransfersCost -= Math.min(remainingToCut, potentialCut);
      } else if (item === 'custeio_admin') {
        potentialCut = Math.round(opexBase * 0.25);
      } else if (item === 'saude_educacao') {
        potentialCut = Math.round((baseHealthAdmin + baseEducationAdmin) * 0.18);
      }

      const appliedCut = Math.min(remainingToCut, potentialCut);
      if (appliedCut > 0) {
        contingencySavingsMonthly += appliedCut;
        remainingToCut -= appliedCut;
        contingencyCutItems.push(CONTINGENCY_LABELS[item].label);
      }
    }
  }

  const opexTotal = Math.max(25_000, Math.round(opexAdjusted - contingencySavingsMonthly * 0.7));
  const totalExpenses = Math.round(
    personnelTotal +
      opexTotal +
      debtService +
      amendmentsCost +
      voluntaryTransfersCost +
      capexThisMonth
  );
  const monthlyBalance = Math.round(rclMonthly - totalExpenses);

  // 5. INDICADORES LRF E MÍNIMOS CONSTITUCIONAIS
  const lrfPersonnelPct = Number(((personnelTotal / rclMonthly) * 100).toFixed(1));
  const lrfStatus = getLrfStatus(lrfPersonnelPct);

  // Base Constitucional (Impostos Próprios + Transferências Constitucionais FPM/ICMS/IPVA)
  const constitutionalBase = Math.max(100_000, iptu + iss + itbi + fpm + icms + ipva);
  const healthCutPenalty =
    contingencyActive && contingencyCutItems.includes(CONTINGENCY_LABELS.saude_educacao.label)
      ? 0.85
      : 1.0;

  const totalHealthSpend = (healthDirectSpend + baseHealthAdmin) * healthCutPenalty;
  const totalEducationSpend = (educationDirectSpend + baseEducationAdmin) * healthCutPenalty;

  const healthSpendPct = Number(((totalHealthSpend / constitutionalBase) * 100).toFixed(1));
  const educationSpendPct = Number(((totalEducationSpend / constitutionalBase) * 100).toFixed(1));

  const healthPoliciesContributionPct = Number(
    (((healthPoliciesSpend * healthCutPenalty) / constitutionalBase) * 100).toFixed(1)
  );
  const educationPoliciesContributionPct = Number(
    (((educationPoliciesSpend * healthCutPenalty) / constitutionalBase) * 100).toFixed(1)
  );
  const policyConstitutionalPctById: Record<string, number> = {};
  for (const [pid, spend] of Object.entries(policySpendById)) {
    policyConstitutionalPctById[pid] = Number(
      (((spend * healthCutPenalty) / constitutionalBase) * 100).toFixed(1)
    );
  }

  // Margem livre anual para investimentos na LOA
  const recurringMonthlyExpenses =
    personnelTotal + opexTotal + debtService + amendmentsCost + voluntaryTransfersCost;
  const freeInvestmentMarginAnnual = Math.round(
    (rclMonthly - recurringMonthlyExpenses) * 12
  );

  return {
    iptu,
    iss,
    itbi,
    taxas,
    fpm,
    icms,
    ipva,
    fundeb,
    sus,
    grossCurrentRevenue,
    fundebDeduction,
    rclMonthly,
    rclAnnualized,
    personnelBase,
    personnelFacilities: Math.round(personnelFacilities),
    personnelPolicies: Math.round(personnelPolicies),
    personnelTotal,
    opexBase,
    opexFacilities: Math.round(opexFacilities),
    opexPolicies: Math.round(opexPolicies),
    opexTotal,
    debtService,
    amendmentsCost,
    voluntaryTransfersCost,
    capexThisMonth,
    totalExpenses,
    monthlyBalance,
    lrfPersonnelPct,
    lrfStatus,
    healthSpendPct,
    educationSpendPct,
    constitutionalBase,
    healthPoliciesContributionPct,
    educationPoliciesContributionPct,
    policyConstitutionalPctById,
    debtConsolidated,
    debtPctRcl: Number(debtPctRcl.toFixed(1)),
    freeInvestmentMarginAnnual,
    contingencyActive,
    contingencyCutItems,
    contingencySavingsMonthly,
  };
}
