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
// 3) A rota exige sessão ($apis.requireAuth: não logado recebe 401) e papel
//    de administrador (users.is_admin = true). Quem não for admin recebe 403.
//
// 4) `history` precisa de CÓPIA em array JS puro antes de ser alterado: o
//    valor devolvido por rec.get('history') não é um array nativo e rejeitava
//    a gravação com "history: Must be a valid json value" nos indicadores que
//    já tinham histórico (poupança e derivados do dólar).

routerAdd(
  'POST',
  '/backend/v1/sync/indicators',
  (e) => {
    // ------------------------------------------------ verificação de admin
    // O middleware requireAuth já barrou quem não está logado (401).
    const isAdmin = !!(e.auth && e.auth.getBool('is_admin'))
    if (!isAdmin) {
      return e.json(403, {
        success: false,
        message: 'Acesso negado: apenas administradores podem atualizar os indicadores.',
      })
    }

    // ------------------------------------------------------------- séries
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
        const val =
          typeof rawVal === 'number' ? rawVal : parseFloat(String(rawVal).replace(',', '.'))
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
        const texto = JSON.stringify(bruto)
        const copia = JSON.parse(texto)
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
        console.error('[BORLIM Sync] BCB ' + sgsCode + ' erro: ' + err.message)
        return null
      }
      if (!res || res.statusCode !== 200) return null
      const pontos = extrairPontos(res)
      return pontos ? converter(pontos) : null
    }

    const buscarIpea = (ipeaCode) => {
      const url =
        "https://www.ipeadata.gov.br/api/odata4/ValoresSerie(SERCODIGO='" + ipeaCode + "')"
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

    const getJson = (url, timeoutSeg) => {
      try {
        const res = $http.send({
          url: url,
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'User-Agent': 'PortalConsultoriaEconomica/1.0',
          },
          timeout: timeoutSeg || 20,
        })
        if (res && res.statusCode === 200) return res.json
        console.error('[BORLIM Sync] ' + url + ' respondeu ' + (res ? res.statusCode : 'nada'))
        return null
      } catch (err) {
        console.error('[BORLIM Sync] ' + url + ' erro: ' + err.message)
        return null
      }
    }

    // Grava um ponto no histórico de um indicador, reutilizando a última data
    // quando já existe ponto do mesmo dia.
    const gravarPonto = (code, valor, data, decimais, variacao) => {
      let rec = null
      try {
        rec = $app.findFirstRecordByData('economic_indicators', 'code', code)
      } catch (_) {
        return false
      }
      const hist = copiarHistorico(rec)
      const dec = decimais === undefined ? 4 : decimais
      const v = Math.round(valor * Math.pow(10, dec)) / Math.pow(10, dec)
      const ultimo = hist.length > 0 ? hist[hist.length - 1] : null
      if (!ultimo || ultimo.date !== data) {
        hist.push({ date: data, value: v })
        if (hist.length > 90) hist.shift()
      } else {
        ultimo.value = v
      }
      const anterior = rec.getFloat('current_value') || v
      rec.set('previous_value', Math.round(anterior * Math.pow(10, dec)) / Math.pow(10, dec))
      rec.set('current_value', v)
      rec.set(
        'variation',
        Math.round((variacao !== undefined ? variacao : v - anterior) * 100) / 100,
      )
      rec.set('reference_date', data)
      rec.set('history', hist)
      $app.save(rec)
      return true
    }

    // ------------------------------------------------------- loop principal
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
    let ptaxAtual = 0
    let ptaxData = hoje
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
      if (item.code === 'dolar_comercial') {
        ptaxAtual = latest.value
        ptaxData = latest.date
      }
    }

    // ------------------------- poupança: derivada da Selic (regra oficial)
    // O IPEA não publica o rendimento da caderneta. Regra em vigor: com Selic
    // acima de 8,5% a.a. a poupança rende 0,5% ao mês + TR; abaixo disso, 70%
    // da Selic mensal. TR tratada como zero (prática desde 2017).
    try {
      if (selicAtual > 0) {
        const rendimento = selicAtual > 8.5 ? 0.5 : Math.round((selicAtual / 12) * 0.7 * 100) / 100
        if (gravarPonto('poupanca_rendimento', rendimento, hoje, 2, 0)) {
          updatedCount++
          console.log(
            '[BORLIM Sync] poupanca_rendimento <- derivada da Selic (' + rendimento + '% a.m.)',
          )
        }
      }
    } catch (errPoup) {
      console.error('[BORLIM Sync] Erro no derivado da poupança: ' + errPoup.message)
    }

    // ------------------------------------------- cotações à vista (mercado)
    // Fonte 1: AwesomeAPI (limite baixo; quando responde 429 cai nas seguintes).
    // Fonte 2: IPEA (dólar turismo) e CoinGecko (Bitcoin e ouro).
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
        console.log('[BORLIM Sync] AwesomeAPI respondeu — cotações em tempo real.')
      } else {
        console.error(
          '[BORLIM Sync] AwesomeAPI indisponível (status ' +
            (aw ? aw.statusCode : 'sem resposta') +
            ') — usando fontes alternativas.',
        )
      }
    } catch (errAw) {
      console.error('[BORLIM Sync] AwesomeAPI erro: ' + errAw.message)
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
        console.log('[BORLIM Sync] ' + code + ' <- AwesomeAPI (' + valor + ')')
      }
    }

    if (awJson) {
      cotacaoAwesome('dolar_a_vista', awJson.USDBRL, 4)
      cotacaoAwesome('euro_a_vista', awJson.EURBRL, 4)
      cotacaoAwesome('bitcoin_brl', awJson.BTCBRL, 2)
      cotacaoAwesome('ouro_grama', awJson.XAUBRL, 2)
      cotacaoAwesome('dolar_turismo', awJson.USDBRLT, 4)
    }

    // Dólar turismo pelo IPEA (câmbio turismo venda, diário) quando necessário
    try {
      let turismoOk = false
      try {
        const rec = $app.findFirstRecordByData('economic_indicators', 'code', 'dolar_turismo')
        turismoOk = rec.getString('reference_date') === hoje
      } catch (_) {}
      if (!turismoOk) {
        const serie = buscarIpea('GM366_ERTUR366')
        if (serie && serie.length > 0) {
          const p = serie[serie.length - 1]
          if (gravarPonto('dolar_turismo', p.value, p.date, 4)) {
            updatedCount++
            console.log('[BORLIM Sync] dolar_turismo <- IPEA (' + p.value + ' em ' + p.date + ')')
          }
        }
      }
    } catch (errTur) {
      console.error('[BORLIM Sync] Erro no dólar turismo: ' + errTur.message)
    }

    // Bitcoin e ouro via CoinGecko (sem chave, sem cota agressiva)
    try {
      let precisaBtc = true
      let precisaOuro = true
      try {
        precisaBtc =
          $app
            .findFirstRecordByData('economic_indicators', 'code', 'bitcoin_brl')
            .getString('reference_date') !== hoje
      } catch (_) {}
      try {
        precisaOuro =
          $app
            .findFirstRecordByData('economic_indicators', 'code', 'ouro_grama')
            .getString('reference_date') !== hoje
      } catch (_) {}

      if (precisaBtc || precisaOuro) {
        const cg = getJson(
          'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,pax-gold&vs_currencies=brl',
          25,
        )
        if (cg) {
          if (precisaBtc && cg.bitcoin && cg.bitcoin.brl > 0) {
            if (gravarPonto('bitcoin_brl', cg.bitcoin.brl, hoje, 2)) {
              updatedCount++
              console.log('[BORLIM Sync] bitcoin_brl <- CoinGecko (' + cg.bitcoin.brl + ')')
            }
          }
          if (precisaOuro && cg['pax-gold'] && cg['pax-gold'].brl > 0) {
            // pax-gold = onça-troy em BRL; grama = onça ÷ 31,1035
            const grama = cg['pax-gold'].brl / 31.1035
            if (gravarPonto('ouro_grama', grama, hoje, 2)) {
              updatedCount++
              console.log('[BORLIM Sync] ouro_grama <- CoinGecko (' + grama.toFixed(2) + '/g)')
            }
          }
        }
      }
    } catch (errCg) {
      console.error('[BORLIM Sync] Erro no CoinGecko: ' + errCg.message)
    }

    // ------------------------------------- derivados de câmbio a partir do PTAX
    try {
      if (ptaxAtual > 0) {
        let cdi = 0
        try {
          cdi = $app
            .findFirstRecordByData('economic_indicators', 'code', 'cdi')
            .getFloat('current_value')
        } catch (_) {}

        const futuro = cdi > 0 ? ptaxAtual * Math.pow(1 + cdi / 100, 30 / 365) : ptaxAtual

        if (gravarPonto('dolar_futuro', futuro, ptaxData, 4)) {
          updatedCount++
          console.log('[BORLIM Sync] dolar_futuro <- PTAX projetado pelo CDI (' + ptaxData + ')')
        }
        if (gravarPonto('dolar_cartao', ptaxAtual * 1.04 * 1.0438, ptaxData, 4)) {
          updatedCount++
          console.log(
            '[BORLIM Sync] dolar_cartao <- PTAX + spread 4% + IOF 4,38% (' + ptaxData + ')',
          )
        }
        if (gravarPonto('dolar_paralelo', ptaxAtual * 1.02, ptaxData, 4)) {
          updatedCount++
          console.log('[BORLIM Sync] dolar_paralelo <- PTAX + spread de 2% (' + ptaxData + ')')
        }

        // À vista: quando a AwesomeAPI está em cota, o PTAX serve de referência
        // de fechamento do dia para dólar e euro à vista.
        const jaAtualizadoHoje = (code) => {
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
          !jaAtualizadoHoje('dolar_a_vista') &&
          gravarPonto('dolar_a_vista', ptaxAtual, ptaxData, 4)
        ) {
          updatedCount++
          console.log('[BORLIM Sync] dolar_a_vista <- PTAX do dia (' + ptaxAtual + ')')
        }

        let euroPtax = 0
        try {
          euroPtax = $app
            .findFirstRecordByData('economic_indicators', 'code', 'euro_comercial')
            .getFloat('current_value')
        } catch (_) {}
        if (
          !jaAtualizadoHoje('euro_a_vista') &&
          euroPtax > 0 &&
          gravarPonto('euro_a_vista', euroPtax, ptaxData, 4)
        ) {
          updatedCount++
          console.log('[BORLIM Sync] euro_a_vista <- PTAX do euro (' + euroPtax + ')')
        }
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
  },
  $apis.requireAuth(),
)
