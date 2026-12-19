// Acesso ao motor oficial de cálculo da Reforma Tributária do Consumo
// (CBS / IBS / Imposto Seletivo) da Receita Federal.
//
// FONTE: Calculadora de Tributos da Receita Federal — projeto aberto
// (github.com/ReceitaFederal/calculadora-rtc-regime-regular), instância de
// produção restrita em consumo.tributos.gov.br. O cálculo é feito NA RECEITA:
// este portal não recalcula nada por conta própria, apenas envia a operação e
// apresenta o resultado, a memória de cálculo e os erros por item.
//
// As funções abaixo conversam com o próprio backend (/backend/v1/...), e não
// direto com a Receita, porque a API oficial não envia cabeçalho CORS — o
// navegador bloquearia a chamada. Ver pocketbase/hooks/calculadora_rtc_*.js.
import pb from '@/lib/pocketbase/client'

/* ============================== TIPOS ============================== */

export interface ItemRtc {
  numero: number
  ncm?: string
  nbs?: string
  cst: string
  cClassTrib: string
  baseCalculo?: number
  quantidade?: number
  unidade?: string
  aliquotasNominais?: {
    cbs: number
    ibsEstadual: number
    ibsMunicipal: number
  }
}

export interface OperacaoRtc {
  id: string
  versao: string
  dhFatoGerador: string
  municipio: number
  uf: string
  tpDoc?: number
  itens: ItemRtc[]
}

export interface GrupoValorIbsCbs {
  vBC?: string
  gIBSUF?: { pIBSUF?: string; gRed?: { pRedAliq?: string; pAliqEfet?: string }; vIBSUF?: string }
  gIBSMun?: { pIBSMun?: string; gRed?: { pRedAliq?: string; pAliqEfet?: string }; vIBSMun?: string }
  vIBS?: string
  gCBS?: { pCBS?: string; gRed?: { pRedAliq?: string; pAliqEfet?: string }; vCBS?: string }
}

export interface ResultadoIbscbsItem {
  CST?: string
  cClassTrib?: string
  gIBSCBS?: GrupoValorIbsCbs
  memoriaCalculo?: Record<string, string>
}

export interface ErroItemRtc {
  code?: string
  title?: string
  pointer?: string
  detail?: string
}

export interface ObjetoResultadoRtc {
  nObj?: number
  estadoItem?: string
  tribCalc?: { IBSCBS?: ResultadoIbscbsItem; IS?: Record<string, unknown> }
  erros?: ErroItemRtc[]
}

export interface TotalResultadoRtc {
  tribCalc?: {
    IBSCBSTot?: {
      vBCIBSCBS?: string
      gIBS?: {
        gIBSUF?: { vIBSUF?: string; vDif?: string; vDevTrib?: string }
        gIBSMun?: { vIBSMun?: string; vDif?: string; vDevTrib?: string }
        vIBS?: string
        vCredPres?: string
        vCredPresCondSus?: string
      }
      gCBS?: { vCBS?: string; vDif?: string; vDevTrib?: string }
      gMono?: Record<string, string>
    }
  }
}

export interface ResultadoCalculoRtc {
  objetos?: ObjetoResultadoRtc[]
  total?: TotalResultadoRtc
}

export interface RespostaCalculoRtc {
  modo?: string
  status?: number
  resultado?: ResultadoCalculoRtc | { detail?: string; title?: string } | null
}

export interface CstGrupo {
  codigo: string
  descricao: string
  id?: number
  classificacoesTributarias?: { codigo: string; descricao: string }[]
}

export interface ClassificacaoTributaria {
  codigo: string
  descricao: string
  descricaoTratamentoTributario?: string
  nomenclatura?: string
  possuiPercentualReducao?: boolean
  tipoAliquota?: string
}

export interface UfRtc {
  codigo: number
  sigla: string
  nome: string
}

export interface MunicipioRtc {
  codigo: number
  nome: string
}

export interface VersaoMotorRtc {
  ambiente?: string
  versaoApp?: string
  versaoDb?: string
  dataVersaoDb?: string
  descricaoVersaoDb?: string
}

/* ============================ CHAMADAS ============================ */

/** Envia a operação ao motor oficial. */
export async function calcularNoMotorOficial(
  operacao: OperacaoRtc,
  modo: 'observabilidade' | 'regime-geral' = 'observabilidade',
): Promise<RespostaCalculoRtc> {
  return pb.send<RespostaCalculoRtc>('/backend/v1/calculadora-rtc/calcular', {
    method: 'POST',
    body: { operacao, modo },
  })
}

/** Consulta genérica das tabelas oficiais. */
async function consultarDados<T>(
  recurso: string,
  params: Record<string, string> = {},
): Promise<{ status: number; dados: T | null }> {
  const busca = new URLSearchParams({ recurso, ...params })
  try {
    const r = await pb.send<{ status: number; dados: T | null }>(
      `/backend/v1/calculadora-rtc/dados?${busca.toString()}`,
      { method: 'GET' },
    )
    return { status: r?.status ?? 0, dados: (r?.dados ?? null) as T | null }
  } catch (erro) {
    const status = (erro as { status?: number })?.status ?? 0
    const resposta = (erro as { response?: { dados?: T } })?.response
    return { status, dados: (resposta?.dados ?? null) as T | null }
  }
}

export const getVersaoMotor = () => consultarDados<VersaoMotorRtc>('versao')
export const getUfs = () => consultarDados<UfRtc[]>('ufs')
export const getMunicipios = (siglaUf: string) =>
  consultarDados<MunicipioRtc[]>('municipios', { siglaUf })
export const getCstCbsIbs = (data: string) =>
  consultarDados<CstGrupo[]>('cst-cbs-ibs', { data })
export const getClassificacoes = (data: string) =>
  consultarDados<ClassificacaoTributaria[]>('classificacoes', { data })

/** Alíquota de referência. 404 = ainda não publicada para a data (é o caso de 2027 hoje). */
export async function getAliquotaUniao(data: string): Promise<number | null> {
  const r = await consultarDados<{ aliquotaReferencia?: number }>('aliquota-uniao', { data })
  if (r.status !== 200 || !r.dados) return null
  return typeof r.dados.aliquotaReferencia === 'number' ? r.dados.aliquotaReferencia : null
}

export async function getAliquotaUf(codigoUf: string, data: string): Promise<number | null> {
  const r = await consultarDados<{ aliquotaReferencia?: number }>('aliquota-uf', {
    codigoUf,
    data,
  })
  if (r.status !== 200 || !r.dados) return null
  return typeof r.dados.aliquotaReferencia === 'number' ? r.dados.aliquotaReferencia : null
}

export async function getAliquotaMunicipio(
  codigoMunicipio: string,
  data: string,
): Promise<number | null> {
  const r = await consultarDados<{ aliquotaReferencia?: number }>('aliquota-municipio', {
    codigoMunicipio,
    data,
  })
  if (r.status !== 200 || !r.dados) return null
  return typeof r.dados.aliquotaReferencia === 'number' ? r.dados.aliquotaReferencia : null
}

/* ============================ AUXILIARES ============================ */

/** "1200.00" (string da API) -> 1200 */
export function numeroApi(valor: unknown): number {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0
  if (typeof valor === 'string') {
    const n = Number(valor.replace(',', '.'))
    return Number.isFinite(n) ? n : 0
  }
  return 0
}

export function formatarBRL(valor: number): string {
  return valor.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export function formatarPct(valor: number): string {
  return `${valor.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`
}

/** Alíquotas nominais só podem ser informadas a partir de 01/01/2027 (REG-036 / REG-037). */
export function exigeAliquotasNominais(dataIso: string): boolean {
  return dataIso >= '2027-01-01'
}

/** Modelos de documento fiscal aceitos pelo motor (dados-abertos/dfe/grupos). */
export const TIPOS_DOCUMENTO = [
  { valor: 55, rotulo: 'NF-e (55) — mercadorias' },
  { valor: 65, rotulo: 'NFC-e (65) — consumidor' },
  { valor: 91, rotulo: 'NFS-e (91) — serviços' },
] as const
