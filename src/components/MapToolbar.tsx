import React from 'react';
import {
  AlertCircle,
  Banknote,
  Crosshair,
  Droplets,
  GraduationCap,
  Hammer,
  HeartPulse,
  Layers,
  Lock,
  Map as MapIcon,
  Minus,
  MousePointerClick,
  Plus,
  Route,
  Trash2,
  Trees,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import {
  BUILDING_BY_ID,
  getBuildingsByCategory,
  PPA_DIMENSION_META,
  PUBLIC_CATEGORIES,
} from '../data/catalog';
import { isPpaDiscountSuspended } from '../engine/budgetCalendar';
import { getEffectiveBuildingCost } from '../engine/politicsEngine';
import {
  GameState,
  MapOverlay,
  PublicCategory,
  TileData,
  ToolMode,
} from '../types/game';
import { formatCurrency } from '../utils/format';
import { CityPulseWidget } from './CityPulseWidget';

interface MapToolbarProps {
  gameState: GameState;
  toolMode: ToolMode;
  selectedCategory: PublicCategory;
  selectedSpecId: string;
  overlay: MapOverlay;
  selectedTileData: TileData | null;
  placementHint: { valid: boolean; text: string } | null;
  onSelectToolMode: (mode: ToolMode) => void;
  onSelectCategory: (cat: PublicCategory) => void;
  onSelectSpecId: (specId: string) => void;
  onSelectOverlay: (ov: MapOverlay) => void;
  onCameraAction: (type: 'zoomIn' | 'zoomOut' | 'center') => void;
  onCloseInspector: () => void;
  onBulldozeTile: (x: number, y: number) => void;
  onJumpToPpa: () => void;
}

const CATEGORY_ICONS: Record<PublicCategory, React.ComponentType<{ className?: string }>> = {
  viario: Route,
  saude: HeartPulse,
  educacao: GraduationCap,
  agua: Droplets,
  esgoto: Waves,
  energia: Zap,
  lazer: Trees,
};

const OVERLAY_OPTIONS: {
  id: MapOverlay;
  label: string;
  title: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'normal', label: 'Normal', title: 'Visual diurno padrão da cidade', Icon: MapIcon },
  { id: 'saude', label: 'Saúde', title: 'Cobertura de UBS, UPA e Hospital', Icon: HeartPulse },
  { id: 'educacao', label: 'Educação', title: 'Cobertura de Creches, Escolas e Complexos', Icon: GraduationCap },
  { id: 'agua', label: 'Água', title: 'Raio de abastecimento de Reservatórios e ETAs', Icon: Droplets },
  { id: 'esgoto', label: 'Esgoto', title: 'Cobertura de Estações Elevatórias e ETEs', Icon: Waves },
  { id: 'energia', label: 'Energia', title: 'Distribuição de Subestações, Usina Solar e Parque Energético', Icon: Zap },
  { id: 'lazer', label: 'Lazer', title: 'Acesso a Praças, Quadras e Parques Urbanos', Icon: Trees },
  { id: 'iptu', label: 'IPTU / PGV', title: 'Valor venal dos terrenos e arrecadação imobiliária', Icon: Banknote },
];

const SERVICE_LEGEND_STOPS = [
  { label: 'Sem Cobertura', color: '#ef4444' },
  { label: 'Baixa', color: '#f97316' },
  { label: 'Moderada', color: '#eab308' },
  { label: 'Plenamente Atendido', color: '#10b981' },
];

const IPTU_LEGEND_STOPS = [
  { label: 'Baixo Valor', color: '#bae6fd' },
  { label: 'Médio', color: '#14b8a6' },
  { label: 'Valorizado', color: '#f59e0b' },
  { label: 'Alto Padrão', color: '#6366f1' },
];

export const MapToolbar: React.FC<MapToolbarProps> = ({
  gameState,
  toolMode,
  selectedCategory,
  selectedSpecId,
  overlay,
  selectedTileData,
  placementHint,
  onSelectToolMode,
  onSelectCategory,
  onSelectSpecId,
  onSelectOverlay,
  onCameraAction,
  onCloseInspector,
  onBulldozeTile,
  onJumpToPpa,
}) => {
  const categoryBuildings = getBuildingsByCategory(selectedCategory);
  const currentSpec = BUILDING_BY_ID[selectedSpecId];
  const discountSuspended = isPpaDiscountSuspended(gameState);
  const duodecimoActive = gameState.budgetCalendar.duodecimoActive;
  const currentCostInfo = currentSpec
    ? getEffectiveBuildingCost(gameState.ppaActive, currentSpec.id, discountSuspended)
    : null;

  const activeOverlayMeta = OVERLAY_OPTIONS.find((o) => o.id === overlay);
  const activeCoverageMetric: string | null = (() => {
    switch (overlay) {
      case 'saude':
        return `Média: ${gameState.metrics.avgHealthCoverage}%`;
      case 'educacao':
        return `Média: ${gameState.metrics.avgEducationCoverage}%`;
      case 'agua':
        return `Média: ${gameState.metrics.avgWaterCoverage}%`;
      case 'esgoto':
        return `Média: ${gameState.metrics.avgSewageCoverage}%`;
      case 'energia':
        return `Média: ${gameState.metrics.avgEnergyCoverage}%`;
      case 'lazer':
        return `Média: ${gameState.metrics.avgLeisureCoverage}%`;
      case 'iptu':
        return `IPTU: ${formatCurrency(gameState.fiscal.iptu, true)}/mês`;
      default:
        return null;
    }
  })();

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Row under floating view switcher: Left City Summary + Pulse Ticker, Right 8 Overlays & Zoom */}
      <div className="flex items-start justify-between gap-2 pt-11 sm:pt-0">
        {/* Left: Population Readout + Pulso da Cidade & Plenário */}
        <div className="flex flex-col items-start gap-2">
          <div className="pointer-events-auto hidden rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm md:block">
            <div className="flex items-center gap-3 text-xs text-slate-600">
              <span>
                População{' '}
                <strong className="font-mono-num text-slate-900">
                  {gameState.metrics.population.toLocaleString('pt-BR')}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Empregos{' '}
                <strong className="font-mono-num text-slate-900">
                  {gameState.metrics.jobs.toLocaleString('pt-BR')}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Saldo/mês{' '}
                <strong
                  className={`font-mono-num ${
                    gameState.fiscal.monthlyBalance >= 0 ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {gameState.fiscal.monthlyBalance >= 0 ? '+' : ''}
                  {formatCurrency(gameState.fiscal.monthlyBalance, true)}
                </strong>
              </span>
            </div>
          </div>

          <CityPulseWidget gameState={gameState} />
        </div>

        {/* Right: 8 Thematic Overlays + Color Legend + Camera Controls */}
        <div className="pointer-events-auto ml-auto flex max-w-full flex-col items-end gap-2">
          <div className="flex max-w-[94vw] items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm sm:max-w-[540px] lg:max-w-none">
            <Layers className="ml-1.5 mr-0.5 hidden h-3.5 w-3.5 shrink-0 text-slate-400 sm:block" />
            {OVERLAY_OPTIONS.map((opt) => {
              const Icon = opt.Icon;
              const isSelected = overlay === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.title}
                  onClick={() => onSelectOverlay(opt.id)}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-2.5 sm:text-xs ${
                    isSelected
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3 w-3 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Floating Visual Color Scale Legend Card */}
          {overlay !== 'normal' && activeOverlayMeta && (
            <div className="w-[270px] rounded-xl border border-slate-200 bg-white/95 p-3 shadow-md backdrop-blur-xs sm:w-[300px]">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900">
                  Camada: {activeOverlayMeta.label}
                </span>
                {activeCoverageMetric && (
                  <span className="font-mono-num text-[11px] font-semibold text-sky-700">
                    {activeCoverageMetric}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500">{activeOverlayMeta.title}</p>

              {/* Continuous gradient bar */}
              <div
                className="mt-2 h-2.5 w-full rounded-full border border-slate-200/80"
                style={{
                  background:
                    overlay === 'iptu'
                      ? 'linear-gradient(90deg, #bae6fd 0%, #14b8a6 35%, #f59e0b 68%, #6366f1 100%)'
                      : 'linear-gradient(90deg, #ef4444 0%, #f97316 34%, #eab308 66%, #10b981 100%)',
                }}
              />

              {/* 4-level color swatches and crisp labels */}
              <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] font-medium text-slate-700">
                {(overlay === 'iptu' ? IPTU_LEGEND_STOPS : SERVICE_LEGEND_STOPS).map((stop) => (
                  <div key={stop.label} className="flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-xs border border-black/10"
                      style={{ backgroundColor: stop.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{stop.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Zoom buttons */}
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => onCameraAction('zoomIn')}
              aria-label="Aumentar zoom"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onCameraAction('zoomOut')}
              aria-label="Diminuir zoom"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onCameraAction('center')}
              aria-label="Centralizar cidade"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
            >
              <Crosshair className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Area: Tile Inspector + Placement Hint + Compact Build Dock */}
      <div className="flex flex-col items-center gap-2">
        {/* Placement feedback toast */}
        {placementHint && (
          <div
            className={`pointer-events-auto flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium shadow-sm ${
              placementHint.valid
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{placementHint.text}</span>
          </div>
        )}

        {/* Tile Inspector Drawer (when selecting an existing tile) */}
        {selectedTileData && toolMode === 'select' && (
          <div className="pointer-events-auto w-full max-w-md rounded-xl border border-slate-200 bg-white p-3 shadow-md">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="font-display text-sm font-bold text-slate-900">
                  {selectedTileData.structure?.kind === 'public'
                    ? BUILDING_BY_ID[selectedTileData.structure.specId]?.name
                    : selectedTileData.structure?.kind === 'private'
                      ? `${
                          selectedTileData.structure.zone === 'residential'
                            ? 'Residência'
                            : selectedTileData.structure.zone === 'commercial'
                              ? 'Comércio'
                              : 'Indústria'
                        } · Porte ${selectedTileData.structure.size}`
                      : selectedTileData.isBridge
                        ? `Ponte Viária (Porte ${selectedTileData.roadSize})`
                        : selectedTileData.roadSize
                          ? BUILDING_BY_ID[`viario_${selectedTileData.roadSize}`]?.name
                          : selectedTileData.terrain === 'river'
                            ? 'Rio Municipal'
                            : 'Terreno Urbano Livre'}
                </h4>
                <div className="mt-0.5 text-xs text-slate-500">
                  Lote ({selectedTileData.x + 1}, {selectedTileData.y + 1}) · PGV{' '}
                  <span className="font-mono-num font-semibold text-slate-700">
                    {selectedTileData.landValue}/100
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseInspector}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedTileData.structure?.kind === 'public' && (
              <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2 text-xs text-slate-600">
                {(() => {
                  const spec = BUILDING_BY_ID[selectedTileData.structure.specId];
                  if (!spec) return null;
                  return (
                    <>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>
                          Custeio/mês:{' '}
                          <strong className="font-mono-num text-slate-800">
                            {formatCurrency(spec.opexMonthly, true)}
                          </strong>
                        </span>
                        <span>
                          Folha/mês:{' '}
                          <strong className="font-mono-num text-slate-800">
                            {formatCurrency(spec.personnelMonthly, true)}
                          </strong>
                        </span>
                        <span>
                          Eficiência:{' '}
                          <strong className="font-mono-num text-slate-800">
                            {Math.round(selectedTileData.structure.staffingRatio * 100)}%
                          </strong>
                        </span>
                      </div>
                      {selectedTileData.structure.staffingRatio < 0.99 && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800">
                          Déficit de equipe: a LDO vigente vetou Concurso Público. Autorize concursos na próxima LDO para atingir 100% da capacidade.
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

            {selectedTileData.terrain !== 'river' && (
              <div className="mt-2 grid grid-cols-3 gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                <div>
                  Saúde <strong className="font-mono-num text-slate-800">{selectedTileData.healthCoverage}%</strong>
                </div>
                <div>
                  Educação <strong className="font-mono-num text-slate-800">{selectedTileData.educationCoverage}%</strong>
                </div>
                <div>
                  Água <strong className="font-mono-num text-slate-800">{selectedTileData.waterCoverage}%</strong>
                </div>
                <div>
                  Esgoto <strong className="font-mono-num text-slate-800">{selectedTileData.sewageCoverage}%</strong>
                </div>
                <div>
                  Energia <strong className="font-mono-num text-slate-800">{selectedTileData.energyCoverage}%</strong>
                </div>
                <div>
                  Lazer <strong className="font-mono-num text-slate-800">{selectedTileData.leisureCoverage}%</strong>
                </div>
              </div>
            )}

            {(selectedTileData.structure || (selectedTileData.roadSize && !selectedTileData.isEntryRoad)) && (
              <div className="mt-2.5 flex justify-end border-t border-slate-100 pt-2">
                <button
                  type="button"
                  onClick={() => onBulldozeTile(selectedTileData.x, selectedTileData.y)}
                  className="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Demolir</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Size Selector Strip (P / M / G) when in build mode */}
        {toolMode === 'build' && currentSpec && currentCostInfo && (
          <div className="pointer-events-auto w-full max-w-3xl rounded-xl border border-slate-200 bg-white p-2 shadow-md">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-600">
              <div className="flex flex-wrap items-center gap-1.5">
                {duodecimoActive ? (
                  <Lock className="h-3.5 w-3.5 text-rose-600" />
                ) : (
                  <Hammer className="h-3.5 w-3.5 text-sky-600" />
                )}
                <span className="font-semibold text-slate-800">
                  {PPA_DIMENSION_META[currentSpec.ppaDimension].label}
                </span>
                <span aria-hidden="true">·</span>
                {duodecimoActive ? (
                  <span className="font-semibold text-rose-700">
                    Regime de Duodécimos (LOA atrasada) — novas obras bloqueadas
                  </span>
                ) : discountSuspended ? (
                  <span className="font-semibold text-rose-700">
                    PPA em atraso: desconto suspenso (+35% custo até regularização)
                  </span>
                ) : currentCostInfo.inPpa ? (
                  <span className="font-semibold text-emerald-700">
                    Planejado no PPA (100% custo · +2% aprovação)
                  </span>
                ) : (
                  <span className="font-semibold text-amber-700">
                    Fora do PPA (+35% custo · Requer Crédito Especial na Câmara)
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onJumpToPpa}
                className="font-semibold text-sky-600 underline hover:text-sky-700 whitespace-nowrap"
              >
                {gameState.year === 1 && gameState.ppaDraftStatus !== 'approved'
                  ? 'Elaborar Novo PPA (Ano 1)'
                  : 'Ver Metas do PPA'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {categoryBuildings.map((spec) => {
                const active = spec.id === selectedSpecId;
                const costInfo = getEffectiveBuildingCost(
                  gameState.ppaActive,
                  spec.id,
                  discountSuspended
                );
                const canAfford = gameState.cash >= costInfo.effectiveCost && !duodecimoActive;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => onSelectSpecId(spec.id)}
                    className={`flex flex-col rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                      active
                        ? duodecimoActive
                          ? 'border-rose-400 bg-rose-50/70 text-slate-900'
                          : costInfo.inPpa
                            ? 'border-sky-600 bg-sky-50 text-slate-900'
                            : 'border-amber-500 bg-amber-50/70 text-slate-900'
                        : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-bold">{spec.shortName}</span>
                      <span className="font-mono-num text-[10px] font-bold text-sky-700">
                        {spec.size}
                      </span>
                    </div>

                    <div className="mt-1">
                      {duodecimoActive ? (
                        <span className="inline-block rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
                          Bloqueado (Duodécimos)
                        </span>
                      ) : costInfo.inPpa ? (
                        <span className="inline-block rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          No PPA: {costInfo.remaining} restante{costInfo.remaining > 1 ? 's' : ''}
                        </span>
                      ) : (
                        <span className="inline-block rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          {discountSuspended
                            ? 'PPA atrasado: +35% custo'
                            : 'Fora do PPA: +35% custo / Requer Lei'}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px]">
                      <span
                        className={`font-mono-num font-semibold ${
                          canAfford
                            ? costInfo.inPpa
                              ? 'text-slate-800'
                              : 'text-amber-800'
                            : 'text-rose-600'
                        }`}
                      >
                        {formatCurrency(costInfo.effectiveCost, true)}
                      </span>
                      <span className="font-mono-num text-[10px] text-slate-500">
                        +{formatCurrency(spec.opexMonthly + spec.personnelMonthly, true)}/mês
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Main Bottom Construction Palette */}
        <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg">
          <button
            type="button"
            onClick={() => onSelectToolMode('select')}
            className={`flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              toolMode === 'select'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <MousePointerClick className="h-4 w-4" />
            <span className="hidden sm:inline">Inspecionar</span>
          </button>

          <span className="mx-0.5 h-6 w-px bg-slate-200 shrink-0" aria-hidden="true" />

          {PUBLIC_CATEGORIES.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.id];
            const isActive = toolMode === 'build' && selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  onSelectToolMode('build');
                  onSelectCategory(cat.id);
                }}
                className={`flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3 ${
                  isActive
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{cat.shortLabel}</span>
              </button>
            );
          })}

          <span className="mx-0.5 h-6 w-px bg-slate-200 shrink-0" aria-hidden="true" />

          <button
            type="button"
            onClick={() => onSelectToolMode('bulldoze')}
            className={`flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              toolMode === 'bulldoze'
                ? 'bg-rose-600 text-white'
                : 'text-rose-700 hover:bg-rose-50'
            }`}
          >
            <Trash2 className="h-4 w-4" />
            <span className="hidden sm:inline">Demolir</span>
          </button>
        </div>
      </div>
    </div>
  );
};
