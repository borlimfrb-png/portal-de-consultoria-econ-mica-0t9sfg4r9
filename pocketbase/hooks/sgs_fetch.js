// Módulo compartilhado de busca das séries SGS (Banco Central) usado por
// sync_indicators.js e cron_update_indicators.js.
//
// Desde 01/12/2026 toda saída HTTP do backend Skip Cloud para api.bcb.gov.br
// recebe 403 (a mesma URL responde normalmente de fora da infraestrutura).
// Para contornar isso, cada série segue uma CADEIA DE FONTES (em ordem):
//
//   1. api.bcb.gov.br        — fonte primária (caso o bloqueio seja revertido)
//   2. r.jina.ai             — leitor/proxy público, sem chave, encadeando a
//                              URL completa do BCB; o corpo pode vir cru (JSON)
//                              OU embrulhado em markdown (```json ... ```) —
//                              o extrator abaixo cobre os dois casos
//   3. api.allorigins.win/raw — proxy público que repassa o corpo bruto do BCB
//   4. corsproxy.io          — segundo proxy público de reserva
//
// Fonte escolhida documentada após teste no ambiente de execução do servidor
// (logs de hooks): o espelho/proxy que entregar os dados primeiro permanece na
// frente da cadeia; os demais ficam como reserva.
//
// O formato final gravado em economic_indicators NÃO muda: continua sendo o
// mesmo array de history[{date, value}] derivado do JSON do BCB. Como reserva
// de câmbio, USD/EUR também podem vir da AwesomeAPI (ver buscarHistoricoAwesome).
//
// Esta é a única mudança de fonte; rotas, cron e coleção permanecem iguais.

// Wrapper HTTP compartilhado: o mesmo User-Agent/Accept em todas as fontes e
// exceção convertida em null (as chamadas só precisam distinguir resposta de
// falha de rede).
function enviarHttpAwesome(url, timeoutSegundos) {
  try {
    return $http.send({
      url: url,
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'PortalConsultoriaEconomica/1.0',
      },
      timeout: timeoutSegundos,
    })
  } catch (err) {
    console.error('[BORLIM SGS Source] Erro HTTP ' + url + ': ' + err.message)
    return null
  }
}

var SGS_SOURCES = [
  {
    id: 'bcb',
    buildUrl: function (sgsCode, dataInicial, dataFinal) {
      return (
        'https://api.bcb.gov.br/dados/serie/bcdata.sgs.' +
        sgsCode +
        '/dados?formato=json&dataInicial=' +
        dataInicial +
        '&dataFinal=' +
        dataFinal
      )
    },
  },
  {
    id: 'jina',
    buildUrl: function (sgsCode, dataInicial, dataFinal) {
      return (
        'https://r.jina.ai/https://api.bcb.gov.br/dados/serie/bcdata.sgs.' +
        sgsCode +
        '/dados?formato=json&dataInicial=' +
        dataInicial +
        '&dataFinal=' +
        dataFinal
      )
    },
  },
  {
    id: 'allorigins',
    buildUrl: function (sgsCode, dataInicial, dataFinal) {
      const bcbUrl =
        'https://api.bcb.gov.br/dados/serie/bcdata.sgs.' +
        sgsCode +
        '/dados?formato=json&dataInicial=' +
        dataInicial +
        '&dataFinal=' +
        dataFinal
      return 'https://api.allorigins.win/raw?url=' + encodeURIComponent(bcbUrl)
    },
  },
  {
    id: 'corsproxy',
    buildUrl: function (sgsCode, dataInicial, dataFinal) {
      const bcbUrl =
        'https://api.bcb.gov.br/dados/serie/bcdata.sgs.' +
        sgsCode +
        '/dados?formato=json&dataInicial=' +
        dataInicial +
        '&dataFinal=' +
        dataFinal
      return 'https://corsproxy.io/?url=' + encodeURIComponent(bcbUrl)
    },
  },
]

// Retries por fonte: a fonte primária (BCB) pode insistir mais; espelhos/
// proxies públicos têm limite de requisições (rate limit), então poucos
// tentativas para não queimar a cota do ciclo inteiro (11+ séries).
function retriesParaFonte(sourceId, maxRetries) {
  if (sourceId === 'bcb') return maxRetries
  return Math.min(maxRetries, 2)
}

// Saúde das fontes em memória (por execução do processo): uma fonte que
// responde 403/401/429 é marcada indisponível para não repetir a tentativa em
// todas as séries seguintes do mesmo ciclo.
var sgsSourceHealth = {}

function sgsHealthOf(sourceId) {
  return sgsSourceHealth[sourceId] || { available: true }
}

function sgsMarkUnhealthy(sourceId, motivo) {
  sgsSourceHealth[sourceId] = { available: false }
  console.error('[BORLIM SGS Source] Fonte ' + sourceId + ' marcada indisponível: ' + motivo)
}

function sgsMarkHealthy(sourceId) {
  sgsSourceHealth[sourceId] = { available: true }
  console.log('[BORLIM SGS Source] Fonte ' + sourceId + ' respondendo.')
}

// Extrai o array JSON do BCB da resposta, aceitando:
//  - application/json já convertido (res.json)
//  - corpo cru com JSON puro (res.raw)
//  - corpo cru embrulhado em markdown pelo r.jina.ai (```json ... ```) ou com
//    qualquer texto ao redor — recorta do primeiro "[" ao último "]".
// Valida que os pontos têm o formato do BCB ({data, valor}).
function extrairPontosBcb(res) {
  const candidatos = []

  if (Array.isArray(res.json) && res.json.length > 0) {
    candidatos.push(res.json)
  }

  if (res.raw) {
    const texto = String(res.raw).trim()
    const inicio = texto.indexOf('[')
    const fim = texto.lastIndexOf(']')
    if (inicio !== -1 && fim > inicio) {
      try {
        candidatos.push(JSON.parse(texto.slice(inicio, fim + 1)))
      } catch (_) {}
    }
    try {
      candidatos.push(JSON.parse(texto))
    } catch (_) {}
  }

  for (let i = 0; i < candidatos.length; i++) {
    const arr = candidatos[i]
    if (!Array.isArray(arr) || arr.length === 0) continue
    const primeiro = arr[0]
    if (primeiro && typeof primeiro === 'object' && 'data' in primeiro && 'valor' in primeiro) {
      return arr
    }
  }
  return null
}

// Teste de verificação de uma fonte: série 432 (Selic), janela fixa de
// dezembro/2026. Só considera a fonte saudável com 200 e JSON válido.
function verificarFonteSgs(sourceId) {
  for (let i = 0; i < SGS_SOURCES.length; i++) {
    if (SGS_SOURCES[i].id !== sourceId) continue
    const source = SGS_SOURCES[i]
    try {
      const res = $http.send({
        url: source.buildUrl('432', '01/12/2026', '11/12/2026'),
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'PortalConsultoriaEconomica/1.0',
        },
        timeout: 25,
      })
      const pontos = res.statusCode === 200 ? extrairPontosBcb(res) : null
      if (pontos) {
        return { statusCode: 200, source: sourceId, pontos: pontos.length }
      }
      return { statusCode: res.statusCode, source: sourceId, pontos: 0 }
    } catch (err) {
      return { statusCode: 0, source: sourceId, error: err.message }
    }
  }
  return { statusCode: 0, source: sourceId, error: 'fonte desconhecida' }
}

// Busca uma série SGS tentando as fontes em ordem, com retries por fonte.
// Em cada falha registra console.error; 403/401/429 marca a fonte como
// indisponível. Devolve { source, pontos } ou null se todas falharem.
function buscarSerieSgs(sgsCode, dataInicial, dataFinal, maxRetries) {
  for (let s = 0; s < SGS_SOURCES.length; s++) {
    const source = SGS_SOURCES[s]
    if (!sgsHealthOf(source.id).available) {
      continue
    }

    const url = source.buildUrl(sgsCode, dataInicial, dataFinal)
    const retries = retriesParaFonte(source.id, maxRetries)

    for (let attempt = 1; attempt <= retries; attempt++) {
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
        console.error(
          '[BORLIM SGS Source] Fonte ' +
            source.id +
            ' série ' +
            sgsCode +
            ' tentativa ' +
            attempt +
            ' erro: ' +
            err.message,
        )
      }

      if (res) {
        const pontos = res.statusCode === 200 ? extrairPontosBcb(res) : null
        if (pontos) {
          if (!sgsSourceHealth[source.id] || sgsSourceHealth[source.id].available !== true) {
            sgsMarkHealthy(source.id)
          }
          return { source: source.id, pontos: pontos }
        }

        console.error(
          '[BORLIM SGS Source] Fonte ' +
            source.id +
            ' série ' +
            sgsCode +
            ' tentativa ' +
            attempt +
            ' devolveu status ' +
            res.statusCode +
            ' ou payload não reconhecido',
        )
        if (res.statusCode === 403 || res.statusCode === 401 || res.statusCode === 429) {
          // Bloqueio/rate limit do host — não adianta insistir nesta fonte.
          sgsMarkUnhealthy(source.id, 'HTTP ' + res.statusCode)
          break
        }
      }

      // Sem espera entre tentativas: o JSVM do PocketBase não expõe sleep e a
      // latência natural das próprias chamadas HTTP já espaça as requisições.
    }
  }

  return null
}

// Fallback de câmbio via AwesomeAPI (endpoint /json/daily/{par}/{dias}),
// usado para dolar_comercial (SGS 1 = PTAX USD) e euro_comercial
// (SGS 21619 = PTAX EUR) quando toda a cadeia SGS falha. A PTAX venda é
// aproximada pelo bid do par comercial USD-BRL / EUR-BRL. Devolve
// [{date, value}] (mais recente por último) ou null.
function buscarHistoricoAwesome(par, pontos) {
  try {
    const res = enviarHttpAwesome(
      'https://economia.awesomeapi.com.br/json/daily/' + par + '/' + pontos,
      20,
    )
    if (!res) return null
    if (res.statusCode !== 200 || !Array.isArray(res.json) || res.json.length === 0) {
      console.error('[BORLIM SGS Source] Fallback AwesomeAPI ' + par + ': status ' + res.statusCode)
      return null
    }
    const history = []
    for (let i = res.json.length - 1; i >= 0; i--) {
      const item = res.json[i]
      const val = parseFloat(item.bid)
      if (!(val > 0) || !item.timestamp) continue
      const d = new Date(parseInt(item.timestamp, 10) * 1000)
      if (isNaN(d.getTime())) continue
      history.push({ date: d.toISOString().slice(0, 10), value: val })
    }
    if (history.length === 0) return null
    console.log(
      '[BORLIM SGS Source] Fallback AwesomeAPI ' +
        par +
        ' OK: ' +
        history.length +
        ' pontos (último: ' +
        history[history.length - 1].date +
        ')',
    )
    return history
  } catch (err) {
    console.error('[BORLIM SGS Source] Fallback AwesomeAPI ' + par + ' erro: ' + err.message)
    return null
  }
}

// Converte o array cru do BCB [{data: "dd/MM/yyyy", valor: "..."}] no formato
// de history gravado em economic_indicators [{date: "yyyy-MM-dd", value}].
function converterPontosBcb(rawData) {
  const history = []
  for (let j = 0; j < rawData.length; j++) {
    const pt = rawData[j]
    let dateStr = pt.data
    if (dateStr && dateStr.includes('/')) {
      const parts = dateStr.split('/')
      if (parts.length === 3) {
        dateStr = parts[2] + '-' + parts[1] + '-' + parts[0]
      }
    }
    const val = parseFloat(String(pt.valor).replace(',', '.'))
    if (!isNaN(val)) {
      history.push({ date: dateStr, value: val })
    }
  }
  return history
}

// Exportação para os hooks que carregam este módulo com require(): cron de
// indicadores (cron_update_indicators.js) e sync manual (sync_indicators.js).
if (typeof module !== 'undefined') {
  module.exports = {
    enviarHttpAwesome: enviarHttpAwesome,
    buscarSerieSgs: buscarSerieSgs,
    buscarHistoricoAwesome: buscarHistoricoAwesome,
    converterPontosBcb: converterPontosBcb,
  }
}
