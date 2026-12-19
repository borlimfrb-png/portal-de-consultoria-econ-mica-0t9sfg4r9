// Proxy do motor oficial de cálculo da Reforma Tributária do Consumo (CBS/IBS/IS).
//
// POR QUE ESTE ARQUIVO EXISTE
// ---------------------------
// A Calculadora de Tributos da Receita Federal é um componente que roda no
// ambiente de quem consome. A instância pública de produção restrita responde
// em https://consumo.tributos.gov.br/servico/calcular-tributos-consumo/api e
// foi validada em 19/12/2026 (cálculo de CBS/IBS, tabelas de CST e
// cClassTrib, alíquotas de referência e erros por item).
//
// Essa API NÃO envia cabeçalho Access-Control-Allow-Origin. Chamada direto do
// navegador, o fetch é bloqueado pelo CORS. Por isso o portal fala com o
// próprio backend (mesma origem), e este hook repassa a chamada ao motor
// oficial. O navegador nunca vê a URL da Receita.
//
// ESCOPO: só cálculo. Nada é gravado, nada é cacheado e nenhum dado do portal
// sai daqui — o corpo recebido é apenas repassado ao motor da Receita.
//
// ATENÇÃO (padrão do PocketBase v0.36): toda a lógica fica INLINE dentro do
// callback. Funções declaradas no topo do arquivo não existem no contexto em
// que o routerAdd roda.
routerAdd('POST', '/backend/v1/calculadora-rtc/calcular', (e) => {
  const base =
    'https://consumo.tributos.gov.br/servico/calcular-tributos-consumo/api/calculadora'

  let corpo = null
  try {
    corpo = e.requestInfo().body || {}
  } catch (err) {
    return e.json(400, { erro: 'Corpo da requisição ilegível.' })
  }

  const operacao = corpo.operacao
  if (!operacao || typeof operacao !== 'object' || !Array.isArray(operacao.itens)) {
    return e.json(400, { erro: 'Informe a operação com a lista de itens.' })
  }
  if (operacao.itens.length === 0 || operacao.itens.length > 200) {
    return e.json(400, { erro: 'A operação precisa de 1 a 200 itens.' })
  }

  // observabilidade (padrão) devolve erro por item sem derrubar a operação
  // inteira; regime-geral interrompe no primeiro erro.
  const modo = corpo.modo === 'regime-geral' ? 'regime-geral' : 'observabilidade'
  const url =
    modo === 'regime-geral'
      ? base + '/regime-geral'
      : base + '/observabilidade/regime-geral'

  let res = null
  try {
    res = $http.send({
      url: url,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'PortalConsultoriaEconomica/1.0',
      },
      body: JSON.stringify(operacao),
      timeout: 40,
    })
  } catch (err) {
    $app
      .logger()
      .error('calculadora-rtc: falha ao chamar o motor da Receita', 'erro', String(err))
    return e.json(502, {
      erro: 'O motor de cálculo da Receita não respondeu.',
      detalhe: 'Tente novamente em instantes. Se persistir, a instância oficial pode estar em manutenção.',
    })
  }

  const status = res ? res.statusCode : 0
  const dados = res ? res.json : null

  if (!status) {
    return e.json(502, { erro: 'Sem resposta do motor de cálculo da Receita.' })
  }

  // 200 = cálculo feito (mesmo quando há erros por item, eles vêm no corpo).
  // 4xx/5xx = problema de entrada ou do serviço; devolvemos o corpo original
  // para a tela conseguir explicar o que houve.
  return e.json(status === 200 ? 200 : status, {
    modo: modo,
    status: status,
    resultado: dados,
  })
})
