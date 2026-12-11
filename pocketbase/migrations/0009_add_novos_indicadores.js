// Migração 0009 — ampliar o conjunto de indicadores econômicos do portal.
//
// Novos indicadores (semeados apenas se o código ainda não existir):
//   SGS (via cadeia BCB → r.jina.ai de sgs_fetch.js):
//     - poupanca_rendimento (série 195)  — rendimento mensal da poupança
//     - salario_minimo (série 1619)      — salário mínimo vigente
//     - inadimplencia (série 21112)      — inadimplência da carteira de crédito
//   AwesomeAPI (funciona sem restrição):
//     - euro_a_vista     (EUR-BRL) — euro à vista no mercado livre
//     - bitcoin_brl      (BTC-BRL) — Bitcoin em reais
//     - ouro_grama       (XAU-BRL) — onça de ouro convertida em grama
//
// Os valores iniciais são apenas "semente" de apresentação (o robô de sync os
// sobrescreve na primeira execução); não substituem a fonte oficial.
migrate(
  (app) => {
    const indicatorsCol = app.findCollectionByNameOrId('economic_indicators')

    // Adiciona a categoria "mercado" (Bitcoin, Ouro, Inadimplência) se ainda não existir.
    // A opção do campo select pode expor a lista como "values" (v0.23+) ou
    // "selectValues" — tentamos as duas formas, idempotentemente.
    const categoryField = indicatorsCol.fields.find((f) => f.name === 'category')
    if (categoryField) {
      const valores = categoryField.values || categoryField.selectValues
      if (Array.isArray(valores) && valores.indexOf('mercado') === -1) {
        const novaLista = valores.concat(['mercado'])
        try {
          categoryField.values = novaLista
        } catch (_) {}
        try {
          categoryField.selectValues = novaLista
        } catch (_) {}
        app.save(indicatorsCol)
      }
    }

    const gerarHistorico = (atual, drift, noise, pontos, dataFimStr) => {
      const pad = (n) => (n < 10 ? '0' + n : '' + n)
      const fim = dataFimStr ? new Date(dataFimStr) : new Date()
      const hist = []
      for (let i = pontos - 1; i >= 0; i--) {
        const d = new Date(fim)
        d.setDate(d.getDate() - i * 3)
        const progresso = (pontos - 1 - i) / (pontos - 1)
        const base = atual - drift * (1 - progresso)
        const rand = (Math.sin(i * 1.3) + Math.cos(i * 0.6)) * noise
        const val = +(base + rand).toFixed(4)
        hist.push({
          date: d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()),
          value: Math.max(0.0001, val),
        })
      }
      return hist
    }

    let dataBase = '2026-11-30'
    try {
      const dc = app.findFirstRecordByData('economic_indicators', 'code', 'dolar_comercial')
      const rd = dc.getString('reference_date')
      if (rd) dataBase = rd
    } catch (_) {}

    const seeds = [
      {
        code: 'poupanca_rendimento',
        name: 'Poupança (Rendimento Mensal)',
        short_name: 'Poupança',
        category: 'juros',
        value: 0.62,
        drift: 0.05,
        noise: 0.03,
        unit: '% a.m.',
        frequency: 'Mensal',
        source: 'Banco Central do Brasil — SGS',
        source_code: '195',
        description:
          'Rendimento mensal da caderneta de poupança, referência mínima de remuneração para o poupador individual.',
        display_order: 12,
      },
      {
        code: 'salario_minimo',
        name: 'Salário Mínimo Vigente',
        short_name: 'Salário Mínimo',
        category: 'atividade',
        value: 1518.0,
        drift: 15,
        noise: 0,
        unit: 'R$',
        frequency: 'Definido por Lei',
        source: 'Banco Central do Brasil — SGS',
        source_code: '1619',
        description:
          'Valor nacional vigente do salário mínimo, piso salarial formal da economia brasileira, definido por lei federal.',
        display_order: 13,
      },
      {
        code: 'inadimplencia',
        name: 'Inadimplência da Carteira de Crédito',
        short_name: 'Inadimplência',
        category: 'mercado',
        value: 2.9,
        drift: 0.15,
        noise: 0.08,
        unit: '%',
        frequency: 'Mensal',
        source: 'Banco Central do Brasil — SGS',
        source_code: '21112',
        description:
          'Percentual da carteira de crédito do sistema financeiro com parcelas em atraso de mais de 90 dias. Termômetro do risco de crédito e da saúde das famílias e empresas.',
        display_order: 14,
      },
      {
        code: 'euro_a_vista',
        name: 'Euro À Vista (Mercado Livre)',
        short_name: 'Euro À Vista',
        category: 'cambio',
        value: 6.41,
        drift: 0.05,
        noise: 0.02,
        unit: 'R$',
        frequency: 'Tempo Real / Diário',
        source: 'AwesomeAPI / Mercado de Câmbio',
        source_code: 'EUR-BRL',
        description:
          'Cotação à vista do Euro no mercado livre de câmbio, com liquidação imediata, refletindo oferta e demanda do dia.',
        display_order: 15,
        destaque: true,
      },
      {
        code: 'bitcoin_brl',
        name: 'Bitcoin (BTC em Reais)',
        short_name: 'Bitcoin',
        category: 'mercado',
        value: 492000.0,
        drift: 8000,
        noise: 9000,
        unit: 'R$',
        frequency: 'Tempo Real',
        source: 'AwesomeAPI / Cripto em Tempo Real',
        source_code: 'BTC-BRL',
        description:
          'Preço do Bitcoin negociado em reais, termômetro do mercado global de criptoativos e de apetite por risco.',
        display_order: 16,
        destaque: true,
      },
      {
        code: 'ouro_grama',
        name: 'Ouro (Grama, XAU-BRL)',
        short_name: 'Ouro (g)',
        category: 'mercado',
        value: 688.3,
        drift: 12,
        noise: 6,
        unit: 'R$',
        frequency: 'Tempo Real',
        source: 'AwesomeAPI / Mercados Internacionais (onça-troy ÷ 31,1035)',
        source_code: 'XAU-BRL',
        description:
          'Cotação do grama de ouro em reais, derivada da onça-troy internacional (XAU/USD) dividida por 31,1035 e convertida pelo câmbio vigente. Referência de reserva de valor em períodos de incerteza.',
        display_order: 17,
        destaque: true,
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
      rec.set('category', s.category)
      rec.set('current_value', s.value)
      rec.set('previous_value', +(s.value - s.drift / 10).toFixed(4))
      rec.set('variation', +(s.drift / 10).toFixed(4))
      rec.set('unit', s.unit)
      rec.set('frequency', s.frequency)
      rec.set('reference_date', dataBase)
      rec.set('source', s.source)
      rec.set('source_code', s.source_code)
      rec.set('description', s.description)
      rec.set('display_order', s.display_order)
      rec.set('is_featured', s.destaque === true)
      rec.set('history', gerarHistorico(s.value, s.drift, s.noise, 30, dataBase))
      app.save(rec)
    }
  },
  (app) => {
    const codes = [
      'poupanca_rendimento',
      'salario_minimo',
      'inadimplencia',
      'euro_a_vista',
      'bitcoin_brl',
      'ouro_grama',
    ]
    for (let i = 0; i < codes.length; i++) {
      try {
        const rec = app.findFirstRecordByData('economic_indicators', 'code', codes[i])
        app.delete(rec)
      } catch (_) {}
    }
  },
)
