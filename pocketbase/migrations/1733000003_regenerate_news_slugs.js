// Regenera os slugs antigos de news_articles com a MESMA regra do gerador
// novo do cron_update_news.js: lowercase, remove acentos eliminando os
// caracteres combinantes do NFD, não-alfanuméricos viram hífen, sem hífens
// duplicados nas pontas, truncado em 80 chars (sem hífen residual no fim).
//
// Idempotente: um slug já conforme é recalculado para ele mesmo e não gera
// gravação. Só o campo slug é alterado — títulos, conteúdo e demais campos
// ficam intocados. Colisão de slug resolve com sufixo numérico (-2, -3, ...).
//
// Consequência aceita: as URLs antigas mudam; a listagem monta os links pelo
// campo slug, então listagem e matéria continuam consistentes entre si.
//
// Convenções da plataforma: leitura só com findRecordsByFilter (filtro string
// literal, sort/limit/offset literais, params objeto literal) — nada de
// findAllRecords/newQuery/$app.db() para varrer a coleção.
migrate(
  (app) => {
    const LOTE = 200
    let offset = 0
    let regenerados = 0

    const gerarSlug = (titulo) => {
      return String(titulo || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80)
        .replace(/-+$/g, '')
    }

    // true quando o slug já está em uso por OUTRO registro
    const slugOcupado = (slug, id) => {
      const ocupantes = app.findRecordsByFilter(
        'news_articles',
        'slug = {:slug} && id != {:id}',
        '',
        1,
        0,
        { slug: slug, id: id },
      )
      return ocupantes.length > 0
    }

    // Devolve um slug livre, acrescentando -2, -3... quando houver colisão.
    const slugUnico = (base, id) => {
      if (!slugOcupado(base, id)) return base
      for (let n = 2; n < 100; n++) {
        const candidato = base + '-' + n
        if (!slugOcupado(candidato, id)) return candidato
      }
      return ''
    }

    while (true) {
      const lote = app.findRecordsByFilter(
        'news_articles',
        "slug != ''",
        'created,id',
        LOTE,
        offset,
      )
      if (lote.length === 0) break

      for (let i = 0; i < lote.length; i++) {
        const rec = lote[i]
        const id = rec.getString('id')
        const slugAtual = rec.getString('slug')
        const recalculado = gerarSlug(rec.getString('title'))
        if (!recalculado || recalculado === slugAtual) continue
        if (slugOcupado(recalculado, id)) {
          const livre = slugUnico(recalculado, id)
          if (!livre) continue
          rec.set('slug', livre)
        } else {
          rec.set('slug', recalculado)
        }
        app.save(rec)
        regenerados++
        console.log('[BORLIM Slugs] ' + slugAtual + ' -> ' + rec.getString('slug'))
      }

      if (lote.length < LOTE) break
      offset = offset + LOTE
    }

    console.log('[BORLIM Slugs] Migração concluída: ' + regenerados + ' slugs regenerados.')
  },
  (app) => {
    // Down intencionalmente vazio: os slugs anteriores eram resíduo de
    // codificação (ex.: "servi-o") e não há como reconstruí-los de forma
    // confiável — reverter recriaria dados quebrados.
  },
)
