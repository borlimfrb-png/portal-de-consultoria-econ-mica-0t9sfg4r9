// Cron de atualização dos indicadores econômicos — a cada 6 horas.
//
// CORREÇÃO (19/12/2026): o cron antigo chamava buscarSerieSgs diretamente e
// falhava com "ReferenceError: buscarSerieSgs is not defined" a cada execução.
//
// HISTÓRICO DAS TENTATIVAS (todas recusadas pela verificação de segurança do
// deploy do Skip Cloud):
//   1) require com caminho montado dinamicamente → recusado (código dinâmico).
//   2) require com caminho FIXO e LITERAL no topo do arquivo
//      (const sgs = require('./sgs_fetch.js')) → recusado com a mensagem:
//      "Hook scoping error: top-level declaration 'sgs' is referenced inside a
//      callback — PocketBase's JSVM executes callbacks in a separate VM pool,
//      so top-level functions and variables are not accessible at runtime and
//      will cause ReferenceError. Move all logic inline inside the callback
//      body."
//
// Caminho usado agora, exatamente como o erro acima indica: TODO o conteúdo do
// módulo compartilhado (catálogo de séries, parsing e gravação) fica INLINE
// dentro do callback do cron. Sem sleep() (não existe no JSVM do PocketBase),
// sem eval, sem global, sem require. As mesmas funções já vivem inline em
// sync_indicators.js pela mesma razão — a rota manual (botão "Atualizar agora")
// continua com comportamento idêntico, intocada.

cronAdd('update_economic_indicators', '0 */6 * * *', () => {
  // ================ catálogo de séries (antes em sgs_fetch.js, agora inline)
  // sgsCode = série original do BCB (tentada primeiro, caso o bloqueio caia);
  // ipeaCode = série equivalente no IPEA (fonte real hoje, ver 19/12/2026).
  const SERIES = [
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

  // decimals = casas decimais gravadas em current_value/previous_value/variação
  const DECIMAIS = {
    selic: 2,
    cdi: 2,
    ipca_12m: 2,
    igpm_12m: 2,
    dolar_comercial: 4,
    euro_comercial: 4,
    taxa_desemprego: 2,
    ibc_br: 4,
    salario_minimo: 2,
    inadimplencia: 2,
  }

  const agora = new Date()
  const pad = (n) => (n < 10 ? '0' + n : '' + n)
  const ano = agora.getFullYear()
  const mes = pad(agora.getMonth() + 1)
  const dia = pad(agora.getDate())
  const hoje = ano + '-' + mes + '-' + dia

  // ----------------------------------------------------- utilitários inline
  // Aceita resposta do BCB ({data, valor}) e do IPEA ({VALDATA, VALVALOR}).
  const extrairPontos = (res) => {
    const candidatos = []
    if (res && Array.isArray(res.json) && res.json.length > 0) candidatos.push(res.json)
    if (res && res.raw) {
      const texto = String(res.raw).trim()
      const iArr = texto.indexOf('[')
      const iObj = texto.indexOf('{')
      const inicio = iArr !== -1 && (iObj === -1 || iArr < iObj) ? iArr : iObj
      const fim = Math.max(texto.lastIndexOf(']'), texto.lastIndexOf('}'))
      if (inicio !== -1 && fim > inicio) {
        try {
          candidatos.push(JSON.parse(texto.slice(inicio, fim + 1)))
        } catch (_) {}
      }
    }
    for (let i = 0; i < candidatos.length; i++) {
      const c = candidatos[i]
      if (!c || typeof c !== 'object') continue
      const arr = Array.isArray(c) ? c : c.value
      if (!Array.isArray(arr) || arr.length === 0) continue
      const p = arr[0]
      if (p && typeof p === 'object' && ('valor' in p || 'VALVALOR' in p)) return arr
    }
    return null
  }

  const converter = (rawData) => {
    const history = []
    for (let j = 0; j < rawData.length; j++) {
      const pt = rawData[j]
      const rawDate = pt.data !== undefined ? pt.data : pt.VALDATA
      const rawVal = pt.valor !== undefined ? pt.valor : pt.VALVALOR
      if (rawDate === undefined || rawVal === undefined) continue
      let dateStr = String(rawDate)
      if (dateStr.indexOf('T') !== -1) dateStr = dateStr.slice(0, 10)
      if (dateStr.indexOf('/') !== -1) {
        const parts = dateStr.split('/')
        if (parts.length === 3) dateStr = parts[2] + '-' + parts[1] + '-' + parts[0]
      }
      const val = typeof rawVal === 'number' ? rawVal : parseFloat(String(rawVal).replace(',', '.'))
      if (!isNaN(val)) history.push({ date: dateStr, value: val })
    }
    history.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    return history
  }

  // Cópia em array JS puro: rec.get('history') devolve um valor ligado ao Go
  // que não aceita ser gravado de volta depois de alterado.
  const copiarHistorico = (rec) => {
    let bruto = null
    try {
      bruto = rec.get('history')
    } catch (_) {
      return []
    }
    if (!bruto) return []
    try {
      const copia = JSON.parse(JSON.stringify(bruto))
      return Array.isArray(copia) ? copia : []
    } catch (_) {
      return []
    }
  }

  const buscarBcb = (sgsCode) => {
    const url =
      'https://api.bcb.gov.br/dados/serie/bcdata.sgs.' +
      sgsCode +
      '/dados?formato=json&dataInicial=01/' +
      mes +
      '/' +
      (ano - 1) +
      '&dataFinal=' +
      dia +
      '/' +
      mes +
      '/' +
      ano
    let res = null
    try {
      res = $http.send({
        url: url,
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'PortalConsultoriaEconomica/1.0',
        },
        timeout: 15,
      })
    } catch (err) {
      console.error('[BORLIM Cron] BCB ' + sgsCode + ' erro: ' + err.message)
      return null
    }
    if (!res || res.statusCode !== 200) return null
    const pontos = extrairPontos(res)
    return pontos ? converter(pontos) : null
  }

  const buscarIpea = (ipeaCode) => {
    const url = "https://www.ipeadata.gov.br/api/odata4/ValoresSerie(SERCODIGO='" + ipeaCode + "')"
    for (let tentativa = 1; tentativa <= 2; tentativa++) {
      let res = null
      try {
        res = $http.send({
          url: url,
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'User-Agent': 'PortalConsultoriaEconomica/1.0',
          },
          timeout: 30,
        })
      } catch (err) {
        console.error('[BORLIM Cron] IPEA ' + ipeaCode + ' erro: ' + err.message)
      }
      if (res && res.statusCode === 200) {
        const pontos = extrairPontos(res)
        if (pontos) return converter(pontos)
      }
    }
    return null
  }

  const gravarPonto = (code, valor, data, decimais, variacao) => {
    let rec = null
    try {
      rec = $app.findFirstRecordByData('economic_indicators', 'code', code)
    } catch (_) {
      return false
    }
    let hist = copiarHistorico(rec)
    const dec = decimais === undefined ? 4 : decimais
    const v = Math.round(valor * Math.pow(10, dec)) / Math.pow(10, dec)
    const ultimo = hist.length > 0 ? hist[hist.length - 1] : null
    if (!ultimo || ultimo.date !== data) {
      hist.push({ date: data, value: v })
    } else {
      ultimo.value = v
    }
    // Limite de 90 pontos, com ou sem data nova: evita estourar o 1 MB do JSON.
    if (hist.length > 90) hist = hist.slice(hist.length - 90)
    const anterior = rec.getFloat('current_value') || v
    rec.set('previous_value', Math.round(anterior * Math.pow(10, dec)) / Math.pow(10, dec))
    rec.set('current_value', v)
    rec.set('variation', Math.round((variacao !== undefined ? variacao : v - anterior) * 100) / 100)
    rec.set('reference_date', data)
    rec.set('history', hist)
    $app.save(rec)
    return true
  }

  // ------------------------------------------------------- loop principal
  let updatedCount = 0
  let selicAtual = 0
  let dolarComercialAtual = 0
  let dolarData = hoje
  const failed = []

  for (let i = 0; i < SERIES.length; i++) {
    const item = SERIES[i]
    let history = buscarBcb(item.sgsCode)
    let fonte = 'BCB'
    if (!history || history.length === 0) {
      history = buscarIpea(item.ipeaCode)
      fonte = 'IPEA'
    }

    if (!history || history.length === 0) {
      failed.push(item.code)
      console.error('[BORLIM Cron] Série ' + item.code + ' indicadores em todas as fontes')
      continue
    }

    // janela de 12 meses, no máximo 400 pontos no histórico
    const limite = ano - 1 + '-' + mes + '-01'
    let usada = history.filter((p) => p.date >= limite)
    if (usada.length < 2) usada = history
    if (usada.length > 400) usada = usada.slice(usada.length - 400)

    const latest = usada[usada.length - 1]
    const previous = usada.length > 1 ? usada[usada.length - 2] : latest
    const dec = DECIMAIS[item.code] === undefined ? 4 : DECIMAIS[item.code]
    const fator = Math.pow(10, dec)

    let record = null
    try {
      record = $app.findFirstRecordByData('economic_indicators', 'code', item.code)
    } catch (_) {}

    if (!record) {
      failed.push(item.code)
      console.error('[BORLIM Cron] Registro ' + item.code + ' não existe na coleção')
      continue
    }

    record.set('current_value', Math.round(latest.value * fator) / fator)
    record.set('previous_value', Math.round(previous.value * fator) / fator)
    record.set('variation', Math.round((latest.value - previous.value) * fator) / fator)
    record.set('reference_date', latest.date)
    // Mesmo teto de 90 pontos usado em gravarPonto (limite de 1 MB do JSON).
    record.set('history', usada.length > 90 ? usada.slice(usada.length - 90) : usada)
    $app.save(record)
    updatedCount++
    console.log(
      '[BORLIM Cron] ' +
        item.code +
        ' <- ' +
        fonte +
        ' ref ' +
        latest.date +
        ' val ' +
        latest.value +
        ' (' +
        usada.length +
        ' pontos)',
    )

    if (item.code === 'selic') selicAtual = latest.value
    if (item.code === 'dolar_comercial') {
      dolarComercialAtual = latest.value
      dolarData = latest.date
    }
  }

  // ------------------------- poupança: derivada da Selic (mesma regra da rota)
  // Com Selic acima de 8,5% a.a. rende 0,5% ao mês + TR; abaixo, 70% da Selic
  // mensal. TR tratada como zero (prática desde 2017).
  try {
    if (selicAtual > 0) {
      const rendimento = selicAtual > 8.5 ? 0.5 : Math.round((selicAtual / 12) * 0.7 * 100) / 100
      if (gravarPonto('poupanca_rendimento', rendimento, hoje, 2, 0)) {
        updatedCount++
        console.log('[BORLIM Cron] poupanca_rendimento <- derivada da Selic (' + rendimento + '%)')
      }
    }
  } catch (errPoup) {
    console.error('[BORLIM Cron] Erro no derivado da poupança: ' + errPoup.message)
  }

  // ------------------------------------- cotações à vista (mercado, AwesomeAPI)
  let awJson = null
  try {
    const aw = $http.send({
      url: 'https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL,BTC-BRL,XAU-BRL,USD-BRLT',
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'PortalConsultoriaEconomica/1.0',
      },
      timeout: 20,
    })
    if (aw && aw.statusCode === 200 && aw.json) {
      awJson = aw.json
      console.log('[BORLIM Cron] AwesomeAPI respondeu — cotações em tempo real.')
    } else {
      console.error(
        '[BORLIM Cron] AwesomeAPI indisponível (status ' +
          (aw ? aw.statusCode : 'sem resposta') +
          ')',
      )
    }
  } catch (errAw) {
    console.error('[BORLIM Cron] AwesomeAPI erro: ' + errAw.message)
  }

  const cotacaoAwesome = (code, item, dec) => {
    if (!item) return
    const ask = parseFloat(item.ask)
    const bid = parseFloat(item.bid)
    const valor = ask > 0 ? ask : bid
    if (!(valor > 0)) return
    const data = item.create_date ? item.create_date.slice(0, 10) : hoje
    if (gravarPonto(code, valor, data, dec, parseFloat(item.varBid || '0'))) {
      updatedCount++
      console.log('[BORLIM Cron] ' + code + ' <- AwesomeAPI (' + valor + ')')
    }
  }

  if (awJson) {
    cotacaoAwesome('dolar_a_vista', awJson.USDBRL, 4)
    cotacaoAwesome('euro_a_vista', awJson.EURBRL, 4)
    cotacaoAwesome('bitcoin_brl', awJson.BTCBRL, 2)
    cotacaoAwesome('ouro_grama', awJson.XAUBRL, 2)
    cotacaoAwesome('dolar_turismo', awJson.USDBRLT, 4)
  }

  // Dólar turismo pelo IPEA quando a AwesomeAPI não trouxe USD-BRLT
  try {
    let turismoOk = false
    try {
      turismoOk =
        $app
          .findFirstRecordByData('economic_indicators', 'code', 'dolar_turismo')
          .getString('reference_date') === hoje
    } catch (_) {}
    if (!turismoOk) {
      const serie = buscarIpea('GM366_ERTUR366')
      if (serie && serie.length > 0) {
        const p = serie[serie.length - 1]
        if (gravarPonto('dolar_turismo', p.value, p.date, 4)) {
          updatedCount++
          console.log('[BORLIM Cron] dolar_turismo <- IPEA (' + p.value + ' em ' + p.date + ')')
        }
      }
    }
  } catch (errTur) {
    console.error('[BORLIM Cron] Erro no dólar turismo: ' + errTur.message)
  }

  // ------------------------------------------- derivados de câmbio a partir do PTAX
  try {
    if (dolarComercialAtual > 0) {
      let cdi = 0
      try {
        cdi = $app
          .findFirstRecordByData('economic_indicators', 'code', 'cdi')
          .getFloat('current_value')
      } catch (_) {}

      const futuro =
        cdi > 0 ? dolarComercialAtual * Math.pow(1 + cdi / 100, 30 / 365) : dolarComercialAtual

      if (gravarPonto('dolar_futuro', futuro, dolarData, 4)) {
        updatedCount++
        console.log('[BORLIM Cron] dolar_futuro <- PTAX projetado pelo CDI (' + dolarData + ')')
      }
      if (gravarPonto('dolar_cartao', dolarComercialAtual * 1.04 * 1.0438, dolarData, 4)) {
        updatedCount++
        console.log(
          '[BORLIM Cron] dolar_cartao <- PTAX + spread 4% + IOF 4,38% (' + dolarData + ')',
        )
      }
      if (gravarPonto('dolar_paralelo', dolarComercialAtual * 1.02, dolarData, 4)) {
        updatedCount++
        console.log('[BORLIM Cron] dolar_paralelo <- PTAX + spread de 2% (' + dolarData + ')')
      }

      // À vista: quando a AwesomeAPI está em cota, o PTAX serve de referência
      // de fechamento do dia para dólar e euro à vista.
      const jaHoje = (code) => {
        try {
          return (
            $app
              .findFirstRecordByData('economic_indicators', 'code', code)
              .getString('reference_date') === hoje
          )
        } catch (_) {
          return false
        }
      }
      if (
        !jaHoje('dolar_a_vista') &&
        gravarPonto('dolar_a_vista', dolarComercialAtual, dolarData, 4)
      ) {
        updatedCount++
        console.log('[BORLIM Cron] dolar_a_vista <- PTAX do dia (' + dolarComercialAtual + ')')
      }

      let euroPtax = 0
      try {
        euroPtax = $app
          .findFirstRecordByData('economic_indicators', 'code', 'euro_comercial')
          .getFloat('current_value')
      } catch (_) {}
      if (
        !jaHoje('euro_a_vista') &&
        euroPtax > 0 &&
        gravarPonto('euro_a_vista', euroPtax, dolarData, 4)
      ) {
        updatedCount++
        console.log('[BORLIM Cron] euro_a_vista <- PTAX do euro (' + euroPtax + ')')
      }
    }
  } catch (errDer) {
    console.error('[BORLIM Cron] Erro nos derivados de câmbio: ' + errDer.message)
  }

  console.log(
    '[BORLIM Cron] Concluído: ' +
      updatedCount +
      ' indicadores atualizados' +
      (failed.length > 0 ? '. Falhas: ' + failed.join(', ') : '. Nenhuma falha.'),
  )
})
