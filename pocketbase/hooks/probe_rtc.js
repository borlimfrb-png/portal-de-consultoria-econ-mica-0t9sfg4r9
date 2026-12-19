routerAdd('POST', '/backend/v1/probe-rtc', (e) => {
  let corpo = null
  try {
    corpo = e.requestInfo().body || {}
  } catch (err) {
    return e.json(400, { erro: 'corpo ilegivel' })
  }
  let res = null
  try {
    res = $http.send({
      url: 'https://consumo.tributos.gov.br/servico/calcular-tributos-consumo/api/calculadora/dados-abertos/versao',
      method: 'GET',
      headers: { Accept: 'application/json' },
      timeout: 25,
    })
  } catch (err) {
    return e.json(502, { erro: String(err), recebido: corpo })
  }
  return e.json(200, { status: res ? res.statusCode : 0, dados: res ? res.json : null })
})
