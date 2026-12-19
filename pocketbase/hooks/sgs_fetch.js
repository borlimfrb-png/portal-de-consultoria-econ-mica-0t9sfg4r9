// Módulo compartilhado de busca das séries SGS (Banco Central) usado por
// sync_indicators.js e cron_update_indicators.js.
//
// ESTADO DAS FONTES (verificado em 19/12/2026):
//   1. api.bcb.gov.br   → 403 para toda saída HTTP do backend (bloqueio do BCB
//                          contra IPs de datacenter). Inútil hoje.
//   2. r.jina.ai        → 401 (anonimato bloqueado por reputação de IP).
//   3. allorigins/corsproxy/codetabs → 400/401/521. Proxies públicos mortos.
//   4. www.ipeadata.gov.br (OData4) → 200 e atualizado diariamente/mensalmente.
//
// Por isso a fonte primária passou a ser o IPEA, que espelha as mesmas séries
// do BCB (Selic 432, CDI 4389, IPCA 12m 13522, IGP-M 189, PTAX, PNAD, IBC-Br,
// inadimplência). O BCB fica como primeira tentativa (caso o bloqueio caia) e
// o IPEA como reserva imediata, dentro da mesma execução.
//
// IMPORTANTE — escopo de hooks PocketBase (Skip Cloud v0.36): o callback roda
// em outro pool de VM e NÃO enxerga declarações no topo do arquivo. Por isso
// este módulo é apenas um CATÁLOGO de séries e utilitários puros de parsing,
// e toda a lógica de rede/gravação vive DENTRO de cada callback, duplicada.
// Nenhuma função daqui é chamada por referência a partir de um callback.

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
    id: 'ipea',
    buildUrl: function (ipeaCode) {
      return "https://www.ipeadata.gov.br/api/odata4/ValoresSerie(SERCODIGO='" + ipeaCode + "')"
    },
  },
]

// Mapa indicador → fontes. `sgsCode` é a série original do BCB (mantida para o
// caso de o bloqueio ser revertido); `ipeaCode` é a equivalente no IPEA.
var SERIES = [
  { code: 'selic', sgsCode: '432', ipeaCode: 'BM366_TJOVER366' },
  { code: 'cdi', sgsCode: '4389', ipeaCode: 'BM12_TJCDI12' },
  { code: 'ipca_12m', sgsCode: '13522', ipeaCode: 'PRECOS12_IPCAGA12' },
  { code: 'igpm_12m', sgsCode: '189', ipeaCode: 'IGP12_IGPMG12' },
  { code: 'dolar_comercial', sgsCode: '1', ipeaCode: 'GM366_ERV366' },
  { code: 'euro_comercial', sgsCode: '21619', ipeaCode: 'GM366_EUROV366' },
  { code: 'taxa_desemprego', sgsCode: '24369', ipeaCode: 'PNADC12_TDESOCM12' },
  { code: 'ibc_br', sgsCode: '24363', ipeaCode: 'SGS12_IBCBR12' },
  { code: 'poupanca_rendimento', sgsCode: '195', ipeaCode: 'BM12_DEPOUCN12' },
  { code: 'salario_minimo', sgsCode: '1619', ipeaCode: 'MTE12_SALMIN12' },
  { code: 'inadimplencia', sgsCode: '21112', ipeaCode: 'BM12_CIN12' },
]

// Extrai o array JSON de uma resposta que pode vir como JSON puro, corpo cru
// ou embrulhado em markdown (proxies antigos). Aceita os dois formatos de
// ponto: BCB ({data, valor}) e IPEA ({VALDATA, VALVALOR}).
function extrairPontos(res) {
  var candidatos = []
  if (res && Array.isArray(res.json) && res.json.length > 0) candidatos.push(res.json)
  if (res && res.raw) {
    var texto = String(res.raw).trim()
    var ini = texto.indexOf('{')
    var iniArr = texto.indexOf('[')
    var inicio = iniArr !== -1 && (ini === -1 || iniArr < ini) ? iniArr : ini
    var fim = Math.max(texto.lastIndexOf(']'), texto.lastIndexOf('}'))
    if (inicio !== -1 && fim > inicio) {
      try {
        candidatos.push(JSON.parse(texto.slice(inicio, fim + 1)))
      } catch (_) {}
    }
  }
  for (var i = 0; i < candidatos.length; i++) {
    var c = candidatos[i]
    if (!c || typeof c !== 'object') continue
    var arr = Array.isArray(c) ? c : c.value
    if (!Array.isArray(arr) || arr.length === 0) continue
    var p = arr[0]
    if (p && typeof p === 'object' && ('valor' in p || 'VALVALOR' in p)) return arr
  }
  return null
}

// Converte pontos do BCB e do IPEA no formato de history da coleção:
// [{date: 'yyyy-MM-dd', value: number}] em ordem cronológica.
function converterPontos(rawData) {
  var history = []
  for (var j = 0; j < rawData.length; j++) {
    var pt = rawData[j]
    var rawDate = pt.data || pt.VALDATA
    var rawVal = pt.valor !== undefined ? pt.valor : pt.VALVALOR
    if (rawDate === undefined || rawVal === undefined) continue

    var dateStr = String(rawDate)
    if (dateStr.indexOf('T') !== -1) dateStr = dateStr.slice(0, 10)
    if (dateStr.indexOf('/') !== -1) {
      var parts = dateStr.split('/')
      if (parts.length === 3) dateStr = parts[2] + '-' + parts[1] + '-' + parts[0]
    }

    var val = typeof rawVal === 'number' ? rawVal : parseFloat(String(rawVal).replace(',', '.'))
    if (!isNaN(val)) history.push({ date: dateStr, value: val })
  }
  history.sort(function (a, b) {
    return a.date < b.date ? -1 : a.date > b.date ? 1 : 0
  })
  return history
}

if (typeof module !== 'undefined') {
  module.exports = {
    SGS_SOURCES: SGS_SOURCES,
    SERIES: SERIES,
    extrairPontos: extrairPontos,
    converterPontos: converterPontos,
  }
}
