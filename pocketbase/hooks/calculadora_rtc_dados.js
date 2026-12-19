// Proxy das consultas de dados abertos da Calculadora de Tributos da Receita
// Federal (CBS/IBS/IS) — Reforma Tributária do Consumo.
//
// Mesmo motivo do calculadora_rtc_calcular.js: a API oficial
// (https://consumo.tributos.gov.br/servico/calcular-tributos-consumo/api) não
// envia cabeçalho CORS, então o navegador não pode chamá-la direto.
//
// A lista de recursos é FECHADA de propósito: este hook monta a URL a partir de
// um nome conhecido, nunca repassa uma URL recebida do cliente. Assim o portal
// não vira proxy aberto para a internet.
//
// ATENÇÃO (padrão do PocketBase v0.36): toda a lógica fica INLINE dentro do
// callback.
routerAdd('GET', '/backend/v1/calculadora-rtc/dados', (e) => {
  const base =
    'https://consumo.tributos.gov.br/servico/calcular-tributos-consumo/api/calculadora'

  const q = e.request.url.query()
  const recurso = String(q.get('recurso') || '')
  const data = String(q.get('data') || '')
  const codigoUf = String(q.get('codigoUf') || '')
  const codigoMunicipio = String(q.get('codigoMunicipio') || '')
  const siglaUf = String(q.get('siglaUf') || '')

  // Data no formato AAAA-MM-DD; sem ela o motor responde 400.
  const dataOk = /^\d{4}-\d{2}-\d{2}$/.test(data)
  const precisaData = [
    'cst-cbs-ibs',
    'classificacoes',
    'aliquota-uniao',
    'aliquota-uf',
    'aliquota-municipio',
  ].indexOf(recurso) !== -1

  if (precisaData && !dataOk) {
    return e.json(400, { erro: 'Informe a data no formato AAAA-MM-DD.' })
  }

  let url = ''
  if (recurso === 'versao') {
    url = base + '/dados-abertos/versao'
  } else if (recurso === 'ufs') {
    url = base + '/dados-abertos/ufs'
  } else if (recurso === 'municipios') {
    if (!/^[A-Z]{2}$/.test(siglaUf)) {
      return e.json(400, { erro: 'Informe a sigla da UF.' })
    }
    url = base + '/dados-abertos/ufs/municipios?siglaUf=' + encodeURIComponent(siglaUf)
  } else if (recurso === 'ncm') {
    const ncm = String(q.get('ncm') || '')
    if (!/^\d{8}$/.test(ncm)) {
      return e.json(400, { erro: 'Informe o NCM com 8 dígitos.' })
    }
    url = base + '/dados-abertos/ncm?ncm=' + encodeURIComponent(ncm)
  } else if (recurso === 'cst-cbs-ibs') {
    url =
      base + '/dados-abertos/situacoes-tributarias/cbs-ibs?data=' + encodeURIComponent(data)
  } else if (recurso === 'classificacoes') {
    url =
      base + '/dados-abertos/classificacoes-tributarias/cbs-ibs?data=' + encodeURIComponent(data)
  } else if (recurso === 'aliquota-uniao') {
    url = base + '/dados-abertos/aliquota-uniao?data=' + encodeURIComponent(data)
  } else if (recurso === 'aliquota-uf') {
    if (!/^\d{2}$/.test(codigoUf)) {
      return e.json(400, { erro: 'Informe o código IBGE da UF (2 dígitos).' })
    }
    url =
      base +
      '/dados-abertos/aliquota-uf?codigoUf=' +
      encodeURIComponent(codigoUf) +
      '&data=' +
      encodeURIComponent(data)
  } else if (recurso === 'aliquota-municipio') {
    if (!/^\d{7}$/.test(codigoMunicipio)) {
      return e.json(400, { erro: 'Informe o código IBGE do município (7 dígitos).' })
    }
    url =
      base +
      '/dados-abertos/aliquota-municipio?codigoMunicipio=' +
      encodeURIComponent(codigoMunicipio) +
      '&data=' +
      encodeURIComponent(data)
  } else {
    return e.json(400, { erro: 'Recurso não suportado: ' + recurso })
  }

  let res = null
  try {
    res = $http.send({
      url: url,
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'PortalConsultoriaEconomica/1.0',
      },
      timeout: 25,
    })
  } catch (err) {
    $app
      .logger()
      .error('calculadora-rtc/dados: falha ao consultar a Receita', 'erro', String(err))
    return e.json(502, {
      erro: 'Não foi possível consultar as tabelas oficiais agora.',
    })
  }

  const status = res ? res.statusCode : 0
  if (!status) {
    return e.json(502, { erro: 'Sem resposta das tabelas oficiais.' })
  }

  // 404 é resposta legítima aqui: significa "não há alíquota publicada para
  // esta data" (é o caso de qualquer data a partir de 2027 hoje). A tela
  // precisa saber disso para pedir a alíquota ao usuário em vez de quebrar.
  return e.json(status === 200 ? 200 : status, {
    status: status,
    dados: res ? res.json : null,
  })
})
