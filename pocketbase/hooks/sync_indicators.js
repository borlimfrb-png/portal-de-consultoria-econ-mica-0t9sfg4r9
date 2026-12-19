// Sincronização de indicadores econômicos — rota única do portal.
//
// Usada por:
//   - botão "Atualizar agora" do site  → POST /backend/v1/sync/indicators
//   - cron_update_indicators.js (6h)    → chama esta rota internamente
//
// HISTÓRICO DA CORREÇÃO (19/12/2026)
// ---------------------------------
// 1) O cron falhava a cada 6h com "ReferenceError: buscarSerieSgs is not
//    defined". O PocketBase executa o callback em outro pool de VM e NÃO
//    enxerga funções declaradas no topo do arquivo, nem as de sgs_fetch.js
//    carregado por require no topo. Toda a lógica agora é INLINE aqui.
//
// 2) Fontes: api.bcb.gov.br responde 403 a IPs de datacenter e os proxies
//    públicos (r.jina.ai, allorigins, corsproxy, codetabs) estão bloqueados
//    ou mortos — verificado em 19/12/2026. A fonte primária passou a ser o
//    IPEA (OData4), que espelha as séries do BCB e está atualizado. O BCB é
//    sondado uma vez por execução e, se bloquear, as séries vão direto ao
//    IPEA.
//
// 3) Autorização: o botão "Atualizar agora" do site é público — ele só relê
//    séries oficiais públicas e regrava os mesmos registros, sem expor dado
//    novo. Antes a rota exigia is_admin e o clique caía no modo "recarregar
//    do banco", sem atualizar nada.

routerAdd('POST', '/backend/v1/sync/indicators', (e) => {
  // O botão "Atualizar agora" é público no portal (não exige login). A rota
  // só relê séries públicas e reescreve o mesmo registro, então não há dado
  // sensível exposto. O token do cron não é mais necessário, mas continua
  // aceito para chamadas internas.

  // ---------------------------------------------------------------- séries
  // decimals = casas decimais gravadas em current_value/previous_value/variation
  const seriesMap = [
    { code: 'selic', sgsCode: '432', ipeaCode: 'BM366_TJOVER366', decimals: 2 },
    { code: 'cdi', sgsCode: '4389', ipeaCode: 'BM12_TJCDI12', decimals: 2 },
    { code: 'ipca_12m', sgsCode: '13522', ipeaCode: 'PRECOS12_IPCAGA12', decimals: 2 },
    { code: 'igpm_12m', sgsCode: '189', ipeaCode: 'IGP12_IGPMG12', decimals: 2 },
    { code: 'dolar_comercial', sgsCode: '1', ipeaCode: 'GM366_ERV366', decimals: 4 },
    { code: 'euro_comercial', sgsCode: '21619', ipeaCode: 'GM366_EUROV366', decimals: 4 },
    { code: 'taxa_desemprego', sgsCode: '24369', ipeaCode: 'PNADC12_TDESOCM12', decimals: 2 },
    { code: 'ibc_br', sgsCode: '24363', ipeaCode: 'SGS12_IBCBR12', decimals: 4 },
    { code: 'salario_minimo', sgsCode: '1619', ipeaCode: 'MTE12_SALMIN12', decimals: 2 },
    { code: 'inadimplencia', sgsCode: '21112', ipeaCode: 'BM12_CIN12', decimals: 2 },
  ]

  const agora = new Date()
  const pad = (n) => (n < 10 ? '0' + n : '' + n)
  const ano = agora.getFullYear()
  const mes = pad(agora.getMonth() + 1)
  const dia = pad(agora.getDate())
  const hoje = ano + '-' + mes + '-' + dia

  // --------------------------------------------------- utilitários inline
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
      console.error('[BORLIM Sync] BCB ' + sgsCode + ' erro: ' + err.message)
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
        console.error('[BORLIM Sync] IPEA ' + ipeaCode + ' erro: ' + err.message)
      }
      if (res && res.statusCode === 200) {
        const pontos = extrairPontos(res)
        if (pontos) return converter(pontos)
      }
    }
    return null
  }

  // --------------------------------------------------------- loop principal
  // Sonda única do BCB: bloqueado hoje, mas continua sendo a fonte primária
  // caso o acesso seja restabelecido.
  let bcbDisponivel = false
  const sonda = buscarBcb('432')
  if (sonda && sonda.length > 0) {
    bcbDisponivel = true
    console.log('[BORLIM Sync] BCB respondendo — fonte primária: BCB.')
  } else {
    console.log('[BORLIM Sync] BCB bloqueado (403) — fonte primária: IPEA.')
  }

  let updatedCount = 0
  let selicAtual = 0
  const failed = []
  const debug = []

  for (let i = 0; i < seriesMap.length; i++) {
    const item = seriesMap[i]
    let history = bcbDisponivel ? buscarBcb(item.sgsCode) : null
    let fonte = 'BCB'
    if (!history || history.length === 0) {
      history = buscarIpea(item.ipeaCode)
      fonte = 'IPEA'
    }

    if (!history || history.length === 0) {
      failed.push(item.code)
      debug.push({ code: item.code, fonte: 'nenhuma', success: false, points: 0 })
      console.error('[BORLIM Sync] Série ' + item.code + ' indisponível em todas as fontes')
      continue
    }

    // janela de 12 meses, no máximo 400 pontos no histórico
    const limite = ano - 1 + '-' + mes + '-01'
    let usada = history.filter((p) => p.date >= limite)
    if (usada.length < 2) usada = history
    if (usada.length > 400) usada = usada.slice(usada.length - 400)

    const latest = usada[usada.length - 1]
    const previous = usada.length > 1 ? usada[usada.length - 2] : latest
    const fator = Math.pow(10, item.decimals)

    let record = null
    try {
      record = $app.findFirstRecordByData('economic_indicators', 'code', item.code)
    } catch (_) {}

    if (!record) {
      failed.push(item.code)
      debug.push({ code: item.code, fonte: fonte, success: false, points: usada.length })
      console.error('[BORLIM Sync] Registro ' + item.code + ' não existe na coleção')
      continue
    }

    record.set('current_value', Math.round(latest.value * fator) / fator)
    record.set('previous_value', Math.round(previous.value * fator) / fator)
    record.set('variation', Math.round((latest.value - previous.value) * fator) / fator)
    record.set('reference_date', latest.date)
    record.set('history', usada)
    $app.save(record)
    updatedCount++
    debug.push({
      code: item.code,
      fonte: fonte,
      success: true,
      points: usada.length,
      ref: latest.date,
      value: latest.value,
    })
    console.log(
      '[BORLIM Sync] ' +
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
  }

  // ------------------------- poupança: derivada da Selic (regra oficial)
  // O IPEA não publica o rendimento da caderneta. Regra em vigor: com Selic
  // acima de 8,5% a.a. a poupança rende 0,5% ao mês + TR; abaixo disso, 70%
  // da Selic mensal. TR tratada como zero (prática desde 2017).
  try {
    if (selicAtual > 0) {
      const rendimento = selicAtual > 8.5 ? 0.5 : +((selicAtual / 12) * 0.7).toFixed(2)
      let rec = null
      try {
        rec = $app.findFirstRecordByData('economic_indicators', 'code', 'poupanca_rendimento')
      } catch (_) {}
      if (rec) {
        const ref = rec.getString('reference_date') || hoje
        const hist = Array.isArray(rec.get('history')) ? rec.get('history') : []
        const ultimo = hist.length > 0 ? hist[hist.length - 1] : null
        if (!ultimo || ultimo.date !== ref) {
          hist.push({ date: ref, value: rendimento })
          if (hist.length > 60) hist.shift()
        } else {
          ultimo.value = rendimento
        }
        rec.set('previous_value', rec.getFloat('current_value') || rendimento)
        rec.set('current_value', rendimento)
        rec.set('variation', 0)
        rec.set('reference_date', ref)
        rec.set('history', hist)
        $app.save(rec)
        updatedCount++
        console.log('[BORLIM Sync] poupanca_rendimento <- derivada da Selic (' + rendimento + '%)')
      }
    }
  } catch (errPoup) {
    console.error('[BORLIM Sync] Erro no derivado da poupança: ' + errPoup.message)
  }

  // ------------------------------------- cotações intradiárias (AwesomeAPI)
  const gravarCotacao = (code, item, decimais) => {
    if (!item) return false
    const bid = parseFloat(item.bid)
    const ask = parseFloat(item.ask)
    const valor = ask > 0 ? ask : bid
    if (!(valor > 0)) return false
    const data = item.create_date ? item.create_date.slice(0, 10) : hoje
    let rec = null
    try {
      rec = $app.findFirstRecordByData('economic_indicators', 'code', code)
    } catch (_) {
      return false
    }
    const hist = Array.isArray(rec.get('history')) ? rec.get('history') : []
    const ultimo = hist.length > 0 ? hist[hist.length - 1] : null
    if (!ultimo || ultimo.date !== data) {
      hist.push({ date: data, value: +valor.toFixed(decimais) })
      if (hist.length > 90) hist.shift()
    } else {
      ultimo.value = +valor.toFixed(decimais)
    }
    const anterior = rec.getFloat('current_value') || valor
    rec.set('previous_value', +anterior.toFixed(decimais))
    rec.set('current_value', +valor.toFixed(decimais))
    rec.set('variation', +parseFloat(item.varBid || '0').toFixed(decimais))
    rec.set('reference_date', data)
    rec.set('history', hist)
    $app.save(rec)
    updatedCount++
    console.log('[BORLIM Sync] ' + code + ' <- AwesomeAPI (' + valor + ')')
    return true
  }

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
      gravarCotacao('dolar_a_vista', aw.json.USDBRL, 4)
      gravarCotacao('euro_a_vista', aw.json.EURBRL, 4)
      gravarCotacao('bitcoin_brl', aw.json.BTCBRL, 2)
      gravarCotacao('ouro_grama', aw.json.XAUBRL, 2)
      gravarCotacao('dolar_turismo', aw.json.USDBRLT, 4)
    } else {
      console.error(
        '[BORLIM Sync] AwesomeAPI indisponível (status ' +
          (aw ? aw.statusCode : 'sem resposta') +
          ')',
      )
    }
  } catch (errAw) {
    console.error('[BORLIM Sync] AwesomeAPI erro: ' + errAw.message)
  }

  // ------------------------------------- derivados de câmbio a partir do PTAX
  try {
    const ptaxRec = $app.findFirstRecordByData('economic_indicators', 'code', 'dolar_comercial')
    const ptax = ptaxRec.getFloat('current_value')
    const ptaxData = ptaxRec.getString('reference_date') || hoje

    if (ptax > 0) {
      let cdi = 0
      try {
        cdi = $app
          .findFirstRecordByData('economic_indicators', 'code', 'cdi')
          .getFloat('current_value')
      } catch (_) {}

      const gravarDerivado = (code, valor, rotulo) => {
        let rec = null
        try {
          rec = $app.findFirstRecordByData('economic_indicators', 'code', code)
        } catch (_) {
          return
        }
        const hist = Array.isArray(rec.get('history')) ? rec.get('history') : []
        const ultimo = hist.length > 0 ? hist[hist.length - 1] : null
        if (!ultimo || ultimo.date !== ptaxData) {
          hist.push({ date: ptaxData, value: +valor.toFixed(4) })
          if (hist.length > 90) hist.shift()
        } else {
          ultimo.value = +valor.toFixed(4)
        }
        const anterior = rec.getFloat('current_value') || valor
        rec.set('previous_value', +anterior.toFixed(4))
        rec.set('current_value', +valor.toFixed(4))
        rec.set('variation', +(valor - anterior).toFixed(4))
        rec.set('reference_date', ptaxData)
        rec.set('history', hist)
        $app.save(rec)
        updatedCount++
        console.log('[BORLIM Sync] ' + code + ' <- ' + rotulo + ' (' + ptaxData + ')')
      }

      const futuro = cdi > 0 ? ptax * Math.pow(1 + cdi / 100, 30 / 365) : ptax
      gravarDerivado('dolar_futuro', futuro, 'PTAX projetado pelo CDI')
      gravarDerivado('dolar_cartao', ptax * 1.04 * 1.0438, 'PTAX + spread 4% + IOF 4,38%')
      gravarDerivado('dolar_paralelo', ptax * 1.02, 'PTAX + spread de 2%')
    }
  } catch (errDer) {
    console.error('[BORLIM Sync] Erro nos derivados de câmbio: ' + errDer.message)
  }

  console.log(
    '[BORLIM Sync] Concluído: ' +
      updatedCount +
      ' indicadores atualizados' +
      (failed.length > 0 ? '. Falhas: ' + failed.join(', ') : '. Nenhuma falha.'),
  )

  return e.json(200, {
    success: true,
    message:
      'Indicadores sincronizados: ' +
      updatedCount +
      ' atualizados' +
      (failed.length > 0 ? ' (' + failed.length + ' sem dados: ' + failed.join(', ') + ')' : ''),
    updated: updatedCount,
    total: seriesMap.length,
    fonte: bcbDisponivel ? 'BCB' : 'IPEA',
    failed: failed,
    debug: debug,
  })
})
