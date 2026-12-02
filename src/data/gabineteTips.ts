import { GabineteTab } from '../types/game';

export interface GabineteTipItem {
  label: string;
  text: string;
}

export interface GabineteTutorial {
  tab: GabineteTab;
  kicker: string;
  title: string;
  summary: string;
  points: GabineteTipItem[];
  fiscalRule: string;
}

export const GABINETE_TUTORIALS: Record<GabineteTab, GabineteTutorial> = {
  loa: {
    tab: 'loa',
    kicker: 'Dica de Jogo · Execução Orçamentária (LOA & LRF)',
    title: 'Entenda a Cascata da LOA e o Efeito Bola de Neve',
    summary:
      'A LOA mostra quanto realmente sobra no caixa após pagar folha, custeio e obrigações legais.',
    points: [
      {
        label: '01. Custeio Permanente',
        text: 'Cada obra concluída no mapa consome caixa na inauguração e cria despesa mensal fixa de pessoal e manutenção nos meses seguintes.',
      },
      {
        label: '02. Travas da LRF (Pessoal / RCL)',
        text: 'Em 48,6% surge Alerta do TCE; em 51,3% (Prudencial) reajustes e concursos são bloqueados; acima de 54% (Máximo) o crédito trava e há risco de rejeição de contas.',
      },
      {
        label: '03. Mínimos Constitucionais',
        text: 'Encerre cada ano aplicando ao menos 15% em Saúde e 25% em Educação para obter aprovação das contas no Tribunal de Contas.',
      },
    ],
    fiscalRule:
      'Para abrir folga na LRF, atraia casas, comércios e indústrias (que elevam IPTU, ISS e ICMS) antes de construir grandes hospitais.',
  },
  ppa: {
    tab: 'ppa',
    kicker: 'Dica de Jogo · Plano Plurianual (PPA · Planejado vs. Improviso)',
    title: 'Por que Planejar suas Obras no PPA do Ano 1 Compensa Muito',
    summary:
      'No Ano 1 você executa o PPA herdado da gestão anterior enquanto elabora o Novo PPA (metas físicas e programas) que vigorará nos Anos 2, 3 e 4.',
    points: [
      {
        label: '01. Planejado no PPA (100% + Bônus)',
        text: 'Obras e programas com meta física disponível no PPA custam 100% do valor base, são executados na hora sem nova lei e dão +2% de Aprovação Popular por meta cumprida.',
      },
      {
        label: '02. Improviso Fora do PPA (+35% e Lei)',
        text: 'Construir sem meta prevista exige aprovar um Projeto de Lei de Crédito Especial na Câmara, custa 135% (+35% emergencial), desgasta o Apoio na Câmara (-5%) e gera alerta no TCE.',
      },
      {
        label: '03. Validação Fiscal e Votação no Ano 1',
        text: 'Seu Novo PPA não pode ultrapassar em mais de 15% a projeção de investimentos quadrienal. Quanto maior sua Popularidade (≥65%) e Apoio na Câmara, maior a chance de aprovação.',
      },
    ],
    fiscalRule:
      'Elabore e aprove o Novo PPA antes de dezembro do Ano 1 para não cair em plano emergencial restrito no Ano 2 e evitar sobrecustos de +35% no resto do mandato.',
  },
  ldo: {
    tab: 'ldo',
    kicker: 'Dica de Jogo · Lei de Diretrizes Orçamentárias (LDO) e Governabilidade',
    title: 'As 7 Decisões da LDO e a Força Política na Câmara',
    summary:
      'A LDO conecta o PPA ao orçamento anual e é sua principal ferramenta para negociar governabilidade com os vereadores.',
    points: [
      {
        label: '01. Popularidade Move a Câmara',
        text: 'Com Aprovação ≥65% (Prefeito Popular) você ganha +15% nas votações e metade do desgaste. Abaixo de 45% (Impopular), perde -2%/mês na Câmara, -20% em votações e sofre rigor em dobro do TCE.',
      },
      {
        label: '02. Emendas Impositivas como Resgate',
        text: 'Se a popularidade cair, elevar Emendas Impositivas (1,8% a 2,0% da RCL) recupera apoio mensal na Câmara, ao custo de reduzir a margem livre da LOA.',
      },
      {
        label: '03. Contingenciamento, Pessoal e Tributos',
        text: 'Proteja Saúde/Educação na fila de cortes, lembre que vetar Concurso deixa novos prédios com 55% de equipe e sempre compense incentivos de ISS (Art. 14 LRF).',
      },
    ],
    fiscalRule:
      'Alterar a LDO imediatamente (especialmente com atualização de IPTU) passa por votação na Câmara — mantenha Popularidade ou Emendas altas antes de propor tributos.',
  },
  politicas: {
    tab: 'politicas',
    kicker: 'Dica de Jogo · Programas Finalísticos e Políticas Contínuas',
    title: 'Saúde (15%), Educação (25%) e Políticas Contínuas com 3 Intensidades',
    summary:
      'Programas contínuos elevam a qualidade de vida e permitem cumprir os pisos constitucionais mesmo nos anos sem grandes obras físicas.',
    points: [
      {
        label: '01. Pisos de 15% (Saúde) e 25% (Educação)',
        text: 'Os 6 programas finalísticos de Saúde e Educação computam 100% nos mínimos constitucionais. Ajuste a intensidade (Básico, Intermediário ou Pleno) para calibrar o % exato na LOA.',
      },
      {
        label: '02. Prevenção de Crises e Economia',
        text: 'Vigilância Epidemiológica reduz drasticamente o risco de surtos sanitários, enquanto Segurança, Qualificação e Cultura aceleram comércio, ISS e sua Popularidade.',
      },
      {
        label: '03. No PPA (100%) vs. Crédito Especial (+35%)',
        text: 'Programas previstos no PPA entram pelo valor base; fora do PPA exigem Crédito Especial (+35%). Fique atento à folha mensal (LRF) e suspenda ou reduza o nível se necessário.',
      },
    ],
    fiscalRule:
      'Use os níveis Básico, Intermediário e Pleno nos programas de Saúde e Educação para fechar o ano acima de 15% e 25% sem precisar construir um Hospital ou Complexo caro demais para a LRF.',
  },
};
