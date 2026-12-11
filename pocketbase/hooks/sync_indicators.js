// Endpoint de sincronização manual de indicadores: exige login (middleware
// $apis.requireAuth) e papel de administrador (is_admin) para executar.
//
// A lógica de sincronização (cadeia SGS + AwesomeAPI + derivados de PTAX) é
// compartilhada pelas duas rotas (GET e POST) através de executarSyncIndicators,
// para que qualquer ajuste de fonte valha para os dois métodos.
//
// Fonte das séries SGS: cadeia BCB → r.jina.ai (ver pocketbase/hooks/sgs_fetch.js).
// Desde 01/12/2026 o BCB devolve 403 a toda saída HTTP do backend Skip Cloud;
// o fallback r.jina.ai devolve o mesmo JSON do BCB e o formato gravado na
// coleção economic_indicators não muda.

function executarSyncIndicators(e) {
  const auth = e.auth
  if (!auth || !auth.getBool('is_admin')) {
    throw new ForbiddenError(
      'Acesso negado: apenas usuários autenticados com papel de administrador podem acionar a sincronização de indicadores.',
    )
  }

  const seriesMap = [
    { code: 'selic', sgsCode: '432' },
    { code: 'cdi', sgsCode: '4389' },
    { code: 'ipca_12m', sgsCode: '13522' },
    { code: 'igpm_12m', sgsCode: '189' },
    { code: 'dolar_comercial', sgsCode: '1' },
    { code: 'euro_comercial', sgsCode: '21619' },
    { code: 'taxa_desemprego', sgsCode: '24369' },
    { code: 'ibc_br', sgsCode: '24363' },
    // Novos indicadores (migração 0009) — mesmas regras de erro: uma série que
    // falha não derruba as demais.
    { code: 'poupanca_rendimento', sgsCode: '195' },
    { code: 'salario_minimo', sgsCode: '1619' },
    { code: 'inadimplencia', sgsCode: '21112' },
  ]

  // Calculate 12-month date range: dataInicial = today - 12 months, dataFinal = today (formatted dd/MM/yyyy)
  const now = new Date()
  const past = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate())

  const pad = (n) => (n < 10 ? '0' + n : '' + n)
  const dataInicial =
    pad(past.getDate()) + '/' + pad(past.getMonth() + 1) + '/' + past.getFullYear()
  const dataFinal = pad(now.getDate()) + '/' + pad(now.getMonth() + 1) + '/' + now.getFullYear()

  let updatedCount = 0
  const failedIndicators = []
  const debugDetails = []

  for (let i = 0; i < seriesMap.length; i++) {
    const item = seriesMap[i]
    const maxRetries = 3

    const resultado = buscarSerieSgs(item.sgsCode, dataInicial, dataFinal, maxRetries)
    const history = resultado ? converterPontosBcb(resultado.pontos) : []

    let lastStatus = 0
    let lastError = ''
    let pointsReceived = 0
    let success = false

    if (resultado && history.length > 0) {
      lastStatus = 200
      pointsReceived = history.length

      const latest = history[history.length - 1]
      const previous = history.length > 1 ? history[history.length - 2] : latest
      const variation = +(latest.value - previous.value).toFixed(2)

      let record = null
      try {
        record = $app.findFirstRecordByData('economic_indicators', 'code', item.code)
      } catch (_) {}

      if (record) {
        record.set('current_value', latest.value)
        record.set('previous_value', previous.value)
        record.set('variation', variation)
        record.set('reference_date', latest.date)
        record.set('history', history)
        $app.save(record)
        updatedCount++
        success = true
        console.log(
          '[BORLIM Indicators Sync] Updated indicator: ' +
            item.code +
            ' (ref: ' +
            latest.date +
            ', val: ' +
            latest.value +
            ', count: ' +
            history.length +
            ', fonte: ' +
            resultado.source +
            ')',
        )
      } else {
        lastError = 'registro ' + item.code + ' não encontrado na coleção'
      }
    } else {
      lastError = 'todas as fontes falharam (BCB e fallback)'
    }

    debugDetails.push({
      code: item.code,
      sgsCode: item.sgsCode,
      success: success,
      status: lastStatus,
      points: pointsReceived,
      fonte: resultado ? resultado.source : 'nenhuma',
      error: lastError,
    })

    if (!success) {
      failedIndicators.push(item.code)
    }
  }

  // ---- Reserva de câmbio via AwesomeAPI -----------------------------------
  // dolar_comercial (SGS 1 = PTAX USD) e euro_comercial (SGS 21619 = PTAX EUR)
  // podem falhar em toda a cadeia SGS; nesse caso usam o histórico diário da
  // AwesomeAPI (USD-BRL / EUR-BRL) como fonte reserva. A série SGS permanece
  // como fonte primária; o formato gravado em history não muda.
  const fallbackCambioAwesome = (code, par) => {
    const idx = failedIndicators.indexOf(code)
    if (idx === -1) return
    const hist = buscarHistoricoAwesome(par, 30)
    if (!hist || hist.length === 0) return
    const latest = hist[hist.length - 1]
    const previous = hist.length > 1 ? hist[hist.length - 2] : latest
    let record = null
    try {
      record = $app.findFirstRecordByData('economic_indicators', 'code', code)
    } catch (_) {
      return
    }
    record.set('current_value', latest.value)
    record.set('previous_value', previous.value)
    record.set('variation', +(latest.value - previous.value).toFixed(4))
    record.set('reference_date', latest.date)
    record.set('history', hist)
    $app.save(record)
    updatedCount++
    failedIndicators.splice(idx, 1)
    console.log(
      '[BORLIM Indicators Sync] Updated indicator: ' +
        code +
        ' (ref: ' +
        latest.date +
        ', val: ' +
        latest.value +
        ', fonte: AwesomeAPI ' +
        par +
        ')',
    )
  }
  fallbackCambioAwesome('dolar_comercial', 'USD-BRL')
  fallbackCambioAwesome('euro_comercial', 'EUR-BRL')

  // Atualizar Dólar Turismo e Dólar Cartão a partir de cotação pública AwesomeAPI / derivada da PTAX
  try {
    let comercialVal = 0
    let comercialDate = ''
    try {
      const rec = $app.findFirstRecordByData('economic_indicators', 'code', 'dolar_comercial')
      comercialVal = rec.getFloat('current_value')
      comercialDate = rec.getString('reference_date')
    } catch (_) {}

    // 1. Tentar buscar Dólar Turismo na AwesomeAPI (USD-BRLT)
    let turismoVal = 0
    let turismoVar = 0
    let turismoDate = comercialDate || new Date().toISOString().slice(0, 10)

    try {
      const awRes = enviarHttpAwesome('https://economia.awesomeapi.com.br/json/last/USD-BRLT', 15)

      if (awRes && awRes.statusCode === 200 && awRes.json && awRes.json.USDBRLT) {
        const itemT = awRes.json.USDBRLT
        const bid = parseFloat(itemT.bid)
        const ask = parseFloat(itemT.ask)
        turismoVal = ask > 0 ? ask : bid
        turismoVar = parseFloat(itemT.varBid || '0')
        if (itemT.create_date) {
          turismoDate = itemT.create_date.slice(0, 10)
        }
      }
    } catch (e) {
      console.log('[BORLIM Indicators Sync] Erro AwesomeAPI USD-BRLT: ' + e.message)
    }

    if (turismoVal <= 0 && comercialVal > 0) {
      turismoVal = +(comercialVal * 1.035).toFixed(4)
      turismoVar = 0.01
    }

    if (turismoVal > 0) {
      try {
        const tRec = $app.findFirstRecordByData('economic_indicators', 'code', 'dolar_turismo')
        const currentHist = tRec.get('history') || []
        const historyArr = Array.isArray(currentHist) ? currentHist : []
        const lastHist = historyArr.length > 0 ? historyArr[historyArr.length - 1] : null
        if (!lastHist || lastHist.date !== turismoDate) {
          historyArr.push({ date: turismoDate, value: turismoVal })
          if (historyArr.length > 30) historyArr.shift()
        } else {
          lastHist.value = turismoVal
        }

        const prevVal = tRec.getFloat('current_value') || +(turismoVal - turismoVar).toFixed(4)
        tRec.set('previous_value', prevVal)
        tRec.set('current_value', turismoVal)
        tRec.set('variation', +turismoVar.toFixed(4))
        tRec.set('reference_date', turismoDate)
        tRec.set('history', historyArr)
        $app.save(tRec)
        updatedCount++
      } catch (_) {}
    }

    // 2. Atualizar Dólar Cartão (PTAX comercial + spread bancário 4.0% + IOF 4.38%)
    const refBase = comercialVal > 0 ? comercialVal : turismoVal > 0 ? turismoVal / 1.035 : 0
    if (refBase > 0) {
      const cartaoVal = +(refBase * 1.04 * 1.0438).toFixed(4)
      const cartaoDate = comercialDate || turismoDate || new Date().toISOString().slice(0, 10)
      try {
        const cRec = $app.findFirstRecordByData('economic_indicators', 'code', 'dolar_cartao')
        const currentHist = cRec.get('history') || []
        const historyArr = Array.isArray(currentHist) ? currentHist : []
        const lastHist = historyArr.length > 0 ? historyArr[historyArr.length - 1] : null
        if (!lastHist || lastHist.date !== cartaoDate) {
          historyArr.push({ date: cartaoDate, value: cartaoVal })
          if (historyArr.length > 30) historyArr.shift()
        } else {
          lastHist.value = cartaoVal
        }

        const prevVal = cRec.getFloat('current_value') || +(cartaoVal - 0.02).toFixed(4)
        const diff = +(cartaoVal - prevVal).toFixed(4)
        cRec.set('previous_value', prevVal)
        cRec.set('current_value', cartaoVal)
        cRec.set('variation', diff)
        cRec.set('reference_date', cartaoDate)
        cRec.set('history', historyArr)
        $app.save(cRec)
        updatedCount++
      } catch (_) {}
    }
  } catch (errCambio) {
    console.log('[BORLIM Indicators Sync] Erro moedas: ' + errCambio.message)
  }

  // Dólar À Vista (AwesomeAPI USD-BRL); Dólar Futuro e Dólar Paralelo são derivados da PTAX
  try {
    const gravarDolar = (code, valor, data) => {
      const rec = $app.findFirstRecordByData('economic_indicators', 'code', code)
      const hist = Array.isArray(rec.get('history')) ? rec.get('history') : []
      const ultimo = hist.length > 0 ? hist[hist.length - 1] : null
      if (!ultimo || ultimo.date !== data) {
        hist.push({ date: data, value: valor })
        if (hist.length > 30) hist.shift()
      } else {
        ultimo.value = valor
      }
      const anterior = rec.getFloat('current_value') || valor
      rec.set('previous_value', +anterior.toFixed(4))
      rec.set('current_value', valor)
      rec.set('variation', +(valor - anterior).toFixed(4))
      rec.set('reference_date', data)
      rec.set('history', hist)
      $app.save(rec)
      updatedCount++
    }

    const ptaxRec = $app.findFirstRecordByData('economic_indicators', 'code', 'dolar_comercial')
    const ptax = ptaxRec.getFloat('current_value')
    const ptaxData = ptaxRec.getString('reference_date') || new Date().toISOString().slice(0, 10)

    try {
      const awRes = enviarHttpAwesome('https://economia.awesomeapi.com.br/json/last/USD-BRL', 15)
      if (awRes && awRes.statusCode === 200 && awRes.json && awRes.json.USDBRL) {
        const itemS = awRes.json.USDBRL
        const ask = parseFloat(itemS.ask)
        const bid = parseFloat(itemS.bid)
        const spot = ask > 0 ? ask : bid
        const spotData = itemS.create_date ? itemS.create_date.slice(0, 10) : ptaxData
        if (spot > 0) gravarDolar('dolar_a_vista', +spot.toFixed(4), spotData)
      }
    } catch (e) {
      console.log('[BORLIM Indicators Sync] Erro AwesomeAPI USD-BRL: ' + e.message)
    }

    if (ptax > 0) {
      let cdi = 0
      try {
        cdi = $app
          .findFirstRecordByData('economic_indicators', 'code', 'cdi')
          .getFloat('current_value')
      } catch (_) {}
      const futuro = cdi > 0 ? ptax * Math.pow(1 + cdi / 100, 30 / 365) : ptax
      gravarDolar('dolar_futuro', +futuro.toFixed(4), ptaxData)
      gravarDolar('dolar_paralelo', +(ptax * 1.02).toFixed(4), ptaxData)
    }
  } catch (errDolares) {
    console.log('[BORLIM Indicators Sync] Erro dólares derivados: ' + errDolares.message)
  }

  // Euro (EUR-BRL), Bitcoin (BTC-BRL) e Ouro grama (XAU-BRL) via AwesomeAPI.
  // Falhas ficam isoladas neste bloco: não derrubam os demais indicadores.
  try {
    const awRes = enviarHttpAwesome(
      'https://economia.awesomeapi.com.br/json/last/EUR-BRL,BTC-BRL,XAU-BRL',
      15,
    )
    if (awRes && awRes.statusCode === 200 && awRes.json) {
      const gravarCotacao = (code, item, decimais) => {
        if (!item) return false
        const bid = parseFloat(item.bid)
        const ask = parseFloat(item.ask)
        const valor = ask > 0 ? ask : bid
        if (!(valor > 0)) return false
        const data = item.create_date
          ? item.create_date.slice(0, 10)
          : new Date().toISOString().slice(0, 10)
        const rec = $app.findFirstRecordByData('economic_indicators', 'code', code)
        const hist = Array.isArray(rec.get('history')) ? rec.get('history') : []
        const ultimo = hist.length > 0 ? hist[hist.length - 1] : null
        if (!ultimo || ultimo.date !== data) {
          hist.push({ date: data, value: valor })
          if (hist.length > 30) hist.shift()
        } else {
          ultimo.value = valor
        }
        const anterior = rec.getFloat('current_value') || valor
        rec.set('previous_value', +anterior.toFixed(decimais))
        rec.set('current_value', +valor.toFixed(decimais))
        rec.set('variation', +parseFloat(item.varBid || '0').toFixed(decimais))
        rec.set('reference_date', data)
        rec.set('history', hist)
        $app.save(rec)
        updatedCount++
        console.log(
          '[BORLIM Indicators Sync] Updated indicator: ' +
            code +
            ' (ref: ' +
            data +
            ', val: ' +
            valor +
            ', fonte: AwesomeAPI)',
        )
        return true
      }
      gravarCotacao('euro_a_vista', awRes.json.EURBRL, 4)
      gravarCotacao('bitcoin_brl', awRes.json.BTCBRL, 2)
      gravarCotacao('ouro_grama', awRes.json.XAUBRL, 2)
    }
  } catch (errMercado) {
    console.log(
      '[BORLIM Indicators Sync] Erro AwesomeAPI mercados (EUR/BTC/XAU): ' + errMercado.message,
    )
  }

  console.log(
    '[BORLIM Indicators Sync] Sync completed. Total updated: ' +
      updatedCount +
      '/' +
      (seriesMap.length + 3) +
      (failedIndicators.length > 0
        ? '. Failed: ' + failedIndicators.join(', ')
        : '. All succeeded.'),
  )

  return e.json(200, {
    success: true,
    message: 'Indicadores sincronizados com sucesso.',
    updated: updatedCount,
    total: seriesMap.length,
    failed: failedIndicators,
    debug: debugDetails,
  })
}

routerAdd('GET', '/backend/v1/sync/indicators', executarSyncIndicators, $apis.requireAuth())

routerAdd('POST', '/backend/v1/sync/indicators', executarSyncIndicators, $apis.requireAuth())
