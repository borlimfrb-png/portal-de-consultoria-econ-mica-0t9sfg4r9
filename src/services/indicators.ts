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
 * A rota é protegida por $apis.requireAuth() + papel is_admin: quando não há
 * sessão de administrador no cliente, a rota responde 401/403 e o resultado
 * vem com semPermissao=true (o chamador decide como tratar).
 */
export async function syncIndicatorsNow(): Promise<SyncIndicatorsResult> {
  try {
    const resposta = await pb.send<{
      message?: string
      updated?: number
      total?: number
    }>('/backend/v1/sync/indicators', { method: 'POST' })
    return {
      ok: true,
      semPermissao: false,
      mensagem: resposta?.message,
      atualizados: resposta?.updated,
      total: resposta?.total,
    }
  } catch (error) {
    console.error('Erro ao acionar sincronização manual de indicadores:', error)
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
  }
}
