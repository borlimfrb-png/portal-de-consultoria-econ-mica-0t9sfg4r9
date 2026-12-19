/// <reference path="../pb_data/types.d.ts" />
// Migração 1733000004 — regenera slugs de news_articles com resíduo de acentuação (v2).
//
// Corretiva da 1733000003: títulos gravados com byte perdido ("servi?os" ou
// "servi\ufffdos") nunca produzem slug limpo a partir do título — a informação do
// acento já se perdeu na gravação. Quando o título tem essa perda, o slug limpo
// vem do segmento final da source_url (Folha/G1 mantêm o caminho sem acentos).
// O campo title NUNCA é gravado — só o slug. Idempotente: só grava se mudou.

migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId('news_articles')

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
        const partes = path.split('/').filter(Boolean)
        if (!partes.length) return ''
        const last = partes[partes.length - 1].replace(/\.(shtml|html|htm|ghtml|aspx|php)$/i, '')
        return slugify(last)
      } catch (_) {
        return ''
      }
    }

    const perdeuAcento = (titulo) => titulo.indexOf('?') !== -1 || titulo.indexOf('\ufffd') !== -1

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
      const titulo = record.getString('title')
      let newSlug = slugify(titulo)

      if (!newSlug || perdeuAcento(titulo)) {
        const daUrl = slugFromUrl(record.getString('source_url') || '')
        if (daUrl) {
          newSlug = daUrl
          viaUrl++
        } else if (!newSlug) {
          semFonte++
        }
      } else if (newSlug !== oldSlug) {
        viaTitulo++
      }

      if (!newSlug) continue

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
      '[BORLIM Migracao Slugs v2] Concluída. Registros examinados:',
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
