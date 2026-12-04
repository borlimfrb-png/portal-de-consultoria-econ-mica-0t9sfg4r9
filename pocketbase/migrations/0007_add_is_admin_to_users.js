// Adiciona o flag de perfil de administrador ao usuário, usado pelo hook de
// sincronização de indicadores para autorizar a rota manual.
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    if (!users.fields.getByName('is_admin')) {
      users.fields.add(new BoolField({ name: 'is_admin' }))
      app.save(users)
    }

    // O dono do portal (usuário semeado nas migrações anteriores) é administrador.
    try {
      const admin = app.findAuthRecordByEmail('_pb_users_auth_', 'flavio@borlim.com.br')
      if (!admin.getBool('is_admin')) {
        admin.set('is_admin', true)
        app.save(admin)
      }
    } catch (_) {
      // Usuário ainda não existe nesta cópia do banco; nada a fazer aqui.
    }
  },
  (app) => {
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    const field = users.fields.getByName('is_admin')
    if (field) {
      users.fields.removeByName('is_admin')
      app.save(users)
    }
  },
)
