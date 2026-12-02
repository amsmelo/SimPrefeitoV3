import { BUILDING_BY_ID } from '../data/catalog';
import {
  ChamberClimate,
  CityPulseItem,
  GameState,
  GRID_SIZE,
  TileData,
} from '../types/game';

export interface ChamberClimateInfo {
  climate: ChamberClimate;
  summary: string;
  tone: 'emerald' | 'sky' | 'amber' | 'rose';
}

export function getChamberClimate(
  chamberSupport: number,
  approval: number,
  tceViolations: number
): ChamberClimateInfo {
  if (chamberSupport >= 62 && approval >= 50) {
    return {
      climate: 'Base Aliada Favorável',
      summary: 'Maioria confortável no plenário para aprovar projetos e o orçamento municipal.',
      tone: 'emerald',
    };
  }
  if (chamberSupport >= 42) {
    return {
      climate: 'Plenário Dividido',
      summary: 'Projetos exigem articulação política, boa popularidade ou ajustes em emendas.',
      tone: 'sky',
    };
  }
  if (chamberSupport >= 24) {
    return {
      climate: 'Oposição em Alta',
      summary: 'Bancada opositora articula bloqueios a créditos especiais e revisões tributárias.',
      tone: 'amber',
    };
  }
  return {
    climate: 'Crise Institucional',
    summary:
      tceViolations >= 2
        ? 'Risco real de comissão processante se novas infrações no TCE se acumularem.'
        : 'Base fragmentada no Legislativo. Recomponha diálogo, emendas e aprovação popular.',
    tone: 'rose',
  };
}

function getQuadrantName(x: number, y: number): string {
  const half = GRID_SIZE / 2;
  const centerMin = Math.round(GRID_SIZE * 0.3);
  const centerMax = Math.round(GRID_SIZE * 0.62);
  const eastMin = Math.round(GRID_SIZE * 0.65);
  const westMax = Math.round(GRID_SIZE * 0.25);

  if (x >= centerMin && x <= centerMax && y >= centerMin && y <= centerMax) return 'Centro';
  if (x >= eastMin) return 'Zona Leste';
  if (x < westMax) return 'Zona Oeste';
  if (y < half) return 'Zona Norte';
  return 'Zona Sul';
}

interface DistrictScan {
  quadrant: string;
  homesNoSewage: number;
  homesNoWater: number;
  homesNoHealth: number;
  homesNoEdu: number;
  homesNoLeisure: number;
  bizNoEnergy: number;
  wellServedHomes: number;
  shopsCount: number;
}

function scanDistricts(grid: TileData[][]): DistrictScan[] {
  const map = new Map<string, DistrictScan>();
  const ensure = (q: string): DistrictScan => {
    let entry = map.get(q);
    if (!entry) {
      entry = {
        quadrant: q,
        homesNoSewage: 0,
        homesNoWater: 0,
        homesNoHealth: 0,
        homesNoEdu: 0,
        homesNoLeisure: 0,
        bizNoEnergy: 0,
        wellServedHomes: 0,
        shopsCount: 0,
      };
      map.set(q, entry);
    }
    return entry;
  };

  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const tile = grid[y][x];
      if (tile.structure?.kind !== 'private') continue;
      const q = getQuadrantName(x, y);
      const bucket = ensure(q);
      if (tile.structure.zone === 'residential') {
        if (tile.sewageCoverage < 20) bucket.homesNoSewage++;
        if (tile.waterCoverage < 30) bucket.homesNoWater++;
        if (tile.healthCoverage < 30) bucket.homesNoHealth++;
        if (tile.educationCoverage < 30) bucket.homesNoEdu++;
        if (tile.leisureCoverage < 20) bucket.homesNoLeisure++;
        if (
          tile.waterCoverage >= 60 &&
          tile.energyCoverage >= 60 &&
          tile.healthCoverage >= 50 &&
          tile.educationCoverage >= 50
        ) {
          bucket.wellServedHomes++;
        }
      } else {
        if (tile.structure.zone === 'commercial') bucket.shopsCount++;
        if (tile.energyCoverage < 35) bucket.bizNoEnergy++;
      }
    }
  }

  return Array.from(map.values());
}

const CITIZEN_NAMES = ['Dona Maria', 'Seu Carlos', 'Professora Ana', 'Marcos Lima', 'Cláudia Souza', 'João Pedro'];
const BASE_COUNCILORS = [
  'Ver. Ricardo Mendes (Base)',
  'Ver.ª Patrícia Silva (Base)',
  'Ver. Eduardo Costa (Líder do Governo)',
];
const OPPOSITION_COUNCILORS = [
  'Ver.ª Lúcia Rocha (Oposição)',
  'Ver. Roberto Alves (Oposição)',
  'Ver. Sérgio Nogueira (Comissão de Finanças)',
];

function pickDeterministic<T>(items: T[], seed: number): T {
  return items[Math.abs(seed) % items.length];
}

export function createInitialPulseFeed(): CityPulseItem[] {
  return [
    {
      id: 'init-plenario-1',
      category: 'plenario',
      sentiment: 'neutral',
      speaker: 'Ver. Eduardo Costa (Líder do Governo)',
      roleTag: 'Base Aliada',
      message:
        'Aguardamos o envio da LDO até Abril e do Novo PPA até Agosto para darmos celeridade às metas do mandato.',
      year: 1,
      month: 1,
    },
    {
      id: 'init-rua-1',
      category: 'rua',
      sentiment: 'negative',
      speaker: 'Morador da Zona Leste',
      roleTag: 'Morador',
      message:
        'As casas já atravessaram a ponte, mas ainda falta rede de esgoto e um posto de saúde mais perto daqui.',
      year: 1,
      month: 1,
    },
    {
      id: 'init-rua-2',
      category: 'rua',
      sentiment: 'positive',
      speaker: 'Comerciante do Centro',
      roleTag: 'Comércio',
      message:
        'A avenida principal movimentou as lojas! Se a prefeitura cuidar da energia e saneamento, o comércio vai crescer.',
      year: 1,
      month: 1,
    },
  ];
}

/**
 * Gera reações contextuais das ruas e do plenário da Câmara ao encerrar cada mês.
 */
export function generateMonthlyPulseItems(state: GameState): CityPulseItem[] {
  const { year, month, grid, metrics, fiscal, ldoActive, approval, chamberSupport, budgetCalendar } =
    state;
  const seed = year * 31 + month * 7 + metrics.population;
  const districts = scanDistricts(grid);
  const items: CityPulseItem[] = [];

  // --- 1. VOZ DAS RUAS (diagnóstico real dos bairros) ---
  const worstSewage = [...districts].sort((a, b) => b.homesNoSewage - a.homesNoSewage)[0];
  const worstHealth = [...districts].sort((a, b) => b.homesNoHealth - a.homesNoHealth)[0];
  const worstWater = [...districts].sort((a, b) => b.homesNoWater - a.homesNoWater)[0];
  const worstEnergy = [...districts].sort((a, b) => b.bizNoEnergy - a.bizNoEnergy)[0];
  const bestServed = [...districts].sort((a, b) => b.wellServedHomes - a.wellServedHomes)[0];

  const citizenPool: Omit<CityPulseItem, 'id' | 'year' | 'month'>[] = [];

  if (worstSewage && worstSewage.homesNoSewage >= 2 && worstHealth && worstHealth.homesNoHealth >= 2 && worstSewage.quadrant === worstHealth.quadrant) {
    citizenPool.push({
      category: 'rua',
      sentiment: 'negative',
      speaker: `Morador da ${worstSewage.quadrant}`,
      roleTag: 'Morador',
      message: `As casas cresceram na ${worstSewage.quadrant}, mas até hoje não temos rede de esgoto nem posto de saúde por perto!`,
    });
  } else if (worstSewage && worstSewage.homesNoSewage >= 2) {
    citizenPool.push({
      category: 'rua',
      sentiment: 'negative',
      speaker: `${pickDeterministic(CITIZEN_NAMES, seed)} (${worstSewage.quadrant})`,
      roleTag: 'Morador',
      message: `Várias ruas na ${worstSewage.quadrant} continuam sem coleta e tratamento de esgoto. Precisamos de uma estação de esgoto!`,
    });
  }

  if (worstEnergy && worstEnergy.bizNoEnergy >= 1) {
    citizenPool.push({
      category: 'rua',
      sentiment: 'negative',
      speaker: `Empresário da ${worstEnergy.quadrant}`,
      roleTag: 'Indústria / Comércio',
      message: `Falta energia estável na ${worstEnergy.quadrant} para ampliarmos nossa produção e gerar mais empregos.`,
    });
  }

  if (worstWater && worstWater.homesNoWater >= 2) {
    citizenPool.push({
      category: 'rua',
      sentiment: 'negative',
      speaker: `Moradora da ${worstWater.quadrant}`,
      roleTag: 'Morador',
      message: `A pressão de água cai todo fim de tarde na ${worstWater.quadrant}. Precisamos ampliar o abastecimento!`,
    });
  }

  if (worstHealth && worstHealth.homesNoHealth >= 2) {
    citizenPool.push({
      category: 'rua',
      sentiment: 'negative',
      speaker: `Família da ${worstHealth.quadrant}`,
      roleTag: 'Morador',
      message: `Está difícil conseguir consulta na ${worstHealth.quadrant}; o posto de saúde mais próximo fica muito longe.`,
    });
  }

  if (metrics.understaffedBuildings > 0) {
    citizenPool.push({
      category: 'rua',
      sentiment: 'negative',
      speaker: 'Usuária do Posto de Saúde',
      roleTag: 'Serviço Público',
      message:
        'O prédio novo é ótimo, mas falta equipe para atender todo mundo! A prefeitura precisa liberar concurso público na LDO.',
    });
  }

  if (ldoActive.updateIptuPgv) {
    citizenPool.push({
      category: 'rua',
      sentiment: 'negative',
      speaker: 'Associação de Moradores',
      roleTag: 'Contribuinte',
      message:
        'O carnê do IPTU veio mais pesado após a atualização da planta de valores. Queremos retorno em obras nos bairros!',
    });
  }

  if (bestServed && bestServed.wellServedHomes >= 3) {
    citizenPool.push({
      category: 'rua',
      sentiment: 'positive',
      speaker: `${pickDeterministic(CITIZEN_NAMES, seed + 2)} (${bestServed.quadrant})`,
      roleTag: 'Morador',
      message: `Os serviços públicos no ${bestServed.quadrant} estão funcionando muito bem — água, luz, escola e saúde valorizaram o bairro.`,
    });
  }

  if (metrics.avgEducationCoverage >= 65) {
    citizenPool.push({
      category: 'rua',
      sentiment: 'positive',
      speaker: 'Professora Ana',
      roleTag: 'Educação',
      message:
        'A rede municipal de ensino está atendendo bem as crianças do bairro. As famílias sentem a diferença no dia a dia!',
    });
  }

  if (metrics.avgLeisureCoverage >= 50) {
    citizenPool.push({
      category: 'rua',
      sentiment: 'positive',
      speaker: 'Comerciante Local',
      roleTag: 'Comércio',
      message:
        'As praças e áreas de lazer trouxeram as famílias para a rua e aumentaram o movimento no comércio local.',
    });
  }

  if (citizenPool.length > 0) {
    const chosenCitizen = pickDeterministic(citizenPool, seed);
    items.push({
      ...chosenCitizen,
      id: `pulse-rua-${year}-${month}-${Math.random().toString(36).slice(2, 6)}`,
      year,
      month,
    });
  }

  // --- 2. PLENÁRIO DA CÂMARA (opinião dos vereadores) ---
  const chamberPool: Omit<CityPulseItem, 'id' | 'year' | 'month'>[] = [];

  if (budgetCalendar.duodecimoActive) {
    chamberPool.push({
      category: 'plenario',
      sentiment: 'negative',
      speaker: pickDeterministic(OPPOSITION_COUNCILORS, seed),
      roleTag: 'Oposição',
      message:
        'O município virou o ano sem LOA aprovada e entrou em duodécimos! Sem orçamento votado, nenhuma obra nova será liberada.',
    });
  } else if (budgetCalendar.ppaLatePenaltyApplied && state.ppaDraftStatus !== 'approved') {
    chamberPool.push({
      category: 'plenario',
      sentiment: 'negative',
      speaker: pickDeterministic(OPPOSITION_COUNCILORS, seed + 1),
      roleTag: 'Oposição',
      message:
        'O Executivo perdeu o prazo constitucional de Agosto para o PPA! A Câmara cobra planejamento em vez de improvisos.',
    });
  } else if (fiscal.lrfStatus === 'Excedido' || fiscal.lrfStatus === 'Prudencial') {
    chamberPool.push({
      category: 'plenario',
      sentiment: 'negative',
      speaker: 'Ver. Sérgio Nogueira (Comissão de Finanças)',
      roleTag: 'Oposição',
      message: `A folha de pessoal chegou a ${fiscal.lrfPersonnelPct}% da RCL (${fiscal.lrfStatus}). Vamos cobrar rigor absoluto no cumprimento da LRF!`,
    });
  } else if (state.specialCreditCount >= 2 && month % 2 === 0) {
    chamberPool.push({
      category: 'plenario',
      sentiment: 'negative',
      speaker: pickDeterministic(OPPOSITION_COUNCILORS, seed + 2),
      roleTag: 'Oposição',
      message: `Já são ${state.specialCreditCount} créditos especiais fora do PPA com 35% de sobrecusto. Falta planejamento de médio prazo!`,
    });
  } else if (approval < 45) {
    chamberPool.push({
      category: 'plenario',
      sentiment: 'negative',
      speaker: pickDeterministic(OPPOSITION_COUNCILORS, seed),
      roleTag: 'Oposição',
      message: `Com a aprovação popular em ${approval}%, a pressão das ruas chegou ao plenário. Projetos impopulares não passam facilmente.`,
    });
  }

  if (approval >= 65 && chamberSupport >= 55) {
    chamberPool.push({
      category: 'plenario',
      sentiment: 'positive',
      speaker: pickDeterministic(BASE_COUNCILORS, seed),
      roleTag: 'Base Aliada',
      message: `A população está aprovando a gestão (${approval}%). Nossa bancada está fechada para agilizar as matérias do Executivo!`,
    });
  } else if (ldoActive.parliamentaryAmendmentsPct >= 1.8) {
    chamberPool.push({
      category: 'plenario',
      sentiment: 'positive',
      speaker: pickDeterministic(BASE_COUNCILORS, seed + 1),
      roleTag: 'Base Aliada',
      message: `A ampliação das emendas impositivas (${ldoActive.parliamentaryAmendmentsPct.toFixed(1)}% da RCL) fortaleceu o diálogo com os vereadores.`,
    });
  } else if (ldoActive.parliamentaryAmendmentsPct <= 1.25) {
    chamberPool.push({
      category: 'plenario',
      sentiment: 'negative',
      speaker: pickDeterministic(BASE_COUNCILORS, seed + 2),
      roleTag: 'Plenário',
      message:
        'Com emendas no piso mínimo (1,2% da RCL), está difícil manter a base mobilizada nas votações mais apertadas.',
    });
  }

  if (chamberPool.length === 0) {
    chamberPool.push({
      category: 'plenario',
      sentiment: 'neutral',
      speaker: pickDeterministic(BASE_COUNCILORS, seed),
      roleTag: 'Plenário',
      message:
        'As comissões técnicas acompanham a execução da LOA e os prazos constitucionais. Mantenha os indicadores fiscais em dia.',
    });
  }

  const chosenChamber = pickDeterministic(chamberPool, seed + 3);
  items.push({
    ...chosenChamber,
    id: `pulse-camara-${year}-${month}-${Math.random().toString(36).slice(2, 6)}`,
    year,
    month,
  });

  return items;
}

/**
 * Cria uma reação instantânea no feed quando o prefeito inaugura uma obra ou vota uma peça orçamentária.
 */
export function createBuildPulseItem(
  specId: string,
  year: number,
  month: number,
  isOffPlan: boolean
): CityPulseItem | null {
  const spec = BUILDING_BY_ID[specId];
  if (!spec) return null;

  if (isOffPlan) {
    return {
      id: `pulse-evt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      category: 'plenario',
      sentiment: 'negative',
      speaker: 'Ver.ª Lúcia Rocha (Oposição)',
      roleTag: 'Oposição',
      message: `Aprovamos o crédito especial para ${spec.shortName}, mas pagar +35% fora do PPA pesa no bolso do contribuinte.`,
      year,
      month,
    };
  }

  const byCategory: Record<string, { speaker: string; roleTag: string; message: string }> = {
    saude: {
      speaker: 'Dona Maria (Moradora)',
      roleTag: 'Saúde',
      message: `A inauguração da ${spec.shortName} dentro do PPA trouxe alívio para as famílias do bairro!`,
    },
    educacao: {
      speaker: 'Professora Ana',
      roleTag: 'Educação',
      message: `A entrega da ${spec.shortName} mudou a rotina das crianças e dos pais da região!`,
    },
    viario: {
      speaker: 'Comerciante Local',
      roleTag: 'Mobilidade',
      message: `O asfalto novo (${spec.shortName}) já aumentou o movimento e valorizou os imóveis da nossa rua.`,
    },
    agua: {
      speaker: 'Morador do Bairro',
      roleTag: 'Saneamento',
      message: `Com a entrega de ${spec.shortName}, o abastecimento de água ficou muito mais confiável!`,
    },
    esgoto: {
      speaker: 'Líder Comunitário',
      roleTag: 'Saneamento',
      message: `O investimento em esgoto (${spec.shortName}) melhora a saúde pública e limpa o nosso rio!`,
    },
    energia: {
      speaker: 'Empresário Local',
      roleTag: 'Energia',
      message: `A nova estrutura de energia (${spec.shortName}) garante estabilidade para o comércio e a indústria crescerem.`,
    },
    lazer: {
      speaker: 'Família do Bairro',
      roleTag: 'Lazer',
      message: `Ficou excelente o novo espaço de lazer (${spec.shortName})! Todo fim de tarde o bairro se reúne lá.`,
    },
  };

  const template = byCategory[spec.category];
  if (!template) return null;

  return {
    id: `pulse-evt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    category: 'rua',
    sentiment: 'positive',
    speaker: template.speaker,
    roleTag: template.roleTag,
    message: template.message,
    year,
    month,
  };
}

export function createLegislativePulseItem(params: {
  speaker: string;
  roleTag: string;
  sentiment: 'positive' | 'negative' | 'neutral';
  message: string;
  year: number;
  month: number;
}): CityPulseItem {
  return {
    id: `pulse-leg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    category: 'plenario',
    sentiment: params.sentiment,
    speaker: params.speaker,
    roleTag: params.roleTag,
    message: params.message,
    year: params.year,
    month: params.month,
  };
}
