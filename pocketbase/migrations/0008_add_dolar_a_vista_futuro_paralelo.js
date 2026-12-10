migrate(
  (app) => {
    const indicatorsCol = app.findCollectionByNameOrId('economic_indicators')

    const formatDate = (date) => {
      const pad = (n) => (n < 10 ? '0' + n : '' + n)
      return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
    }

    const generateHistory = (current, drift, noise, points, endDateStr) => {
      const hist = []
      const end = endDateStr ? new Date(endDateStr) : new Date()
      for (let i = points - 1; i >= 0; i--) {
        const d = new Date(end)
        d.setDate(d.getDate() - i * 3)
        const progress = (points - 1 - i) / (points - 1)
        const base = current - drift * (1 - progress)
        const rand = (Math.sin(i * 1.5) + Math.cos(i * 0.7)) * noise
        const val = +(base + rand).toFixed(4)
        hist.push({ date: formatDate(d), value: Math.max(0.01, val) })
      }
      return hist
    }

    // Valores de partida: PTAX comercial e CDI já cadastrados (ou fallback)
    let baseValue = 5.75
    let baseDate = '2025-02-28'
    try {
      const dc = app.findFirstRecordByData('economic_indicators', 'code', 'dolar_comercial')
      const val = dc.getFloat('current_value')
      if (val && !isNaN(val) && val > 0) baseValue = val
      const rDate = dc.getString('reference_date')
      if (rDate) baseDate = rDate
    } catch (_) {}

    let cdiValue = 13.65
    try {
      const cdi = app.findFirstRecordByData('economic_indicators', 'code', 'cdi')
      const v = cdi.getFloat('current_value')
      if (v && !isNaN(v) && v > 0) cdiValue = v
    } catch (_) {}

    const seeds = [
      {
        code: 'dolar_a_vista',
        name: 'Dólar À Vista (Spot)',
        short_name: 'Dólar À Vista',
        value: baseValue,
        drift: -0.05,
        noise: 0.03,
        frequency: 'Tempo Real / Diário',
        source: 'AwesomeAPI / Mercado de Câmbio',
        source_code: 'USD-BRL',
        description:
          'Cotação à vista do Dólar Americano negociada no mercado de câmbio, com liquidação imediata entre instituições financeiras.',
        display_order: 9,
      },
      {
        code: 'dolar_futuro',
        name: 'Dólar Futuro (Vencimento Próximo Mês)',
        short_name: 'Dólar Futuro',
        value: +(baseValue * Math.pow(1 + cdiValue / 100, 30 / 365)).toFixed(4),
        drift: -0.04,
        noise: 0.03,
        frequency: 'Estimativa Diária',
        source: 'Estimativa: PTAX + CDI pro rata (paridade de juros)',
        source_code: 'DOL-EST',
        description:
          'Projeção do dólar para vencimento futuro, usada como referência de expectativa do mercado. Valor estimado a partir da PTAX e do CDI, não é cotação de bolsa.',
        display_order: 10,
      },
      {
        code: 'dolar_paralelo',
        name: 'Dólar Paralelo (Câmbio Informal)',
        short_name: 'Dólar Paralelo',
        value: +(baseValue * 1.02).toFixed(4),
        drift: -0.05,
        noise: 0.06,
        frequency: 'Estimativa Diária',
        source: 'Estimativa: PTAX + ágio de referência de 2%',
        source_code: 'PAR-EST',
        description:
          'Cotação do câmbio informal, fora do mercado oficial. Tem caráter apenas informativo. Valor estimado a partir da PTAX, não é cotação de mercado.',
        display_order: 11,
      },
    ]

    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i]
      let exists = true
      try {
        app.findFirstRecordByData('economic_indicators', 'code', s.code)
      } catch (_) {
        exists = false
      }
      if (exists) continue

      const rec = new Record(indicatorsCol)
      rec.set('code', s.code)
      rec.set('name', s.name)
      rec.set('short_name', s.short_name)
      rec.set('category', 'cambio')
      rec.set('current_value', s.value)
      rec.set('previous_value', +(s.value - 0.01).toFixed(4))
      rec.set('variation', 0.01)
      rec.set('unit', 'R$')
      rec.set('frequency', s.frequency)
      rec.set('reference_date', baseDate)
      rec.set('source', s.source)
      rec.set('source_code', s.source_code)
      rec.set('description', s.description)
      rec.set('display_order', s.display_order)
      rec.set('is_featured', false)
      rec.set('history', generateHistory(s.value, s.drift, s.noise, 30, baseDate))
      app.save(rec)
    }
  },
  (app) => {
    const codes = ['dolar_a_vista', 'dolar_futuro', 'dolar_paralelo']
    for (let i = 0; i < codes.length; i++) {
      try {
        const rec = app.findFirstRecordByData('economic_indicators', 'code', codes[i])
        app.delete(rec)
      } catch (_) {}
    }
  },
)
