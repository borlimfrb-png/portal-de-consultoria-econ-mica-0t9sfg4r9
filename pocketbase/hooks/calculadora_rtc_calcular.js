// Proxy do motor oficial de cálculo da Reforma Tributária do Consumo
// (CBS/IBS/IS) da Receita Federal.
//
// A API oficial (consumo.tributos.gov.br) não envia cabeçalho CORS, então o
// navegador não pode chamá-la direto. O portal fala com esta rota, de mesma
// origem, e esta repassa a operação ao motor oficial. Nada é gravado.
routerAdd('POST', '/backend/v1/calculadora-rtc/calcular', (e) => {
  const base = 'https://consumo.tributos.gov.br/servico/calcular-tributos-consumo/api/calculadora'

  let corpo = null
  try {
    corpo = e.requestInfo().body || {}
  } catch (err) {
    return e.json(400, { erro: 'Corpo da requisicao ilegivel.' })
  }

  const operacao = corpo.operacao
  if (!operacao || typeof operacao !== 'object' || !Array.isArray(operacao.itens)) {
    return e.json(400, { erro: 'Informe a operacao com a lista de itens.' })
  }
  if (operacao.itens.length === 0 || operacao.itens.length > 200) {
    return e.json(400, { erro: 'A operacao precisa de 1 a 200 itens.' })
  }

  const modo = corpo.modo === 'regime-geral' ? 'regime-geral' : 'observabilidade'
  const url =
    modo === 'regime-geral' ? base + '/regime-geral' : base + '/observabilidade/regime-geral'

  let res = null
  try {
    res = $http.send({
      url: url,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(operacao),
      timeout: 40,
    })
  } catch (err) {
    return e.json(502, { erro: 'O motor de calculo da Receita nao respondeu.' })
  }

  const status = res ? res.statusCode : 0
  if (!status) {
    return e.json(502, { erro: 'Sem resposta do motor de calculo da Receita.' })
  }

  return e.json(status, {
    modo: modo,
    status: status,
    resultado: res ? res.json : null,
  })
})
