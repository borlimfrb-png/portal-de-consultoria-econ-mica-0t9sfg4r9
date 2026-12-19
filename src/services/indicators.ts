import pb from '@/lib/pocketbase/client'
import { EconomicIndicator, HistoryPoint, IndicatorCategory } from '@/types'

const numSeguro = (valor: unknown, padrao = 0): number => {
  const n = typeof valor === 'number' ? valor : Number(valor)
  return typeof n === 'number' && !isNaN(n) && isFinite(n) ? n : padrao
}

/**
 * Normaliza um registro vindo do banco: alguns registros gravados pela
 * sincronização têm history malformado (array de números/char codes, itens sem
 * date/value) ou campos ausentes. Sem essa defesa, o render da página de
 * Indicadores lança exceção (ex.: undefined.toLocaleString) e a tela fica branca.
 */
function normalizarIndicador(ind: EconomicIndicator): EconomicIndicator {
  const historyBruta: unknown = ind?.history
  const history: HistoryPoint[] = Array.isArray(historyBruta)
    ? historyBruta
        .filter(
          (pt): pt is HistoryPoint =>
            Boolean(pt) &&
            typeof pt === 'object' &&
            !Array.isArray(pt) &&
            typeof (pt as HistoryPoint).value === 'number' &&
            !isNaN((pt as HistoryPoint).value) &&
            isFinite((pt as HistoryPoint).value),
        )
        .map((pt) => ({
          date: typeof pt.date === 'string' ? pt.date : '',
          value: numSeguro(pt.value),
        }))
    : []

  return {
    ...ind,
    code: typeof ind?.code === 'string' ? ind.code : '',
    name: typeof ind?.name === 'string' ? ind.name : 'Indicador',
    short_name: typeof ind?.short_name === 'string' ? ind.short_name : ind?.name || 'Indicador',
    category: ind?.category ?? 'atividade',
    unit: typeof ind?.unit === 'string' ? ind.unit : '',
    current_value: numSeguro(ind?.current_value),
    previous_value: ind?.previous_value == null ? undefined : numSeguro(ind.previous_value),
    variation: ind?.variation == null ? undefined : numSeguro(ind.variation),
    reference_date: typeof ind?.reference_date === 'string' ? ind.reference_date : '',
    source: typeof ind?.source === 'string' ? ind.source : '',
    source_code: typeof ind?.source_code === 'string' ? ind.source_code : undefined,
    description: typeof ind?.description === 'string' ? ind.description : undefined,
    frequency: typeof ind?.frequency === 'string' ? ind.frequency : undefined,
    history,
  }
}

export async function getEconomicIndicators(): Promise<EconomicIndicator[]> {
  try {
    const records = await pb.collection('economic_indicators').getFullList<EconomicIndicator>({
      sort: 'display_order',
      requestKey: null,
    })
    return (Array.isArray(records) ? records : []).map(normalizarIndicador)
  } catch (error) {
    console.error('Erro ao buscar indicadores econômicos:', error)
    return []
  }
}

export async function getIndicatorsByCategory(
  category: IndicatorCategory,
): Promise<EconomicIndicator[]> {
  try {
    const records = await pb.collection('economic_indicators').getFullList<EconomicIndicator>({
      filter: `category = "${category}"`,
      sort: 'display_order',
      requestKey: null,
    })
    return (Array.isArray(records) ? records : []).map(normalizarIndicador)
  } catch (error) {
    console.error(`Erro ao buscar indicadores para a categoria ${category}:`, error)
    return []
  }
}

export async function getIndicatorByCode(code: string): Promise<EconomicIndicator | null> {
  try {
    const record = await pb
      .collection('economic_indicators')
      .getFirstListItem<EconomicIndicator>(`code = "${code}"`, { requestKey: null })
    return record ? normalizarIndicador(record) : null
  } catch (error) {
    console.error(`Erro ao buscar indicador pelo código ${code}:`, error)
    return null
  }
}

export type SyncIndicatorsResult = {
  ok: boolean
  /** 401/403 = sem sessão de administrador; o botão cai no modo "recarregar do banco". */
  semPermissao: boolean
  mensagem?: string
  atualizados?: number
  total?: number
}

/**
 * Aciona a sincronização manual no backend (POST /backend/v1/sync/indicators).
 * A rota é pública porque só relê séries oficiais públicas (IPEA/BCB,
 * AwesomeAPI) e regrava os mesmos registros. Sempre que a rota for chamada
 * pelo botão "Atualizar agora", os dados são buscados na fonte e o banco é
 * atualizado antes da resposta — nada de "recarregar do banco".
 * semPermissao existe só como rede de segurança, caso a rota volte a exigir
 * sessão de administrador.
 */
export async function syncIndicatorsNow(): Promise<SyncIndicatorsResult> {
  // Tempo limite: a sincronização consulta várias fontes externas; sem limite
  // o botão poderia ficar em "Atualizando..." para sempre.
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 90_000)
  try {
    const resposta = await pb.send<{
      message?: string
      updated?: number
      total?: number
    }>('/backend/v1/sync/indicators', { method: 'POST', signal: controller.signal })
    return {
      ok: true,
      semPermissao: false,
      mensagem: resposta?.message,
      atualizados: resposta?.updated,
      total: resposta?.total,
    }
  } catch (error) {
    console.error('Erro ao acionar sincronização manual de indicadores:', error)
    if (controller.signal.aborted) {
      return {
        ok: false,
        semPermissao: false,
        mensagem: 'A atualização demorou demais e foi interrompida. Tente novamente em instantes.',
      }
    }
    const status = (error as { status?: number })?.status
    const semPermissao = status === 401 || status === 403
    return {
      ok: false,
      semPermissao,
      mensagem:
        (error as { message?: string })?.message ||
        (semPermissao
          ? 'Sessão de administrador necessária para atualizar as séries agora.'
          : 'Não foi possível acionar a atualização agora.'),
    }
  } finally {
    clearTimeout(timer)
  }
}
