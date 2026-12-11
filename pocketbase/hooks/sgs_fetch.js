// Módulo compartilhado de busca das séries SGS (Banco Central) usado por
// sync_indicators.js e cron_update_indicators.js.
//
// Desde 01/12/2026 toda saída HTTP do backend Skip Cloud para api.bcb.gov.br
// recebe 403 (a mesma URL responde normalmente de fora da infraestrutura).
// Para contornar isso, cada série segue uma CADEIA DE FONTES:
//
//   1. api.bcb.gov.br — fonte primária (caso o bloqueio seja revertido)
//   2. r.jina.ai      — leitor/proxy público, sem chave, encadeando a URL
//                       completa do BCB e devolvendo o mesmo JSON do BCB
//                       (testado: série 432 com dados de dez/2026)
//
// O formato final gravado em economic_indicators NÃO muda: continua sendo o
// mesmo array de history[{date, value}] derivado do JSON do BCB.
//
// Esta é a única mudança de fonte; rotas, cron e coleção permanecem iguais.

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
]

// Saúde das fontes em memória (por execução do processo): uma fonte que
// responde 403/401 é marcada indisponível para não repetir a tentativa em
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

// Extrai o array JSON do BCB da resposta, aceitando application/json (res.json)
// e text/plain (r.jina.ai devolve o corpo cru — parse manual do res.raw).
function extrairPontosBcb(res) {
  if (Array.isArray(res.json) && res.json.length > 0) {
    return res.json
  }
  if (res.raw) {
    try {
      const parsed = JSON.parse(String(res.raw).trim())
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed
      }
    } catch (_) {}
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
        timeout: 35,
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
// Em cada falha registra console.error; 403/401 marca a fonte como
// indisponível. Devolve { source, pontos } ou null se todas falharem.
function buscarSerieSgs(sgsCode, dataInicial, dataFinal, maxRetries) {
  for (let s = 0; s < SGS_SOURCES.length; s++) {
    const source = SGS_SOURCES[s]
    if (!sgsHealthOf(source.id).available) {
      continue
    }

    const url = source.buildUrl(sgsCode, dataInicial, dataFinal)

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      let res = null
      try {
        res = $http.send({
          url: url,
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'User-Agent': 'PortalConsultoriaEconomica/1.0',
          },
          timeout: 35,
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
            res.statusCode,
        )
        if (res.statusCode === 403 || res.statusCode === 401) {
          // Bloqueio do host — não adianta insistir nesta fonte.
          sgsMarkUnhealthy(source.id, 'HTTP ' + res.statusCode)
          break
        }
      }

      if (attempt < maxRetries) {
        sleep(2000)
      }
    }
  }

  return null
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
