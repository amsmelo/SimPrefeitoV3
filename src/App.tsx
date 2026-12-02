import { useCallback, useEffect, useRef, useState } from 'react';
import { ChiefOfStaffBanner } from './components/ChiefOfStaffBanner';
import { CrisisModal } from './components/CrisisModal';
import { GabinetePanel } from './components/GabinetePanel';
import { HeaderPrefeito } from './components/HeaderPrefeito';
import { IsometricMapCanvas } from './components/IsometricMapCanvas';
import { MapToolbar } from './components/MapToolbar';
import { SpecialCreditModal } from './components/SpecialCreditModal';
import { MandateEndModal, TitleScreenOverlay } from './components/TitleAndEndOverlay';
import { ViewSwitcherAndAlerts } from './components/ViewSwitcherAndAlerts';
import {
  BUILDING_BY_ID,
  getBuildingsByCategory,
  POLICY_INTENSITY_META,
  PPA_DIMENSION_META,
  PUBLIC_POLICIES,
} from './data/catalog';
import {
  getActiveBudgetDeadlines,
  isPpaDiscountSuspended,
} from './engine/budgetCalendar';
import {
  createBuildPulseItem,
  createLegislativePulseItem,
} from './engine/cityPulseEngine';
import { resolveCrisisDecision } from './engine/crisisManager';
import { calculateCityMetrics, calculateFiscalBreakdown } from './engine/fiscalEngine';
import {
  advanceMonthTurn,
  createInitialGameState,
  deriveDimensionTotalsFromPlan,
  recomputeCoverageAndLandValue,
  validateBuildingPlacement,
} from './engine/mapSimulation';
import {
  calculateLegislativeChance,
  calculatePpaPlanCost,
  calculateProjected4YearInvestmentBudget,
  getEffectivePolicyCost,
  getGovernabilityProfile,
  getSpecialCreditChamberCost,
  PPA_OVERBUDGET_TOLERANCE,
} from './engine/politicsEngine';
import { soundEngine } from './engine/sound';
import {
  ActiveView,
  FloatingFeedback,
  GabineteTab,
  GameState,
  LdoState,
  MapOverlay,
  PolicyIntensity,
  PpaPlan,
  PublicCategory,
  SpecialCreditProposal,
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
  const [pendingCredit, setPendingCredit] = useState<SpecialCreditProposal | null>(null);
  const [creditVoteResult, setCreditVoteResult] = useState<{
    approved: boolean;
    roll: number;
    chance: number;
  } | null>(null);
  const [bannerDismissedTurnKey, setBannerDismissedTurnKey] = useState<string | null>(null);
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
    setPendingCredit(null);
    setCreditVoteResult(null);
    setBannerDismissedTurnKey(null);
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
      if (prev.phase !== 'PLAYING' || prev.activeCrisis) return prev;
      const isYearTurn = prev.month === 12;
      soundEngine.playTurnAdvance(isYearTurn);
      return advanceMonthTurn(prev);
    });
  }, []);

  const handleResolveCrisis = useCallback((optionId: string) => {
    soundEngine.playTurnAdvance(false);
    setGameState((prev) => resolveCrisisDecision(prev, optionId));
  }, []);

  // Keyboard shortcuts: Space to advance month on map, Escape to close modal or inspect mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (gameState.phase !== 'PLAYING') return;
      if (e.code === 'Space' && activeView === 'map' && !pendingCredit && !gameState.activeCrisis) {
        e.preventDefault();
        handleAdvanceMonth();
      } else if (e.code === 'Escape') {
        if (pendingCredit) {
          setPendingCredit(null);
          setCreditVoteResult(null);
        } else if (!gameState.activeCrisis) {
          setToolMode('select');
          setSelectedTile(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState.phase, gameState.activeCrisis, activeView, pendingCredit, handleAdvanceMonth]);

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
        const nextMetrics = calculateCityMetrics(nextGrid, prev.activePolicies, prev.policyLevels);
        const nextFiscal = calculateFiscalBreakdown({
          grid: nextGrid,
          metrics: nextMetrics,
          ldo: prev.ldoActive,
          activePolicies: prev.activePolicies,
          policyLevels: prev.policyLevels,
          cash: prev.cash,
          capexThisMonth: prev.capexAccumulatedMonth,
          itbiBonusMonth: prev.itbiBonusMonth,
          salaryMultiplier: prev.salaryMultiplier,
          debtConsolidated: prev.fiscal.debtConsolidated,
          revenueShockFactor: prev.revenueShockMonths > 0 ? prev.revenueShockFactor : 1.0,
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

  const executeBuildingPlacement = useCallback(
    (x: number, y: number, specId: string, isOffPlan: boolean) => {
      const spec = BUILDING_BY_ID[specId];
      if (!spec) return;

      const precheck = validateBuildingPlacement(gameState, x, y, specId);
      if (!precheck.valid) return;
      const previewCost = isOffPlan
        ? (precheck.effectiveCost ?? Math.round(spec.capex * 1.35))
        : (precheck.baseCost ?? spec.capex);
      if (gameState.cash < previewCost) return;

      const builtBridge = Boolean(precheck.isBridge);
      const understaffedNow = spec.staffRequired > 0 && !gameState.ldoActive.allowPublicExam;

      setGameState((prev) => {
        const recheck = validateBuildingPlacement(prev, x, y, specId);
        if (!recheck.valid) return prev;

        const costToCharge = isOffPlan
          ? (recheck.effectiveCost ?? Math.round(spec.capex * 1.35))
          : (recheck.baseCost ?? spec.capex);
        if (prev.cash < costToCharge) return prev;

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
        const nextCash = prev.cash - costToCharge;

        const nextPpaActive: PpaPlan = isOffPlan
          ? {
              ...prev.ppaActive,
              offPlanExecutions: prev.ppaActive.offPlanExecutions + 1,
            }
          : {
              ...prev.ppaActive,
              buildingExecuted: {
                ...prev.ppaActive.buildingExecuted,
                [spec.id]: (prev.ppaActive.buildingExecuted[spec.id] ?? 0) + 1,
              },
            };

        const nextPpa = deriveDimensionTotalsFromPlan(nextPpaActive);
        const nextMetrics = calculateCityMetrics(nextGrid, prev.activePolicies, prev.policyLevels);
        const nextCapexMonth = prev.capexAccumulatedMonth + costToCharge;
        const nextFiscal = calculateFiscalBreakdown({
          grid: nextGrid,
          metrics: nextMetrics,
          ldo: prev.ldoActive,
          activePolicies: prev.activePolicies,
          policyLevels: prev.policyLevels,
          cash: nextCash,
          capexThisMonth: nextCapexMonth,
          itbiBonusMonth: prev.itbiBonusMonth,
          salaryMultiplier: prev.salaryMultiplier,
          debtConsolidated: prev.fiscal.debtConsolidated,
          revenueShockFactor: prev.revenueShockMonths > 0 ? prev.revenueShockFactor : 1.0,
        });

        const understaffed = spec.staffRequired > 0 && !prev.ldoActive.allowPublicExam;

        const wear = isOffPlan ? getSpecialCreditChamberCost(prev.approval) : 0;
        const nextChamberSupport = isOffPlan
          ? Math.max(0, prev.chamberSupport - wear)
          : prev.chamberSupport;
        // Meta do PPA cumprida concede +2% de Aprovação Popular
        const nextApproval = isOffPlan ? prev.approval : Math.min(100, prev.approval + 2);

        const newAlerts = [...prev.alerts];
        if (understaffed) {
          newAlerts.unshift({
            id: `staff-${Date.now()}`,
            source: 'Gabinete' as const,
            severity: 'warning' as const,
            title: `${spec.shortName} inaugurado com déficit de equipe`,
            message:
              'A LDO vigente vetou Concurso Público. A unidade operará com 55% de capacidade até que concursos sejam autorizados na LDO.',
            year: prev.year,
            month: prev.month,
            read: false,
          });
        }
        if (isOffPlan) {
          newAlerts.unshift({
            id: `tce-credit-${Date.now()}`,
            source: 'TCE' as const,
            severity: 'warning' as const,
            title: `Apontamento Preventivo: Crédito Especial (${spec.shortName})`,
            message: `Obra executada fora do PPA via lei na Câmara (+35% sobrecusto emergencial e -${wear}% apoio na Câmara). Inclua obras futuras no PPA para evitar desperdício.`,
            year: prev.year,
            month: prev.month,
            read: false,
          });
        }

        const buildPulse = createBuildPulseItem(spec.id, prev.year, prev.month, isOffPlan);
        const nextPulseFeed = buildPulse
          ? [buildPulse, ...prev.pulseFeed].slice(0, 36)
          : prev.pulseFeed;

        return {
          ...prev,
          cash: nextCash,
          approval: nextApproval,
          chamberSupport: nextChamberSupport,
          specialCreditCount: prev.specialCreditCount + (isOffPlan ? 1 : 0),
          grid: nextGrid,
          ppa: nextPpa,
          ppaActive: nextPpaActive,
          metrics: nextMetrics,
          fiscal: nextFiscal,
          capexAccumulatedMonth: nextCapexMonth,
          alerts: newAlerts.slice(0, 30),
          pulseFeed: nextPulseFeed,
        };
      });

      soundEngine.playBuild(spec.size);
      pushFloatingFeedback(
        x,
        y,
        isOffPlan
          ? `Crédito Especial -${formatCurrency(previewCost, true)}`
          : `${builtBridge ? 'Ponte ' : ''}-${formatCurrency(previewCost, true)} · +2% Aprov.`,
        isOffPlan ? '#d97706' : '#059669'
      );

      if (understaffedNow) {
        showHint(
          false,
          `${spec.name} inaugurado com déficit de equipe (concurso vetado na LDO).`
        );
      } else if (isOffPlan) {
        showHint(
          true,
          `Crédito Especial aprovado na Câmara! ${spec.shortName} construído com +35% de sobrecusto.`
        );
      } else if (builtBridge) {
        showHint(
          true,
          `Ponte isométrica construída dentro do PPA (${spec.shortName}) · +2% Aprovação!`
        );
      } else {
        showHint(true, `Meta do PPA cumprida: ${spec.shortName} entregue (+2% Aprovação Popular).`);
      }
    },
    [gameState, pushFloatingFeedback, showHint]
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

      if (check.inPpa) {
        executeBuildingPlacement(x, y, selectedSpecId, false);
        return;
      }

      // Off-PPA: open Special Credit Bill modal for Chamber approval
      soundEngine.playClick();
      setCreditVoteResult(null);
      setPendingCredit({
        kind: 'building',
        specId: spec.id,
        tileX: x,
        tileY: y,
        isBridge: Boolean(check.isBridge),
        title: check.isBridge ? `Ponte (${spec.shortName})` : spec.name,
        baseCost: check.baseCost ?? spec.capex,
        emergencyCost: check.effectiveCost ?? Math.round(spec.capex * 1.35),
        monthlyRecurringCost: spec.opexMonthly + spec.personnelMonthly,
        dimensionLabel: PPA_DIMENSION_META[spec.ppaDimension].shortLabel,
      });
    },
    [executeBuildingPlacement, gameState, handleBulldozeTile, selectedSpecId, showHint, toolMode]
  );

  // PPA Year-1 Authoring & Chamber Submission
  const handleUpdatePpaDraft = useCallback((nextDraft: PpaPlan) => {
    setGameState((prev) => ({
      ...prev,
      ppaDraft: nextDraft,
      ppaDraftStatus: prev.ppaDraftStatus === 'rejected' ? 'editing' : prev.ppaDraftStatus,
    }));
  }, []);

  const handleSubmitNewPpa = useCallback(() => {
    const projected4Y = calculateProjected4YearInvestmentBudget(gameState);
    const maxAllowedBudget = Math.round(projected4Y * PPA_OVERBUDGET_TOLERANCE);
    const draftCost = calculatePpaPlanCost(gameState.ppaDraft);

    if (
      (draftCost.totalBuildingUnits === 0 && draftCost.totalPolicies === 0) ||
      draftCost.totalCost > maxAllowedBudget
    ) {
      soundEngine.playError();
      return;
    }

    const fiscalBonus = draftCost.totalCost <= projected4Y * 0.95 ? 5 : 0;
    const odds = calculateLegislativeChance({
      chamberSupport: gameState.chamberSupport,
      approval: gameState.approval,
      billType: 'ppa',
      fiscalBonus,
    });
    const roll = Math.random() * 100;
    const approved = roll < odds.chance;

    if (approved) {
      soundEngine.playTurnAdvance(true);
      setGameState((prev) => {
        const promoteNow = prev.year >= 2 && prev.ppaActive.origin === 'emergency';
        const promotedPlan: PpaPlan = {
          ...prev.ppaDraft,
          title: 'Novo PPA do Mandato',
          origin: 'authored',
          validPeriodLabel: `Anos ${prev.year}–4 + Ano 1 da próxima gestão`,
          buildingExecuted: {},
          policyExecuted: {},
          offPlanExecutions: 0,
        };
        const nextPpaActive = promoteNow ? promotedPlan : prev.ppaActive;
        const nextPpa = promoteNow ? deriveDimensionTotalsFromPlan(promotedPlan) : prev.ppa;

        const ppaPulse = createLegislativePulseItem({
          speaker: 'Ver. Eduardo Costa (Líder do Governo)',
          roleTag: 'Base Aliada',
          sentiment: 'positive',
          message: promoteNow
            ? 'Aprovamos o Novo PPA! O município sai do plano emergencial e volta a operar com planejamento quadrienal.'
            : prev.budgetCalendar.ppaLatePenaltyApplied
              ? 'Novo PPA regularizado e aprovado em plenário! O desconto de planejamento das obras foi restabelecido.'
              : 'Parabéns ao Executivo pelo envio pontual do Novo PPA dentro do prazo constitucional de Agosto!',
          year: prev.year,
          month: prev.month,
        });

        return {
          ...prev,
          ppaDraftStatus: 'approved',
          ppaActive: nextPpaActive,
          ppa: nextPpa,
          chamberSupport: Math.min(100, prev.chamberSupport + 3),
          approval: Math.min(100, prev.approval + 2),
          pulseFeed: [ppaPulse, ...prev.pulseFeed].slice(0, 36),
          alerts: [
            {
              id: `ppa-approved-${Date.now()}`,
              source: 'Câmara' as const,
              severity: 'success' as const,
              title: promoteNow
                ? 'Novo PPA Aprovado e Ativado Imediatamente!'
                : 'Novo PPA Quadrienal Aprovado pela Câmara!',
              message: promoteNow
                ? `Suas metas físicas (${draftCost.totalBuildingUnits} obras e ${draftCost.totalPolicies} programas) já estão em vigor substituindo o PPA Emergencial.`
                : `Aprovado com ${odds.chance}% de chance (${draftCost.totalBuildingUnits} metas físicas e ${draftCost.totalPolicies} programas). Entrará em vigor no início do Ano 2!`,
              year: prev.year,
              month: prev.month,
              read: false,
            },
            ...prev.alerts,
          ].slice(0, 30),
        };
      });
    } else {
      soundEngine.playError();
      setGameState((prev) => {
        const gov = getGovernabilityProfile(prev.approval);
        const wear = Math.max(1, Math.round(3 * gov.wearMultiplier));
        const rejectPulse = createLegislativePulseItem({
          speaker: 'Ver.ª Lúcia Rocha (Oposição)',
          roleTag: 'Oposição',
          sentiment: 'negative',
          message:
            'Rejeitamos a proposta de PPA apresentada. Enxugue os custos dentro da receita projetada e negocie com o plenário!',
          year: prev.year,
          month: prev.month,
        });
        return {
          ...prev,
          ppaDraftStatus: 'rejected',
          chamberSupport: Math.max(0, prev.chamberSupport - wear),
          pulseFeed: [rejectPulse, ...prev.pulseFeed].slice(0, 36),
          alerts: [
            {
              id: `ppa-rejected-${Date.now()}`,
              source: 'Câmara' as const,
              severity: 'warning' as const,
              title: 'Novo PPA Rejeitado na Câmara Municipal',
              message: `O projeto não alcançou maioria (chance era ${odds.chance}%). Ajuste as metas para baixo de 95% da receita (+5% bônus), negocie Emendas na LDO ou amplie sua popularidade e reenvie.`,
              year: prev.year,
              month: prev.month,
              read: false,
            },
            ...prev.alerts,
          ].slice(0, 30),
        };
      });
    }
  }, [gameState]);

  // LOA Constitutional Protocol & Chamber Vote (Deadline: October / Month 10)
  const handleSubmitLoa = useCallback(() => {
    const odds = calculateLegislativeChance({
      chamberSupport: gameState.chamberSupport,
      approval: gameState.approval,
      billType: 'loa_budget',
    });
    const approved = Math.random() * 100 < odds.chance;

    if (approved) {
      soundEngine.playTurnAdvance(true);
      setGameState((prev) => {
        const wasDuodecimo = prev.budgetCalendar.duodecimoActive;
        const loaPulse = createLegislativePulseItem({
          speaker: 'Ver.ª Patrícia Silva (Base)',
          roleTag: 'Base Aliada',
          sentiment: 'positive',
          message: wasDuodecimo
            ? 'LOA regularizada em plenário! Encerramos o regime de duodécimos e liberamos imediatamente as obras da cidade.'
            : `LOA do Ano ${prev.year} protocolada e aprovada dentro do calendário legal! O orçamento do próximo exercício está garantido.`,
          year: prev.year,
          month: prev.month,
        });
        return {
          ...prev,
          chamberSupport: Math.min(100, prev.chamberSupport + 2),
          budgetCalendar: {
            ...prev.budgetCalendar,
            loaSubmittedYears: {
              ...prev.budgetCalendar.loaSubmittedYears,
              [prev.year]: true,
            },
            duodecimoActive: false,
          },
          pulseFeed: [loaPulse, ...prev.pulseFeed].slice(0, 36),
          alerts: [
            {
              id: `loa-ok-${Date.now()}`,
              source: 'Câmara' as const,
              severity: 'success' as const,
              title: wasDuodecimo
                ? `LOA Regularizada — Fim dos Duodécimos (Ano ${prev.year})`
                : `LOA do Ano ${prev.year} Aprovada pela Câmara (${odds.chance}% chance)`,
              message: wasDuodecimo
                ? 'O orçamento anual foi sancionado e o bloqueio de novas obras foi encerrado.'
                : 'A Lei Orçamentária Anual foi aprovada dentro do calendário constitucional (+2% apoio na Câmara).',
              year: prev.year,
              month: prev.month,
              read: false,
            },
            ...prev.alerts,
          ].slice(0, 30),
        };
      });
    } else {
      soundEngine.playError();
      const wear = Math.max(1, Math.round(2 * odds.profile.wearMultiplier));
      setGameState((prev) => {
        const rejPulse = createLegislativePulseItem({
          speaker: 'Ver. Sérgio Nogueira (Comissão de Finanças)',
          roleTag: 'Oposição',
          sentiment: 'negative',
          message:
            'A bancada não aprovou a proposta de LOA nesta sessão. Melhore o apoio na Câmara ou a popularidade e reapresente antes do prazo!',
          year: prev.year,
          month: prev.month,
        });
        return {
          ...prev,
          chamberSupport: Math.max(0, prev.chamberSupport - wear),
          pulseFeed: [rejPulse, ...prev.pulseFeed].slice(0, 36),
          alerts: [
            {
              id: `loa-rej-${Date.now()}`,
              source: 'Câmara' as const,
              severity: 'warning' as const,
              title: 'Proposta de LOA Rejeitada na Câmara',
              message: `A votação da LOA não passou (chance era ${odds.chance}%, desgaste -${wear}% Câmara). Amplie o apoio legislativo e submeta novamente.`,
              year: prev.year,
              month: prev.month,
              read: false,
            },
            ...prev.alerts,
          ].slice(0, 30),
        };
      });
    }
  }, [gameState.approval, gameState.chamberSupport]);

  const handleUpdateLdoDraft = useCallback((nextDraft: LdoState) => {
    setGameState((prev) => ({ ...prev, ldoDraft: nextDraft }));
  }, []);

  const handleApplyLdoImmediate = useCallback(() => {
    const isIptuRevision =
      gameState.ldoDraft.updateIptuPgv && !gameState.ldoActive.updateIptuPgv;
    const billType = isIptuRevision ? 'iptu_revision' : 'ldo_revision';
    const odds = calculateLegislativeChance({
      chamberSupport: gameState.chamberSupport,
      approval: gameState.approval,
      billType,
    });

    const approved = Math.random() * 100 < odds.chance;

    if (!approved) {
      soundEngine.playError();
      const wear = Math.max(1, Math.round(2 * odds.profile.wearMultiplier));
      setGameState((prev) => {
        const rejPulse = createLegislativePulseItem({
          speaker: 'Ver. Roberto Alves (Oposição)',
          roleTag: 'Oposição',
          sentiment: 'negative',
          message: isIptuRevision
            ? 'Barrada a atualização da planta de IPTU! A Câmara não aceita aumento de imposto sem forte respaldo popular.'
            : `Rejeitamos a revisão imediata da LDO do Ano ${prev.year}. Negocie emendas ou amplie seu apoio antes de voltar ao plenário.`,
          year: prev.year,
          month: prev.month,
        });
        return {
          ...prev,
          chamberSupport: Math.max(0, prev.chamberSupport - wear),
          pulseFeed: [rejPulse, ...prev.pulseFeed].slice(0, 36),
          alerts: [
            {
              id: `ldo-block-${Date.now()}`,
              source: 'Câmara' as const,
              severity: 'warning' as const,
              title: isIptuRevision
                ? 'Revisão da PGV de IPTU / LDO Rejeitada na Câmara'
                : 'Revisão Imediata da LDO Rejeitada na Câmara',
              message: `A votação falhou (chance era ${odds.chance}%, desgaste -${wear}% Câmara). ${
                isIptuRevision
                  ? 'Atualizar o IPTU exige forte apoio político ou alta popularidade. '
                  : ''
              }As diretrizes continuam salvas para entrar em vigor na virada do ano.`,
              year: prev.year,
              month: prev.month,
              read: false,
            },
            ...prev.alerts,
          ].slice(0, 30),
        };
      });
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

      const nextMetrics = calculateCityMetrics(nextGrid, prev.activePolicies, prev.policyLevels);
      const nextFiscal = calculateFiscalBreakdown({
        grid: nextGrid,
        metrics: nextMetrics,
        ldo: enacted,
        activePolicies: prev.activePolicies,
        policyLevels: prev.policyLevels,
        cash: prev.cash,
        capexThisMonth: prev.capexAccumulatedMonth,
        itbiBonusMonth: prev.itbiBonusMonth,
        salaryMultiplier: nextSalaryMult,
        debtConsolidated: prev.fiscal.debtConsolidated,
        revenueShockFactor: prev.revenueShockMonths > 0 ? prev.revenueShockFactor : 1.0,
      });

      const ldoPulse = createLegislativePulseItem({
        speaker: isIptuRevision
          ? 'Ver. Ricardo Mendes (Base)'
          : 'Ver. Eduardo Costa (Líder do Governo)',
        roleTag: 'Base Aliada',
        sentiment: 'positive',
        message: isIptuRevision
          ? `Aprovamos a LDO do Ano ${prev.year} incluindo a atualização da planta de IPTU. A receita municipal vai ganhar fôlego!`
          : `LDO do Ano ${prev.year} protocolada e aprovada na Câmara dentro do rito legal!`,
        year: prev.year,
        month: prev.month,
      });

      return {
        ...prev,
        grid: nextGrid,
        ldoActive: enacted,
        salaryMultiplier: nextSalaryMult,
        metrics: nextMetrics,
        fiscal: nextFiscal,
        budgetCalendar: {
          ...prev.budgetCalendar,
          ldoSubmittedYears: {
            ...prev.budgetCalendar.ldoSubmittedYears,
            [prev.year]: true,
          },
        },
        pulseFeed: [ldoPulse, ...prev.pulseFeed].slice(0, 36),
        alerts: [
          {
            id: `ldo-ok-${Date.now()}`,
            source: 'Câmara' as const,
            severity: 'success' as const,
            title: `LDO do Ano ${prev.year} Protocolada e Sancionada (${odds.chance}% chance)`,
            message:
              'As 7 diretrizes orçamentárias foram aprovadas pela Câmara dentro do calendário constitucional e já regem a LOA vigente.',
            year: prev.year,
            month: prev.month,
            read: false,
          },
          ...prev.alerts,
        ].slice(0, 30),
      };
    });
  }, [gameState.approval, gameState.chamberSupport, gameState.ldoActive.updateIptuPgv, gameState.ldoDraft.updateIptuPgv]);

  const executePolicyActivation = useCallback((policyId: string, isOffPlan: boolean) => {
    const policy = PUBLIC_POLICIES.find((p) => p.id === policyId);
    if (!policy) return;

    soundEngine.playBuild('M');
    setGameState((prev) => {
      if (prev.activePolicies.includes(policyId)) return prev;
      if (prev.budgetCalendar.duodecimoActive) return prev;
      const costInfo = getEffectivePolicyCost(
        prev.ppaActive,
        policyId,
        isPpaDiscountSuspended(prev)
      );
      const costToCharge = isOffPlan ? costInfo.effectiveCost : costInfo.baseCost;
      if (prev.cash < costToCharge) return prev;

      const nextPolicies = [...prev.activePolicies, policyId];
      const nextCash = prev.cash - costToCharge;
      const nextPpaActive: PpaPlan = isOffPlan
        ? {
            ...prev.ppaActive,
            offPlanExecutions: prev.ppaActive.offPlanExecutions + 1,
          }
        : {
            ...prev.ppaActive,
            policyExecuted: {
              ...prev.ppaActive.policyExecuted,
              [policyId]: true,
            },
          };

      const nextPpa = deriveDimensionTotalsFromPlan(nextPpaActive);
      const nextPolicyLevels: Record<string, PolicyIntensity> = policy.supportsIntensity
        ? { ...prev.policyLevels, [policyId]: prev.policyLevels[policyId] ?? 'basico' }
        : prev.policyLevels;
      const nextMetrics = calculateCityMetrics(prev.grid, nextPolicies, nextPolicyLevels);
      const nextCapexMonth = prev.capexAccumulatedMonth + costToCharge;
      const nextFiscal = calculateFiscalBreakdown({
        grid: prev.grid,
        metrics: nextMetrics,
        ldo: prev.ldoActive,
        activePolicies: nextPolicies,
        policyLevels: nextPolicyLevels,
        cash: nextCash,
        capexThisMonth: nextCapexMonth,
        itbiBonusMonth: prev.itbiBonusMonth,
        salaryMultiplier: prev.salaryMultiplier,
        debtConsolidated: prev.fiscal.debtConsolidated,
        revenueShockFactor: prev.revenueShockMonths > 0 ? prev.revenueShockFactor : 1.0,
      });

      const wear = isOffPlan ? getSpecialCreditChamberCost(prev.approval) : 0;
      const nextChamberSupport = isOffPlan
        ? Math.max(0, prev.chamberSupport - wear)
        : prev.chamberSupport;
      const ppaBonusApproval = isOffPlan ? 0 : 2;

      const nextAlerts = [
        {
          id: `pol-${Date.now()}`,
          source: (isOffPlan ? 'TCE' : 'Gabinete') as 'TCE' | 'Gabinete',
          severity: (isOffPlan ? 'warning' : 'success') as 'warning' | 'success',
          title: isOffPlan
            ? `Política via Crédito Especial: ${policy.name}`
            : `Meta do PPA Cumprida: ${policy.name}`,
          message: isOffPlan
            ? `Programa lançado fora do PPA com +35% de sobrecusto (-${wear}% Câmara) e apontamento preventivo no TCE.`
            : `Programa previsto no PPA implantado (+${policy.approvalBoost + 2}% Aprovação) com impacto em ${PPA_DIMENSION_META[policy.dimension].shortLabel}.`,
          year: prev.year,
          month: prev.month,
          read: false,
        },
        ...prev.alerts,
      ].slice(0, 30);

      return {
        ...prev,
        cash: nextCash,
        approval: Math.min(100, Math.round(prev.approval + policy.approvalBoost + ppaBonusApproval)),
        chamberSupport: nextChamberSupport,
        specialCreditCount: prev.specialCreditCount + (isOffPlan ? 1 : 0),
        ppa: nextPpa,
        ppaActive: nextPpaActive,
        activePolicies: nextPolicies,
        policyLevels: nextPolicyLevels,
        metrics: nextMetrics,
        fiscal: nextFiscal,
        capexAccumulatedMonth: nextCapexMonth,
        alerts: nextAlerts,
      };
    });
  }, []);

  const handleChangePolicyLevel = useCallback((policyId: string, level: PolicyIntensity) => {
    soundEngine.playClick();
    setGameState((prev) => {
      const nextPolicyLevels: Record<string, PolicyIntensity> = {
        ...prev.policyLevels,
        [policyId]: level,
      };
      const nextMetrics = calculateCityMetrics(prev.grid, prev.activePolicies, nextPolicyLevels);
      const nextFiscal = calculateFiscalBreakdown({
        grid: prev.grid,
        metrics: nextMetrics,
        ldo: prev.ldoActive,
        activePolicies: prev.activePolicies,
        policyLevels: nextPolicyLevels,
        cash: prev.cash,
        capexThisMonth: prev.capexAccumulatedMonth,
        itbiBonusMonth: prev.itbiBonusMonth,
        salaryMultiplier: prev.salaryMultiplier,
        debtConsolidated: prev.fiscal.debtConsolidated,
        revenueShockFactor: prev.revenueShockMonths > 0 ? prev.revenueShockFactor : 1.0,
      });
      return {
        ...prev,
        policyLevels: nextPolicyLevels,
        metrics: nextMetrics,
        fiscal: nextFiscal,
      };
    });
  }, []);

  const handleTogglePolicy = useCallback(
    (policyId: string) => {
      const policy = PUBLIC_POLICIES.find((p) => p.id === policyId);
      if (!policy) return;

      const isActive = gameState.activePolicies.includes(policyId);
      if (isActive) {
        soundEngine.playBulldoze();
        setGameState((prev) => {
          const nextPolicies = prev.activePolicies.filter((id) => id !== policyId);
          const nextMetrics = calculateCityMetrics(prev.grid, nextPolicies, prev.policyLevels);
          const nextFiscal = calculateFiscalBreakdown({
            grid: prev.grid,
            metrics: nextMetrics,
            ldo: prev.ldoActive,
            activePolicies: nextPolicies,
            policyLevels: prev.policyLevels,
            cash: prev.cash,
            capexThisMonth: prev.capexAccumulatedMonth,
            itbiBonusMonth: prev.itbiBonusMonth,
            salaryMultiplier: prev.salaryMultiplier,
            debtConsolidated: prev.fiscal.debtConsolidated,
            revenueShockFactor: prev.revenueShockMonths > 0 ? prev.revenueShockFactor : 1.0,
          });
          return {
            ...prev,
            activePolicies: nextPolicies,
            approval: Math.max(0, prev.approval - 2),
            metrics: nextMetrics,
            fiscal: nextFiscal,
          };
        });
        return;
      }

      if (gameState.budgetCalendar.duodecimoActive) {
        soundEngine.playError();
        return;
      }

      const costInfo = getEffectivePolicyCost(
        gameState.ppaActive,
        policyId,
        isPpaDiscountSuspended(gameState)
      );
      if (costInfo.inPpa) {
        if (gameState.cash < costInfo.baseCost) {
          soundEngine.playError();
          return;
        }
        executePolicyActivation(policyId, false);
        return;
      }

      // Off-PPA policy: open Special Credit modal
      soundEngine.playClick();
      setCreditVoteResult(null);
      const level = policy.supportsIntensity
        ? (gameState.policyLevels[policy.id] ?? 'basico')
        : 'basico';
      const costMult = POLICY_INTENSITY_META[level].costMultiplier;
      setPendingCredit({
        kind: 'policy',
        policyId: policy.id,
        title: policy.name,
        baseCost: costInfo.baseCost,
        emergencyCost: costInfo.effectiveCost,
        monthlyRecurringCost: Math.round(
          (policy.opexMonthly + policy.personnelMonthly) * costMult
        ),
        dimensionLabel: PPA_DIMENSION_META[policy.dimension].shortLabel,
      });
    },
    [executePolicyActivation, gameState]
  );

  const handleSubmitSpecialCredit = useCallback(() => {
    if (!pendingCredit) return;
    if (gameState.cash < pendingCredit.emergencyCost) {
      soundEngine.playError();
      return;
    }

    const odds = calculateLegislativeChance({
      chamberSupport: gameState.chamberSupport,
      approval: gameState.approval,
      billType: 'special_credit',
    });
    const roll = Math.random() * 100;
    const approved = roll < odds.chance;

    if (approved) {
      if (
        pendingCredit.kind === 'building' &&
        pendingCredit.specId &&
        pendingCredit.tileX !== undefined &&
        pendingCredit.tileY !== undefined
      ) {
        executeBuildingPlacement(pendingCredit.tileX, pendingCredit.tileY, pendingCredit.specId, true);
      } else if (pendingCredit.kind === 'policy' && pendingCredit.policyId) {
        executePolicyActivation(pendingCredit.policyId, true);
      }
      setPendingCredit(null);
      setCreditVoteResult(null);
    } else {
      soundEngine.playError();
      setCreditVoteResult({ approved: false, roll, chance: odds.chance });
      setGameState((prev) => {
        const rejPulse = createLegislativePulseItem({
          speaker: 'Ver.ª Lúcia Rocha (Oposição)',
          roleTag: 'Oposição',
          sentiment: 'negative',
          message: `Barramos o crédito especial para ${pendingCredit.title}! Não vamos autorizar +35% de sobrecusto fora do PPA.`,
          year: prev.year,
          month: prev.month,
        });
        return {
          ...prev,
          pulseFeed: [rejPulse, ...prev.pulseFeed].slice(0, 36),
          alerts: [
            {
              id: `credit-rej-${Date.now()}`,
              source: 'Câmara' as const,
              severity: 'danger' as const,
              title: `Crédito Especial Barrado: ${pendingCredit.title}`,
              message: `A Câmara rejeitou a abertura de crédito fora do PPA (chance era ${odds.chance}%). Amplie o apoio legislativo ou planeje a meta no PPA.`,
              year: prev.year,
              month: prev.month,
              read: false,
            },
            ...prev.alerts,
          ].slice(0, 30),
        };
      });
    }
  }, [
    executeBuildingPlacement,
    executePolicyActivation,
    gameState.approval,
    gameState.cash,
    gameState.chamberSupport,
    pendingCredit,
  ]);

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

  const activeDeadlines = getActiveBudgetDeadlines(gameState);
  const urgentDeadline =
    activeDeadlines.find((d) => d.severity === 'overdue' || d.severity === 'urgent') ?? null;
  const currentTurnKey = `${gameState.year}-${gameState.month}`;
  const showChiefOfStaffBanner =
    gameState.phase === 'PLAYING' &&
    activeView === 'map' &&
    activeDeadlines.length > 0 &&
    bannerDismissedTurnKey !== currentTurnKey;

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
          urgentDeadline={urgentDeadline}
          onSwitchView={(v) => {
            soundEngine.playClick();
            setActiveView(v);
          }}
          onMarkAlertsRead={handleMarkAlertsRead}
        />
      )}

      {/* Chief of Staff Turn-Start Constitutional Deadline Toast/Banner */}
      {showChiefOfStaffBanner && (
        <div className="pointer-events-none fixed top-[106px] right-3 left-3 z-[25] sm:top-[110px]">
          <ChiefOfStaffBanner
            deadlines={activeDeadlines}
            onOpenPiece={(tab) => {
              soundEngine.playClick();
              setActiveView('gabinete');
              setGabineteTab(tab);
            }}
            onDismiss={() => {
              soundEngine.playClick();
              setBannerDismissedTurnKey(currentTurnKey);
            }}
          />
        </div>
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
            onUpdatePpaDraft={handleUpdatePpaDraft}
            onSubmitNewPpa={handleSubmitNewPpa}
            onSubmitLoa={handleSubmitLoa}
            onUpdateLdoDraft={handleUpdateLdoDraft}
            onApplyLdoImmediate={handleApplyLdoImmediate}
            onTogglePolicy={handleTogglePolicy}
            onChangePolicyLevel={handleChangePolicyLevel}
          />
        )}

        {/* Projeto de Lei de Crédito Especial Modal (Off-PPA Building or Policy) */}
        {gameState.phase === 'PLAYING' && pendingCredit && (
          <SpecialCreditModal
            gameState={gameState}
            proposal={pendingCredit}
            voteResult={creditVoteResult}
            onSubmitToChamber={handleSubmitSpecialCredit}
            onClose={() => {
              soundEngine.playClick();
              setPendingCredit(null);
              setCreditVoteResult(null);
            }}
            onJumpToPpa={() => {
              soundEngine.playClick();
              setPendingCredit(null);
              setCreditVoteResult(null);
              setActiveView('gabinete');
              setGabineteTab('ppa');
            }}
          />
        )}

        {/* Gabinete de Crise Modal (Dynamic Challenges & Emergencies) */}
        {gameState.phase === 'PLAYING' && gameState.activeCrisis && (
          <CrisisModal
            gameState={gameState}
            crisis={gameState.activeCrisis}
            onChooseOption={handleResolveCrisis}
          />
        )}

        {/* Title Screen staged over the live sunlit 36x36 city */}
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
