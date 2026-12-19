routerAdd('GET', '/backend/v1/probe-rtc', (e) => {
  return e.json(200, { ok: true })
})
