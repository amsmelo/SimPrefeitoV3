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
    kicker: 'Dica de Jogo · Plano Plurianual (PPA · 4 Anos)',
    title: 'Sem Saldo no PPA, Nenhuma Obra Pode Ser Iniciada',
    summary:
      'O PPA organiza o limite de investimentos do seu mandato inteiro em 8 dimensões estratégicas.',
    points: [
      {
        label: '01. Regra de Bloqueio',
        text: 'Mesmo com dinheiro em caixa, o sistema impede novas obras ou políticas públicas se o teto da respectiva dimensão do PPA estiver esgotado.',
      },
      {
        label: '02. Planejamento Equilibrado',
        text: 'Saneamento, Energia e Mobilidade destravam o crescimento privado que financia Saúde, Educação, Segurança e Social.',
      },
      {
        label: '03. Remanejamento na Câmara',
        text: 'Use o formulário abaixo para transferir dotação de dimensões com sobra para áreas prioritárias (exige ao menos 35% de apoio na Câmara).',
      },
    ],
    fiscalRule:
      'Cada remanejamento consome 2 pontos de apoio político na Câmara — planeje transferências maiores de uma só vez.',
  },
  ldo: {
    tab: 'ldo',
    kicker: 'Dica de Jogo · Lei de Diretrizes Orçamentárias (LDO)',
    title: 'Como as 7 Decisões da LDO Moldam o Ano Fiscal',
    summary:
      'A LDO conecta o plano de 4 anos (PPA) ao orçamento anual (LOA), definindo regras fiscais e de pessoal.',
    points: [
      {
        label: '01. Contingenciamento e Prioridades',
        text: 'Se a receita frustrar, o corte segue sua ordem da fila. Deixe Saúde e Educação por último para não descumprir os mínimos constitucionais.',
      },
      {
        label: '02. Concurso Público e Equipes',
        text: 'Vetar Concurso Público segura a folha, mas faz novos hospitais, UPAs e escolas operarem com déficit de equipe (55% da capacidade).',
      },
      {
        label: '03. Tributos e Câmara Municipal',
        text: 'Atualizar a PGV do IPTU (+24%) alivia a LRF com leve custo popular; incentivo de ISS exige medida de compensação (Art. 14 LRF); emendas ampliam apoio na Câmara.',
      },
    ],
    fiscalRule:
      'Suas alterações valem automaticamente na virada do ano ou imediatamente ao clicar em "Sancionar LDO Agora" (exige 40% de apoio na Câmara).',
  },
  politicas: {
    tab: 'politicas',
    kicker: 'Dica de Jogo · Políticas Públicas Contínuas',
    title: 'Programas de Segurança e Social sem Ocupar Terreno',
    summary:
      'Nem toda política pública é uma obra física: programas contínuos melhoram a cidade diretamente pelo orçamento.',
    points: [
      {
        label: '01. Impacto na Economia Privada',
        text: 'Qualificação Profissional, Sala do Empreendedor e Guarda Municipal aceleram a evolução de comércios e indústrias, ampliando a arrecadação de ISS.',
      },
      {
        label: '02. Consumo no PPA e na LRF',
        text: 'A implantação usa saldo das dimensões Segurança ou Social no PPA e acrescenta custeio e folha mensais permanentes.',
      },
      {
        label: '03. Gestão Flexível',
        text: 'Caso a LRF se aproxime de 51,3%, você pode suspender temporariamente um programa para aliviar a folha de pessoal.',
      },
    ],
    fiscalRule:
      'Combine programas de geração de emprego com boa cobertura de energia e água para maximizar a receita própria.',
  },
};
