export const GRID_SIZE = 24;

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

export type MapOverlay = 'normal' | 'saude' | 'educacao' | 'iptu';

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

export interface PublicPolicySpec {
  id: string;
  name: string;
  dimension: 'seguranca' | 'social';
  setupCost: number;
  opexMonthly: number;
  personnelMonthly: number;
  staffRequired: number;
  approvalBoost: number;
  growthBoost: number;
  safetyOrSocialScore: number;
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
  ldoActive: LdoState;
  ldoDraft: LdoState;
  activePolicies: string[]; // IDs of active continuous policies
  fiscal: FiscalBreakdown;
  metrics: CityMetrics;
  alerts: AlertItem[];
  history: MonthlyHistoryPoint[];
  capexAccumulatedMonth: number;
  itbiBonusMonth: number;
  tceViolations: number;
  yearsApprovedByTce: number;
  salaryMultiplier: number;
  mandateEndReason?: 'completed' | 'impeachment' | 'insolvency';
}
