// Scheduled job to fetch indicators and update PocketBase
// Runs every 6 hours (0 */6 * * *)
//
// Fonte das séries SGS: cadeia em pocketbase/hooks/sgs_fetch.js
// (BCB → r.jina.ai → allorigins → corsproxy). Desde 01/12/2026 o BCB devolve
// 403 a toda saída HTTP do backend Skip Cloud; o formato gravado na coleção
// economic_indicators não muda. Dólar/Euro comercial (PTAX) têm reserva na
// AwesomeAPI (buscarHistoricoAwesome).

cronAdd('update_economic_indicators', '0 */6 * * *', () => {
  const seriesMap = [
    {
      code: 'selic',
      sgsCode: '432',
      name: 'Taxa Selic Meta',
      short_name: 'Selic',
      category: 'juros',
      unit: '% a.a.',
      freq: 'Decisão Copom',
      desc: 'Taxa básica de juros da economia brasileira definida pelo Copom.',
    },
    {
      code: 'cdi',
      sgsCode: '4389',
      name: 'Certificado de Depósito Interbancário',
      short_name: 'CDI',
      category: 'juros',
      unit: '% a.a.',
      freq: 'Diário',
      desc: 'Taxa média dos empréstimos interbancários de 1 dia.',
    },
    {
      code: 'ipca_12m',
      sgsCode: '13522',
      name: 'IPCA Acumulado 12 Meses',
      short_name: 'IPCA 12m',
      category: 'inflacao',
      unit: '%',
      freq: 'Mensal',
      desc: 'Índice Nacional de Preços ao Consumidor Amplo nos últimos 12 meses.',
    },
    {
      code: 'igpm_12m',
      sgsCode: '189',
      name: 'IGP-M Acumulado 12 Meses',
      short_name: 'IGP-M 12m',
      category: 'inflacao',
      unit: '%',
      freq: 'Mensal',
      desc: 'Índice Geral de Preços do Mercado calculado pela FGV.',
    },
    {
      code: 'dolar_comercial',
      sgsCode: '1',
      name: 'Dólar Comercial (PTAX Venda)',
      short_name: 'Dólar Comercial',
      category: 'cambio',
      unit: 'R$',
      freq: 'Diário',
      desc: 'Cotação oficial de fechamento da taxa de câmbio do Dólar Americano calculada pelo Banco Central (PTAX).',
      fallbackAwesome: 'USD-BRL',
      fatorFallback: 1.0,
    },
    {
      code: 'euro_comercial',
      sgsCode: '21619',
      name: 'Euro Comercial (PTAX Venda)',
      short_name: 'Euro',
      category: 'cambio',
      unit: 'R$',
      freq: 'Diário',
      desc: 'Taxa de câmbio oficial do Euro frente ao Real.',
      fallbackAwesome: 'EUR-BRL',
      fatorFallback: 1.0,
    },
    {
      code: 'taxa_desemprego',
      sgsCode: '24369',
      name: 'Taxa de Desocupação (PNAD Contínua)',
      short_name: 'Desemprego',
      category: 'atividade',
      unit: '%',
      freq: 'Móvel Trimestral',
      desc: 'Percentual de pessoas desocupadas apurado pelo IBGE.',
    },
    {
      code: 'ibc_br',
      sgsCode: '24363',
      name: 'Índice de Atividade Econômica (IBC-Br)',
      short_name: 'IBC-Br',
      category: 'atividade',
      unit: 'pts',
      freq: 'Mensal',
      desc: 'Indicador de atividade econômica do Banco Central.',
    },
    // Novos indicadores (migração 0009) — mesmas regras de erro: uma série que
    // falha não derruba as demais.
    {
      code: 'poupanca_rendimento',
      sgsCode: '195',
      name: 'Rendimento da Poupança (Mensal)',
      short_name: 'Poupança',
      category: 'juros',
      unit: '% a.m.',
      freq: 'Mensal',
      desc: 'Rendimento mensal da caderneta de poupança, calculado pelo Banco Central.',
    },
    {
      code: 'salario_minimo',
      sgsCode: '1619',
      name: 'Salário Mínimo Vigente',
      short_name: 'Salário Mínimo',
      category: 'atividade',
      unit: 'R$',
      freq: 'Mensal',
      desc: 'Valor vigente do salário mínimo nacional definido em lei.',
    },
    {
      code: 'inadimplencia',
      sgsCode: '21112',
      name: 'Inadimplência (Crédito com Recurso)',
      short_name: 'Inadimplência',
      category: 'atividade',
      unit: '%',
      freq: 'Mensal',
      desc: 'Percentual da carteira de crédito com atraso acima de 90 dias, com recursos direcionados, segundo o Banco Central.',
    },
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

  for (let i = 0; i < seriesMap.length; i++) {
    const item = seriesMap[i]
    let success = false
    const maxRetries = 3

    const resultado = buscarSerieSgs(item.sgsCode, dataInicial, dataFinal, maxRetries)
    const history = resultado ? converterPontosBcb(resultado.pontos) : []

    if (history.length === 0 && item.fallbackAwesome) {
      // Fallback do dólar/euro comercial: AwesomeAPI (USD-BRL / EUR-BRL),
      // mantendo a série SGS como fonte primária no próximo ciclo.
      const fbHist = buscarHistoricoAwesome(item.fallbackAwesome, 30)
      if (fbHist && fbHist.length > 0) {
        for (let h = 0; h < fbHist.length; h++) history.push(fbHist[h])
        console.log(
          '[BORLIM Indicators] Fallback AwesomeAPI usado para ' +
            item.code +
            ' (ref: ' +
            fbHist[fbHist.length - 1].date +
            ', val: ' +
            fbHist[fbHist.length - 1].value +
            ')',
        )
      }
    }

    if (history.length > 0) {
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
          '[BORLIM Indicators] Updated indicator: ' +
            item.code +
            ' (ref: ' +
            latest.date +
            ', val: ' +
            latest.value +
            ', fonte: ' +
            (resultado ? resultado.source : 'AwesomeAPI (fallback)') +
            ')',
        )
      } else {
        console.error('[BORLIM Indicators] Registro ' + item.code + ' não encontrado na coleção.')
      }
    } else {
      console.error('[BORLIM Indicators] Todas as fontes falharam para ' + item.code + '.')
    }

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
      '[BORLIM Indicators] Updated indicator: ' +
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
      console.log('[BORLIM Indicators] Erro ao buscar AwesomeAPI USD-BRLT: ' + e.message)
    }

    // Se a API não respondeu ou deu 0, derivar com spread padrão sobre o comercial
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

    // 2. Atualizar Dólar Cartão (Base PTAX + Spread Bancário 4.0% + IOF 4.38%)
    // Alíquota legal vigente para uso de cartão de crédito no exterior: 4,38%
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
    console.log(
      '[BORLIM Indicators] Erro ao sincronizar moedas complementares: ' + errCambio.message,
    )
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
      console.log('[BORLIM Indicators] Erro AwesomeAPI USD-BRL: ' + e.message)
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
    console.log('[BORLIM Indicators] Erro dólares derivados: ' + errDolares.message)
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
          '[BORLIM Indicators] Updated indicator: ' +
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
    console.log('[BORLIM Indicators] Erro AwesomeAPI mercados (EUR/BTC/XAU): ' + errMercado.message)
  }

  console.log(
    '[BORLIM Indicators] 6-hour cron update completed. Total updated: ' +
      updatedCount +
      '/' +
      (seriesMap.length + 3) +
      (failedIndicators.length > 0
        ? '. Failed: ' + failedIndicators.join(', ')
        : '. All succeeded.'),
  )
})
