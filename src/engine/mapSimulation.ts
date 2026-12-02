import {
  BUILDING_BY_ID,
  BUILDING_CATALOG,
  POLICY_INTENSITY_META,
  PPA_DIMENSION_META,
  PUBLIC_POLICIES,
} from '../data/catalog';
import {
  AlertItem,
  BudgetCalendarState,
  BuildingSize,
  CityPulseItem,
  GameState,
  GRID_SIZE,
  LdoState,
  PolicyIntensity,
  PpaDimension,
  PpaPlan,
  PpaProgram,
  PrivateZoneType,
  TileData,
} from '../types/game';
import {
  createInitialBudgetCalendar,
  createRestrictiveLdo,
  isPpaDiscountSuspended,
  LDO_DEADLINE_MONTH,
  LOA_DEADLINE_MONTH,
  PPA_DEADLINE_MONTH,
} from './budgetCalendar';
import {
  createInitialPulseFeed,
  createLegislativePulseItem,
  generateMonthlyPulseItems,
} from './cityPulseEngine';
import { evaluateMonthlyCrisis } from './crisisManager';
import {
  calculateCityMetrics,
  calculateFiscalBreakdown,
  CONSTITUTIONAL_EDUCATION_MIN,
  CONSTITUTIONAL_HEALTH_MIN,
} from './fiscalEngine';
import { getEffectiveBuildingCost, getGovernabilityProfile } from './politicsEngine';
import { MONTH_NAMES } from '../utils/format';

// Orthogonal directions: N (y-1), E (x+1), S (y+1), W (x-1)
export const DIRS = [
  { dx: 0, dy: -1, bit: 1 }, // N
  { dx: 1, dy: 0, bit: 2 },  // E
  { dx: 0, dy: 1, bit: 4 },  // S
  { dx: -1, dy: 0, bit: 8 }, // W
];

export function inBounds(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < GRID_SIZE && y < GRID_SIZE;
}

export function getRoadBitmask(grid: TileData[][], x: number, y: number): number {
  if (!inBounds(x, y) || !grid[y][x].roadSize) return 0;
  let mask = 0;
  for (const d of DIRS) {
    const nx = x + d.dx;
    const ny = y + d.dy;
    if (inBounds(nx, ny) && grid[ny][nx].roadSize !== null) {
      mask |= d.bit;
    } else if (!inBounds(nx, ny) && grid[y][x].isEntryRoad) {
      // Connect seamlessly to the edge highway outside the map
      if (x === 0 && d.dx === -1) mask |= d.bit;
      if (y === 0 && d.dy === -1) mask |= d.bit;
      if (x === GRID_SIZE - 1 && d.dx === 1) mask |= d.bit;
      if (y === GRID_SIZE - 1 && d.dy === 1) mask |= d.bit;
    }
  }
  return mask;
}

export function hasAdjacentRoad(grid: TileData[][], x: number, y: number): boolean {
  for (const d of DIRS) {
    const nx = x + d.dx;
    const ny = y + d.dy;
    if (inBounds(nx, ny) && grid[ny][nx].roadSize !== null) {
      return true;
    }
  }
  return false;
}

/**
 * Validates whether a road/bridge can be built at (x, y).
 * Rules:
 * - Must connect to an existing road (or city border access point). Never isolated!
 * - If placed on river, must form a straight bridge crossing (adjacent to a road/bridge on one axis, no turning on water).
 * - Cannot overwrite existing public buildings.
 */
export function validateRoadPlacement(
  grid: TileData[][],
  x: number,
  y: number,
  size: BuildingSize
): { valid: boolean; reason?: string; isBridge?: boolean; isUpgrade?: boolean } {
  if (!inBounds(x, y)) return { valid: false, reason: 'Fora dos limites do município.' };
  const tile = grid[y][x];

  if (tile.structure?.kind === 'public') {
    return { valid: false, reason: 'Há uma edificação pública neste lote.' };
  }

  // Upgrade existing road (P -> M -> G)
  if (tile.roadSize) {
    const rank = { P: 1, M: 2, G: 3 };
    if (rank[size] <= rank[tile.roadSize]) {
      return { valid: false, reason: 'Esta via já possui porte igual ou superior.' };
    }
    return { valid: true, isBridge: tile.isBridge, isUpgrade: true };
  }

  const adjN = inBounds(x, y - 1) && grid[y - 1][x].roadSize !== null;
  const adjS = inBounds(x, y + 1) && grid[y + 1][x].roadSize !== null;
  const adjE = inBounds(x + 1, y) && grid[y][x + 1].roadSize !== null;
  const adjW = inBounds(x - 1, y) && grid[y][x - 1].roadSize !== null;
  const anyAdjacentRoad = adjN || adjS || adjE || adjW;

  if (!anyAdjacentRoad && !tile.isEntryRoad) {
    return {
      valid: false,
      reason: 'Vias devem estar conectadas à malha viária existente (proibida via isolada).',
    };
  }

  if (tile.terrain === 'river') {
    // Bridges must be straight along one axis (N-S or E-W)
    const nsAxis = adjN || adjS;
    const ewAxis = adjE || adjW;
    if (nsAxis && ewAxis) {
      return {
        valid: false,
        reason: 'Pontes sobre o rio devem ser construídas em linha reta (sem curvas na água).',
      };
    }
    return { valid: true, isBridge: true };
  }

  return { valid: true, isBridge: false };
}

export function validateBuildingPlacement(
  state: GameState,
  x: number,
  y: number,
  specId: string
): {
  valid: boolean;
  reason?: string;
  isBridge?: boolean;
  isUpgrade?: boolean;
  inPpa?: boolean;
  remaining?: number;
  baseCost?: number;
  effectiveCost?: number;
} {
  const spec = BUILDING_BY_ID[specId];
  if (!spec) return { valid: false, reason: 'Obra inválida.' };
  if (!inBounds(x, y)) return { valid: false, reason: 'Fora do mapa.' };

  if (state.budgetCalendar.duodecimoActive) {
    return {
      valid: false,
      reason:
        'Regime de Duodécimos ativo (LOA atrasada): novas obras bloqueadas até aprovar a LOA no Gabinete → LOA.',
    };
  }

  const discountSuspended = isPpaDiscountSuspended(state);
  const { inPpa, remaining, baseCost, effectiveCost } = getEffectiveBuildingCost(
    state.ppaActive,
    specId,
    discountSuspended
  );

  // Check LRF Excedido / Cash against effective cost (100% if in PPA, 135% if outside PPA or PPA late)
  if (state.cash < effectiveCost) {
    if (state.fiscal.lrfStatus === 'Excedido') {
      return {
        valid: false,
        inPpa,
        remaining,
        baseCost,
        effectiveCost,
        reason: 'Caixa insuficiente e operações de crédito bloqueadas (LRF Excedido > 54%).',
      };
    }
    return {
      valid: false,
      inPpa,
      remaining,
      baseCost,
      effectiveCost,
      reason: inPpa
        ? 'Caixa municipal insuficiente para empenhar esta obra do PPA.'
        : discountSuspended
          ? 'Caixa insuficiente: PPA em atraso suspendeu o desconto de planejamento (+35%).'
          : 'Caixa insuficiente para o custo emergencial (+35% fora do PPA).',
    };
  }

  // Road placement rules
  if (spec.category === 'viario') {
    const roadCheck = validateRoadPlacement(state.grid, x, y, spec.size);
    return { ...roadCheck, inPpa, remaining, baseCost, effectiveCost };
  }

  const tile = state.grid[y][x];
  if (tile.terrain === 'river') {
    return { valid: false, reason: 'Não é permitido aterrar ou edificar sobre o rio.' };
  }
  if (tile.roadSize !== null) {
    return { valid: false, reason: 'Lote ocupado por via pública protegida.' };
  }
  if (tile.structure?.kind === 'public') {
    return { valid: false, reason: 'Já existe equipamento público neste lote.' };
  }
  if (!hasAdjacentRoad(state.grid, x, y)) {
    return {
      valid: false,
      reason: 'Construa ao lado de uma via conectada para garantir acesso da população.',
    };
  }

  return { valid: true, inPpa, remaining, baseCost, effectiveCost };
}

export function recomputeCoverageAndLandValue(grid: TileData[][]): void {
  // Reset maps
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const t = grid[y][x];
      t.healthCoverage = 0;
      t.educationCoverage = 0;
      t.waterCoverage = 0;
      t.sewageCoverage = 0;
      t.energyCoverage = 0;
      t.leisureCoverage = 0;
      t.landValue = t.terrain === 'river' ? 0 : 12;
    }
  }

  // Gather sources
  const sources: {
    x: number;
    y: number;
    category: string;
    radius: number;
    power: number;
  }[] = [];

  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const t = grid[y][x];
      if (t.structure?.kind === 'public') {
        const spec = BUILDING_BY_ID[t.structure.specId];
        if (spec) {
          const eff = t.structure.staffingRatio;
          const sizePower = spec.size === 'G' ? 115 : spec.size === 'M' ? 98 : 82;
          sources.push({
            x,
            y,
            category: spec.category,
            radius: spec.coverageRadius,
            power: sizePower * eff,
          });
        }
      }
    }
  }

  // Apply distance falloff
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const t = grid[y][x];
      if (t.terrain === 'river') continue;

      let riverBonus = 0;
      let roadBonus = 0;
      for (const d of DIRS) {
        const nx = x + d.dx;
        const ny = y + d.dy;
        if (!inBounds(nx, ny)) continue;
        if (grid[ny][nx].terrain === 'river') riverBonus = 10;
        if (grid[ny][nx].roadSize === 'G') roadBonus = Math.max(roadBonus, 18);
        else if (grid[ny][nx].roadSize === 'M') roadBonus = Math.max(roadBonus, 14);
        else if (grid[ny][nx].roadSize === 'P') roadBonus = Math.max(roadBonus, 8);
      }

      for (const s of sources) {
        const dist = Math.hypot(x - s.x, y - s.y);
        if (dist <= s.radius) {
          const val = Math.round(s.power * (1 - (dist / (s.radius + 1.2)) * 0.65));
          if (s.category === 'saude') t.healthCoverage = Math.min(100, Math.max(t.healthCoverage, val));
          if (s.category === 'educacao') t.educationCoverage = Math.min(100, Math.max(t.educationCoverage, val));
          if (s.category === 'agua') t.waterCoverage = Math.min(100, Math.max(t.waterCoverage, val));
          if (s.category === 'esgoto') t.sewageCoverage = Math.min(100, Math.max(t.sewageCoverage, val));
          if (s.category === 'energia') t.energyCoverage = Math.min(100, Math.max(t.energyCoverage, val));
          if (s.category === 'lazer') t.leisureCoverage = Math.min(100, Math.max(t.leisureCoverage, val));
        }
      }

      // Compute PGV (Valor Venal 0..100)
      const serviceScore =
        t.waterCoverage * 0.14 +
        t.sewageCoverage * 0.12 +
        t.energyCoverage * 0.14 +
        t.healthCoverage * 0.16 +
        t.educationCoverage * 0.16 +
        t.leisureCoverage * 0.18;

      t.landValue = Math.min(100, Math.round(10 + roadBonus + riverBonus + serviceScore * 0.72));
    }
  }
}

export function createInheritedPpaPlan(): PpaPlan {
  return {
    title: 'PPA Herdado da Gestão Anterior',
    origin: 'inherited',
    validPeriodLabel: 'Ano 1 (último ano do plano anterior)',
    buildingTargets: {
      viario_P: 12,
      viario_M: 4,
      saude_P: 1,
      educacao_P: 1,
      agua_P: 1,
      esgoto_P: 1,
      energia_P: 1,
      lazer_P: 1,
    },
    buildingExecuted: {},
    policyTargets: {
      farmacia_basica: true,
      reforco_contraturno: true,
      iluminacao_led: true,
      sala_empreendedor: true,
      circuito_cultural: true,
    },
    policyExecuted: {},
    offPlanExecutions: 0,
  };
}

export function createDefaultNewPpaDraft(): PpaPlan {
  return {
    title: 'Novo PPA Municipal (Anos 2–4 + Próx. Gestão)',
    origin: 'authored',
    validPeriodLabel: 'Anos 2, 3 e 4 (+ Ano 1 seguinte)',
    buildingTargets: {
      viario_P: 16,
      viario_M: 6,
      viario_G: 0,
      saude_P: 1,
      saude_M: 1,
      saude_G: 0,
      educacao_P: 1,
      educacao_M: 1,
      educacao_G: 0,
      agua_P: 1,
      agua_M: 1,
      agua_G: 0,
      esgoto_P: 1,
      esgoto_M: 1,
      esgoto_G: 0,
      energia_P: 0,
      energia_M: 1,
      energia_G: 0,
      lazer_P: 2,
      lazer_M: 1,
      lazer_G: 0,
    },
    buildingExecuted: {},
    policyTargets: {
      prevencao_vigilancia: true,
      inclusao_aee: true,
      guarda_municipal: true,
      qualificacao_profissional: true,
      circuito_cultural: true,
    },
    policyExecuted: {},
    offPlanExecutions: 0,
  };
}

export function createEmergencyFallbackPpa(): PpaPlan {
  return {
    title: 'PPA Prorrogado de Emergência',
    origin: 'emergency',
    validPeriodLabel: 'Anos 2–4 (Plano restrito — envie seu PPA)',
    buildingTargets: {
      viario_P: 6,
      saude_P: 1,
      educacao_P: 1,
      agua_P: 1,
      lazer_P: 1,
    },
    buildingExecuted: {},
    policyTargets: {
      sala_empreendedor: true,
    },
    policyExecuted: {},
    offPlanExecutions: 0,
  };
}

export function deriveDimensionTotalsFromPlan(plan: PpaPlan): Record<PpaDimension, PpaProgram> {
  const result = {} as Record<PpaDimension, PpaProgram>;
  (Object.keys(PPA_DIMENSION_META) as PpaDimension[]).forEach((dim) => {
    result[dim] = {
      dimension: dim,
      label: PPA_DIMENSION_META[dim].label,
      description: PPA_DIMENSION_META[dim].description,
      ceiling4Years: 0,
      executed: 0,
    };
  });

  for (const spec of BUILDING_CATALOG) {
    const qty = Math.max(0, plan.buildingTargets[spec.id] ?? 0);
    const done = Math.max(0, plan.buildingExecuted[spec.id] ?? 0);
    result[spec.ppaDimension].ceiling4Years += qty * spec.capex;
    result[spec.ppaDimension].executed += Math.min(done, qty) * spec.capex;
  }

  for (const policy of PUBLIC_POLICIES) {
    if (plan.policyTargets[policy.id]) {
      result[policy.dimension].ceiling4Years += policy.setupCost;
      if (plan.policyExecuted[policy.id]) {
        result[policy.dimension].executed += policy.setupCost;
      }
    }
  }

  return result;
}

export function createInitialPpa(): Record<PpaDimension, PpaProgram> {
  return deriveDimensionTotalsFromPlan(createInheritedPpaPlan());
}

export function createInitialLdo(year = 1): LdoState {
  return {
    year,
    priorityDimensions: ['saude', 'educacao', 'saneamento'],
    primaryResultTargetPct: 0,
    debtLimitPct: 60,
    contingencyOrder: [
      'lazer',
      'obras_nao_prioritarias',
      'transferencias_ongs',
      'custeio_admin',
      'saude_educacao',
    ],
    voluntaryTransfers: 'moderada',
    allowSalaryRaise: false,
    allowCreatePositions: true,
    allowPublicExam: true,
    updateIptuPgv: false,
    issIncentive: false,
    issCompensation: 'combate_sonegacao',
    parliamentaryAmendmentsPct: 1.4,
    sanctionedForYear: year,
  };
}

function createStarterGrid(): TileData[][] {
  const grid: TileData[][] = [];
  for (let y = 0; y < GRID_SIZE; y++) {
    const row: TileData[] = [];
    for (let x = 0; x < GRID_SIZE; x++) {
      row.push({
        x,
        y,
        terrain: 'grass',
        roadSize: null,
        isBridge: false,
        structure: null,
        healthCoverage: 0,
        educationCoverage: 0,
        waterCoverage: 0,
        sewageCoverage: 0,
        energyCoverage: 0,
        leisureCoverage: 0,
        landValue: 12,
      });
    }
    grid.push(row);
  }

  // Organic continuous meandering river across 36x36 (2 tiles wide, gentle curve, straight central crossing y=10..18)
  const riverCenterX = [
    24, 24, 24, 23, 23, 23, 22, 22, 22, 22, 21, 21,
    21, 21, 21, 21, 21, 21, 21, 20, 20, 20, 19, 19,
    19, 18, 18, 18, 17, 17, 17, 16, 16, 16, 15, 15,
  ];
  for (let y = 0; y < GRID_SIZE; y++) {
    const cx = riverCenterX[y];
    grid[y][cx].terrain = 'river';
    if (cx + 1 < GRID_SIZE) grid[y][cx + 1].terrain = 'river';
    // Ensure seamless organic overlap where center shifts by 1
    if (y > 0 && riverCenterX[y - 1] !== cx) {
      grid[y][riverCenterX[y - 1]].terrain = 'river';
    }
  }

  // Starter connected road network centered on the 36x36 map (state highway entry on west border x=0, y=16)
  grid[16][0].isEntryRoad = true;
  // Main East-West avenue crossing the river via starter bridge into the east bank
  for (let x = 0; x <= 25; x++) {
    const t = grid[16][x];
    t.roadSize = x <= 22 ? 'M' : 'P';
    t.isBridge = t.terrain === 'river';
  }
  // North-South collector streets on the central-west bank
  for (let y = 12; y <= 20; y++) {
    grid[y][11].roadSize = 'P';
    grid[y][15].roadSize = 'P';
    grid[y][18].roadSize = 'P';
  }
  // Cross streets forming cozy civic blocks in the heart of the 36x36 territory
  for (let x = 11; x <= 18; x++) {
    grid[12][x].roadSize = 'P';
    grid[20][x].roadSize = 'P';
  }
  // Small starter branch on the east bank across the bridge
  for (let y = 14; y <= 18; y++) {
    grid[y][25].roadSize = 'P';
  }

  const placePublic = (x: number, y: number, specId: string) => {
    const spec = BUILDING_BY_ID[specId];
    if (!spec) return;
    grid[y][x].structure = {
      kind: 'public',
      specId: spec.id,
      category: spec.category,
      size: spec.size,
      builtYear: 1,
      builtMonth: 1,
      staffingRatio: 1.0,
    };
  };

  const placePrivate = (
    x: number,
    y: number,
    zone: PrivateZoneType,
    size: BuildingSize,
    variant: number
  ) => {
    if (grid[y][x].terrain === 'river' || grid[y][x].roadSize || grid[y][x].structure) return;
    grid[y][x].structure = {
      kind: 'private',
      zone,
      size,
      variant,
      builtYear: 1,
      builtMonth: 1,
    };
  };

  // Starter Public Facilities (1 UBS, 1 Escola, 1 Reservatório de Água, 1 Subestação + 1 Praça)
  placePublic(13, 15, 'saude_P');      // Posto de Saúde UBS
  placePublic(16, 15, 'educacao_M');   // Escola Municipal
  placePublic(12, 13, 'agua_P');       // Reservatório Elevado de Água
  placePublic(17, 19, 'energia_P');    // Subestação Municipal
  placePublic(14, 17, 'lazer_P');      // Praça Arborizada Central

  // Starter Private Neighborhoods (Houses, Shops, Light Industries)
  // Houses
  placePrivate(12, 15, 'residential', 'P', 0);
  placePrivate(12, 17, 'residential', 'P', 1);
  placePrivate(13, 17, 'residential', 'M', 2);
  placePrivate(12, 19, 'residential', 'P', 0);
  placePrivate(13, 19, 'residential', 'P', 1);
  placePrivate(14, 19, 'residential', 'P', 2);
  placePrivate(13, 13, 'residential', 'P', 0);
  placePrivate(14, 13, 'residential', 'M', 1);
  placePrivate(16, 13, 'residential', 'P', 2);
  placePrivate(17, 13, 'residential', 'P', 0);
  placePrivate(10, 15, 'residential', 'P', 1);
  placePrivate(10, 17, 'residential', 'P', 2);
  placePrivate(24, 15, 'residential', 'P', 0); // East bank pioneer home

  // Commercial shops along Main Avenue
  placePrivate(16, 17, 'commercial', 'M', 0);
  placePrivate(17, 17, 'commercial', 'P', 1);
  placePrivate(14, 15, 'commercial', 'P', 2);
  placePrivate(17, 15, 'commercial', 'P', 0);

  // Light Industries near highway entrance corridor
  placePrivate(8, 15, 'industrial', 'P', 0);
  placePrivate(8, 17, 'industrial', 'P', 1);

  recomputeCoverageAndLandValue(grid);
  return grid;
}

export function createInitialGameState(cityName = 'Nova Esperança'): GameState {
  const grid = createStarterGrid();
  const ppaActive = createInheritedPpaPlan();
  const ppaDraft = createDefaultNewPpaDraft();
  const ppa = deriveDimensionTotalsFromPlan(ppaActive);
  const ldoActive = createInitialLdo(1);
  const ldoDraft = createInitialLdo(2);
  const activePolicies: string[] = [];
  const policyLevels: Record<string, PolicyIntensity> = {};
  const cash = 1_850_000;
  const metrics = calculateCityMetrics(grid, activePolicies, policyLevels);
  const fiscal = calculateFiscalBreakdown({
    grid,
    metrics,
    ldo: ldoActive,
    activePolicies,
    policyLevels,
    cash,
    capexThisMonth: 0,
    itbiBonusMonth: 0,
    salaryMultiplier: 1.0,
    revenueShockFactor: 1.0,
  });

  const starterAlerts: AlertItem[] = [
    {
      id: 'welcome-1',
      source: 'Gabinete',
      severity: 'info',
      title: 'Posse no Executivo · Elabore o Novo PPA no Ano 1',
      message:
        'No Ano 1 você executa o PPA herdado da gestão anterior. Acesse Gabinete → PPA para montar suas metas físicas e aprovar o Novo PPA (Anos 2–4) na Câmara até Agosto.',
      year: 1,
      month: 1,
      read: false,
    },
    {
      id: 'welcome-2',
      source: 'TCE',
      severity: 'success',
      title: 'Situação Fiscal Inicial Regular',
      message: `Despesa com pessoal em ${fiscal.lrfPersonnelPct}% da RCL (Normal). Saúde (${fiscal.healthSpendPct}%) e Educação (${fiscal.educationSpendPct}%) dentro dos mínimos constitucionais.`,
      year: 1,
      month: 1,
      read: false,
    },
  ];

  return {
    phase: 'TITLE_MENU',
    cityName,
    year: 1,
    month: 1,
    cash,
    approval: 64,
    chamberSupport: 60,
    grid,
    ppa,
    ppaActive,
    ppaDraft,
    ppaDraftStatus: 'editing',
    ldoActive,
    ldoDraft,
    activePolicies,
    policyLevels,
    fiscal,
    metrics,
    alerts: starterAlerts,
    history: [
      {
        label: 'A1/Jan',
        year: 1,
        month: 1,
        rclMonthly: fiscal.rclMonthly,
        expenses: fiscal.totalExpenses,
        cash,
        lrfPct: fiscal.lrfPersonnelPct,
        approval: 64,
        population: metrics.population,
      },
    ],
    capexAccumulatedMonth: 0,
    itbiBonusMonth: 0,
    tceViolations: 0,
    yearsApprovedByTce: 0,
    specialCreditCount: 0,
    salaryMultiplier: 1.0,
    budgetCalendar: createInitialBudgetCalendar(),
    pulseFeed: createInitialPulseFeed(),
    activeCrisis: null,
    crisisHistory: [],
    lastCrisisTurn: 0,
    monthsWithoutSalaryRaise: 0,
    revenueShockMonths: 0,
    revenueShockFactor: 1.0,
  };
}

/**
 * Simulates autonomous private sector spawning and upgrading (P -> M -> G).
 * NEVER overwrites roads, bridges, rivers, or public buildings.
 */
function simulatePrivateGrowth(
  grid: TileData[][],
  state: GameState
): { spawned: number; upgraded: number; itbiGenerated: number } {
  let spawned = 0;
  let upgraded = 0;
  let itbiGenerated = 0;

  const emptyCandidates: { x: number; y: number; score: number }[] = [];
  const upgradeCandidates: { x: number; y: number; score: number }[] = [];

  const policyBoost = state.activePolicies.reduce((acc, id) => {
    const p = PUBLIC_POLICIES.find((item) => item.id === id);
    return acc + (p ? p.growthBoost : 0);
  }, 0);
  const issBoost = state.ldoActive.issIncentive ? 0.25 : 0;
  const growthFactor = 1 + policyBoost + issBoost;

  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const tile = grid[y][x];
      // Strict protection: never touch river, road, bridge, or public buildings
      if (tile.terrain === 'river' || tile.roadSize !== null) continue;
      if (tile.structure?.kind === 'public') continue;
      if (!hasAdjacentRoad(grid, x, y)) continue;

      const utilityScore =
        tile.energyCoverage * 0.35 +
        tile.waterCoverage * 0.35 +
        tile.healthCoverage * 0.15 +
        tile.educationCoverage * 0.15;

      if (!tile.structure) {
        if (utilityScore >= 26) {
          emptyCandidates.push({
            x,
            y,
            score: (utilityScore + tile.landValue * 0.4) * growthFactor,
          });
        }
      } else if (tile.structure.kind === 'private' && tile.structure.size !== 'G') {
        const needed = tile.structure.size === 'P' ? 48 : 72;
        const serviceReady =
          tile.energyCoverage >= needed &&
          tile.waterCoverage >= needed &&
          (tile.structure.size === 'P' || tile.sewageCoverage >= 35 || tile.healthCoverage >= 45);
        if (serviceReady) {
          upgradeCandidates.push({
            x,
            y,
            score: (utilityScore + tile.landValue * 0.6 + tile.leisureCoverage * 0.3) * growthFactor,
          });
        }
      }
    }
  }

  // Sort by highest attractiveness with slight organic jitter
  emptyCandidates.sort((a, b) => b.score + Math.random() * 18 - (a.score + Math.random() * 18));
  upgradeCandidates.sort((a, b) => b.score + Math.random() * 15 - (a.score + Math.random() * 15));

  const maxSpawns = state.approval >= 45 ? 3 : 1;
  const maxUpgrades = state.approval >= 55 ? 2 : 1;

  for (let i = 0; i < Math.min(maxSpawns, emptyCandidates.length); i++) {
    const c = emptyCandidates[i];
    const tile = grid[c.y][c.x];
    // Decide zone based on city demand & adjacent road tier
    let adjMaxRoad: BuildingSize = 'P';
    for (const d of DIRS) {
      const nx = c.x + d.dx;
      const ny = c.y + d.dy;
      if (inBounds(nx, ny) && grid[ny][nx].roadSize) {
        if (grid[ny][nx].roadSize === 'G') adjMaxRoad = 'G';
        else if (grid[ny][nx].roadSize === 'M' && adjMaxRoad === 'P') adjMaxRoad = 'M';
      }
    }

    const rRatio = state.metrics.houses / Math.max(1, state.metrics.houses + state.metrics.shops + state.metrics.industries);
    let zone: PrivateZoneType = 'residential';
    const roll = Math.random();
    if (adjMaxRoad === 'G' && roll < 0.55) {
      zone = roll < 0.3 ? 'industrial' : 'commercial';
    } else if (adjMaxRoad === 'M' && roll < 0.45) {
      zone = 'commercial';
    } else if (rRatio > 0.62 && roll < 0.5) {
      zone = roll < 0.32 ? 'commercial' : 'industrial';
    }

    tile.structure = {
      kind: 'private',
      zone,
      size: 'P',
      variant: Math.floor(Math.random() * 3),
      builtYear: state.year,
      builtMonth: state.month,
      popAnim: 1.0,
    };
    spawned++;
    itbiGenerated += 4_200;
  }

  for (let i = 0; i < Math.min(maxUpgrades, upgradeCandidates.length); i++) {
    const c = upgradeCandidates[i];
    const tile = grid[c.y][c.x];
    if (tile.structure?.kind === 'private') {
      tile.structure = {
        ...tile.structure,
        size: tile.structure.size === 'P' ? 'M' : 'G',
        popAnim: 1.0,
      };
      upgraded++;
      itbiGenerated += tile.structure.size === 'G' ? 11_500 : 6_800;
    }
  }

  return { spawned, upgraded, itbiGenerated };
}

/**
 * Advances simulation by 1 month (Turn).
 * Handles revenue collection, expense execution, private growth, LRF/Constitutional audits,
 * annual LDO transition, and mandate completion at Year 4 Month 12.
 */
export function advanceMonthTurn(prev: GameState): GameState {
  // Deep clone grid tiles cleanly
  const nextGrid: TileData[][] = prev.grid.map((row) =>
    row.map((tile) => ({
      ...tile,
      structure: tile.structure ? { ...tile.structure, popAnim: undefined } : null,
    }))
  );

  // 1. Autonomous private growth
  const growth = simulatePrivateGrowth(nextGrid, prev);
  recomputeCoverageAndLandValue(nextGrid);

  // 2. Date progression
  const wasEndOfYear = prev.month === 12;
  const nextMonth = wasEndOfYear ? 1 : prev.month + 1;
  const nextYear = wasEndOfYear ? prev.year + 1 : prev.year;

  // 3. Recompute metrics & fiscal settlement for the closing month
  const activeShockFactor = prev.revenueShockMonths > 0 ? prev.revenueShockFactor : 1.0;
  const nextMetrics = calculateCityMetrics(nextGrid, prev.activePolicies, prev.policyLevels);
  const closingFiscal = calculateFiscalBreakdown({
    grid: nextGrid,
    metrics: nextMetrics,
    ldo: prev.ldoActive,
    activePolicies: prev.activePolicies,
    policyLevels: prev.policyLevels,
    cash: prev.cash,
    capexThisMonth: 0, // Capex was already deducted from cash on build time
    itbiBonusMonth: growth.itbiGenerated,
    salaryMultiplier: prev.salaryMultiplier,
    debtConsolidated: prev.fiscal.debtConsolidated,
    revenueShockFactor: activeShockFactor,
  });

  const nextCash = Math.round(prev.cash + closingFiscal.monthlyBalance);
  const newAlerts: AlertItem[] = [];
  const nextRevenueShockMonths = Math.max(0, prev.revenueShockMonths - 1);
  const nextRevenueShockFactor = nextRevenueShockMonths > 0 ? prev.revenueShockFactor : 1.0;
  if (prev.revenueShockMonths === 1 && nextRevenueShockMonths === 0) {
    newAlerts.push({
      id: `shock-end-${nextYear}-${nextMonth}`,
      source: 'Gabinete',
      severity: 'success',
      title: 'Normalização dos Repasses de FPM e ICMS',
      message:
        'O choque econômico temporário encerrou e os repasses constitucionais voltaram ao patamar integral.',
      year: prev.year,
      month: prev.month,
      read: false,
    });
  }
  const pushAlert = (
    source: AlertItem['source'],
    severity: AlertItem['severity'],
    title: string,
    message: string
  ) => {
    newAlerts.push({
      id: `${nextYear}-${nextMonth}-${source}-${Math.random().toString(36).slice(2, 7)}`,
      source,
      severity,
      title,
      message,
      year: prev.year,
      month: prev.month,
      read: false,
    });
  };

  // 4. Approval & Chamber Support dynamics (with Popularity -> Governability link)
  const govProfile = getGovernabilityProfile(prev.approval);
  let approvalDelta = 0;
  let chamberDelta = govProfile.monthlyChamberErosion; // -2/mês se Prefeito Impopular (< 45%)

  const avgEssential =
    (nextMetrics.avgHealthCoverage +
      nextMetrics.avgEducationCoverage +
      nextMetrics.avgWaterCoverage +
      nextMetrics.avgEnergyCoverage) /
    4;
  if (avgEssential >= 65) approvalDelta += 1.6;
  else if (avgEssential >= 45) approvalDelta += 0.5;
  else approvalDelta -= 1.8;

  if (nextMetrics.avgSewageCoverage >= 40) approvalDelta += 0.5;
  if (nextMetrics.avgLeisureCoverage >= 35) approvalDelta += 0.4;
  if (nextMetrics.safetyIndex >= 55) approvalDelta += 0.6;
  if (nextMetrics.socialIndex >= 55) approvalDelta += 0.6;
  if (nextMetrics.understaffedBuildings > 0) {
    approvalDelta -= nextMetrics.understaffedBuildings * 1.1;
  }

  // Ongoing approval boost from active Health & Education finalistic programs scaled by intensity
  for (const pid of prev.activePolicies) {
    const spec = PUBLIC_POLICIES.find((p) => p.id === pid);
    if (!spec || !spec.supportsIntensity) continue;
    const lvl: PolicyIntensity = prev.policyLevels[pid] ?? 'basico';
    approvalDelta += 0.25 * POLICY_INTENSITY_META[lvl].approvalMultiplier;
  }

  // LDO political effects — Emendas Impositivas recuperam apoio na Câmara mesmo em baixa popularidade
  if (prev.ldoActive.updateIptuPgv) approvalDelta -= 0.7;
  if (prev.ldoActive.voluntaryTransfers === 'flexivel') approvalDelta += 0.4;
  if (prev.ldoActive.parliamentaryAmendmentsPct >= 2.0) chamberDelta += 3.2;
  else if (prev.ldoActive.parliamentaryAmendmentsPct >= 1.8) chamberDelta += 2.2;
  else if (prev.ldoActive.parliamentaryAmendmentsPct >= 1.6) chamberDelta += 1.2;
  else if (prev.ldoActive.parliamentaryAmendmentsPct <= 1.25) chamberDelta -= 0.8;

  if (govProfile.tier === 'impopular' && prev.month % 3 === 0) {
    pushAlert(
      'Câmara',
      'warning',
      'Desgaste Legislativo por Baixa Popularidade',
      'Aprovação abaixo de 45% está corroendo -2%/mês do Apoio na Câmara e dobrando o rigor fiscal. Considere ampliar Emendas na LDO ou entregar metas do PPA.'
    );
  }

  if (closingFiscal.contingencyActive) {
    approvalDelta -= 1.0;
    pushAlert(
      'Gabinete',
      'warning',
      'Contingenciamento da LDO Ativado',
      `Limitação de empenho acionada (${closingFiscal.contingencyCutItems.join(', ')}) economizando R$ ${Math.round(closingFiscal.contingencySavingsMonthly / 1000)} mil/mês.`
    );
  }

  // 4B. Constitutional Deadlines Enforcement (LDO Apr / PPA Aug Y1 / LOA Oct)
  const nextBudgetCalendar: BudgetCalendarState = {
    ppaLatePenaltyApplied: prev.budgetCalendar.ppaLatePenaltyApplied,
    ldoSubmittedYears: { ...prev.budgetCalendar.ldoSubmittedYears },
    ldoLatePenaltyYears: { ...prev.budgetCalendar.ldoLatePenaltyYears },
    loaSubmittedYears: { ...prev.budgetCalendar.loaSubmittedYears },
    loaLatePenaltyYears: { ...prev.budgetCalendar.loaLatePenaltyYears },
    duodecimoActive: prev.budgetCalendar.duodecimoActive,
  };
  const extraPulseItems: CityPulseItem[] = [];

  let nextLdoActive = prev.ldoActive;
  let nextLdoDraft = prev.ldoDraft;
  let nextPpaActive = prev.ppaActive;
  let nextPpaTotals = prev.ppa;
  let nextSalaryMultiplier = prev.salaryMultiplier;
  let yearsApprovedByTce = prev.yearsApprovedByTce;
  let tceViolations = prev.tceViolations;

  // LDO Deadline: End of April (Month 4) every year
  if (
    prev.month === LDO_DEADLINE_MONTH &&
    !nextBudgetCalendar.ldoSubmittedYears[prev.year] &&
    !nextBudgetCalendar.ldoLatePenaltyYears[prev.year]
  ) {
    nextBudgetCalendar.ldoLatePenaltyYears[prev.year] = true;
    chamberDelta -= 4;
    nextLdoActive = createRestrictiveLdo(prev.ldoActive, prev.year);
    nextLdoDraft = createRestrictiveLdo(prev.ldoDraft, Math.min(4, prev.year + 1));
    pushAlert(
      'Câmara',
      'danger',
      `Prazo da LDO Perdido (Abril/Ano ${prev.year})`,
      'O Executivo não enviou a LDO até Abril: -4% de Apoio na Câmara e imposição automática de LDO restritiva (concursos, reajustes e prioridades vetados).'
    );
    extraPulseItems.push(
      createLegislativePulseItem({
        speaker: 'Ver. Roberto Alves (Oposição)',
        roleTag: 'Oposição',
        sentiment: 'negative',
        message: `O prefeito perdeu o prazo constitucional de Abril para a LDO do Ano ${prev.year}! Aplicamos a LDO restritiva padrão.`,
        year: prev.year,
        month: prev.month,
      })
    );
  }

  // PPA Deadline: End of August (Month 8) of Year 1
  if (
    prev.year === 1 &&
    prev.month === PPA_DEADLINE_MONTH &&
    prev.ppaDraftStatus !== 'approved' &&
    !nextBudgetCalendar.ppaLatePenaltyApplied
  ) {
    nextBudgetCalendar.ppaLatePenaltyApplied = true;
    tceViolations += 1;
    chamberDelta -= 6;
    pushAlert(
      'TCE',
      'danger',
      'Infração Constitucional: Prazo do PPA Perdido (Agosto/Ano 1)',
      'O PPA não foi enviado à Câmara até Agosto/Ano 1! Registrada infração no TCE, -6% de Apoio na Câmara e suspensão do desconto de planejamento em obras até regularização.'
    );
    extraPulseItems.push(
      createLegislativePulseItem({
        speaker: 'Ver.ª Lúcia Rocha (Oposição)',
        roleTag: 'Oposição',
        sentiment: 'negative',
        message:
          'Passamos de Agosto do Ano 1 sem o Novo PPA aprovado! O TCE já registrou infração e nenhuma obra terá desconto de planejamento até o envio.',
        year: prev.year,
        month: prev.month,
      })
    );
  }

  // LOA Deadline: End of October (Month 10) every year
  if (
    prev.month === LOA_DEADLINE_MONTH &&
    !nextBudgetCalendar.loaSubmittedYears[prev.year] &&
    !nextBudgetCalendar.loaLatePenaltyYears[prev.year]
  ) {
    nextBudgetCalendar.loaLatePenaltyYears[prev.year] = true;
    tceViolations += 1;
    chamberDelta -= 5;
    pushAlert(
      'TCE',
      'danger',
      `Prazo Constitucional da LOA Perdido (Outubro/Ano ${prev.year})`,
      'A LOA não foi protocolada até Outubro: -5% de Apoio na Câmara e alerta no TCE. Se não for regularizada antes de Janeiro, o próximo ano abrirá em regime de duodécimos (obras bloqueadas).'
    );
    extraPulseItems.push(
      createLegislativePulseItem({
        speaker: 'Ver. Sérgio Nogueira (Comissão de Finanças)',
        roleTag: 'Oposição',
        sentiment: 'negative',
        message: `Outubro terminou sem a LOA na Câmara! Sem orçamento aprovado até dezembro, entraremos em regime de duodécimos no próximo ano.`,
        year: prev.year,
        month: prev.month,
      })
    );
  }

  // LRF alerts (TCE rigor amplified 2x when unpopular, halved when popular)
  if (closingFiscal.lrfStatus === 'Excedido') {
    chamberDelta -= Math.round(3.0 * govProfile.tceChamberMultiplier);
    approvalDelta -= 2.2;
    tceViolations += 1;
    pushAlert(
      'TCE',
      'danger',
      'Limite Máximo da LRF Excedido (> 54%)',
      `Despesa com pessoal atingiu ${closingFiscal.lrfPersonnelPct}% da RCL. Operações de crédito bloqueadas${
        govProfile.tier === 'impopular' ? ' e pressão dobrada na Câmara por baixa popularidade.' : '.'
      }`
    );
  } else if (closingFiscal.lrfStatus === 'Prudencial' && prev.fiscal.lrfStatus !== 'Prudencial') {
    chamberDelta -= Math.round(1.5 * govProfile.tceChamberMultiplier);
    pushAlert(
      'TCE',
      'warning',
      'Limite Prudencial da LRF Atingido (51,3%)',
      `Pessoal em ${closingFiscal.lrfPersonnelPct}% da RCL. Reajustes salariais, criação de cargos e novos concursos estão vedados (Art. 22 LRF).`
    );
  } else if (closingFiscal.lrfStatus === 'Alerta' && prev.fiscal.lrfStatus === 'Normal') {
    pushAlert(
      'TCE',
      'warning',
      'Alerta LRF — Despesa com Pessoal (48,6%)',
      `O Tribunal de Contas emitiu alerta preventivo: folha de pessoal em ${closingFiscal.lrfPersonnelPct}% da RCL.`
    );
  }

  // LDO Tax Compensation Audit (Art. 14 LRF)
  if (prev.ldoActive.issIncentive && prev.ldoActive.issCompensation === 'nenhuma') {
    tceViolations += 1;
    chamberDelta -= Math.round(2.0 * govProfile.tceChamberMultiplier);
    pushAlert(
      'TCE',
      'danger',
      'Renúncia Fiscal sem Compensação (Art. 14 LRF)',
      'Incentivo de ISS concedido na LDO sem medida de compensação fiscal configurada. Ajuste no Gabinete → LDO.'
    );
  }

  // 5. Year-End Audit, PPA Transition (Year 1 -> Year 2), LOA Duodécimos & LDO Transition
  if (wasEndOfYear) {
    const healthOk = closingFiscal.healthSpendPct >= CONSTITUTIONAL_HEALTH_MIN;
    const eduOk = closingFiscal.educationSpendPct >= CONSTITUTIONAL_EDUCATION_MIN;
    const lrfOk = closingFiscal.lrfStatus !== 'Excedido';

    if (healthOk && eduOk && lrfOk) {
      yearsApprovedByTce += 1;
      chamberDelta += 5;
      approvalDelta += 3;
      pushAlert(
        'TCE',
        'success',
        `Contas do Ano ${prev.year} Aprovadas pelo TCE`,
        `Parecer favorável! Saúde (${closingFiscal.healthSpendPct}%), Educação (${closingFiscal.educationSpendPct}%) e LRF (${closingFiscal.lrfPersonnelPct}%) em conformidade.`
      );
    } else {
      tceViolations += 1;
      chamberDelta -= Math.round(8 * govProfile.tceChamberMultiplier);
      approvalDelta -= 5;
      const reasons: string[] = [];
      if (!healthOk) reasons.push(`Saúde ${closingFiscal.healthSpendPct}% < 15%`);
      if (!eduOk) reasons.push(`Educação ${closingFiscal.educationSpendPct}% < 25%`);
      if (!lrfOk) reasons.push(`LRF ${closingFiscal.lrfPersonnelPct}% >= 54%`);
      pushAlert(
        'TCE',
        'danger',
        `Ressalva/Rejeição nas Contas do Ano ${prev.year}`,
        `Irregularidades apuradas pelo Tribunal de Contas: ${reasons.join(' · ')}.${
          govProfile.tier === 'impopular' ? ' Rigor legislativo em dobro por baixa popularidade.' : ''
        }`
      );
    }

    // PPA Transition: End of Year 1 -> Start of Year 2
    if (prev.year === 1 && nextYear === 2) {
      if (prev.ppaDraftStatus === 'approved') {
        nextPpaActive = {
          ...prev.ppaDraft,
          title: 'Novo PPA Municipal (Anos 2–4 + Próx. Gestão)',
          origin: 'authored',
          validPeriodLabel: 'Anos 2, 3 e 4 (+ Ano 1 seguinte)',
          buildingTargets: { ...prev.ppaDraft.buildingTargets },
          buildingExecuted: {},
          policyTargets: { ...prev.ppaDraft.policyTargets },
          policyExecuted: {},
          offPlanExecutions: 0,
        };
        nextPpaTotals = deriveDimensionTotalsFromPlan(nextPpaActive);
        pushAlert(
          'Gabinete',
          'success',
          'Novo PPA em Vigor (Anos 2–4)!',
          'Suas metas físicas e programas planejados no Ano 1 passaram a reger o município. Obras dentro do PPA custam 100% e concedem +2% de aprovação.'
        );
      } else {
        nextPpaActive = createEmergencyFallbackPpa();
        nextPpaTotals = deriveDimensionTotalsFromPlan(nextPpaActive);
        tceViolations += 1;
        chamberDelta -= Math.round(4 * govProfile.tceChamberMultiplier);
        pushAlert(
          'TCE',
          'warning',
          'Ano 2 Iniciado sem Novo PPA Aprovado',
          'O município entrou em regime de PPA Prorrogado de Emergência (metas reduzidas e sem desconto de planejamento). Aprove seu Novo PPA no Gabinete → PPA.'
        );
      }
    }

    // Transition LOA Duodécimos & LDO Draft -> Active for the new year (if not end of mandate)
    if (nextYear <= 4) {
      if (!nextBudgetCalendar.loaSubmittedYears[prev.year]) {
        nextBudgetCalendar.duodecimoActive = true;
        pushAlert(
          'TCE',
          'danger',
          `Regime de Duodécimos Ativo no Ano ${nextYear}!`,
          `Como a LOA não foi aprovada no Ano ${prev.year}, novas obras estão bloqueadas até a aprovação tardia da LOA em Gabinete → LOA.`
        );
        extraPulseItems.push(
          createLegislativePulseItem({
            speaker: 'Ver. Sérgio Nogueira (Comissão de Finanças)',
            roleTag: 'Oposição',
            sentiment: 'negative',
            message: `O Ano ${nextYear} começou em regime de duodécimos por falta da LOA! Protocolize a LOA imediatamente para liberar obras.`,
            year: nextYear,
            month: 1,
          })
        );
      } else {
        nextBudgetCalendar.duodecimoActive = false;
      }

      const enforcePrudential =
        closingFiscal.lrfStatus === 'Prudencial' || closingFiscal.lrfStatus === 'Excedido';
      const ldoWasMissed =
        Boolean(nextBudgetCalendar.ldoLatePenaltyYears[prev.year]) &&
        !nextBudgetCalendar.ldoSubmittedYears[prev.year];

      nextLdoActive = ldoWasMissed
        ? createRestrictiveLdo(prev.ldoDraft, nextYear)
        : {
            ...prev.ldoDraft,
            year: nextYear,
            sanctionedForYear: nextYear,
            allowSalaryRaise: enforcePrudential ? false : prev.ldoDraft.allowSalaryRaise,
            allowCreatePositions: enforcePrudential ? false : prev.ldoDraft.allowCreatePositions,
            allowPublicExam: enforcePrudential ? false : prev.ldoDraft.allowPublicExam,
          };
      nextLdoDraft = {
        ...nextLdoActive,
        year: Math.min(4, nextYear + 1),
      };

      if (nextLdoActive.allowSalaryRaise) {
        nextSalaryMultiplier = Number((prev.salaryMultiplier * 1.05).toFixed(3));
        approvalDelta += 2.5;
        chamberDelta += 2.0;
        pushAlert(
          'Câmara',
          'info',
          `LDO do Ano ${nextYear} em Vigor com Reajuste`,
          'A nova LDO autorizou reajuste salarial de 5% aos servidores, elevando a aprovação mas pressionando a LRF.'
        );
      } else {
        pushAlert(
          'Câmara',
          'info',
          `Exercício do Ano ${nextYear} Iniciado`,
          `A LDO e a LOA do Ano ${nextYear} entraram em vigor com foco em ${nextLdoActive.priorityDimensions.map((d) => PPA_DIMENSION_META[d].shortLabel).join(', ')}.`
        );
      }

      // If public exam is now allowed, staff up any previously understaffed buildings
      if (nextLdoActive.allowPublicExam) {
        for (let y = 0; y < GRID_SIZE; y++) {
          for (let x = 0; x < GRID_SIZE; x++) {
            const st = nextGrid[y][x].structure;
            if (st?.kind === 'public' && st.staffingRatio < 1.0) {
              st.staffingRatio = 1.0;
            }
          }
        }
        recomputeCoverageAndLandValue(nextGrid);
      }
    }
  }

  const nextApproval = Math.max(0, Math.min(100, Math.round(prev.approval + approvalDelta)));
  const nextChamber = Math.max(0, Math.min(100, Math.round(prev.chamberSupport + chamberDelta)));

  const nextMonthsWithoutSalaryRaise =
    wasEndOfYear && nextLdoActive.allowSalaryRaise
      ? 0
      : prev.ldoActive.allowSalaryRaise
        ? prev.monthsWithoutSalaryRaise
        : prev.monthsWithoutSalaryRaise + 1;

  // Recompute fiscal state for display in the new month
  const updatedMetrics = calculateCityMetrics(nextGrid, prev.activePolicies, prev.policyLevels);
  const nextFiscal = calculateFiscalBreakdown({
    grid: nextGrid,
    metrics: updatedMetrics,
    ldo: nextLdoActive,
    activePolicies: prev.activePolicies,
    policyLevels: prev.policyLevels,
    cash: nextCash,
    capexThisMonth: 0,
    itbiBonusMonth: 0,
    salaryMultiplier: nextSalaryMultiplier,
    debtConsolidated: closingFiscal.debtConsolidated,
    revenueShockFactor: nextRevenueShockFactor,
  });

  // Check Mandate End (after Year 4 Month 12 completes, or collapse)
  let nextPhase = prev.phase;
  let mandateEndReason = prev.mandateEndReason;
  if (wasEndOfYear && prev.year === 4) {
    nextPhase = 'MANDATE_END';
    mandateEndReason = 'completed';
  } else if (nextChamber <= 8 && tceViolations >= 3) {
    nextPhase = 'MANDATE_END';
    mandateEndReason = 'impeachment';
  }

  const historyPoint = {
    label: `A${prev.year}/${MONTH_NAMES[prev.month - 1]}`,
    year: prev.year,
    month: prev.month,
    rclMonthly: closingFiscal.rclMonthly,
    expenses: closingFiscal.totalExpenses,
    cash: nextCash,
    lrfPct: closingFiscal.lrfPersonnelPct,
    approval: nextApproval,
    population: updatedMetrics.population,
  };

  const draftNextState: GameState = {
    ...prev,
    phase: nextPhase,
    mandateEndReason,
    year: Math.min(4, nextYear),
    month: nextPhase === 'MANDATE_END' ? 12 : nextMonth,
    cash: nextCash,
    approval: nextApproval,
    chamberSupport: nextChamber,
    grid: nextGrid,
    ppa: nextPpaTotals,
    ppaActive: nextPpaActive,
    ldoActive: nextLdoActive,
    ldoDraft: nextLdoDraft,
    fiscal: nextFiscal,
    metrics: updatedMetrics,
    alerts: [...newAlerts, ...prev.alerts].slice(0, 30),
    history: [...prev.history, historyPoint].slice(-24),
    capexAccumulatedMonth: 0,
    itbiBonusMonth: 0,
    tceViolations,
    yearsApprovedByTce,
    salaryMultiplier: nextSalaryMultiplier,
    budgetCalendar: nextBudgetCalendar,
    pulseFeed: prev.pulseFeed,
    monthsWithoutSalaryRaise: nextMonthsWithoutSalaryRaise,
    revenueShockMonths: nextRevenueShockMonths,
    revenueShockFactor: nextRevenueShockFactor,
  };

  const monthlyPulse = generateMonthlyPulseItems(draftNextState);
  const triggeredCrisis =
    nextPhase === 'PLAYING' ? evaluateMonthlyCrisis(draftNextState) : null;

  return {
    ...draftNextState,
    activeCrisis: triggeredCrisis,
    pulseFeed: [...extraPulseItems, ...monthlyPulse, ...prev.pulseFeed].slice(0, 36),
  };
}
