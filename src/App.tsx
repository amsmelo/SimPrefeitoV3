import { useCallback, useEffect, useRef, useState } from 'react';
import { GabinetePanel } from './components/GabinetePanel';
import { HeaderPrefeito } from './components/HeaderPrefeito';
import { IsometricMapCanvas } from './components/IsometricMapCanvas';
import { MapToolbar } from './components/MapToolbar';
import { MandateEndModal, TitleScreenOverlay } from './components/TitleAndEndOverlay';
import { ViewSwitcherAndAlerts } from './components/ViewSwitcherAndAlerts';
import {
  BUILDING_BY_ID,
  getBuildingsByCategory,
  PPA_DIMENSION_META,
  PUBLIC_POLICIES,
} from './data/catalog';
import { calculateCityMetrics, calculateFiscalBreakdown } from './engine/fiscalEngine';
import {
  advanceMonthTurn,
  createInitialGameState,
  recomputeCoverageAndLandValue,
  validateBuildingPlacement,
} from './engine/mapSimulation';
import { soundEngine } from './engine/sound';
import {
  ActiveView,
  FloatingFeedback,
  GabineteTab,
  GameState,
  LdoState,
  MapOverlay,
  PpaDimension,
  PublicCategory,
  ToolMode,
} from './types/game';
import { formatCurrency } from './utils/format';

export default function App() {
  const [gameState, setGameState] = useState<GameState>(() => createInitialGameState('Nova Esperança'));
  const [activeView, setActiveView] = useState<ActiveView>('map');
  const [gabineteTab, setGabineteTab] = useState<GabineteTab>('loa');
  const [toolMode, setToolMode] = useState<ToolMode>('build');
  const [selectedCategory, setSelectedCategory] = useState<PublicCategory>('viario');
  const [selectedSpecId, setSelectedSpecId] = useState<string>('viario_P');
  const [overlay, setOverlay] = useState<MapOverlay>('normal');
  const [selectedTile, setSelectedTile] = useState<{ x: number; y: number } | null>(null);
  const [placementHint, setPlacementHint] = useState<{ valid: boolean; text: string } | null>(null);
  const [muted, setMuted] = useState<boolean>(false);
  const [cameraCommand, setCameraCommand] = useState<{
    type: 'zoomIn' | 'zoomOut' | 'center';
    seq: number;
  } | null>(null);
  const [feedbacks, setFeedbacks] = useState<FloatingFeedback[]>([]);
  const [seenGabineteTips, setSeenGabineteTips] = useState<Partial<Record<GabineteTab, boolean>>>(() => {
    try {
      const raw = window.localStorage.getItem('simprefeito_seen_gabinete_tips_v1');
      if (raw) return JSON.parse(raw) as Partial<Record<GabineteTab, boolean>>;
    } catch {
      // Ignore storage errors in restricted iframes
    }
    return {};
  });

  const feedbackIdRef = useRef(1);
  const hintTimerRef = useRef<number | null>(null);

  const handleDismissGabineteTip = useCallback((tab: GabineteTab) => {
    soundEngine.playClick();
    setSeenGabineteTips((prev) => {
      const next = { ...prev, [tab]: true };
      try {
        window.localStorage.setItem('simprefeito_seen_gabinete_tips_v1', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const showHint = useCallback((valid: boolean, text: string) => {
    setPlacementHint({ valid, text });
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => setPlacementHint(null), 3600);
  }, []);

  const pushFloatingFeedback = useCallback(
    (tileX: number, tileY: number, text: string, color: string) => {
      const id = feedbackIdRef.current++;
      setFeedbacks((prev) => [...prev.slice(-10), { id, tileX, tileY, text, color, age: 0 }]);
    },
    []
  );

  const handleStartMandate = useCallback((cityName: string) => {
    soundEngine.playTurnAdvance(true);
    setGameState((prev) => ({
      ...prev,
      cityName,
      phase: 'PLAYING',
    }));
  }, []);

  const handleRestart = useCallback(() => {
    soundEngine.playTurnAdvance(true);
    const fresh = createInitialGameState(gameState.cityName);
    fresh.phase = 'PLAYING';
    setGameState(fresh);
    setActiveView('map');
    setSelectedTile(null);
    setOverlay('normal');
    setToolMode('build');
    setCameraCommand({ type: 'center', seq: Date.now() });
  }, [gameState.cityName]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.muted = next;
      return next;
    });
  }, []);

  const handleAdvanceMonth = useCallback(() => {
    setGameState((prev) => {
      if (prev.phase !== 'PLAYING') return prev;
      const isYearTurn = prev.month === 12;
      soundEngine.playTurnAdvance(isYearTurn);
      return advanceMonthTurn(prev);
    });
  }, []);

  // Keyboard shortcuts: Space to advance month on map, Escape to inspect mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (gameState.phase !== 'PLAYING') return;
      if (e.code === 'Space' && activeView === 'map') {
        e.preventDefault();
        handleAdvanceMonth();
      } else if (e.code === 'Escape') {
        setToolMode('select');
        setSelectedTile(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState.phase, activeView, handleAdvanceMonth]);

  const handleSelectCategory = useCallback((cat: PublicCategory) => {
    soundEngine.playClick();
    setSelectedCategory(cat);
    const items = getBuildingsByCategory(cat);
    if (items.length > 0) {
      setSelectedSpecId(items[0].id);
    }
  }, []);

  const handleBulldozeTile = useCallback(
    (x: number, y: number) => {
      setGameState((prev) => {
        const target = prev.grid[y]?.[x];
        if (!target) return prev;
        if (target.isEntryRoad) {
          soundEngine.playError();
          showHint(false, 'O acesso principal da rodovia estadual não pode ser demolido.');
          return prev;
        }
        if (!target.structure && !target.roadSize) {
          return prev;
        }

        const nextGrid = prev.grid.map((row, ry) =>
          ry === y
            ? row.map((tile, rx) =>
                rx === x
                  ? {
                      ...tile,
                      roadSize: tile.structure ? tile.roadSize : null,
                      isBridge: tile.structure ? tile.isBridge : false,
                      structure: null,
                    }
                  : tile
              )
            : row
        );

        recomputeCoverageAndLandValue(nextGrid);
        const nextMetrics = calculateCityMetrics(nextGrid, prev.activePolicies);
        const nextFiscal = calculateFiscalBreakdown({
          grid: nextGrid,
          metrics: nextMetrics,
          ldo: prev.ldoActive,
          activePolicies: prev.activePolicies,
          cash: prev.cash,
          capexThisMonth: prev.capexAccumulatedMonth,
          itbiBonusMonth: prev.itbiBonusMonth,
          salaryMultiplier: prev.salaryMultiplier,
          debtConsolidated: prev.fiscal.debtConsolidated,
        });

        soundEngine.playBulldoze();
        pushFloatingFeedback(x, y, 'Demolido', '#e11d48');
        showHint(true, 'Estrutura removida com sucesso.');

        return {
          ...prev,
          grid: nextGrid,
          metrics: nextMetrics,
          fiscal: nextFiscal,
        };
      });
      setSelectedTile(null);
    },
    [pushFloatingFeedback, showHint]
  );

  const handleTileClick = useCallback(
    (x: number, y: number) => {
      if (toolMode === 'select') {
        soundEngine.playClick();
        setSelectedTile({ x, y });
        return;
      }

      if (toolMode === 'bulldoze') {
        handleBulldozeTile(x, y);
        return;
      }

      // Build Mode
      const spec = BUILDING_BY_ID[selectedSpecId];
      if (!spec) return;

      const check = validateBuildingPlacement(gameState, x, y, selectedSpecId);
      if (!check.valid) {
        soundEngine.playError();
        showHint(false, check.reason || 'Local inválido para construção.');
        return;
      }

      setGameState((prev) => {
        const recheck = validateBuildingPlacement(prev, x, y, selectedSpecId);
        if (!recheck.valid) return prev;

        const nextGrid = prev.grid.map((row, ry) =>
          ry === y
            ? row.map((tile, rx) => {
                if (rx !== x) return tile;
                if (spec.category === 'viario') {
                  return {
                    ...tile,
                    roadSize: spec.size,
                    isBridge: Boolean(recheck.isBridge),
                    // Never leave private structure under a newly built road
                    structure: tile.structure?.kind === 'private' ? null : tile.structure,
                  };
                }
                const staffingRatio =
                  spec.staffRequired > 0 && !prev.ldoActive.allowPublicExam ? 0.55 : 1.0;
                return {
                  ...tile,
                  structure: {
                    kind: 'public' as const,
                    specId: spec.id,
                    category: spec.category,
                    size: spec.size,
                    builtYear: prev.year,
                    builtMonth: prev.month,
                    staffingRatio,
                    popAnim: 1.0,
                  },
                };
              })
            : row
        );

        recomputeCoverageAndLandValue(nextGrid);
        const nextCash = prev.cash - spec.capex;
        const nextPpa = {
          ...prev.ppa,
          [spec.ppaDimension]: {
            ...prev.ppa[spec.ppaDimension],
            executed: prev.ppa[spec.ppaDimension].executed + spec.capex,
          },
        };

        const nextMetrics = calculateCityMetrics(nextGrid, prev.activePolicies);
        const nextCapexMonth = prev.capexAccumulatedMonth + spec.capex;
        const nextFiscal = calculateFiscalBreakdown({
          grid: nextGrid,
          metrics: nextMetrics,
          ldo: prev.ldoActive,
          activePolicies: prev.activePolicies,
          cash: nextCash,
          capexThisMonth: nextCapexMonth,
          itbiBonusMonth: prev.itbiBonusMonth,
          salaryMultiplier: prev.salaryMultiplier,
          debtConsolidated: prev.fiscal.debtConsolidated,
        });

        const understaffed = spec.staffRequired > 0 && !prev.ldoActive.allowPublicExam;
        const nextAlerts = understaffed
          ? [
              {
                id: `staff-${Date.now()}`,
                source: 'Gabinete' as const,
                severity: 'warning' as const,
                title: `${spec.shortName} inaugurado com déficit de equipe`,
                message:
                  'A LDO vigente vetou Concurso Público. A unidade operará com 55% de capacidade até que concursos sejam autorizados na LDO.',
                year: prev.year,
                month: prev.month,
                read: false,
              },
              ...prev.alerts,
            ].slice(0, 30)
          : prev.alerts;

        return {
          ...prev,
          cash: nextCash,
          approval: Math.min(100, prev.approval + (spec.category === 'viario' ? 0 : 1)),
          grid: nextGrid,
          ppa: nextPpa,
          metrics: nextMetrics,
          fiscal: nextFiscal,
          capexAccumulatedMonth: nextCapexMonth,
          alerts: nextAlerts,
        };
      });

      soundEngine.playBuild(spec.size);
      pushFloatingFeedback(
        x,
        y,
        `${check.isBridge ? 'Ponte ' : ''}-${formatCurrency(spec.capex, true)}`,
        '#0284c7'
      );
      if (check.isBridge) {
        showHint(true, `Ponte isométrica construída sobre o rio (${spec.shortName}).`);
      } else if (spec.staffRequired > 0 && !gameState.ldoActive.allowPublicExam) {
        showHint(
          false,
          `${spec.name} inaugurado com déficit de equipe (concurso vetado na LDO).`
        );
      }
    },
    [gameState, handleBulldozeTile, pushFloatingFeedback, selectedSpecId, showHint, toolMode]
  );

  // PPA Reallocation handler
  const handleReallocatePpa = useCallback(
    (from: PpaDimension, to: PpaDimension, amount: number) => {
      if (from === to) return;
      if (gameState.chamberSupport < 35) {
        soundEngine.playError();
        showHint(false, 'Apoio na Câmara insuficiente (< 35%) para aprovar remanejamento do PPA.');
        return;
      }

      setGameState((prev) => {
        const avail = prev.ppa[from].ceiling4Years - prev.ppa[from].executed;
        const transfer = Math.min(amount, avail);
        if (transfer <= 0) {
          soundEngine.playError();
          return prev;
        }
        soundEngine.playBuild('M');
        return {
          ...prev,
          chamberSupport: Math.max(0, prev.chamberSupport - 2),
          ppa: {
            ...prev.ppa,
            [from]: { ...prev.ppa[from], ceiling4Years: prev.ppa[from].ceiling4Years - transfer },
            [to]: { ...prev.ppa[to], ceiling4Years: prev.ppa[to].ceiling4Years + transfer },
          },
          alerts: [
            {
              id: `ppa-${Date.now()}`,
              source: 'Câmara' as const,
              severity: 'info' as const,
              title: 'Remanejamento do PPA Aprovado',
              message: `Transferidos ${formatCurrency(transfer, true)} de ${PPA_DIMENSION_META[from].shortLabel} para ${PPA_DIMENSION_META[to].shortLabel}.`,
              year: prev.year,
              month: prev.month,
              read: false,
            },
            ...prev.alerts,
          ].slice(0, 30),
        };
      });
    },
    [gameState.chamberSupport, showHint]
  );

  const handleUpdateLdoDraft = useCallback((nextDraft: LdoState) => {
    setGameState((prev) => ({ ...prev, ldoDraft: nextDraft }));
  }, []);

  const handleApplyLdoImmediate = useCallback(() => {
    if (gameState.chamberSupport < 40) {
      soundEngine.playError();
      setGameState((prev) => ({
        ...prev,
        alerts: [
          {
            id: `ldo-block-${Date.now()}`,
            source: 'Câmara' as const,
            severity: 'warning' as const,
            title: 'Revisão Imediata da LDO Travada na Câmara',
            message:
              'É necessário pelo menos 40% de apoio na Câmara para alterar a LDO em meio ao exercício. As diretrizes continuam salvas para o próximo ano.',
            year: prev.year,
            month: prev.month,
            read: false,
          },
          ...prev.alerts,
        ].slice(0, 30),
      }));
      return;
    }

    soundEngine.playTurnAdvance(false);
    setGameState((prev) => {
      const blockedPersonnel =
        prev.fiscal.lrfStatus === 'Prudencial' || prev.fiscal.lrfStatus === 'Excedido';
      const enacted: LdoState = {
        ...prev.ldoDraft,
        year: prev.year,
        sanctionedForYear: prev.year,
        allowSalaryRaise: blockedPersonnel ? false : prev.ldoDraft.allowSalaryRaise,
        allowCreatePositions: blockedPersonnel ? false : prev.ldoDraft.allowCreatePositions,
        allowPublicExam: blockedPersonnel ? false : prev.ldoDraft.allowPublicExam,
      };

      const nextGrid = prev.grid.map((row) =>
        row.map((tile) => {
          if (enacted.allowPublicExam && tile.structure?.kind === 'public' && tile.structure.staffingRatio < 1) {
            return { ...tile, structure: { ...tile.structure, staffingRatio: 1.0 } };
          }
          return tile;
        })
      );
      recomputeCoverageAndLandValue(nextGrid);

      const nextSalaryMult =
        enacted.allowSalaryRaise && !prev.ldoActive.allowSalaryRaise
          ? Number((prev.salaryMultiplier * 1.05).toFixed(3))
          : prev.salaryMultiplier;

      const nextMetrics = calculateCityMetrics(nextGrid, prev.activePolicies);
      const nextFiscal = calculateFiscalBreakdown({
        grid: nextGrid,
        metrics: nextMetrics,
        ldo: enacted,
        activePolicies: prev.activePolicies,
        cash: prev.cash,
        capexThisMonth: prev.capexAccumulatedMonth,
        itbiBonusMonth: prev.itbiBonusMonth,
        salaryMultiplier: nextSalaryMult,
        debtConsolidated: prev.fiscal.debtConsolidated,
      });

      return {
        ...prev,
        grid: nextGrid,
        ldoActive: enacted,
        salaryMultiplier: nextSalaryMult,
        metrics: nextMetrics,
        fiscal: nextFiscal,
        alerts: [
          {
            id: `ldo-ok-${Date.now()}`,
            source: 'Câmara' as const,
            severity: 'success' as const,
            title: `LDO do Ano ${prev.year} Sancionada`,
            message:
              'As 7 diretrizes orçamentárias foram atualizadas e já regem a execução da LOA vigente.',
            year: prev.year,
            month: prev.month,
            read: false,
          },
          ...prev.alerts,
        ].slice(0, 30),
      };
    });
  }, [gameState.chamberSupport]);

  const handleTogglePolicy = useCallback((policyId: string) => {
    const policy = PUBLIC_POLICIES.find((p) => p.id === policyId);
    if (!policy) return;

    setGameState((prev) => {
      const isActive = prev.activePolicies.includes(policyId);
      if (isActive) {
        soundEngine.playBulldoze();
        const nextPolicies = prev.activePolicies.filter((id) => id !== policyId);
        const nextMetrics = calculateCityMetrics(prev.grid, nextPolicies);
        const nextFiscal = calculateFiscalBreakdown({
          grid: prev.grid,
          metrics: nextMetrics,
          ldo: prev.ldoActive,
          activePolicies: nextPolicies,
          cash: prev.cash,
          capexThisMonth: prev.capexAccumulatedMonth,
          itbiBonusMonth: prev.itbiBonusMonth,
          salaryMultiplier: prev.salaryMultiplier,
          debtConsolidated: prev.fiscal.debtConsolidated,
        });
        return {
          ...prev,
          activePolicies: nextPolicies,
          approval: Math.max(0, prev.approval - 2),
          metrics: nextMetrics,
          fiscal: nextFiscal,
        };
      }

      const ppaAvail = prev.ppa[policy.dimension].ceiling4Years - prev.ppa[policy.dimension].executed;
      if (prev.cash < policy.setupCost || ppaAvail < policy.setupCost) {
        soundEngine.playError();
        return prev;
      }

      soundEngine.playBuild('M');
      const nextPolicies = [...prev.activePolicies, policyId];
      const nextCash = prev.cash - policy.setupCost;
      const nextPpa = {
        ...prev.ppa,
        [policy.dimension]: {
          ...prev.ppa[policy.dimension],
          executed: prev.ppa[policy.dimension].executed + policy.setupCost,
        },
      };
      const nextMetrics = calculateCityMetrics(prev.grid, nextPolicies);
      const nextFiscal = calculateFiscalBreakdown({
        grid: prev.grid,
        metrics: nextMetrics,
        ldo: prev.ldoActive,
        activePolicies: nextPolicies,
        cash: nextCash,
        capexThisMonth: prev.capexAccumulatedMonth + policy.setupCost,
        itbiBonusMonth: prev.itbiBonusMonth,
        salaryMultiplier: prev.salaryMultiplier,
        debtConsolidated: prev.fiscal.debtConsolidated,
      });

      return {
        ...prev,
        cash: nextCash,
        approval: Math.min(100, Math.round(prev.approval + policy.approvalBoost)),
        ppa: nextPpa,
        activePolicies: nextPolicies,
        metrics: nextMetrics,
        fiscal: nextFiscal,
        capexAccumulatedMonth: prev.capexAccumulatedMonth + policy.setupCost,
        alerts: [
          {
            id: `pol-${Date.now()}`,
            source: 'Gabinete' as const,
            severity: 'success' as const,
            title: `Política Implantada: ${policy.name}`,
            message: `Programa em execução contínua com impacto em ${PPA_DIMENSION_META[policy.dimension].shortLabel}.`,
            year: prev.year,
            month: prev.month,
            read: false,
          },
          ...prev.alerts,
        ].slice(0, 30),
      };
    });
  }, []);

  const handleMarkAlertsRead = useCallback(() => {
    setGameState((prev) => ({
      ...prev,
      alerts: prev.alerts.map((a) => ({ ...a, read: true })),
    }));
  }, []);

  const selectedTileData =
    selectedTile && gameState.grid[selectedTile.y]?.[selectedTile.x]
      ? gameState.grid[selectedTile.y][selectedTile.x]
      : null;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-sky-100">
      {/* Top Municipal Bar (shown during active gameplay & end screen) */}
      {gameState.phase !== 'TITLE_MENU' && (
        <HeaderPrefeito
          gameState={gameState}
          muted={muted}
          onToggleMute={handleToggleMute}
          onAdvanceMonth={handleAdvanceMonth}
          onOpenLrfInfo={() => {
            soundEngine.playClick();
            setActiveView('gabinete');
            setGabineteTab('loa');
          }}
        />
      )}

      {/* Floating View Switcher & TCE/Câmara Alert Drawer */}
      {gameState.phase === 'PLAYING' && (
        <ViewSwitcherAndAlerts
          activeView={activeView}
          alerts={gameState.alerts}
          onSwitchView={(v) => {
            soundEngine.playClick();
            setActiveView(v);
          }}
          onMarkAlertsRead={handleMarkAlertsRead}
        />
      )}

      {/* Main Viewport: Persistent Live Isometric Canvas + Conditional Gabinete Overlay */}
      <main className="relative flex-1 overflow-hidden">
        <div
          className={`absolute inset-0 ${
            activeView === 'map' || gameState.phase === 'TITLE_MENU'
              ? 'visible opacity-100'
              : 'invisible pointer-events-none opacity-0'
          }`}
        >
          <IsometricMapCanvas
            gameState={gameState}
            toolMode={toolMode}
            selectedSpecId={selectedSpecId}
            overlay={overlay}
            selectedTile={selectedTile}
            cameraCommand={cameraCommand}
            feedbacks={feedbacks}
            onTileClick={handleTileClick}
          />

          {gameState.phase === 'PLAYING' && activeView === 'map' && (
            <MapToolbar
              gameState={gameState}
              toolMode={toolMode}
              selectedCategory={selectedCategory}
              selectedSpecId={selectedSpecId}
              overlay={overlay}
              selectedTileData={selectedTileData}
              placementHint={placementHint}
              onSelectToolMode={(m) => {
                soundEngine.playClick();
                setToolMode(m);
                if (m !== 'select') setSelectedTile(null);
              }}
              onSelectCategory={handleSelectCategory}
              onSelectSpecId={(id) => {
                soundEngine.playClick();
                setSelectedSpecId(id);
              }}
              onSelectOverlay={(ov) => {
                soundEngine.playClick();
                setOverlay(ov);
              }}
              onCameraAction={(type) => {
                soundEngine.playClick();
                setCameraCommand({ type, seq: Date.now() });
              }}
              onCloseInspector={() => setSelectedTile(null)}
              onBulldozeTile={handleBulldozeTile}
              onJumpToPpa={() => {
                soundEngine.playClick();
                setActiveView('gabinete');
                setGabineteTab('ppa');
              }}
            />
          )}
        </div>

        {/* Gabinete & Planejamento Full View */}
        {gameState.phase === 'PLAYING' && activeView === 'gabinete' && (
          <GabinetePanel
            gameState={gameState}
            activeTab={gabineteTab}
            seenTips={seenGabineteTips}
            onDismissTip={handleDismissGabineteTip}
            onChangeTab={(tab) => {
              soundEngine.playClick();
              setGabineteTab(tab);
            }}
            onReallocatePpa={handleReallocatePpa}
            onUpdateLdoDraft={handleUpdateLdoDraft}
            onApplyLdoImmediate={handleApplyLdoImmediate}
            onTogglePolicy={handleTogglePolicy}
          />
        )}

        {/* Title Screen staged over the live sunlit 24x24 city */}
        {gameState.phase === 'TITLE_MENU' && (
          <TitleScreenOverlay
            defaultCityName={gameState.cityName}
            onStart={handleStartMandate}
          />
        )}

        {/* 4-Year Mandate End / Reelection Report */}
        {gameState.phase === 'MANDATE_END' && (
          <MandateEndModal gameState={gameState} onRestart={handleRestart} />
        )}
      </main>
    </div>
  );
}
