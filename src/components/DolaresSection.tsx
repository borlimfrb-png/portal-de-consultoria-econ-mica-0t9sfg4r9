import { Database } from 'lucide-react'
import type { EconomicIndicator } from '@/types'

// Códigos dos dólares na coleção economic_indicators, na ordem de exibição
const CODIGOS_DOLAR = [
  'dolar_comercial',
  'dolar_turismo',
  'dolar_cartao',
  'dolar_a_vista',
  'dolar_futuro',
  'dolar_paralelo',
] as const

const EXPLICACOES_DOLAR: Record<string, { titulo: string; texto: string }> = {
  dolar_comercial: {
    titulo: 'Dólar Comercial',
    texto:
      'Cotação PTAX do Banco Central, usada como referência em contratos de exportação e importação e na contabilização de operações em moeda estrangeira.',
  },
  dolar_turismo: {
    titulo: 'Dólar Turismo',
    texto:
      'Câmbio para viagens internacionais e compra de papel-moeda em espécie. Inclui o spread das casas de câmbio e é voltado a pessoas físicas.',
  },
  dolar_cartao: {
    titulo: 'Dólar Cartão',
    texto:
      'Custo estimado de compras com cartão de crédito no exterior: PTAX acrescida do spread bancário e do IOF. Ajuda a prever gastos de viagem.',
  },
  dolar_a_vista: {
    titulo: 'Dólar À Vista',
    texto:
      'Cotação spot, negociada no mercado de câmbio com liquidação imediata entre instituições financeiras. Mostra o preço do dólar no momento.',
  },
  dolar_futuro: {
    titulo: 'Dólar Futuro',
    texto:
      'Preço de dólar para entrega em data futura, usado como referência de expectativa do mercado. O valor exibido é uma estimativa a partir da PTAX e do CDI, não cotação de bolsa.',
  },
  dolar_paralelo: {
    titulo: 'Dólar Paralelo',
    texto:
      'Câmbio informal, fora do mercado oficial. Tem caráter apenas informativo. O valor exibido é uma estimativa a partir da PTAX, não cotação de mercado.',
  },
}

interface DolaresSectionProps {
  indicators: EconomicIndicator[]
  loading: boolean
}

function formatarData(data: string): string {
  if (!data || !data.includes('-')) return data || '—'
  const [y, m, d] = data.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

export default function DolaresSection({ indicators, loading }: DolaresSectionProps) {
  const dolares = CODIGOS_DOLAR.map((codigo) =>
    indicators.find((ind) => ind.code === codigo),
  ).filter((ind): ind is EconomicIndicator => Boolean(ind))

  return (
    <section
      id="dolares"
      aria-labelledby="dolares-titulo"
      className="mb-12 bg-white rounded-2xl p-6 sm:p-8 border border-stone-200/90 card-subtle-shadow"
    >
      <div className="mb-6 border-b border-slate-100 pb-4">
        <span className="text-xs font-mono uppercase tracking-widest text-[#15803D] font-bold">
          Câmbio
        </span>
        <h2 id="dolares-titulo" className="font-serif text-2xl font-bold text-[#082852] mt-1">
          Dólares: cotações e para que serve cada um
        </h2>
        <p className="text-xs text-slate-600 mt-1 max-w-3xl leading-relaxed">
          Valores vindos da base de indicadores, atualizados na sincronização com o Banco Central.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500 font-mono">Carregando cotações do dólar...</p>
      ) : dolares.length === 0 ? (
        <div className="text-center py-10 rounded-xl border border-dashed border-slate-300 p-6">
          <Database className="w-10 h-10 text-slate-400 mx-auto mb-3" aria-hidden="true" />
          <p className="font-serif text-base font-bold text-[#082852] mb-1">
            Nenhuma cotação do dólar disponível
          </p>
          <p className="text-sm text-slate-500">
            Tente sincronizar com o Banco Central ou recarregar a página.
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <caption className="sr-only">Cotações do dólar cadastradas</caption>
              <thead>
                <tr className="bg-[#082852] text-white text-left">
                  <th
                    scope="col"
                    className="px-4 py-2.5 font-mono text-xs uppercase tracking-wider font-bold"
                  >
                    Indicador
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2.5 font-mono text-xs uppercase tracking-wider font-bold text-right"
                  >
                    Valor
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2.5 font-mono text-xs uppercase tracking-wider font-bold"
                  >
                    Unidade
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2.5 font-mono text-xs uppercase tracking-wider font-bold"
                  >
                    Data da cotação
                  </th>
                </tr>
              </thead>
              <tbody>
                {dolares.map((dolar) => (
                  <tr key={dolar.code} className="border-b border-slate-200 hover:bg-[#F0F4F8]/70">
                    <th scope="row" className="px-4 py-3 text-left font-semibold text-[#082852]">
                      {dolar.name}
                    </th>
                    <td className="px-4 py-3 text-right font-mono font-bold text-[#082852] tabular-nums">
                      {dolar.current_value.toLocaleString('pt-BR', {
                        minimumFractionDigits: 4,
                        maximumFractionDigits: 4,
                      })}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">{dolar.unit}</td>
                    <td className="px-4 py-3 font-mono text-slate-600 tabular-nums">
                      {formatarData(dolar.reference_date)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {dolares.map((dolar) => {
              const explicacao = EXPLICACOES_DOLAR[dolar.code]
              if (!explicacao) return null
              return (
                <article
                  key={dolar.code}
                  className="rounded-xl border border-stone-200 bg-[#F0F4F8]/60 p-4"
                >
                  <h3 className="font-serif text-base font-bold text-[#082852] mb-1.5 flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" aria-hidden="true" />
                    {explicacao.titulo}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{explicacao.texto}</p>
                </article>
              )
            })}
          </div>
        </>
      )}
    </section>
  )
}
