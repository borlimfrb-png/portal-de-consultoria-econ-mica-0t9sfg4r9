import { Link } from 'react-router-dom'
import { Instagram, ArrowUpRight, ExternalLink } from 'lucide-react'

/**
 * Seção "Acompanhe a BORLIM" — liga os temas publicados no Instagram
 * (@borlim.consultoria) às páginas de serviço do portal.
 *
 * Cada cartão é um tema recorrente do perfil e aponta para a página que
 * aprofunda o assunto: quem chega pelo post encontra o conteúdo completo,
 * e quem lê o site encontra o perfil para acompanhar.
 */

type Tema = {
  numero: string
  titulo: string
  resumo: string
  destino: string
  cta: string
}

const TEMAS: Tema[] = [
  {
    numero: '01',
    titulo: 'A economia brasileira, explicada com dados',
    resumo: 'Selic, IPCA 12 meses e juro real. O que cada número muda no seu caixa.',
    destino: '/indicadores',
    cta: 'Ver indicadores',
  },
  {
    numero: '02',
    titulo: '48 indicadores. Nenhum ponto cego.',
    resumo: 'Caixa, rentabilidade, prazos, endividamento e giro de estoque medidos.',
    destino: '/gestao-financeira',
    cta: 'Conhecer o diagnóstico',
  },
  {
    numero: '03',
    titulo: 'Sua empresa aguenta os próximos 12 meses?',
    resumo: 'Teste de insolvência imediata e projetada — antes que vire reestruturação.',
    destino: '/gestao-financeira',
    cta: 'Entender o teste',
  },
  {
    numero: '04',
    titulo: 'Quanto vale o seu negócio, de verdade?',
    resumo: 'Fluxo de caixa descontado, múltiplos e laudo que se sustenta na mesa.',
    destino: '/valuation',
    cta: 'Ver valuation',
  },
  {
    numero: '05',
    titulo: 'IBS e CBS: a margem muda em 2026',
    resumo: 'Transição 2026-2033, split payment e revisão do markup de venda.',
    destino: '/reforma-tributaria',
    cta: 'Reforma tributária',
  },
  {
    numero: '06',
    titulo: 'De empresário para empresário',
    resumo: 'Atendimento direto com o consultor responsável, sem intermediário.',
    destino: '/sobre',
    cta: 'Sobre a BORLIM',
  },
]

const PERFIL = 'https://www.instagram.com/borlim.consultoria'

export default function InstagramSection() {
  return (
    <section className="py-16 sm:py-20 bg-white border-b border-stone-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-10">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Instagram className="w-4 h-4 text-[#16A34A]" />
              <span className="text-[11px] font-mono font-bold uppercase tracking-[0.18em] text-[#0B3B7A]">
                No Instagram
              </span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#082852] leading-tight">
              Acompanhe a BORLIM
            </h2>
            <p className="text-sm text-slate-600 mt-2 max-w-2xl">
              Todo conteúdo do perfil nasce do mesmo método aplicado nas consultorias: indicadores
              oficiais, diagnóstico e decisão. Toque em um tema para ver a análise completa no
              portal.
            </p>
          </div>

          <a
            href={PERFIL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 self-start sm:self-auto px-5 py-3 bg-[#082852] hover:bg-[#0B3B7A] text-white text-xs font-mono font-bold uppercase tracking-wider rounded-lg transition-colors"
          >
            <Instagram className="w-4 h-4" />
            <span>@borlim.consultoria</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-70" />
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {TEMAS.map((tema) => (
            <Link
              key={tema.numero}
              to={tema.destino}
              className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-stone-200 bg-gradient-to-br from-[#082852] via-[#0B3B7A] to-[#0f4a8f] p-6 min-h-[210px] transition-all hover:border-[#16A34A]/60 hover:shadow-lg"
            >
              <span
                className="absolute -right-3 -bottom-6 font-serif text-[92px] font-black leading-none text-white/[0.06] select-none"
                aria-hidden="true"
              >
                {tema.numero}
              </span>

              <div className="relative">
                <div className="w-10 h-[3px] rounded-full bg-[#22C55E] mb-4" />
                <h3 className="text-white font-semibold text-base leading-snug pr-6">
                  {tema.titulo}
                </h3>
                <p className="text-[13px] text-slate-300/90 mt-2 leading-relaxed">{tema.resumo}</p>
              </div>

              <span className="relative inline-flex items-center gap-1.5 mt-5 text-[11px] font-mono font-bold uppercase tracking-wider text-[#22C55E] group-hover:gap-2.5 transition-all">
                {tema.cta}
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          ))}
        </div>

        <p className="text-[11px] text-slate-500 mt-6">
          Conteúdo informativo. Não constitui recomendação de investimento nem consultoria jurídica
          individualizada.
        </p>
      </div>
    </section>
  )
}
