import pb from '@/lib/pocketbase/client'
import { EconomicIndicator, IndicatorCategory } from '@/types'

export async function getEconomicIndicators(): Promise<EconomicIndicator[]> {
  try {
    const records = await pb.collection('economic_indicators').getFullList<EconomicIndicator>({
      sort: 'display_order',
      requestKey: null,
    })
    return records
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
    return records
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
    return record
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
