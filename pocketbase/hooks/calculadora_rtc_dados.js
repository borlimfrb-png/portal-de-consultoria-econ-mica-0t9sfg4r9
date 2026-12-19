// Proxy das consultas de dados abertos da Calculadora de Tributos da Receita
// Federal (CBS/IBS/IS) — Reforma Tributária do Consumo.
//
// A API oficial (consumo.tributos.gov.br) não envia cabeçalho CORS, então o
// navegador não pode chamá-la direto; o portal fala com esta rota, de mesma
// origem, e esta repassa a consulta. A lista de recursos é FECHADA: a URL é
// montada aqui a partir de um nome conhecido, nunca recebida do cliente.
routerAdd('GET', '/backend/v1/calculadora-rtc/dados', (e) => {
  const base = 'https://consumo.tributos.gov.br/servico/calcular-tributos-consumo/api/calculadora'
  const q = e.request.url.query()
  const recurso = String(q.get('recurso') || '')
  const data = String(q.get('data') || '')
  const codigoUf = String(q.get('codigoUf') || '')
  const codigoMunicipio = String(q.get('codigoMunicipio') || '')
  const siglaUf = String(q.get('siglaUf') || '')
  const ncm = String(q.get('ncm') || '')

  let url = ''
  if (recurso === 'versao') {
    url = base + '/dados-abertos/versao'
  } else if (recurso === 'ufs') {
    url = base + '/dados-abertos/ufs'
  } else if (recurso === 'municipios') {
    if (siglaUf.length !== 2) {
      return e.json(400, { erro: 'Informe a sigla da UF.' })
    }
    url = base + '/dados-abertos/ufs/municipios?siglaUf=' + siglaUf
  } else if (recurso === 'cst-cbs-ibs') {
    url = base + '/dados-abertos/situacoes-tributarias/cbs-ibs?data=' + data
  } else if (recurso === 'classificacoes') {
    url = base + '/dados-abertos/classificacoes-tributarias/cbs-ibs?data=' + data
  } else if (recurso === 'aliquota-uniao') {
    url = base + '/dados-abertos/aliquota-uniao?data=' + data
  } else if (recurso === 'aliquota-uf') {
    if (codigoUf.length !== 2) {
      return e.json(400, { erro: 'Informe o codigo IBGE da UF.' })
    }
    url = base + '/dados-abertos/aliquota-uf?codigoUf=' + codigoUf + '&data=' + data
  } else if (recurso === 'aliquota-municipio') {
    if (codigoMunicipio.length !== 7) {
      return e.json(400, { erro: 'Informe o codigo IBGE do municipio.' })
    }
    url =
      base +
      '/dados-abertos/aliquota-municipio?codigoMunicipio=' +
      codigoMunicipio +
      '&data=' +
      data
  } else if (recurso === 'ncm') {
    if (ncm.length !== 8) {
      return e.json(400, { erro: 'Informe o NCM com 8 digitos.' })
    }
    url = base + '/dados-abertos/ncm?ncm=' + ncm
  } else {
    return e.json(400, { erro: 'Recurso nao suportado: ' + recurso })
  }

  let res = null
  try {
    res = $http.send({
      url: url,
      method: 'GET',
      headers: { Accept: 'application/json' },
      timeout: 25,
    })
  } catch (err) {
    return e.json(502, { erro: 'Falha ao consultar as tabelas oficiais.' })
  }

  const status = res ? res.statusCode : 0
  return e.json(status === 200 ? 200 : status, {
    status: status,
    dados: res ? res.json : null,
  })
})
