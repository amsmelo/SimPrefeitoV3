export const GRID_SIZE = 36;

export type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'MANDATE_END';

export type ActiveView = 'map' | 'gabinete';

export type GabineteTab = 'loa' | 'ppa' | 'ldo' | 'politicas';

export type TerrainType = 'grass' | 'river';

export type BuildingSize = 'P' | 'M' | 'G';

export type PublicCategory =
  | 'viario'
  | 'saude'
  | 'educacao'
  | 'agua'
  | 'esgoto'
  | 'energia'
  | 'lazer';

export type PpaDimension =
  | 'saude'
  | 'educacao'
  | 'saneamento'
  | 'energia'
  | 'mobilidade'
  | 'lazer'
  | 'seguranca'
  | 'social';

export type PrivateZoneType = 'residential' | 'commercial' | 'industrial';

export type MapOverlay =
  | 'normal'
  | 'saude'
  | 'educacao'
  | 'agua'
  | 'esgoto'
  | 'energia'
  | 'lazer'
  | 'iptu';

export type ToolMode = 'select' | 'build' | 'bulldoze';

export type LrfStatus = 'Normal' | 'Alerta' | 'Prudencial' | 'Excedido';

export type VoluntaryTransferRule = 'rigorosa' | 'moderada' | 'flexivel';

export type TaxCompensationMeasure =
  | 'nenhuma'
  | 'combate_sonegacao'
  | 'revisao_isencoes'
  | 'corte_custeio';

export type ContingencyItemId =
  | 'lazer'
  | 'obras_nao_prioritarias'
  | 'transferencias_ongs'
  | 'custeio_admin'
  | 'saude_educacao';

export interface BuildingSpec {
  id: string;
  name: string;
  shortName: string;
  category: PublicCategory;
  ppaDimension: PpaDimension;
  size: BuildingSize;
  capex: number; // Custo de obra (R$ mil -> armazenamos em R$ reais inteiros)
  opexMonthly: number; // Custeio operacional mensal permanente (R$)
  personnelMonthly: number; // Folha de pessoal mensal permanente (R$)
  staffRequired: number; // Servidores necessários
  coverageRadius: number; // Raio em tiles
  capacity: number; // Capacidade de atendimento/fornecimento
  description: string;
}

export type PolicyIntensity = 'basico' | 'intermediario' | 'pleno';

export interface PublicPolicySpec {
  id: string;
  name: string;
  dimension: 'saude' | 'educacao' | 'seguranca' | 'social' | 'lazer';
  setupCost: number;
  opexMonthly: number;
  personnelMonthly: number;
  staffRequired: number;
  approvalBoost: number;
  growthBoost: number;
  safetyOrSocialScore: number;
  supportsIntensity?: boolean;
  description: string;
}

export interface TileBuilding {
  kind: 'public';
  specId: string;
  category: PublicCategory;
  size: BuildingSize;
  builtYear: number;
  builtMonth: number;
  staffingRatio: number; // 1.0 = equipe completa, 0.55 = déficit de equipe por veto de concurso na LDO
  popAnim?: number; // 0..1 squash & stretch animation timer
}

export interface TilePrivate {
  kind: 'private';
  zone: PrivateZoneType;
  size: BuildingSize;
  variant: number;
  builtYear: number;
  builtMonth: number;
  popAnim?: number;
}

export interface TileData {
  x: number;
  y: number;
  terrain: TerrainType;
  isEntryRoad?: boolean; // Ponto de conexão com a rodovia estadual na borda do mapa
  roadSize: BuildingSize | null; // null se não há via; 'P' | 'M' | 'G' se há via ou ponte
  isBridge: boolean;
  structure: TileBuilding | TilePrivate | null;
  // Computed overlays (0..100)
  healthCoverage: number;
  educationCoverage: number;
  waterCoverage: number;
  sewageCoverage: number;
  energyCoverage: number;
  leisureCoverage: number;
  landValue: number; // PGV (Valor venal estimado em R$ / m² escalonado 0..100)
}

export interface PpaProgram {
  dimension: PpaDimension;
  label: string;
  description: string;
  ceiling4Years: number; // Dotação total prevista no PPA (4 anos)
  executed: number; // Valor já comprometido/executado em obras e políticas
}

export type PpaOrigin = 'inherited' | 'authored' | 'emergency';

export type PpaDraftStatus = 'editing' | 'approved' | 'rejected';

export interface PpaPlan {
  title: string;
  origin: PpaOrigin;
  validPeriodLabel: string;
  /** Metas físicas por specId (ex: 'saude_P': 2, 'viario_M': 10) */
  buildingTargets: Record<string, number>;
  /** Execuções físicas já entregues dentro do plano */
  buildingExecuted: Record<string, number>;
  /** Programas contínuos previstos no plano (policyId -> true) */
  policyTargets: Record<string, boolean>;
  /** Programas contínuos já lançados dentro do plano */
  policyExecuted: Record<string, boolean>;
  /** Execuções realizadas fora do plano (via Crédito Especial) para histórico */
  offPlanExecutions: number;
}

export interface SpecialCreditProposal {
  kind: 'building' | 'policy';
  specId?: string;
  policyId?: string;
  tileX?: number;
  tileY?: number;
  isBridge?: boolean;
  title: string;
  baseCost: number;
  emergencyCost: number; // 135% do valor base
  monthlyRecurringCost: number;
  dimensionLabel: string;
}

export interface LdoState {
  year: number;
  priorityDimensions: PpaDimension[]; // Até 3 dimensões prioritárias
  primaryResultTargetPct: number; // Ex: +3, 0, -2 (% da RCL)
  debtLimitPct: number; // Ex: 40, 60, 80 (% da RCL)
  contingencyOrder: ContingencyItemId[]; // Ordem de corte na Limitação de Empenho
  voluntaryTransfers: VoluntaryTransferRule;
  allowSalaryRaise: boolean;
  allowCreatePositions: boolean;
  allowPublicExam: boolean; // Concurso público
  updateIptuPgv: boolean; // Atualização da Planta Genérica de Valores
  issIncentive: boolean; // Incentivo fiscal de ISS
  issCompensation: TaxCompensationMeasure; // Medida de compensação (Art. 14 LRF)
  parliamentaryAmendmentsPct: number; // 1.2% a 2.0% da RCL
  sanctionedForYear: number;
}

export interface FiscalBreakdown {
  // Receitas mensais e anualizadas
  iptu: number;
  iss: number;
  itbi: number;
  taxas: number;
  fpm: number;
  icms: number;
  ipva: number;
  fundeb: number;
  sus: number;
  grossCurrentRevenue: number; // Receita Corrente Bruta mensal
  fundebDeduction: number; // Dedução legal 20% Fundeb sobre FPM+ICMS+IPVA
  rclMonthly: number; // RCL mensal
  rclAnnualized: number; // RCL 12 meses (base LRF)

  // Despesas mensais
  personnelBase: number;
  personnelFacilities: number;
  personnelPolicies: number;
  personnelTotal: number;
  opexBase: number;
  opexFacilities: number;
  opexPolicies: number;
  opexTotal: number;
  debtService: number;
  amendmentsCost: number;
  voluntaryTransfersCost: number;
  capexThisMonth: number;
  totalExpenses: number;
  monthlyBalance: number; // Superávit ou déficit mensal

  // Indicadores Constitucionais e LRF
  lrfPersonnelPct: number; // % da RCL
  lrfStatus: LrfStatus;
  healthSpendPct: number; // Mínimo 15%
  educationSpendPct: number; // Mínimo 25%
  constitutionalBase: number; // Base mensal de impostos + transferências constitucionais
  healthPoliciesContributionPct: number; // % da base constitucional gerada por programas finalísticos de Saúde
  educationPoliciesContributionPct: number; // % da base constitucional gerada por programas finalísticos de Educação
  policyConstitutionalPctById: Record<string, number>; // Contribuição individual (%) de cada programa ativo
  debtConsolidated: number;
  debtPctRcl: number;
  freeInvestmentMarginAnnual: number; // Margem livre anual na LOA
  contingencyActive: boolean;
  contingencyCutItems: string[];
  contingencySavingsMonthly: number;
}

export interface CityMetrics {
  population: number;
  jobs: number;
  houses: number;
  shops: number;
  industries: number;
  avgHealthCoverage: number;
  avgEducationCoverage: number;
  avgWaterCoverage: number;
  avgSewageCoverage: number;
  avgEnergyCoverage: number;
  avgLeisureCoverage: number;
  safetyIndex: number; // 0..100
  socialIndex: number; // 0..100
  understaffedBuildings: number;
}

export interface AlertItem {
  id: string;
  source: 'TCE' | 'Câmara' | 'Gabinete' | 'Obras';
  severity: 'info' | 'warning' | 'danger' | 'success';
  title: string;
  message: string;
  year: number;
  month: number;
  read: boolean;
}

export type BudgetPieceId = 'ppa' | 'ldo' | 'loa';

export interface BudgetCalendarState {
  /** Verdadeiro se passou de Agosto (Mês 8) do Ano 1 sem PPA aprovado */
  ppaLatePenaltyApplied: boolean;
  /** Anos em que a LDO foi protocolada e aprovada na Câmara */
  ldoSubmittedYears: Record<number, boolean>;
  /** Anos em que o prazo legal da LDO (Abril/Mês 4) foi perdido */
  ldoLatePenaltyYears: Record<number, boolean>;
  /** Anos em que a LOA foi protocolada e aprovada na Câmara */
  loaSubmittedYears: Record<number, boolean>;
  /** Anos em que o prazo legal da LOA (Outubro/Mês 10) foi perdido */
  loaLatePenaltyYears: Record<number, boolean>;
  /** Regime de duodécimos ativo (bloqueia novas obras até aprovar LOA tardia) */
  duodecimoActive: boolean;
}

export type PulseCategory = 'rua' | 'plenario';
export type PulseSentiment = 'positive' | 'negative' | 'neutral';
export type ChamberClimate =
  | 'Base Aliada Favorável'
  | 'Plenário Dividido'
  | 'Oposição em Alta'
  | 'Crise Institucional';

export interface CityPulseItem {
  id: string;
  category: PulseCategory;
  sentiment: PulseSentiment;
  speaker: string;
  roleTag: string;
  message: string;
  year: number;
  month: number;
}

export interface MonthlyHistoryPoint {
  label: string;
  year: number;
  month: number;
  rclMonthly: number;
  expenses: number;
  cash: number;
  lrfPct: number;
  approval: number;
  population: number;
}

export interface Vehicle {
  id: number;
  x: number; // Current tile X
  y: number; // Current tile Y
  targetX: number;
  targetY: number;
  prevX: number;
  prevY: number;
  progress: number; // 0..1
  speed: number; // tiles per second
  kind: 'car' | 'bus';
  color: string;
}

export interface FloatingFeedback {
  id: number;
  tileX: number;
  tileY: number;
  text: string;
  color: string;
  age: number; // 0..1.5 seconds
}

export type CrisisType =
  | 'chuvas_alagamentos'
  | 'surto_epidemiologico'
  | 'greve_servidores'
  | 'protestos_bairros'
  | 'choque_arrecadacao'
  | 'cpi_camara';

export interface CrisisOption {
  id: string;
  label: string;
  description: string;
  tag: string;
  cashCost: number;
  extraordinaryDebt?: number;
  salaryMultiplierDelta?: number;
  approvalDelta: number;
  chamberDelta: number;
  lrfImpactLabel: string;
  revenueShockMonths?: number;
  revenueShockFactor?: number;
  tceViolationDelta?: number;
  outcomeSummary: string;
  streetReaction: string;
  chamberReaction: string;
}

export interface ActiveCrisis {
  id: string;
  type: CrisisType;
  categoryLabel: string;
  severity: 'alta' | 'critica';
  title: string;
  description: string;
  triggerReason: string;
  year: number;
  month: number;
  options: CrisisOption[];
}

export interface CrisisHistoryEntry {
  id: string;
  type: CrisisType;
  title: string;
  chosenOptionLabel: string;
  year: number;
  month: number;
}

export interface GameState {
  phase: GamePhase;
  cityName: string;
  year: number; // 1..4
  month: number; // 1..12
  cash: number;
  approval: number; // 0..100
  chamberSupport: number; // 0..100
  grid: TileData[][];
  ppa: Record<PpaDimension, PpaProgram>;
  ppaActive: PpaPlan;
  ppaDraft: PpaPlan;
  ppaDraftStatus: PpaDraftStatus;
  ldoActive: LdoState;
  ldoDraft: LdoState;
  activePolicies: string[]; // IDs of active continuous policies
  policyLevels: Record<string, PolicyIntensity>; // Intensidade (Básico/Intermediário/Pleno) por programa
  fiscal: FiscalBreakdown;
  metrics: CityMetrics;
  alerts: AlertItem[];
  history: MonthlyHistoryPoint[];
  capexAccumulatedMonth: number;
  itbiBonusMonth: number;
  tceViolations: number;
  yearsApprovedByTce: number;
  specialCreditCount: number;
  salaryMultiplier: number;
  budgetCalendar: BudgetCalendarState;
  pulseFeed: CityPulseItem[];
  activeCrisis: ActiveCrisis | null;
  crisisHistory: CrisisHistoryEntry[];
  lastCrisisTurn: number;
  monthsWithoutSalaryRaise: number;
  revenueShockMonths: number;
  revenueShockFactor: number;
  mandateEndReason?: 'completed' | 'impeachment' | 'insolvency';
}
