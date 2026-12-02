import {
  ActiveCrisis,
  CityPulseItem,
  CrisisOption,
  GameState,
  GRID_SIZE,
} from '../types/game';
import { MONTH_NAMES } from '../utils/format';
import { calculateCityMetrics, calculateFiscalBreakdown, LRF_PRUDENTIAL_LIMIT } from './fiscalEngine';

export function getAbsoluteTurn(year: number, month: number): number {
  return (year - 1) * 12 + month;
}

function countUrbanIndicators(state: GameState) {
  let narrowRoads = 0;
  let wideAvenues = 0;
  let underservedHomes = 0;

  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const tile = state.grid[y][x];
      if (tile.roadSize === 'P') narrowRoads++;
      if (tile.roadSize === 'M' || tile.roadSize === 'G') wideAvenues++;

      if (tile.structure?.kind === 'private' && tile.structure.zone === 'residential') {
        const missingServices =
          (tile.healthCoverage < 30 ? 1 : 0) +
          (tile.educationCoverage < 30 ? 1 : 0) +
          (tile.waterCoverage < 35 ? 1 : 0) +
          (tile.sewageCoverage < 20 ? 1 : 0);
        if (missingServices >= 2) {
          underservedHomes++;
        }
      }
    }
  }

  return { narrowRoads, wideAvenues, underservedHomes };
}

/**
 * Evaluates real city vulnerabilities and seasonal factors to trigger a dynamic crisis.
 * Respects a cooldown so crises create strategic tension without overwhelming the player.
 */
export function evaluateMonthlyCrisis(state: GameState): ActiveCrisis | null {
  if (state.phase !== 'PLAYING') return null;
  if (state.activeCrisis) return state.activeCrisis;

  const currentTurn = getAbsoluteTurn(state.year, state.month);
  // Grace period in the opening 3 months of Year 1 and minimum 4-month cooldown between crises
  if (currentTurn < 4) return null;
  if (currentTurn - state.lastCrisisTurn < 4) return null;

  const { narrowRoads, wideAvenues, underservedHomes } = countUrbanIndicators(state);
  const { metrics, fiscal, month, year, activePolicies, policyLevels } = state;

  const candidates: { weight: number; build: () => ActiveCrisis }[] = [];

  // 1. Chuvas Torrenciais e Alagamentos (Estação chuvosa + malha viária estreita / drenagem baixa)
  const isRainySeason = month === 1 || month === 2 || month === 3 || month === 11 || month === 12;
  const roadDrainageRisk = narrowRoads > wideAvenues * 1.4 || metrics.avgSewageCoverage < 45;
  if (isRainySeason && roadDrainageRisk) {
    const weight = metrics.avgSewageCoverage < 30 ? 34 : 22;
    candidates.push({
      weight,
      build: () => ({
        id: `crisis-chuvas-${year}-${month}`,
        type: 'chuvas_alagamentos',
        categoryLabel: 'Defesa Civil & Infraestrutura',
        severity: metrics.avgSewageCoverage < 25 ? 'critica' : 'alta',
        title: 'Chuvas Torrenciais e Alagamentos nos Bairros',
        description:
          'Um temporal intenso superou a capacidade de drenagem das ruas locais, alagando acessos de moradores e paralisando parte do comércio.',
        triggerReason: `Período chuvoso (${MONTH_NAMES[month - 1]}) somado a ${narrowRoads} trechos de rua local estreita e cobertura de esgoto/drenagem em ${metrics.avgSewageCoverage}%.`,
        year,
        month,
        options: [
          {
            id: 'drenagem_imediata',
            label: 'Força-Tarefa de Drenagem e Reparo Viário',
            description:
              'Desobstrução imediata de galerias, assistência às famílias e recomposição asfáltica paga à vista do caixa.',
            tag: 'Resposta Rápida',
            cashCost: 195_000,
            approvalDelta: 4,
            chamberDelta: 2,
            lrfImpactLabel: 'Neutro na Folha LRF',
            outcomeSummary:
              'A prefeitura mobilizou equipes emergenciais rapidamente, recuperando ruas e ganhando respaldo popular.',
            streetReaction:
              'A prefeitura agiu rápido após o temporal! As equipes limparam os bueiros e apoiaram as famílias atingidas.',
            chamberReaction:
              'Boa resposta do Executivo diante das chuvas; recomendamos reforçar drenagem e avenidas no próximo exercício.',
          },
          {
            id: 'calamidade_credito',
            label: 'Decretar Emergência e Abrir Crédito Extraordinário',
            description:
              'Alivia o caixa imediato usando crédito extraordinário emergencial (soma à Dívida Consolidada).',
            tag: 'Crédito Extraordinário',
            cashCost: 55_000,
            extraordinaryDebt: 165_000,
            approvalDelta: 2,
            chamberDelta: 0,
            lrfImpactLabel: 'Dívida +R$ 165 mil',
            outcomeSummary:
              'Decreto de emergência permitiu contratar obras sem esgotar o caixa, elevando a dívida consolidada.',
            streetReaction:
              'O atendimento emergencial chegou aos bairros alagados, embora os moradores ainda temam novos temporais.',
            chamberReaction:
              'Acompanharemos de perto os gastos do crédito extraordinário das chuvas na Comissão de Finanças.',
          },
          {
            id: 'atendimento_basico',
            label: 'Atendimento Mínimo da Defesa Civil',
            description:
              'Restringe gastos para proteger o caixa municipal, deixando reparos viários para os próximos meses.',
            tag: 'Contenção Fiscal',
            cashCost: 30_000,
            approvalDelta: -7,
            chamberDelta: -4,
            lrfImpactLabel: 'Preserva Caixa e LRF',
            outcomeSummary:
              'O caixa foi preservado, mas a demora nos reparos das vias alagadas gerou forte insatisfação popular.',
            streetReaction:
              'As ruas continuam esburacadas depois da chuva! Falta investimento em drenagem e avenidas decentes.',
            chamberReaction:
              'Vereadores dos bairros atingidos cobram explicações pela demora na recuperação pós-enchente.',
          },
        ],
      }),
    });
  }

  // 2. Surto Epidemiológico / Crise de Saneamento (prevenido fortemente por prevencao_vigilancia)
  const sanitationWeak =
    metrics.avgSewageCoverage < 42 ||
    metrics.avgWaterCoverage < 58 ||
    metrics.avgHealthCoverage < 52;
  if (metrics.population >= 2_000 && sanitationWeak) {
    const hasPrevention = activePolicies.includes('prevencao_vigilancia');
    const prevLevel = policyLevels['prevencao_vigilancia'] ?? 'basico';
    const preventionFactor = !hasPrevention
      ? 1.0
      : prevLevel === 'pleno'
        ? 0.14
        : prevLevel === 'intermediario'
          ? 0.28
          : 0.48;
    const baseWeight = metrics.avgSewageCoverage < 25 ? 36 : 24;
    const finalWeight = Math.round(baseWeight * preventionFactor);
    if (finalWeight >= 4) {
      candidates.push({
        weight: finalWeight,
        build: () => ({
          id: `crisis-surto-${year}-${month}`,
          type: 'surto_epidemiologico',
          categoryLabel: 'Saúde Pública & Saneamento',
          severity: 'critica',
          title: 'Surto Epidemiológico e Sobrecarga nas UBS',
          description:
            'Casos de arboviroses e doenças de veiculação hídrica dispararam nos bairros mais adensados, lotando os postos de saúde.',
          triggerReason: `População em ${metrics.population.toLocaleString('pt-BR')} hab. com esgoto em ${metrics.avgSewageCoverage}%, saúde em ${metrics.avgHealthCoverage}%${
            hasPrevention ? '' : ' e sem Vigilância Epidemiológica ativa'
          }.`,
          year,
          month,
          options: [
            {
              id: 'mutirao_sanitario',
              label: 'Força-Tarefa Sanitária e Ampliação de Plantões',
              description:
                'Compra emergencial de insumos, fumacê, mutirão de hidratação e contratação temporária de tendas médicas.',
              tag: 'Controle Total',
              cashCost: 215_000,
              approvalDelta: 4,
              chamberDelta: 2,
              lrfImpactLabel: 'Neutro na Folha LRF',
              outcomeSummary:
                'A força-tarefa conteve o avanço do surto nos bairros e normalizou as filas nas unidades de saúde.',
              streetReaction:
                'Os mutirões de saúde e agentes de endemias deram conta do surto rapidamente. Alívio para as famílias!',
              chamberReaction:
                'A Câmara reconheceu a agilidade na saúde, mas recomenda ativar Vigilância Epidemiológica permanente e ETEs.',
            },
            {
              id: 'credito_saude',
              label: 'Emergência em Saúde via Crédito Extraordinário',
              description:
                'Garante atendimento emergencial parcelando o impacto financeiro na Dívida Consolidada municipal.',
              tag: 'Crédito Extraordinário',
              cashCost: 65_000,
              extraordinaryDebt: 175_000,
              approvalDelta: 1,
              chamberDelta: -1,
              lrfImpactLabel: 'Dívida +R$ 175 mil',
              outcomeSummary:
                'O crédito extraordinário garantiu remédios e leitos sem zerar o caixa, elevando a dívida pública.',
              streetReaction:
                'O atendimento foi reforçado a tempo de evitar o pior, mas o bairro ainda precisa de saneamento básico.',
              chamberReaction:
                'Aprovamos o crédito emergencial da saúde, mas exigimos metas de esgoto e prevenção no planejamento.',
            },
            {
              id: 'absorver_rede',
              label: 'Absorver Demanda na Rede Existente',
              description:
                'Evita gasto extraordinário imediato, mas provoca longas filas e desgaste severo na imagem do governo.',
              tag: 'Sem Gasto Extra',
              cashCost: 25_000,
              approvalDelta: -9,
              chamberDelta: -5,
              lrfImpactLabel: 'Preserva Caixa e LRF',
              outcomeSummary:
                'As filas nos postos viraram notícia e derrubaram a aprovação popular da gestão.',
              streetReaction:
                'Postos lotados e falta de atendimento durante o surto! A saúde e o esgoto foram deixados de lado.',
              chamberReaction:
                'A oposição convocou o Secretário de Saúde ao plenário para explicar o colapso no atendimento.',
            },
          ],
        }),
      });
    }
  }

  // 3. Greve dos Servidores Públicos (Saúde ou Educação)
  if (state.monthsWithoutSalaryRaise >= 9 || metrics.understaffedBuildings > 0) {
    const lrfBlocked = fiscal.lrfPersonnelPct >= LRF_PRUDENTIAL_LIMIT;
    const sector = metrics.avgHealthCoverage <= metrics.avgEducationCoverage ? 'Saúde' : 'Educação';
    const weight =
      (state.monthsWithoutSalaryRaise >= 14 ? 26 : 16) + metrics.understaffedBuildings * 10;

    const raiseOption: CrisisOption = lrfBlocked
      ? {
          id: 'abono_emergencial',
          label: 'Conceder Auxílio-Formação / Condições de Trabalho',
          description:
            'Como a LRF atingiu o limite Prudencial (51,3%), o reajuste salarial é vedado. Investe em estrutura e insumos para encerrar a paralisação.',
          tag: 'Dentro da LRF',
          cashCost: 165_000,
          approvalDelta: 2,
          chamberDelta: 2,
          lrfImpactLabel: 'Respeita Vedação LRF (51,3%)',
          outcomeSummary:
            'O acordo em condições de trabalho encerrou a greve respeitando o teto prudencial da LRF.',
          streetReaction:
            `Os servidores da ${sector} voltaram ao trabalho após o acordo com a prefeitura. Escolas e postos normalizados!`,
          chamberReaction:
            'Solução responsável: encerrou a greve sem violar o Art. 22 da Lei de Responsabilidade Fiscal.',
        }
      : {
          id: 'acordo_reajuste',
          label: 'Negociar Reajuste Salarial (+4% na Folha)',
          description:
            'Atende à pauta sindical e encerra a greve imediatamente, mas eleva de forma permanente a folha de pessoal na LRF.',
          tag: 'Acordo Salarial',
          cashCost: 45_000,
          salaryMultiplierDelta: 0.04,
          approvalDelta: 5,
          chamberDelta: 3,
          lrfImpactLabel: 'Folha LRF ~+1,8% permanente',
          outcomeSummary:
            `Greve encerrada com reajuste de 4% aos servidores. Atendimento da ${sector} retomado em 100%.`,
          streetReaction:
            `Acordo fechado com os servidores da ${sector}! Os atendimentos foram retomados e o clima melhorou na cidade.`,
          chamberReaction:
            'O acordo salarial trouxe paz social, mas exige atenção redobrada ao limite de pessoal da LRF.',
        };

    candidates.push({
      weight,
      build: () => ({
        id: `crisis-greve-${year}-${month}`,
        type: 'greve_servidores',
        categoryLabel: 'Gestão de Pessoas & LRF',
        severity: metrics.understaffedBuildings > 0 ? 'critica' : 'alta',
        title: `Greve dos Servidores Públicos da ${sector}`,
        description: `O sindicato da ${sector} decretou paralisação cobrando valorização salarial e reforço nas equipes das unidades municipais.`,
        triggerReason:
          metrics.understaffedBuildings > 0
            ? `${metrics.understaffedBuildings} equipamento(s) operando com déficit de equipe por veto de concurso na LDO e ${state.monthsWithoutSalaryRaise} meses sem reajuste.`
            : `${state.monthsWithoutSalaryRaise} meses consecutivos com reajuste salarial vetado na LDO.`,
        year,
        month,
        options: [
          raiseOption,
          {
            id: 'mesa_abono',
            label: 'Abono Indenizatório Pontual e Mesa de Diálogo',
            description:
              'Paga bonificação única sem incorporar à folha permanente (não pressiona a LRF) e abre mesa de negociação.',
            tag: 'Equilíbrio LRF',
            cashCost: 135_000,
            approvalDelta: 1,
            chamberDelta: 1,
            lrfImpactLabel: 'Neutro na Folha LRF',
            outcomeSummary:
              'A bonificação pontual suspendeu a greve sem criar despesa permanente na folha de pessoal.',
            streetReaction:
              `Os serviços da ${sector} voltaram a funcionar após o abono emergencial negociado pela prefeitura.`,
            chamberReaction:
              'Boa saída técnica para manter o serviço aberto sem comprometer o índice de pessoal da LRF.',
          },
          {
            id: 'manter_firmeza',
            label: 'Manter Austeridade e Recusar Concessões',
            description:
              'Não realiza gasto algum e protege integralmente a folha, mas prolonga o desgaste com servidores e usuários.',
            tag: 'Austeridade Máxima',
            cashCost: 0,
            approvalDelta: -8,
            chamberDelta: -4,
            lrfImpactLabel: 'Preserva 100% da LRF',
            outcomeSummary:
              'A postura rígida poupou recursos, mas a paralisação prolongada derrubou a aprovação popular.',
            streetReaction:
              `A paralisação na ${sector} prejudicou milhares de famílias! Faltou diálogo da prefeitura com os servidores.`,
            chamberReaction:
              'Bancada de oposição aproveitou a greve para atacar a condução administrativa do Executivo.',
          },
        ],
      }),
    });
  }

  // 4. Protestos nos Bairros por Falta de Serviços
  if (underservedHomes >= 4) {
    const weight = Math.min(34, 14 + underservedHomes * 2);
    candidates.push({
      weight,
      build: () => ({
        id: `crisis-protestos-${year}-${month}`,
        type: 'protestos_bairros',
        categoryLabel: 'Demanda Urbana & Serviços',
        severity: underservedHomes >= 8 ? 'critica' : 'alta',
        title: 'Protestos nos Novos Bairros por Falta de Serviços',
        description:
          'Associações de moradores bloquearam a avenida principal cobrando creches, postos de saúde e infraestrutura básica nos loteamentos recentes.',
        triggerReason: `${underservedHomes} quadras residenciais em expansão com deficiência simultânea em dois ou mais serviços essenciais (saúde, educação, água ou esgoto).`,
        year,
        month,
        options: [
          {
            id: 'unidades_moveis',
            label: 'Implantar Unidades Móveis e Transporte Escolar',
            description:
              'Contrata carretas de saúde, transporte gratuito e manutenção imediata enquanto novas obras não ficam prontas.',
            tag: 'Alívio Imediato',
            cashCost: 165_000,
            approvalDelta: 5,
            chamberDelta: 2,
            lrfImpactLabel: 'Neutro na Folha LRF',
            outcomeSummary:
              'As unidades móveis e o transporte acalmaram os bairros e reverteram o desgaste nas ruas.',
            streetReaction:
              'A prefeitura ouviu os bairros! As carretas de saúde e o transporte escolar já estão atendendo as famílias.',
            chamberReaction:
              'Medida paliativa bem recebida, mas os vereadores cobram a inclusão de UBS e escolas no PPA.',
          },
          {
            id: 'audiencia_plano',
            label: 'Audiência Pública e Cronograma Pactuado',
            description:
              'Pequeno aporte de custeio emergencial combinado com compromisso público de novas obras.',
            tag: 'Negociação',
            cashCost: 65_000,
            approvalDelta: -1,
            chamberDelta: 1,
            lrfImpactLabel: 'Neutro na LRF',
            outcomeSummary:
              'O diálogo conteve os protestos, mas a população aguarda obras concretas nos próximos turnos.',
            streetReaction:
              'O prefeito recebeu a comissão de moradores, mas vamos cobrar entregas reais nos próximos meses.',
            chamberReaction:
              'A audiência pública reduziu a tensão no plenário e deu fôlego para organizar os investimentos.',
          },
          {
            id: 'manter_cronograma',
            label: 'Manter Orçamento Fechado sem Aporte Extra',
            description:
              'Preserva integralmente o caixa municipal, assumindo o custo político das manifestações.',
            tag: 'Rigidez Fiscal',
            cashCost: 0,
            approvalDelta: -8,
            chamberDelta: -5,
            lrfImpactLabel: 'Preserva Caixa e LRF',
            outcomeSummary:
              'Sem resposta concreta aos bairros em crescimento, a insatisfação se espalhou pela cidade.',
            streetReaction:
              'Os bairros crescem e pagam impostos, mas a prefeitura ignora a falta de creche, água e posto de saúde!',
            chamberReaction:
              'A pressão das ruas chegou à Câmara; vereadores endureceram o discurso contra o gabinete.',
          },
        ],
      }),
    });
  }

  // 5. Queda Brusca de Arrecadação (Choque Econômico) — testa o Contingenciamento da LDO
  if (currentTurn >= 7 && state.revenueShockMonths === 0) {
    const weight = 18;
    candidates.push({
      weight,
      build: () => ({
        id: `crisis-choque-${year}-${month}`,
        type: 'choque_arrecadacao',
        categoryLabel: 'Choque Fiscal & LDO',
        severity: 'critica',
        title: 'Queda Brusca de Arrecadação (Retração de ICMS e FPM)',
        description:
          'Uma desaceleração econômica estadual reduziu bruscamente os repasses de FPM e ICMS previstos para os próximos meses, pressionando a RCL e a LRF.',
        triggerReason: `Cenário macroeconômico adverso testando a ordem de contingenciamento da LDO (1º corte: ${state.ldoActive.contingencyOrder[0]}).`,
        year,
        month,
        options: [
          {
            id: 'executar_contingenciamento',
            label: 'Acionar Contingenciamento da LDO (Cortar Despesas)',
            description:
              'Absorve -22% de FPM/ICMS por 3 meses ativando a fila de cortes configurada na LDO para proteger o equilíbrio fiscal.',
            tag: 'Disciplina LDO',
            cashCost: 0,
            revenueShockMonths: 3,
            revenueShockFactor: 0.78,
            approvalDelta: -3,
            chamberDelta: 2,
            lrfImpactLabel: 'RCL cai 3m · Ativa LDO',
            outcomeSummary:
              'O contingenciamento da LDO segurou as contas durante a retração de FPM/ICMS sem gerar dívida.',
            streetReaction:
              'A prefeitura anunciou contenção de gastos diante da queda nos repasses estaduais.',
            chamberReaction:
              'Decisão técnica correta: o contingenciamento da LDO existe exatamente para frustrações de receita.',
          },
          {
            id: 'usar_reserva_caixa',
            label: 'Usar Reserva de Caixa para Amortecer o Choque',
            description:
              'Emprega reserva financeira imediata para manter programas e serviços rodando com queda leve de receita (-10% por 2 meses).',
            tag: 'Colchão Financeiro',
            cashCost: 225_000,
            revenueShockMonths: 2,
            revenueShockFactor: 0.9,
            approvalDelta: 2,
            chamberDelta: 2,
            lrfImpactLabel: 'Choque leve (-10% · 2m)',
            outcomeSummary:
              'A reserva de caixa protegeu os serviços públicos e suavizou o impacto da retração econômica.',
            streetReaction:
              'Mesmo com a crise no estado, a prefeitura manteve as obras e os serviços funcionando sem cortes bruscos!',
            chamberReaction:
              'O caixa bem planejado permitiu atravessar a turbulência econômica com estabilidade política.',
          },
          {
            id: 'credito_fluxo',
            label: 'Contratar Operação de Crédito para Fluxo de Caixa',
            description:
              'Evita saída de caixa hoje assumindo dívida consolidada adicional, com impacto moderado na receita por 2 meses.',
            tag: 'Endividamento',
            cashCost: 0,
            extraordinaryDebt: 240_000,
            revenueShockMonths: 2,
            revenueShockFactor: 0.88,
            approvalDelta: 0,
            chamberDelta: -3,
            lrfImpactLabel: 'Dívida +R$ 240 mil',
            outcomeSummary:
              'A operação de crédito evitou cortes imediatos, mas aumentou o serviço mensal da dívida.',
            streetReaction:
              'Os serviços seguiram normais, mas economistas alertam para o aumento da dívida do município.',
            chamberReaction:
              'A oposição criticou o aumento do endividamento municipal em vez de enxugar o custeio na LDO.',
          },
        ],
      }),
    });
  }

  // 6. Pressão Política / CPI na Câmara
  if (state.chamberSupport < 32 || state.tceViolations >= 2) {
    const weight = state.chamberSupport < 25 || state.tceViolations >= 3 ? 34 : 22;
    candidates.push({
      weight,
      build: () => ({
        id: `crisis-cpi-${year}-${month}`,
        type: 'cpi_camara',
        categoryLabel: 'Crise Política & Legislativo',
        severity: 'critica',
        title: 'Ameaça de CPI e Travamento de Pauta na Câmara',
        description:
          'Vereadores protocolaram requerimento de Comissão Parlamentar de Inquérito questionando a gestão fiscal e ameaçando paralisar votações do Executivo.',
        triggerReason: `Apoio na Câmara em ${state.chamberSupport}% e ${state.tceViolations} apontamento(s) acumulado(s) no TCE.`,
        year,
        month,
        options: [
          {
            id: 'auditoria_transparencia',
            label: 'Abrir Auditoria Independente e Portal de Transparência',
            description:
              'Apresenta contas abertas, corrige procedimentos e conquista o centro moderado da Câmara.',
            tag: 'Saída Institucional',
            cashCost: 110_000,
            approvalDelta: 3,
            chamberDelta: 10,
            lrfImpactLabel: 'Neutro na LRF',
            outcomeSummary:
              'A auditoria transparente esvaziou a CPI e recuperou parte importante da base parlamentar.',
            streetReaction:
              'Abrir todas as contas para auditoria independente passou confiança para a população!',
            chamberReaction:
              'Com os relatórios técnicos abertos, a maioria dos vereadores decidiu arquivar o pedido de CPI.',
          },
          {
            id: 'articulacao_base',
            label: 'Articular Pacote de Pequenas Obras com a Base',
            description:
              'Libera verba imediata para melhorias locais indicadas pelos vereadores, recompondo forte apoio no plenário.',
            tag: 'Articulação Política',
            cashCost: 185_000,
            approvalDelta: -2,
            chamberDelta: 14,
            lrfImpactLabel: 'Neutro na LRF',
            outcomeSummary:
              'A articulação política garantiu maioria folgada para barrar a CPI, com leve desgaste na opinião pública.',
            streetReaction:
              'O acordo político destravou a Câmara, mas parte dos eleitores cobra foco nas prioridades da cidade.',
            chamberReaction:
              'A base aliada foi recomposta e o requerimento da CPI foi rejeitado em plenário com folga.',
          },
          {
            id: 'enfrentar_cpi',
            label: 'Enfrentar a CPI sem Negociação Política',
            description:
              'Não gasta recursos do caixa, mas enfrenta desgaste severo no plenário e novo apontamento formal.',
            tag: 'Confronto Direto',
            cashCost: 0,
            approvalDelta: -4,
            chamberDelta: -9,
            tceViolationDelta: 1,
            lrfImpactLabel: '+1 Apontamento TCE',
            outcomeSummary:
              'A instalação da CPI acirrou o conflito com a Câmara e gerou novo apontamento junto ao TCE.',
            streetReaction:
              'A briga aberta entre Prefeitura e Câmara trava projetos importantes e preocupa os moradores.',
            chamberReaction:
              'CPI instaurada em plenário! A oposição ganhou tração e encaminhou relatório adicional ao TCE.',
          },
        ],
      }),
    });
  }

  if (candidates.length === 0) return null;

  // Base probability increases with time since last crisis and total vulnerability weight
  const monthsSinceLast = currentTurn - state.lastCrisisTurn;
  const totalWeight = candidates.reduce((acc, c) => acc + c.weight, 0);
  const triggerChance = Math.min(0.68, 0.14 + monthsSinceLast * 0.055 + totalWeight * 0.0025);

  if (Math.random() > triggerChance) return null;

  // Weighted selection among active candidates
  let roll = Math.random() * totalWeight;
  for (const cand of candidates) {
    roll -= cand.weight;
    if (roll <= 0) {
      return cand.build();
    }
  }

  return candidates[candidates.length - 1].build();
}

/**
 * Applies the player's decision from the Gabinete de Crise modal onto GameState.
 */
export function resolveCrisisDecision(state: GameState, optionId: string): GameState {
  const crisis = state.activeCrisis;
  if (!crisis) return state;

  const option = crisis.options.find((o) => o.id === optionId);
  if (!option) return state;

  // If cash is insufficient for cashCost, convert shortfall into extraordinary debt so player is never soft-locked
  const paidFromCash = Math.min(Math.max(0, state.cash), option.cashCost);
  const cashShortfall = Math.max(0, option.cashCost - paidFromCash);
  const nextCash = Math.round(state.cash - paidFromCash);
  const addedDebt = (option.extraordinaryDebt ?? 0) + cashShortfall;
  const nextDebtConsolidated = Math.round(state.fiscal.debtConsolidated + addedDebt);

  const nextSalaryMultiplier = option.salaryMultiplierDelta
    ? Number((state.salaryMultiplier * (1 + option.salaryMultiplierDelta)).toFixed(3))
    : state.salaryMultiplier;

  const nextApproval = Math.max(0, Math.min(100, Math.round(state.approval + option.approvalDelta)));
  const nextChamber = Math.max(
    0,
    Math.min(100, Math.round(state.chamberSupport + option.chamberDelta))
  );
  const nextTceViolations = state.tceViolations + (option.tceViolationDelta ?? 0);

  const nextRevenueShockMonths =
    option.revenueShockMonths !== undefined ? option.revenueShockMonths : state.revenueShockMonths;
  const nextRevenueShockFactor =
    option.revenueShockFactor !== undefined ? option.revenueShockFactor : state.revenueShockFactor;

  const nextMonthsWithoutRaise =
    crisis.type === 'greve_servidores' && option.id !== 'manter_firmeza'
      ? 0
      : state.monthsWithoutSalaryRaise;

  const nextMetrics = calculateCityMetrics(state.grid, state.activePolicies, state.policyLevels);
  const nextFiscal = calculateFiscalBreakdown({
    grid: state.grid,
    metrics: nextMetrics,
    ldo: state.ldoActive,
    activePolicies: state.activePolicies,
    policyLevels: state.policyLevels,
    cash: nextCash,
    capexThisMonth: state.capexAccumulatedMonth,
    itbiBonusMonth: state.itbiBonusMonth,
    salaryMultiplier: nextSalaryMultiplier,
    debtConsolidated: nextDebtConsolidated,
    revenueShockFactor: nextRevenueShockMonths > 0 ? nextRevenueShockFactor : 1.0,
  });

  const newPulseItems: CityPulseItem[] = [
    {
      id: `crisis-rua-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      category: 'rua',
      sentiment:
        option.approvalDelta > 0 ? 'positive' : option.approvalDelta < 0 ? 'negative' : 'neutral',
      speaker: 'Voz das Ruas · Pós-Crise',
      roleTag: crisis.categoryLabel,
      message: option.streetReaction,
      year: state.year,
      month: state.month,
    },
    {
      id: `crisis-camara-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      category: 'plenario',
      sentiment:
        option.chamberDelta > 0 ? 'positive' : option.chamberDelta < 0 ? 'negative' : 'neutral',
      speaker: 'Plenário da Câmara · Gabinete de Crise',
      roleTag: option.chamberDelta >= 0 ? 'Plenário' : 'Oposição',
      message: option.chamberReaction,
      year: state.year,
      month: state.month,
    },
  ];

  const crisisAlert = {
    id: `crisis-res-${Date.now()}`,
    source: (option.tceViolationDelta ? 'TCE' : 'Gabinete') as 'TCE' | 'Gabinete',
    severity: (option.approvalDelta < -3 || option.tceViolationDelta
      ? 'warning'
      : 'info') as 'warning' | 'info',
    title: `Crise Gerenciada: ${crisis.title}`,
    message: `${option.outcomeSummary}${
      cashShortfall > 0
        ? ` (Como o caixa não cobria o valor integral, R$ ${Math.round(cashShortfall / 1000)} mil foram cobertos via crédito extraordinário na dívida.)`
        : ''
    }`,
    year: state.year,
    month: state.month,
    read: false,
  };

  return {
    ...state,
    cash: nextCash,
    approval: nextApproval,
    chamberSupport: nextChamber,
    tceViolations: nextTceViolations,
    salaryMultiplier: nextSalaryMultiplier,
    monthsWithoutSalaryRaise: nextMonthsWithoutRaise,
    revenueShockMonths: nextRevenueShockMonths,
    revenueShockFactor: nextRevenueShockFactor,
    metrics: nextMetrics,
    fiscal: nextFiscal,
    activeCrisis: null,
    lastCrisisTurn: getAbsoluteTurn(state.year, state.month),
    crisisHistory: [
      {
        id: crisis.id,
        type: crisis.type,
        title: crisis.title,
        chosenOptionLabel: option.label,
        year: state.year,
        month: state.month,
      },
      ...state.crisisHistory,
    ].slice(0, 20),
    alerts: [crisisAlert, ...state.alerts].slice(0, 30),
    pulseFeed: [...newPulseItems, ...state.pulseFeed].slice(0, 36),
  };
}
