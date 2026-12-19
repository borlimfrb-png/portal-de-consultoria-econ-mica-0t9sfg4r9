// Página "Calculadora — Reforma Tributária".
//
// Diferente da calculadora educativa que já existe dentro do guia
// (src/components/calculadora/*, que calcula no navegador com fórmulas
// próprias), esta página usa o MOTOR OFICIAL da Receita Federal:
// a Calculadora de Tributos do Consumo (CBS/IBS/Imposto Seletivo), projeto
// aberto github.com/ReceitaFederal/calculadora-rtc-regime-regular, instância
// de produção restrita em consumo.tributos.gov.br.
//
// O cálculo, a memória de cálculo e os erros por item vêm todos da Receita.
// O portal envia a operação, recebe o resultado e apresenta. Nada é gravado.
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calculator,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  FileText,
  Info,
  Landmark,
  Loader2,
  MapPin,
  Plus,
  Receipt,
  RefreshCw,
  Scale,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  calcularNoMotorOficial,
  exigeAliquotasNominais,
  formatarBRL,
  formatarPct,
  getAliquotaMunicipio,
  getAliquotaUf,
  getAliquotaUniao,
  getClassificacoes,
  getCstCbsIbs,
  getMunicipios,
  getUfs,
  getVersaoMotor,
  numeroApi,
  TIPOS_DOCUMENTO,
  type ClassificacaoTributaria,
  type CstGrupo,
  type ItemRtc,
  type MunicipioRtc,
  type ObjetoResultadoRtc,
  type OperacaoRtc,
  type UfRtc,
  type VersaoMotorRtc,
} from '@/services/calculadoraRtc'
import { BotoesExportacao, memoriaParaSecao } from '@/components/calculadora/exportacaoUtils'

const inputCls =
  'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-[#082852] focus:border-[#16A34A] focus:outline-none focus:ring-1 focus:ring-[#16A34A]'
const labelCls =
  'block text-[11px] font-mono font-bold uppercase tracking-wider text-slate-600 mb-1'

type ItemForm = {
  id: string
  descricao: string
  base: 'ncm' | 'nbs'
  codigo: string
  cst: string
  cClassTrib: string
  baseCalculo: string
  quantidade: string
  unidade: string
  pctCbs: string
  pctIbsEstadual: string
  pctIbsMunicipal: string
}

const novoItemForm = (): ItemForm => ({
  id: `it-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  descricao: '',
  base: 'ncm',
  codigo: '',
  cst: '000',
  cClassTrib: '000001',
  baseCalculo: '',
  quantidade: '',
  unidade: 'UN',
  pctCbs: '8,8',
  pctIbsEstadual: '0,10',
  pctIbsMunicipal: '0',
})

function hojeISO(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

function dataBR(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso
  const [a, m, d] = iso.split('-')
  return `${d}/${m}/${a}`
}

function numeroBR(texto: string): number {
  if (!texto) return 0
  let limpo = texto.replace(/[^\d.,-]/g, '')
  if (limpo.includes(',') && limpo.includes('.')) {
    limpo = limpo.replace(/\./g, '').replace(',', '.')
  } else if (limpo.includes(',')) {
    limpo = limpo.replace(',', '.')
  }
  const n = Number(limpo)
  return Number.isFinite(n) && n >= 0 ? n : 0
}

/** Nível de destaque dos cards de resultado, conforme o estado devolvido pela Receita. */
function estadoInfo(estado?: string) {
  if (estado === 'CALCULADO' || estado === 'CALCULO_SIMULADO') {
    return {
      ok: true,
      rotulo: estado === 'CALCULO_SIMULADO' ? 'Calculado (simulado)' : 'Calculado',
      cor: 'bg-emerald-50 text-[#15803D] border-emerald-200',
    }
  }
  return {
    ok: false,
    rotulo: 'Inconsistência de entrada',
    cor: 'bg-red-50 text-red-700 border-red-200',
  }
}

export default function CalculadoraReformaTributaria() {
  const [dataFatoGerador, setDataFatoGerador] = useState(hojeISO())
  const [uf, setUf] = useState('SP')
  const [municipioCodigo, setMunicipioCodigo] = useState('')
  const [tpDoc, setTpDoc] = useState<number>(55)
  const [itens, setItens] = useState<ItemForm[]>([novoItemForm()])

  const [ufs, setUfs] = useState<UfRtc[]>([])
  const [municipios, setMunicipios] = useState<MunicipioRtc[]>([])
  const [cstGrupos, setCstGrupos] = useState<CstGrupo[]>([])
  const [classificacoes, setClassificacoes] = useState<ClassificacaoTributaria[]>([])
  const [versao, setVersao] = useState<VersaoMotorRtc | null>(null)
  const [aliquotas, setAliquotas] = useState<{
    uniao: number | null
    uf: number | null
    municipio: number | null
  }>({ uniao: null, uf: null, municipio: null })

  const [carregandoTabelas, setCarregandoTabelas] = useState(false)
  const [calculando, setCalculando] = useState(false)
  const [resultado, setResultado] = useState<ObjetoResultadoRtc[] | null>(null)
  const [total, setTotal] = useState<{
    vBC: number
    vCBS: number
    vIbsUf: number
    vIbsMun: number
    vIBS: number
  } | null>(null)
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const [memoriasAbertas, setMemoriasAbertas] = useState<Record<number, boolean>>({})

  const exigeNominais = exigeAliquotasNominais(dataFatoGerador)
  const ufSelecionada = useMemo(() => ufs.find((u) => u.sigla === uf), [ufs, uf])
  const municipioSelecionado = useMemo(
    () => municipios.find((m) => String(m.codigo) === municipioCodigo),
    [municipios, municipioCodigo],
  )

  /* -------------------------------- tabelas -------------------------------- */

  const carregarTabelas = useCallback(async (data: string) => {
    setCarregandoTabelas(true)
    try {
      const [rUfs, rCst, rClas, rVersao] = await Promise.all([
        getUfs(),
        getCstCbsIbs(data),
        getClassificacoes(data),
        getVersaoMotor(),
      ])
      if (Array.isArray(rUfs.dados)) setUfs(rUfs.dados)
      if (Array.isArray(rCst.dados)) setCstGrupos(rCst.dados)
      if (Array.isArray(rClas.dados)) setClassificacoes(rClas.dados)
      if (rVersao.dados) setVersao(rVersao.dados)
    } catch (erro) {
      console.error('Falha ao carregar as tabelas oficiais', erro)
      toast.error('Não foi possível carregar as tabelas oficiais da Receita agora.')
    } finally {
      setCarregandoTabelas(false)
    }
  }, [])

  useEffect(() => {
    void carregarTabelas(dataFatoGerador)
  }, [carregarTabelas, dataFatoGerador])

  // Municípios da UF escolhida (o motor exige o código IBGE do município).
  useEffect(() => {
    let ativo = true
    if (!uf) {
      setMunicipios([])
      return
    }
    void (async () => {
      const r = await getMunicipios(uf)
      if (ativo && Array.isArray(r.dados)) {
        setMunicipios(r.dados)
        setMunicipioCodigo((atual) =>
          r.dados && r.dados.some((m: MunicipioRtc) => String(m.codigo) === atual) ? atual : '',
        )
      }
    })()
    return () => {
      ativo = false
    }
  }, [uf])

  // Alíquotas de referência vigentes na data (podem não existir: 404).
  useEffect(() => {
    let ativo = true
    void (async () => {
      const [uniao, ufRef, munRef] = await Promise.all([
        getAliquotaUniao(dataFatoGerador),
        ufSelecionada ? getAliquotaUf(String(ufSelecionada.codigo), dataFatoGerador) : null,
        municipioCodigo ? getAliquotaMunicipio(municipioCodigo, dataFatoGerador) : null,
      ])
      if (ativo) setAliquotas({ uniao, uf: ufRef, municipio: munRef })
    })()
    return () => {
      ativo = false
    }
  }, [dataFatoGerador, ufSelecionada, municipioCodigo])

  /* --------------------------------- itens --------------------------------- */

  const atualizarItem = (id: string, campo: keyof ItemForm, valor: string) =>
    setItens((prev) => prev.map((it) => (it.id === id ? { ...it, [campo]: valor } : it)))

  const adicionarItem = () => setItens((prev) => [...prev, novoItemForm()])
  const removerItem = (id: string) =>
    setItens((prev) => (prev.length > 1 ? prev.filter((it) => it.id !== id) : prev))
  const duplicarItem = (id: string) =>
    setItens((prev) => {
      const idx = prev.findIndex((it) => it.id === id)
      if (idx < 0) return prev
      const copia = {
        ...prev[idx],
        id: `it-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      }
      const novo = [...prev]
      novo.splice(idx + 1, 0, copia)
      return novo
    })

  /** Classificações tributárias compatíveis com o CST escolhido (prefixo de 3 dígitos). */
  const classificacoesDoCst = useCallback(
    (cst: string) => {
      const prefixo = (cst || '').slice(0, 3)
      const daTabela = classificacoes.filter((c) => c.codigo.startsWith(prefixo))
      if (daTabela.length > 0) return daTabela
      const grupo = cstGrupos.find((g) => g.codigo === prefixo)
      return (grupo?.classificacoesTributarias ?? []).map((c) => ({
        codigo: c.codigo,
        descricao: c.descricao,
      })) as ClassificacaoTributaria[]
    },
    [classificacoes, cstGrupos],
  )

  /* ------------------------------- cálculo -------------------------------- */

  async function calcular() {
    setErroGeral(null)
    setResultado(null)
    setTotal(null)

    // Validação local do que o motor exige, para não gastar chamada à toa.
    if (!municipioCodigo) {
      setErroGeral('Escolha o município da operação: o motor da Receita exige o código IBGE.')
      return
    }
    const semCodigo = itens.findIndex((it) => !/^\d{8}$/.test(it.codigo.trim()))
    if (semCodigo >= 0) {
      setErroGeral(
        `Item ${semCodigo + 1}: informe o ${itens[semCodigo].base === 'ncm' ? 'NCM' : 'NBS'} com 8 dígitos.`,
      )
      return
    }
    const semBase = itens.findIndex((it) => numeroBR(it.baseCalculo) <= 0)
    if (semBase >= 0) {
      setErroGeral(`Item ${semBase + 1}: informe a base de cálculo (valor maior que zero).`)
      return
    }

    const operacao: OperacaoRtc = {
      id: `sim-${Date.now()}`,
      versao: '1.0.0',
      dhFatoGerador: `${dataFatoGerador}T12:00:00-03:00`,
      municipio: Number(municipioCodigo),
      uf,
      tpDoc,
      itens: itens.map<ItemRtc>((it, idx) => {
        const item: ItemRtc = {
          numero: idx + 1,
          cst: it.cst,
          cClassTrib: it.cClassTrib,
          baseCalculo: numeroBR(it.baseCalculo),
        }
        if (it.base === 'ncm') item.ncm = it.codigo.trim()
        else item.nbs = it.codigo.trim()
        const qtd = numeroBR(it.quantidade)
        if (qtd > 0) {
          item.quantidade = qtd
          item.unidade = it.unidade || 'UN'
        }
        if (exigeNominais) {
          item.aliquotasNominais = {
            cbs: numeroBR(it.pctCbs),
            ibsEstadual: numeroBR(it.pctIbsEstadual),
            ibsMunicipal: numeroBR(it.pctIbsMunicipal),
          }
        }
        return item
      }),
    }

    setCalculando(true)
    try {
      const resposta = await calcularNoMotorOficial(operacao, 'observabilidade')
      const corpo = resposta?.resultado as
        | { objetos?: ObjetoResultadoRtc[]; total?: unknown; detail?: string; title?: string }
        | null
        | undefined

      if (!corpo) {
        setErroGeral('O motor da Receita respondeu sem resultado. Tente novamente.')
        return
      }
      if (!corpo.objetos) {
        setErroGeral(
          corpo.detail ||
            corpo.title ||
            'O motor recusou a operação. Confira a data, o município e os códigos dos itens.',
        )
        return
      }

      setResultado(corpo.objetos)

      const tot = (corpo as { total?: { tribCalc?: { IBSCBSTot?: Record<string, unknown> } } })
        .total?.tribCalc?.IBSCBSTot as
        | {
            vBCIBSCBS?: string
            gIBS?: { vIBS?: string; gIBSUF?: { vIBSUF?: string }; gIBSMun?: { vIBSMun?: string } }
            gCBS?: { vCBS?: string }
          }
        | undefined

      if (tot) {
        setTotal({
          vBC: numeroApi(tot.vBCIBSCBS),
          vCBS: numeroApi(tot.gCBS?.vCBS),
          vIbsUf: numeroApi(tot.gIBS?.gIBSUF?.vIBSUF),
          vIbsMun: numeroApi(tot.gIBS?.gIBSMun?.vIBSMun),
          vIBS: numeroApi(tot.gIBS?.vIBS),
        })
      }
    } catch (erro) {
      console.error('Falha na chamada ao motor oficial', erro)
      const mensagem =
        (erro as { message?: string })?.message ||
        'Não foi possível falar com o motor de cálculo da Receita agora.'
      setErroGeral(mensagem)
    } finally {
      setCalculando(false)
    }
  }

  /* ------------------------------ exportação ------------------------------ */

  const dadosExportacao = useMemo(() => {
    const linhasResultado: (string | number)[][] = []
    ;(resultado ?? []).forEach((obj) => {
      const ibs = obj.tribCalc?.IBSCBS
      const g = ibs?.gIBSCBS
      if (!g) return
      const item = itens[(obj.nObj ?? 1) - 1]
      linhasResultado.push([
        String(obj.nObj ?? ''),
        item?.descricao || `Item ${obj.nObj ?? ''}`,
        item?.codigo || '—',
        formatarBRL(numeroApi(g.vBC)),
        formatarPct(numeroApi(g.gCBS?.pCBS)),
        formatarBRL(numeroApi(g.gCBS?.vCBS)),
        formatarPct(numeroApi(g.gIBSUF?.pIBSUF)),
        formatarBRL(numeroApi(g.gIBSUF?.vIBSUF)),
        formatarPct(numeroApi(g.gIBSMun?.pIBSMun)),
        formatarBRL(numeroApi(g.gIBSMun?.vIBSMun)),
      ])
    })

    return {
      titulo: 'Cálculo de CBS e IBS — Motor oficial da Receita Federal',
      nomeArquivo: 'calculo-cbs-ibs-receita',
      empresa: [
        { rotulo: 'Data do fato gerador', valor: dataBR(dataFatoGerador) },
        { rotulo: 'UF', valor: uf },
        {
          rotulo: 'Município',
          valor: municipioSelecionado
            ? `${municipioSelecionado.nome} (IBGE ${municipioSelecionado.codigo})`
            : '—',
        },
        {
          rotulo: 'Documento fiscal',
          valor: TIPOS_DOCUMENTO.find((t) => t.valor === tpDoc)?.rotulo ?? String(tpDoc),
        },
        {
          rotulo: 'Motor oficial',
          valor: versao
            ? `Receita Federal — versão ${versao.versaoApp ?? '—'} (base ${versao.versaoDb ?? '—'})`
            : 'Receita Federal — Calculadora de Tributos do Consumo',
        },
      ],
      tabelas: linhasResultado.length
        ? [
            {
              titulo: 'Resultado por item (motor oficial)',
              colunas: [
                'Item',
                'Descrição',
                'NCM/NBS',
                'Base',
                'Alíq. CBS',
                'CBS',
                'Alíq. IBS UF',
                'IBS UF',
                'Alíq. IBS Mun',
                'IBS Mun',
              ],
              linhas: linhasResultado,
            },
          ]
        : [],
      secoes: total
        ? [
            {
              titulo: 'Total da operação',
              linhas: [
                { rotulo: 'Base de cálculo CBS/IBS', valor: formatarBRL(total.vBC) },
                { rotulo: 'CBS', valor: formatarBRL(total.vCBS), destaque: true },
                { rotulo: 'IBS estadual', valor: formatarBRL(total.vIbsUf) },
                { rotulo: 'IBS municipal', valor: formatarBRL(total.vIbsMun) },
                { rotulo: 'IBS total', valor: formatarBRL(total.vIBS), destaque: true },
                {
                  rotulo: 'CBS + IBS',
                  valor: formatarBRL(total.vCBS + total.vIBS),
                  destaque: true,
                },
              ],
            },
          ]
        : [],
      notaExtra:
        'Cálculo executado pelo motor oficial da Receita Federal (Calculadora de Tributos do Consumo — CBS/IBS/IS). O resultado traz a memória de cálculo e a fundamentação legal devolvidas pelo próprio motor.',
    }
  }, [resultado, total, itens, dataFatoGerador, uf, municipioSelecionado, tpDoc, versao])

  /* --------------------------------- render -------------------------------- */

  return (
    <div className="flex flex-col min-h-screen bg-[#F0F4F8]">
      {/* HERO */}
      <section className="bg-[#082852] text-white py-12 sm:py-16 border-b border-[#0B3B7A] relative overflow-hidden">
        <div className="absolute inset-0 tech-grid-pattern opacity-30 tech-grid-animated pointer-events-none" />
        <div className="absolute -top-24 -right-24 w-[420px] h-[420px] bg-[#16A34A]/20 rounded-full blur-3xl pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="max-w-4xl">
            <div className="inline-flex items-center gap-2 mb-4 px-3.5 py-1.5 rounded-full bg-[#16A34A]/15 border border-[#22C55E]/30 backdrop-blur-sm">
              <ShieldCheck className="w-3.5 h-3.5 text-[#22C55E]" />
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#22C55E] font-bold">
                Motor oficial da Receita Federal
              </span>
            </div>
            <h1 className="font-serif text-3xl sm:text-5xl font-bold leading-tight">
              Calculadora — Reforma Tributária
            </h1>
            <p className="font-serif text-lg sm:text-xl text-emerald-300 mt-4 leading-snug">
              Cálculo de CBS, IBS e Imposto Seletivo executado pela Calculadora de Tributos do
              Consumo da Receita Federal — com memória de cálculo e fundamentação legal.
            </p>
            <p className="text-sm sm:text-base text-slate-300 mt-4 leading-relaxed max-w-3xl">
              Esta calculadora não usa fórmula própria: ela envia a operação para o motor oficial da
              Receita (LC 214/2025) e mostra o que o motor devolveu, item por item. Quando um código
              está incompatível, o próprio motor aponta o erro e onde ele está.
            </p>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
        {/* AVISO DO MOTOR */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#082852] text-[#22C55E] flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#082852]">
                Receita Federal — Calculadora de Tributos do Consumo
              </p>
              <p className="text-[11px] text-slate-500 font-mono truncate">
                {versao
                  ? `versão ${versao.versaoApp ?? '—'} · base ${versao.versaoDb ?? '—'} (${versao.dataVersaoDb ?? '—'}) · ambiente ${versao.ambiente ?? '—'}`
                  : carregandoTabelas
                    ? 'Consultando a versão do motor…'
                    : 'Versão não consultada'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void carregarTabelas(dataFatoGerador)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-[#082852] text-[11px] font-mono font-bold uppercase tracking-wider hover:border-[#16A34A] hover:text-[#15803D] transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${carregandoTabelas ? 'animate-spin' : ''}`} />
              Recarregar tabelas
            </button>
            <a
              href="https://consumo.tributos.gov.br/servico/calcular-tributos-consumo/api/swagger-ui/index.html"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B3B7A] text-white text-[11px] font-mono font-bold uppercase tracking-wider hover:bg-[#1557A6] transition-colors"
            >
              API oficial
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* DADOS DA OPERAÇÃO */}
        <section className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 sm:p-7">
          <div className="flex items-center gap-3 mb-5 pb-4 border-b border-stone-200">
            <div className="w-10 h-10 rounded-xl bg-[#082852] text-[#22C55E] flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-bold text-[#082852]">Dados da operação</h2>
              <p className="text-xs text-slate-500">
                O motor exige a data do fato gerador, a UF e o código IBGE do município.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={labelCls}>Data do fato gerador</label>
              <div className="relative">
                <CalendarDays className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={dataFatoGerador}
                  onChange={(e) => setDataFatoGerador(e.target.value)}
                  className={`${inputCls} pl-9`}
                />
              </div>
              <p className="text-[10px] text-slate-500 font-mono mt-1">{dataBR(dataFatoGerador)}</p>
            </div>

            <div>
              <label className={labelCls}>UF</label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={uf}
                  onChange={(e) => setUf(e.target.value)}
                  className={`${inputCls} pl-9`}
                >
                  {(ufs.length ? ufs : [{ sigla: 'SP', codigo: 35, nome: 'São Paulo' }]).map(
                    (u) => (
                      <option key={u.sigla} value={u.sigla}>
                        {u.sigla} — {u.nome}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <p className="text-[10px] text-slate-500 font-mono mt-1">
                {ufSelecionada ? `IBGE ${ufSelecionada.codigo}` : 'destino do consumo'}
              </p>
            </div>

            <div>
              <label className={labelCls}>Município (IBGE)</label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={municipioCodigo}
                  onChange={(e) => setMunicipioCodigo(e.target.value)}
                  className={`${inputCls} pl-9`}
                >
                  <option value="">
                    {municipios.length ? 'Selecione…' : 'Carregando municípios…'}
                  </option>
                  {municipios.map((m) => (
                    <option key={m.codigo} value={m.codigo}>
                      {m.nome}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-[10px] text-slate-500 font-mono mt-1">
                {municipioCodigo ? `código ${municipioCodigo}` : 'obrigatório'}
              </p>
            </div>

            <div>
              <label className={labelCls}>Documento fiscal</label>
              <select
                value={tpDoc}
                onChange={(e) => setTpDoc(Number(e.target.value))}
                className={inputCls}
              >
                {TIPOS_DOCUMENTO.map((t) => (
                  <option key={t.valor} value={t.valor}>
                    {t.rotulo}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-slate-500 font-mono mt-1">
                amarra o cClassTrib ao tipo de nota
              </p>
            </div>
          </div>

          {/* ALÍQUOTAS DE REFERÊNCIA */}
          <div className="mt-5 rounded-xl bg-[#F0F4F8]/70 border border-stone-200 p-4">
            <div className="flex items-center gap-2 mb-2">
              <Info className="w-3.5 h-3.5 text-[#0B3B7A]" />
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-600">
                Alíquotas de referência vigentes em {dataBR(dataFatoGerador)}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
              <div className="flex items-baseline justify-between sm:block">
                <span className="text-slate-600 text-xs">CBS (União)</span>
                <span className="font-mono font-bold text-[#082852]">
                  {aliquotas.uniao === null ? 'não publicada' : formatarPct(aliquotas.uniao)}
                </span>
              </div>
              <div className="flex items-baseline justify-between sm:block">
                <span className="text-slate-600 text-xs">IBS estadual ({uf})</span>
                <span className="font-mono font-bold text-[#082852]">
                  {aliquotas.uf === null ? 'não publicada' : formatarPct(aliquotas.uf)}
                </span>
              </div>
              <div className="flex items-baseline justify-between sm:block">
                <span className="text-slate-600 text-xs">IBS municipal</span>
                <span className="font-mono font-bold text-[#082852]">
                  {aliquotas.municipio === null
                    ? 'não publicada'
                    : formatarPct(aliquotas.municipio)}
                </span>
              </div>
            </div>
            {aliquotas.uniao === null && (
              <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                Para datas a partir de 2027 o motor ainda não publica alíquota de referência: nesse
                caso as alíquotas nominais de cada item passam a ser obrigatórias e você as informa
                abaixo.
              </p>
            )}
          </div>
        </section>

        {/* ITENS */}
        <section className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-stone-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#082852] text-[#22C55E] flex items-center justify-center shrink-0">
                <Receipt className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-bold text-[#082852]">Itens da operação</h2>
                <p className="text-xs text-slate-500">
                  Cada item precisa de NCM (mercadoria) ou NBS (serviço), CST e cClassTrib.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={adicionarItem}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-[11px] font-mono font-bold uppercase tracking-wider transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar item
            </button>
          </div>

          <div className="space-y-4">
            {itens.map((item, idx) => {
              const opcoesClas = classificacoesDoCst(item.cst)
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-stone-200 bg-[#F0F4F8]/40 p-4"
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500">
                      Item {idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => duplicarItem(item.id)}
                        className="px-2 py-1 rounded text-[10px] font-mono font-bold uppercase tracking-wider text-slate-600 hover:text-[#0B3B7A] hover:bg-white border border-transparent hover:border-stone-300 transition-colors"
                      >
                        Duplicar
                      </button>
                      <button
                        type="button"
                        onClick={() => removerItem(item.id)}
                        disabled={itens.length === 1}
                        className="p-1.5 rounded text-slate-500 hover:text-red-600 hover:bg-white border border-transparent hover:border-red-200 disabled:opacity-30 transition-colors"
                        aria-label={`Remover item ${idx + 1}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="lg:col-span-2">
                      <label className={labelCls}>Descrição (só para você)</label>
                      <input
                        type="text"
                        value={item.descricao}
                        onChange={(e) => atualizarItem(item.id, 'descricao', e.target.value)}
                        placeholder="Ex.: Cerveja de malte, 12 unidades"
                        className={inputCls}
                      />
                    </div>

                    <div>
                      <label className={labelCls}>Nomenclatura</label>
                      <select
                        value={item.base}
                        onChange={(e) => atualizarItem(item.id, 'base', e.target.value)}
                        className={inputCls}
                      >
                        <option value="ncm">NCM — mercadoria</option>
                        <option value="nbs">NBS — serviço</option>
                      </select>
                    </div>

                    <div>
                      <label className={labelCls}>
                        Código {item.base === 'ncm' ? 'NCM' : 'NBS'}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={item.codigo}
                        onChange={(e) => atualizarItem(item.id, 'codigo', e.target.value)}
                        placeholder={item.base === 'ncm' ? '22030000' : '122011200'}
                        className={inputCls}
                      />
                    </div>

                    <div>
                      <label className={labelCls}>CST</label>
                      <select
                        value={item.cst}
                        onChange={(e) => atualizarItem(item.id, 'cst', e.target.value)}
                        className={inputCls}
                      >
                        {(cstGrupos.length
                          ? cstGrupos
                          : [{ codigo: '000', descricao: 'Tributação integral' }]
                        ).map((g) => (
                          <option key={g.codigo} value={g.codigo}>
                            {g.codigo} — {g.descricao}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="lg:col-span-2">
                      <label className={labelCls}>Classificação tributária (cClassTrib)</label>
                      <select
                        value={item.cClassTrib}
                        onChange={(e) => atualizarItem(item.id, 'cClassTrib', e.target.value)}
                        className={inputCls}
                      >
                        {opcoesClas.length === 0 && (
                          <option value={item.cClassTrib}>{item.cClassTrib}</option>
                        )}
                        {opcoesClas.map((c) => (
                          <option key={c.codigo} value={c.codigo}>
                            {c.codigo} — {c.descricao}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className={labelCls}>Base de cálculo (R$)</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={item.baseCalculo}
                        onChange={(e) => atualizarItem(item.id, 'baseCalculo', e.target.value)}
                        placeholder="1.000,00"
                        className={inputCls}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className={labelCls}>Qtd.</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={item.quantidade}
                          onChange={(e) => atualizarItem(item.id, 'quantidade', e.target.value)}
                          placeholder="—"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Unid.</label>
                        <input
                          type="text"
                          value={item.unidade}
                          onChange={(e) => atualizarItem(item.id, 'unidade', e.target.value)}
                          placeholder="UN"
                          className={inputCls}
                        />
                      </div>
                    </div>
                  </div>

                  {exigeNominais && (
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg bg-amber-50/70 border border-amber-200 p-3">
                      <div className="sm:col-span-3 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="text-[11px] text-amber-800 leading-snug">
                          Fato gerador a partir de 01/01/2027: as alíquotas nominais são
                          obrigatórias e o motor recusa o item sem elas.
                        </span>
                      </div>
                      <div>
                        <label className={labelCls}>CBS (%)</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={item.pctCbs}
                          onChange={(e) => atualizarItem(item.id, 'pctCbs', e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>IBS estadual (%)</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={item.pctIbsEstadual}
                          onChange={(e) => atualizarItem(item.id, 'pctIbsEstadual', e.target.value)}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>IBS municipal (%)</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={item.pctIbsMunicipal}
                          onChange={(e) =>
                            atualizarItem(item.id, 'pctIbsMunicipal', e.target.value)
                          }
                          className={inputCls}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {erroGeral && (
            <div className="mt-4 rounded-xl bg-red-50 border border-red-200 p-3 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <p className="text-xs text-red-700 leading-relaxed">{erroGeral}</p>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void calcular()}
              disabled={calculando}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-gradient-to-r from-[#16A34A] to-[#15803D] hover:from-[#15803D] hover:to-[#166534] disabled:opacity-60 text-white text-xs font-mono font-bold uppercase tracking-wider shadow-sm transition-all"
            >
              {calculando ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Calculator className="w-4 h-4" />
              )}
              {calculando ? 'Calculando na Receita…' : 'Calcular no motor da Receita'}
            </button>
            <span className="text-[11px] text-slate-500 font-mono">
              Nada é gravado: a operação é enviada, calculada e devolvida.
            </span>
          </div>
        </section>

        {/* RESULTADO */}
        {resultado && (
          <section className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-stone-200">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#082852] text-[#22C55E] flex items-center justify-center shrink-0">
                  <Scale className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#082852]">
                    Resultado do motor oficial
                  </h2>
                  <p className="text-xs text-slate-500">
                    Valores, alíquotas efetivas e memória de cálculo devolvidos pela Receita.
                  </p>
                </div>
              </div>
              {(total || resultado.length > 0) && <BotoesExportacao dados={dadosExportacao} />}
            </div>

            {total && (
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
                {[
                  { rotulo: 'Base CBS/IBS', valor: formatarBRL(total.vBC) },
                  { rotulo: 'CBS', valor: formatarBRL(total.vCBS) },
                  { rotulo: 'IBS estadual', valor: formatarBRL(total.vIbsUf) },
                  { rotulo: 'IBS municipal', valor: formatarBRL(total.vIbsMun) },
                  { rotulo: 'CBS + IBS', valor: formatarBRL(total.vCBS + total.vIBS) },
                ].map((c) => (
                  <div
                    key={c.rotulo}
                    className="rounded-xl border border-stone-200 bg-[#F0F4F8]/60 p-3"
                  >
                    <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                      {c.rotulo}
                    </p>
                    <p className="text-sm sm:text-base font-bold text-[#082852] font-mono mt-1">
                      {c.valor}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-4">
              {resultado.map((obj) => {
                const info = estadoInfo(obj.estadoItem)
                const ibs = obj.tribCalc?.IBSCBS
                const g = ibs?.gIBSCBS
                const memoria = ibs?.memoriaCalculo ?? {}
                const item = itens[(obj.nObj ?? 1) - 1]
                const aberto = Boolean(memoriasAbertas[obj.nObj ?? 0])

                return (
                  <div key={obj.nObj} className="rounded-xl border border-stone-200 bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-stone-100">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500">
                          Item {obj.nObj}
                        </span>
                        {item?.descricao && (
                          <span className="text-sm text-[#082852] truncate">
                            · {item.descricao}
                          </span>
                        )}
                        {item?.codigo && (
                          <span className="text-[10px] font-mono text-slate-500">
                            ({item.base.toUpperCase()} {item.codigo})
                          </span>
                        )}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-1 rounded border ${info.cor}`}
                      >
                        {info.ok ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        {info.rotulo}
                      </span>
                    </div>

                    <div className="p-4">
                      {g ? (
                        <>
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="text-left text-[10px] font-mono uppercase tracking-wider text-slate-500">
                                  <th className="pb-2 pr-3">Componente</th>
                                  <th className="pb-2 pr-3">CST / cClassTrib</th>
                                  <th className="pb-2 pr-3">Base</th>
                                  <th className="pb-2 pr-3">Alíquota</th>
                                  <th className="pb-2 pr-3">Redução</th>
                                  <th className="pb-2 pr-3">Alíq. efetiva</th>
                                  <th className="pb-2 text-right">Valor</th>
                                </tr>
                              </thead>
                              <tbody className="text-[#082852]">
                                <tr className="border-t border-stone-100">
                                  <td className="py-1.5 pr-3 font-semibold">CBS</td>
                                  <td className="py-1.5 pr-3 font-mono">
                                    {ibs?.CST} / {ibs?.cClassTrib}
                                  </td>
                                  <td className="py-1.5 pr-3 font-mono">
                                    {formatarBRL(numeroApi(g.vBC))}
                                  </td>
                                  <td className="py-1.5 pr-3 font-mono">
                                    {formatarPct(numeroApi(g.gCBS?.pCBS))}
                                  </td>
                                  <td className="py-1.5 pr-3 font-mono">
                                    {g.gCBS?.gRed
                                      ? formatarPct(numeroApi(g.gCBS.gRed.pRedAliq))
                                      : '—'}
                                  </td>
                                  <td className="py-1.5 pr-3 font-mono">
                                    {g.gCBS?.gRed
                                      ? formatarPct(numeroApi(g.gCBS.gRed.pAliqEfet))
                                      : formatarPct(numeroApi(g.gCBS?.pCBS))}
                                  </td>
                                  <td className="py-1.5 text-right font-mono font-bold">
                                    {formatarBRL(numeroApi(g.gCBS?.vCBS))}
                                  </td>
                                </tr>
                                <tr className="border-t border-stone-100">
                                  <td className="py-1.5 pr-3 font-semibold">IBS estadual</td>
                                  <td className="py-1.5 pr-3 font-mono">
                                    {ibs?.CST} / {ibs?.cClassTrib}
                                  </td>
                                  <td className="py-1.5 pr-3 font-mono">
                                    {formatarBRL(numeroApi(g.vBC))}
                                  </td>
                                  <td className="py-1.5 pr-3 font-mono">
                                    {formatarPct(numeroApi(g.gIBSUF?.pIBSUF))}
                                  </td>
                                  <td className="py-1.5 pr-3 font-mono">
                                    {g.gIBSUF?.gRed
                                      ? formatarPct(numeroApi(g.gIBSUF.gRed.pRedAliq))
                                      : '—'}
                                  </td>
                                  <td className="py-1.5 pr-3 font-mono">
                                    {g.gIBSUF?.gRed
                                      ? formatarPct(numeroApi(g.gIBSUF.gRed.pAliqEfet))
                                      : formatarPct(numeroApi(g.gIBSUF?.pIBSUF))}
                                  </td>
                                  <td className="py-1.5 text-right font-mono font-bold">
                                    {formatarBRL(numeroApi(g.gIBSUF?.vIBSUF))}
                                  </td>
                                </tr>
                                <tr className="border-t border-stone-100">
                                  <td className="py-1.5 pr-3 font-semibold">IBS municipal</td>
                                  <td className="py-1.5 pr-3 font-mono">
                                    {ibs?.CST} / {ibs?.cClassTrib}
                                  </td>
                                  <td className="py-1.5 pr-3 font-mono">
                                    {formatarBRL(numeroApi(g.vBC))}
                                  </td>
                                  <td className="py-1.5 pr-3 font-mono">
                                    {formatarPct(numeroApi(g.gIBSMun?.pIBSMun))}
                                  </td>
                                  <td className="py-1.5 pr-3 font-mono">
                                    {g.gIBSMun?.gRed
                                      ? formatarPct(numeroApi(g.gIBSMun.gRed.pRedAliq))
                                      : '—'}
                                  </td>
                                  <td className="py-1.5 pr-3 font-mono">
                                    {g.gIBSMun?.gRed
                                      ? formatarPct(numeroApi(g.gIBSMun.gRed.pAliqEfet))
                                      : formatarPct(numeroApi(g.gIBSMun?.pIBSMun))}
                                  </td>
                                  <td className="py-1.5 text-right font-mono font-bold">
                                    {formatarBRL(numeroApi(g.gIBSMun?.vIBSMun))}
                                  </td>
                                </tr>
                                <tr className="border-t-2 border-stone-200">
                                  <td className="py-2 pr-3 font-bold" colSpan={6}>
                                    IBS total do item
                                  </td>
                                  <td className="py-2 text-right font-mono font-bold">
                                    {formatarBRL(numeroApi(g.vIBS))}
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                          </div>

                          {Object.keys(memoria).length > 0 && (
                            <div className="mt-3">
                              <button
                                type="button"
                                onClick={() =>
                                  setMemoriasAbertas((prev) => ({
                                    ...prev,
                                    [obj.nObj ?? 0]: !prev[obj.nObj ?? 0],
                                  }))
                                }
                                className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-[#0B3B7A] hover:text-[#16A34A]"
                              >
                                <ChevronDown
                                  className={`w-3.5 h-3.5 transition-transform ${aberto ? 'rotate-180' : ''}`}
                                />
                                Memória de cálculo (Receita Federal)
                              </button>
                              {aberto && (
                                <div className="mt-2 space-y-2 rounded-lg bg-[#F0F4F8]/70 border border-stone-200 p-3">
                                  {Object.entries(memoria).map(([chave, texto]) => (
                                    <div key={chave}>
                                      <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500">
                                        {chave}
                                      </p>
                                      <p className="text-xs text-slate-700 leading-relaxed">
                                        {texto}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="space-y-2">
                          {(obj.erros ?? []).length === 0 && (
                            <p className="text-xs text-slate-600">
                              O motor não devolveu valores para este item.
                            </p>
                          )}
                          {(obj.erros ?? []).map((e, i) => (
                            <div
                              key={`${e.code}-${i}`}
                              className="rounded-lg bg-red-50 border border-red-200 p-3"
                            >
                              <p className="text-xs font-bold text-red-800">
                                {e.code} — {e.title}
                              </p>
                              <p className="text-xs text-red-700 mt-1 leading-relaxed">
                                {e.detail}
                              </p>
                              {e.pointer && (
                                <p className="text-[10px] font-mono text-red-600 mt-1">
                                  Campo: {e.pointer}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            <p className="text-[11px] text-slate-500 mt-5 leading-relaxed">
              Resultado calculado pelo motor oficial da Receita Federal. A memória de cálculo e a
              fundamentação legal de cada passo são as devolvidas pelo próprio motor — este portal
              não as reescreve.
            </p>
          </section>
        )}

        {/* NOTA DE ESCOPO */}
        <section className="bg-white rounded-2xl border border-stone-200 shadow-sm p-5 sm:p-6">
          <h2 className="font-serif text-base font-bold text-[#082852] mb-2">
            O que esta calculadora faz — e o que fica fora
          </h2>
          <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
            <li>
              <strong>Faz:</strong> cálculo de CBS, IBS (estadual e municipal) e Imposto Seletivo no
              regime regular, com memória de cálculo, alíquotas efetivas, reduções e erros por item.
            </li>
            <li>
              <strong>Faz:</strong> usa as tabelas oficiais de CST, cClassTrib, NCM, NBS, municípios
              e alíquotas de referência — todas consultadas na hora, na fonte.
            </li>
            <li>
              <strong>Fica fora agora:</strong> Simples Nacional e Simples Híbrido (o motor do
              regime regular não cobre), geração e validação do XML da nota, e apuração assistida
              (débitos, créditos e DARF), que são APIs separadas da Receita.
            </li>
            <li>
              <strong>Fica fora por decisão:</strong> nada é gravado. Cada simulação existe só na
              sua tela; o histórico não é guardado.
            </li>
          </ul>
        </section>
      </div>
    </div>
  )
}

/** Exportação reaproveitada: converte a memória em seção de PDF/Excel. */
export function memoriaDoItemComoSecao(
  titulo: string,
  memoria: Record<string, string> | undefined,
) {
  const linhas = Object.entries(memoria ?? {}).map(([rotulo, valor]) => ({ rotulo, valor }))
  return memoriaParaSecao(titulo, linhas)
}
