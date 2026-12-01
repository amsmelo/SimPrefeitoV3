import React from 'react';
import {
  AlertCircle,
  Crosshair,
  Droplets,
  GraduationCap,
  Hammer,
  HeartPulse,
  Layers,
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
import {
  GameState,
  MapOverlay,
  PublicCategory,
  TileData,
  ToolMode,
} from '../types/game';
import { formatCurrency } from '../utils/format';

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

const OVERLAY_OPTIONS: { id: MapOverlay; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'saude', label: 'Saúde' },
  { id: 'educacao', label: 'Escolas' },
  { id: 'iptu', label: 'IPTU / PGV' },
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
  const currentPpa = currentSpec ? gameState.ppa[currentSpec.ppaDimension] : null;
  const ppaAvailable = currentPpa ? Math.max(0, currentPpa.ceiling4Years - currentPpa.executed) : 0;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Row under floating view switcher: Left City Summary + Right Overlays & Zoom */}
      <div className="flex items-start justify-between gap-2 pt-11 sm:pt-0">
        {/* Left: Minimal unboxed population readout */}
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

        {/* Right: Thematic Overlays + Camera Controls */}
        <div className="pointer-events-auto ml-auto flex flex-col items-end gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
            <Layers className="ml-1.5 mr-0.5 hidden h-3.5 w-3.5 text-slate-400 sm:block" />
            {OVERLAY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectOverlay(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  overlay === opt.id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {overlay !== 'normal' && (
            <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-600 shadow-xs">
              {overlay === 'saude' && 'Cobertura Saúde: Verde (Alta) · Amarelo (Parcial) · Vermelho (Déficit)'}
              {overlay === 'educacao' && 'Atendimento Escolar: Azul (Alto) · Amarelo (Parcial) · Laranja (Déficit)'}
              {overlay === 'iptu' && 'Valor Venal (PGV): Roxo (Nobre) · Âmbar (Médio) · Azul (Em expansão)'}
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
        {toolMode === 'build' && currentSpec && currentPpa && (
          <div className="pointer-events-auto w-full max-w-3xl rounded-xl border border-slate-200 bg-white p-2 shadow-md">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-600">
              <div className="flex items-center gap-1.5">
                <Hammer className="h-3.5 w-3.5 text-sky-600" />
                <span className="font-semibold text-slate-800">
                  {PPA_DIMENSION_META[currentSpec.ppaDimension].label}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Saldo PPA:{' '}
                  <strong
                    className={`font-mono-num ${
                      ppaAvailable < currentSpec.capex ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    {formatCurrency(ppaAvailable, true)}
                  </strong>
                </span>
              </div>
              {ppaAvailable < currentSpec.capex ? (
                <button
                  type="button"
                  onClick={onJumpToPpa}
                  className="font-semibold text-sky-600 underline hover:text-sky-700"
                >
                  Remanejar PPA no Gabinete
                </button>
              ) : (
                <span className="hidden text-slate-500 sm:inline">{currentSpec.description}</span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {categoryBuildings.map((spec) => {
                const active = spec.id === selectedSpecId;
                const canAfford = gameState.cash >= spec.capex && ppaAvailable >= spec.capex;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => onSelectSpecId(spec.id)}
                    className={`flex flex-col rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                      active
                        ? 'border-sky-600 bg-sky-50 text-slate-900'
                        : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-bold">{spec.shortName}</span>
                      <span className="font-mono-num text-[10px] font-bold text-sky-700">
                        {spec.size}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px]">
                      <span
                        className={`font-mono-num font-semibold ${
                          canAfford ? 'text-slate-800' : 'text-rose-600'
                        }`}
                      >
                        {formatCurrency(spec.capex, true)}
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
