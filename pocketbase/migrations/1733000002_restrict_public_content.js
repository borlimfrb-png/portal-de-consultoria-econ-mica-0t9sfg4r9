// Restringe criação, edição e exclusão de economic_indicators, news_articles e
// library_documents ao administrador (is_admin). Leitura (list/view) não muda.
// Garante também o campo is_admin na coleção users (idempotente: só adiciona se faltar).
const ADMIN_RULE = '@request.auth.is_admin = true'
const RESTRICTED = ['economic_indicators', 'news_articles', 'library_documents']

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    if (!users.fields.getByName('is_admin')) {
      users.fields.add(new BoolField({ name: 'is_admin' }))
      app.save(users)
    }

    for (const name of RESTRICTED) {
      const col = app.findCollectionByNameOrId(name)
      col.createRule = ADMIN_RULE
      col.updateRule = ADMIN_RULE
      col.deleteRule = ADMIN_RULE
      app.save(col)
    }
  },
  (app) => {
    // Restaura as regras anteriores (qualquer usuário autenticado).
    for (const name of RESTRICTED) {
      const col = app.findCollectionByNameOrId(name)
      col.createRule = "@request.auth.id != ''"
      col.updateRule = "@request.auth.id != ''"
      col.deleteRule = "@request.auth.id != ''"
      app.save(col)
    }
    // O campo is_admin pertence à migração 0007 e não é removido aqui.
  },
)
