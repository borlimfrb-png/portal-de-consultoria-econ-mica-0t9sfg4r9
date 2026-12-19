export interface RadFaq {
  q: string
  a: string
}

export interface RadPilarDetalhe {
  id: string
  numero: string
  titulo: string
  subtitulo: string
  paragrafos: string[]
  destaques: string[]
}

/**
 * Conteúdo verificado em fontes técnicas de novembro/2026 sobre o RAD —
 * Recolhimento pelo Adquirente (art. 36 da LC 214/2025).
 */

export const RAD_CAPUT_ART36 =
  'O adquirente de bens ou de serviços que seja contribuinte do IBS e da CBS pelo regime regular poderá pagar o IBS e a CBS incidentes sobre a operação caso o pagamento ao fornecedor seja efetuado mediante a utilização de instrumento de pagamento que não permita a segregação e o recolhimento nos termos dos arts. 32 e 33 desta Lei Complementar.'

export const RAD_PILARES: RadPilarDetalhe[] = [
  {
    id: 'o-que-e',
    numero: '01',
    titulo: 'O que é o RAD',
    subtitulo:
      'Recolhimento pelo Adquirente — uma modalidade de extinção do débito, não um tributo novo',
    paragrafos: [
      'O RAD (Recolhimento pelo Adquirente) é a modalidade prevista no art. 36 da Lei Complementar 214/2025 pela qual o COMPRADOR de bens ou serviços recolhe diretamente ao Fisco o IBS e a CBS incidentes sobre a compra que realizou, em lugar do fornecedor. Uma das modalidades de extinção do débito previstas no art. 27 da mesma lei.',
      'Atenção ao enquadramento: o RAD não é um tributo novo, não é responsabilidade por substituição tributária e não é retenção na fonte. É apenas uma das formas de extinguir o débito do IBS/CBS daquela operação. A sigla "RAD" não consta do texto legal — consolidou-se na comunicação oficial da Receita Federal e no mercado.',
      'Importante: o adquirente que recolhe NÃO se torna sujeito passivo da obrigação principal e não responde por débitos do fornecedor em outras operações. O recolhimento alcança exclusivamente os débitos ainda não extintos daquela compra específica.',
    ],
    destaques: [
      'Quem paga é o adquirente — a lei fala em "pagar", não em "reter" nem em "responsabilidade"',
      'O recolhimento é limitado aos débitos daquela operação — não atinge dívidas do fornecedor em outras notas',
    ],
  },
  {
    id: 'quando-cabe',
    numero: '02',
    titulo: 'Quando cabe — duas condições cumulativas',
    subtitulo: 'As duas exigências do caput do art. 36, somadas ao caráter facultativo',
    paragrafos: [
      'O RAD cabe quando duas condições estão presentes AO MESMO TEMPO:',
      '(a) O adquirente é contribuinte do IBS e da CBS pelo regime regular — ou seja, não se aplica a consumidores finais pessoas físicas, nem a optantes pelo Simples Nacional que recolham dentro do DAS, nem a entes sem o caráter de contribuinte.',
      '(b) O pagamento ao fornecedor é feito por instrumento de pagamento que NÃO permita a segregação e o recolhimento pelo split payment (arts. 32 e 33 da LC 214/2025). A hipótese típica é o pagamento em dinheiro (espécie). Também se enquadram a compensação entre as partes e o encontro de contas.',
      'Se a mesma compra é paga por mais de um instrumento, a análise é feita POR TRANSAÇÃO DE PAGAMENTO: uma mesma nota fiscal pode ter parte do débito extinta por split payment (na parcela paga por instrumento segregável) e parte extinta por RAD (na parcela paga por instrumento não segregável).',
      'O RAD é OPCIONAL: a lei faculta o recolhimento, não o impõe. Não exercer a opção não é infração. O § 1º do art. 36 diz que a opção "será exercida exclusivamente mediante o recolhimento" — não há adesão, portal, credenciamento ou prazo especial: recolher é o próprio ato de optar.',
    ],
    destaques: [
      'Contribuinte pelo regime regular + instrumento de pagamento não segregável = RAD possível',
      'Pagamento misto: análise transação a transação, dentro da mesma nota',
    ],
  },
  {
    id: 'credito',
    numero: '03',
    titulo: 'Por que o RAD garante o crédito (art. 47)',
    subtitulo: 'No regime regular, crédito se apropria quando o débito da operação é extinto',
    paragrafos: [
      'No regime regular de IBS/CBS, o crédito se apropria quando o débito da operação em que se é adquirente é extinto (art. 27) — lógica que inverte a tradicional do PIS/Cofins: não basta a aquisição documentada, é preciso que o tributo da operação esteja efetivamente extinto.',
      'Sem o RAD, o crédito do comprador fica refém da conduta do fornecedor — que pode apurar corretamente e não recolher. Com o RAD, a extinção do débito vincula-se à própria operação (art. 27, parágrafo único, II) e o crédito deixa de ser uma expectativa sobre o comportamento de um terceiro.',
      'LIMITE IMPORTANTE: o RAD não torna creditável o que a lei não permite creditar. Ele não dispensa a idoneidade do documento fiscal, a vinculação da compra à atividade econômica da empresa nem a ausência de vedação legal — uma aquisição para uso e consumo pessoal, por exemplo, continua sem direito a crédito, mesmo recolhida via RAD.',
      'Nota transitória: enquanto o split payment e o RAD não estiverem plenamente implementados, o art. 48 da LC 214/2025 DISPENSA a exigência de extinção do débito e o crédito passa a depender apenas do destaque correto no documento fiscal. É uma dispensa transitória, que cessa à medida que os mecanismos de recolhimento vão entrando em operação.',
    ],
    destaques: [
      'Crédito no regime regular = débito da operação extinto (art. 27) — o RAD garante essa extinção',
      'O RAD não "credita o não-creditável": documento fiscal idôneo e vinculação à atividade seguem exigidos',
    ],
  },
  {
    id: 'excedente',
    numero: '04',
    titulo: 'Excedente e conciliação',
    subtitulo: 'Destinação exclusiva e devolução do excedente em até 3 dias úteis (art. 36, § 3º)',
    paragrafos: [
      'O valor recolhido pelo adquirente destina-se exclusivamente aos débitos ainda não extintos daquela operação. Se o recolhimento superar o débito, o EXCEDENTE é devolvido ao FORNECEDOR em até 3 dias úteis (art. 36, § 3º).',
      'Ponto de atenção contábil e financeiro: o fornecedor recebe do comprador apenas o valor líquido do tributo e, dias depois, pode receber o excedente diretamente do Fisco. O risco operacional é a baixa duplicada da mesma receita — primeiro como recebimento líquido, depois como "entrada extra" do Fisco — quando o fluxo não é conciliado.',
      'A recomendação prática é tratar a conciliação entre documento fiscal, recolhimento e contas a pagar como controle de risco formal, feita no nível da transação (por nota fiscal), com rastreabilidade do que foi pago ao fornecedor, do que foi recolhido ao Fisco e do que foi devolvido como excedente.',
    ],
    destaques: [
      'Excedente volta para o FORNECEDOR em até 3 dias úteis — nunca para o adquirente',
      'Conciliação documento fiscal × recolhimento × contas a pagar no nível da transação',
    ],
  },
  {
    id: 'contrato',
    numero: '05',
    titulo: 'O RAD precisa estar previsto no contrato',
    subtitulo:
      'O ponto que a divulgação costuma omitir: recolher não autoriza reter unilateralmente',
    paragrafos: [
      'O art. 36 autoriza o RECOLHIMENTO do tributo ao Fisco — não autoriza a RETENÇÃO unilateral de parte do preço do fornecedor. Pagar ao fornecedor somente o valor líquido, por decisão unilateral do comprador, é pagamento parcial: pelos arts. 313 e 314 do Código Civil, o credor não é obrigado a receber prestação diversa da que lhe é devida nem prestação por partes — com risco de caracterização de mora do devedor.',
      'A alternativa segura é pactuar o RAD em cláusula específica (no contrato de fornecimento, no pedido de compra ou nas condições gerais) definindo, no mínimo:',
    ],
    destaques: [
      'as hipóteses em que o adquirente recolherá o IBS/CBS da operação;',
      'como e em que prazo o adquirente comprovará o recolhimento ao fornecedor;',
      'a quitação integral do preço com o líquido + a prova do recolhimento;',
      'o tratamento do excedente devolvido pelo Fisco ao fornecedor;',
      'a consequência do descumprimento da cláusula;',
      'e, em operações recorrentes, quem suporta o custo financeiro do descasamento de caixa.',
    ],
  },
  {
    id: 'calendario',
    numero: '06',
    titulo: 'Quando entra em operação (calendário)',
    subtitulo:
      'Disponibilidade técnica da Receita Federal ≠ obrigatoriedade — atos do Comitê Gestor complementam',
    paragrafos: [
      'O RAD está em vigor desde a publicação da LC 214/2025, mas a sua operação depende de sistemas. A Receita Federal publicou em 14/09/2026 a documentação técnica das APIs de apuração da CBS, prevendo consulta aos recolhimentos pelo adquirente para o início de novembro/2026 e emissão de DARF para o RAD no final de novembro/2026, em produção restrita e beta.',
      'Na coletiva de 11/11/2026, a Receita Federal abriu o módulo do RAD a todas as empresas e o apresentou como caminho para garantir o crédito em janeiro/2027 sem depender da conduta do fornecedor, enquanto o split payment não está plenamente disponível.',
      'Disponibilidade técnica NÃO é obrigatoriedade: a operação plena depende dos atos conjuntos do Comitê Gestor do IBS e da Receita Federal. A apuração efetiva da CBS começa em janeiro de 2027 — é a data que concentra o interesse prático das empresas no mecanismo.',
    ],
    destaques: [
      '14/09/2026 — documentação técnica das APIs de apuração da CBS publicada pela Receita',
      'Nov/2026 — consulta aos recolhimentos pelo adquirente; final de nov/2026 — DARF do RAD (produção restrita/beta)',
      'Jan/2027 — início da apuração efetiva da CBS',
    ],
  },
]

export const RAD_COMPARATIVO: { aspecto: string; rad: string; split: string }[] = [
  {
    aspecto: 'Base legal',
    rad: 'Art. 36 da LC 214/2025',
    split: 'Arts. 31 a 35 da LC 214/2025',
  },
  {
    aspecto: 'Quem recolhe',
    rad: 'O próprio comprador (adquirente)',
    split: 'O prestador de serviços de pagamento (banco, fintech, arranjo)',
  },
  {
    aspecto: 'Pressuposto',
    rad: 'Instrumento de pagamento que NÃO permite a segregação',
    split: 'Instrumento de pagamento que PERMITE a segregação',
  },
  {
    aspecto: 'Adesão',
    rad: 'Opcional — adquirente do regime regular',
    split: 'Regra, conforme a implantação dos mecanismos',
  },
  {
    aspecto: 'Efeito sobre o crédito',
    rad: 'Extingue o débito da operação — viabiliza o crédito do adquirente',
    split: 'Extingue o débito da operação — viabiliza o crédito do adquirente',
  },
  {
    aspecto: 'Excedente',
    rad: 'Devolver ao fornecedor em até 3 dias úteis',
    split: 'Devolver ao fornecedor em até 3 dias úteis',
  },
]

export const RAD_FAQ: RadFaq[] = [
  {
    q: 'O que é o RAD?',
    a: 'É o Recolhimento pelo Adquirente: modalidade do art. 36 da LC 214/2025 em que o COMPRADOR paga diretamente ao Fisco o IBS e a CBS da operação que realizou, em lugar do fornecedor. Não é tributo novo nem retenção na fonte — é uma das modalidades de extinção do débito do art. 27. A sigla não consta da lei; consolidou-se na comunicação da Receita Federal e no mercado.',
  },
  {
    q: 'Quando o comprador pode recolher pelo RAD?',
    a: 'Quando as duas condições do caput do art. 36 se somam: (a) o comprador é contribuinte do IBS/CBS pelo regime regular e (b) o pagamento ao fornecedor é feito por instrumento que não permite a segregação e o recolhimento pelo split payment — o caso típico é o pagamento em dinheiro, além da compensação e do encontro de contas. Se houver mais de um instrumento, a análise é feita transação de pagamento a transação.',
  },
  {
    q: 'O RAD é obrigatório?',
    a: 'Não. A lei faculta o recolhimento pelo adquirente. A opção é exercida exclusivamente mediante o recolhimento (art. 36, § 1º) — não há adesão, portal ou prazo; recolher é o próprio ato de optar. Não exercer a opção não é infração.',
  },
  {
    q: 'O RAD garante o crédito do IBS/CBS ao comprador?',
    a: 'Em regra, sim: no regime regular o crédito se apropria quando o débito da operação é extinto (art. 27) e o RAD prova essa extinção. Mas o RAD não torna creditável o que a lei não permite creditar — seguem exigidos documento fiscal idôneo, vinculação à atividade econômica e ausência de vedação legal (uso e consumo pessoal continua sem crédito). Enquanto os mecanismos não estão plenamente implementados, o art. 48 dispensa transitoriamente a exigência e o crédito depende do destaque no documento fiscal.',
  },
  {
    q: 'Qual é a diferença entre RAD e split payment?',
    a: 'Quem recolhe. No split payment (arts. 31 a 35) é o prestador de serviços de pagamento quem separa e recolhe o tributo, quando o instrumento PERMITE a segregação — é a regra conforme a implantação. No RAD (art. 36) é o próprio comprador quem recolhe, quando o instrumento NÃO permite a segregação — e a opção é facultativa. Ambos extinguem o débito da operação, ambos devolvem o excedente em 3 dias úteis. Atenção: o procedimento simplificado de split payment (art. 33, § 7º, II) NÃO gera crédito ao adquirente, ao contrário do RAD. Os dois mecanismos não competem: respondem a situações distintas.',
  },
  {
    q: 'O comprador pode descontar o tributo do preço sem acordo?',
    a: 'Não. O art. 36 autoriza o recolhimento ao Fisco, não a retenção unilateral de parte do preço. Pagar ao fornecedor só o líquido, sem pactuação, é pagamento parcial — o credor não é obrigado a receber por partes (arts. 313 e 314 do Código Civil) e há risco de mora. O caminho é a cláusula contratual que preveja hipóteses, comprovação, quitação integral, excedente e consequências do descumprimento.',
  },
  {
    q: 'Quando o RAD começa a funcionar na prática?',
    a: 'Está em vigor desde a LC 214/2025, mas depende de sistemas. A Receita Federal publicou a documentação técnica em 14/09/2026; a consulta aos recolhimentos pelo adquirente ficou prevista para o início de novembro/2026 e a emissão de DARF para o RAD, no final de novembro/2026, em produção restrita e beta. Na coletiva de 11/11/2026, o módulo foi aberto a todas as empresas. A apuração efetiva da CBS começa em janeiro de 2027; a operação plena depende dos atos conjuntos do Comitê Gestor e da Receita.',
  },
]
