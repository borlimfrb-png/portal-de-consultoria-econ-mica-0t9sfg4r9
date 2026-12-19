// Cron de atualização dos indicadores econômicos — a cada 6 horas.
//
// O PocketBase executa o callback em outro pool de VM: nada declarado no topo
// do arquivo (nem funções de sgs_fetch.js) é visível aqui dentro. Por isso o
// cron NÃO repete a lógica: ele chama a rota única
// POST /backend/v1/sync/indicators, que concentra fontes, parsing e gravação.
//
// O host é o da própria instância (vem de $env, definido pelo PocketBase). Se
// não estiver disponível, cai no loopback do processo.

cronAdd('update_economic_indicators', '0 */6 * * *', () => {
  const porta = $env.get('PORT') || '8090'
  const urls = ['http://127.0.0.1:' + porta + '/backend/v1/sync/indicators']

  let res = null
  let ultimoErro = ''

  for (let i = 0; i < urls.length; i++) {
    try {
      res = $http.send({
        url: urls[i],
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: '{}',
        timeout: 240,
      })
      if (res && res.statusCode === 200) break
      ultimoErro = 'status ' + (res ? res.statusCode : 'sem resposta')
    } catch (err) {
      ultimoErro = err.message
      res = null
    }
  }

  if (!res || res.statusCode !== 200) {
    console.error('[BORLIM Cron] Sincronização falhou: ' + ultimoErro)
    return
  }

  const corpo = res.json || {}
  console.log(
    '[BORLIM Cron] Indicadores atualizados: ' +
      (corpo.updated !== undefined ? corpo.updated : '?') +
      ' (fonte: ' +
      (corpo.fonte || '?') +
      ')' +
      (corpo.failed && corpo.failed.length > 0 ? '. Sem dados: ' + corpo.failed.join(', ') : ''),
  )
})
