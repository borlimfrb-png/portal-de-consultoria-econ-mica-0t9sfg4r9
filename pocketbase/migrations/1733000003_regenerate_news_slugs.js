/// <reference path="../pb_data/types.d.ts" />
// Migração 1733000003 — regenera slugs de news_articles com resíduo de acentuação.
//
// Contexto: os títulos de vários registros estão gravados com encoding quebrado
// (caracteres não-ASCII viraram '?' / U+FFFD, ex.: "servi�os"), então o NFD não
// encontra nada para remover e o slug fica com resíduo ("servi-o"). A migração:
//   1. tenta reparar o título em MEMÓRIA (mojibake latin-1→UTF-8) e regenera o slug;
//   2. se o título reparado ainda tiver perdido informação, usa o segmento final do
//      caminho da source_url (que a Folha/G1 mantêm sem acentos, ex. ".../servicos/...")
//      e regenera o slug por cima dele.
// O campo title NUNCA é gravado — só o slug.
// Idempotente: recalcula o slug e só grava se for diferente do atual.

migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('news_articles')

    const mojibakeFix = (s) => {
      try {
        const latin1Bytes = []
        for (const ch of s) {
          const c = ch.codePointAt(0)
          if (c > 0xff) return null // já é UTF-8 de verdade; não mexe
          latin1Bytes.push(c)
        }
        const repaired = Buffer.from(latin1Bytes).toString('utf-8')
        // só aceita se de fato reparou (contém caractere não-ASCII de verdade)
        return /[^\x00-\x7f]/.test(repaired) ? repaired : null
      } catch (_) {
        return null
      }
    }

    const slugify = (s) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80)
        .replace(/-+$/g, '')

    const slugFromUrl = (url) => {
      try {
        const path = url.split('?')[0].split('#')[0]
        const last = path
          .split('/')
          .filter(Boolean)
          .pop()
          .replace(/\.(shtml|html|htm|ghtml|aspx|php)$/i, '')
        return slugify(last)
      } catch (_) {
        return ''
      }
    }

    const slugTakenByOther = (slug, selfId) => {
      try {
        const rec = app.findFirstRecordByFilter(collection, 'slug = {:slug} && id != {:id}', {
          slug: slug,
          id: selfId,
        })
        return !!rec
      } catch (_) {
        return false
      }
    }

    const records = app.findRecordsByFilter(collection, "slug != ''", '-created', 10000, 0)
    let updated = 0
    let viaTitulo = 0
    let viaUrl = 0
    let semFonte = 0

    for (const record of records) {
      const oldSlug = record.getString('slug')
      let newSlug = ''

      // 1) Título: tenta reparar mojibake antes de gerar o slug.
      const tituloReparado = mojibakeFix(record.getString('title')) || record.getString('title')
      newSlug = slugify(tituloReparado)

      // 2) Se o slug veio vazio ou com resíduo de caracteres perdidos, usa a URL.
      const perdeuInfo = !newSlug || /\?/.test(newSlug)
      if (perdeuInfo) {
        const daUrl = slugFromUrl(record.getString('source_url') || '')
        if (daUrl) {
          newSlug = daUrl
          viaUrl++
        } else {
          semFonte++
        }
      } else if (newSlug !== oldSlug) {
        viaTitulo++
      }

      if (!newSlug) continue

      // resolve colisão com sufixo numérico (-2, -3, ...)
      let finalSlug = newSlug
      let n = 2
      while (slugTakenByOther(finalSlug, record.id)) {
        finalSlug = newSlug + '-' + n
        n++
      }

      if (finalSlug === oldSlug) continue
      record.set('slug', finalSlug)
      app.save(record)
      updated++
    }

    console.log(
      '[BORLIM Migracao Slugs] Concluída. Registros examinados:',
      records.length,
      '| slugs regenerados:',
      updated,
      '| via título:',
      viaTitulo,
      '| via source_url:',
      viaUrl,
      '| sem fonte válida:',
      semFonte,
    )
  },
  (db) => {
    // rollback: no-op seguro (slugs regenerados permanecem)
  },
)
