import { useState } from 'react'
import {
  Landmark,
  Quote,
  CheckCircle2,
  AlertTriangle,
  Scale,
  CalendarDays,
  HelpCircle,
  Mail,
  ArrowRight,
  Receipt,
  Wallet,
  FileText,
  Banknote,
} from 'lucide-react'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { RAD_CAPUT_ART36, RAD_COMPARATIVO, RAD_FAQ, RAD_PILARES } from './radArtigo36Data'

const ICONES_PILAR = [Receipt, Scale, CheckCircle2, Wallet, FileText, CalendarDays]
const MAIL_RAD =
  'mailto:flavio@borlim.com.br?subject=D%C3%BAvidas%20sobre%20o%20RAD%20(art.%2036%20da%20LC%20214%2F2025)%20-%20Borlim'

export default function RadArtigo36Section() {
  const [openFaq, setOpenFaq] = useState<string>('faq-0')

  return (
    <section
      id="rad-artigo-36"
      aria-labelledby="rad-artigo-36-title"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24"
    >
      {/* Cabeçalho da seção */}
      <div className="text-center max-w-3xl mx-auto mb-12">
        <span className="text-xs font-mono uppercase tracking-widest text-[#15803D] font-bold">
          Guia Integral — Art. 36 da LC 214/2025
        </span>
        <h2
          id="rad-artigo-36-title"
          className="font-serif text-2xl sm:text-4xl font-bold text-[#082852] mt-2"
        >
          RAD — Recolhimento pelo Adquirente
        </h2>
        <p className="text-sm sm:text-base text-slate-600 mt-3 font-sans leading-relaxed">
          Quando o instrumento de pagamento não permite o split payment, o próprio comprador do
          regime regular pode recolher o IBS e a CBS da operação — e é exatamente esse recolhimento
          que garante o seu crédito. Explicamos o mecanismo na íntegra, do texto legal ao contrato.
        </p>
      </div>

      {/* Caput do art. 36 — blockquote destacado */}
      <figure className="relative bg-[#082852] text-white rounded-3xl p-7 sm:p-12 border border-[#0B3B7A] shadow-xl overflow-hidden mb-12">
        <div className="absolute top-0 right-0 w-80 h-80 bg-[#16A34A]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 max-w-4xl mx-auto">
          <div className="flex items-center gap-2 mb-5">
            <Landmark className="w-5 h-5 text-[#22C55E]" />
            <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#22C55E] font-bold">
              Texto legal — Caput do art. 36 da LC 214/2025
            </span>
          </div>
          <blockquote className="font-serif text-lg sm:text-2xl leading-relaxed text-white">
            &ldquo;{RAD_CAPUT_ART36}&rdquo;
          </blockquote>
          <figcaption className="mt-5 text-xs text-slate-300 font-mono font-semibold uppercase tracking-wider">
            Lei Complementar 214/2025 — Transição Tributária
          </figcaption>
        </div>
      </figure>

      {/* Navegação por âncora dos tópicos */}
      <nav aria-label="Tópicos do guia do RAD" className="mb-12">
        <ul role="list" className="flex flex-wrap justify-center gap-2">
          {RAD_PILARES.map((pilar) => (
            <li key={pilar.id}>
              <a
                href={`#rad-${pilar.id}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-stone-200 text-[11px] sm:text-xs font-mono font-bold text-[#082852] hover:border-[#16A34A] hover:text-[#16A34A] transition-colors shadow-xs"
              >
                <span>{pilar.numero}</span>
                <span className="uppercase tracking-wider">{pilar.titulo}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {/* Tópicos do guia */}
      <div className="space-y-10">
        {RAD_PILARES.map((pilar, idx) => {
          const Icone = ICONES_PILAR[idx % ICONES_PILAR.length]
          return (
            <article
              key={pilar.id}
              id={`rad-${pilar.id}`}
              className="bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden scroll-mt-24"
            >
              <div className="flex items-start gap-4 sm:gap-5 p-6 sm:p-8 border-b border-stone-100">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#082852] text-[#22C55E] flex items-center justify-center shrink-0 shadow-xs">
                  <Icone className="w-6 h-6" />
                </div>
                <div>
                  <span className="font-mono text-xs font-bold text-[#16A34A]">{pilar.numero}</span>
                  <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#082852] leading-snug">
                    {pilar.titulo}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 font-sans mt-1">
                    {pilar.subtitulo}
                  </p>
                </div>
              </div>

              <div className="p-6 sm:p-8 space-y-4">
                {pilar.paragrafos.map((par, i) => (
                  <p
                    key={i}
                    className="text-sm sm:text-base text-slate-700 font-sans leading-relaxed"
                  >
                    {par}
                  </p>
                ))}

                <div className="bg-[#F0F4F8]/70 rounded-2xl border border-stone-200 p-5 space-y-2.5">
                  <span className="block text-[11px] font-mono uppercase tracking-wider text-[#15803D] font-bold">
                    Pontos-chave
                  </span>
                  <ul role="list" className="space-y-2">
                    {pilar.destaques.map((destaque, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        {pilar.titulo === 'O RAD precisa estar previsto no contrato' ? (
                          <span
                            aria-hidden="true"
                            className="mt-[7px] w-1.5 h-1.5 rounded-full bg-[#16A34A] shrink-0"
                          />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                        )}
                        <span className="text-xs sm:text-sm text-slate-700 font-sans leading-relaxed">
                          {destaque}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </article>
          )
        })}
      </div>

      {/* Exemplo numérico ilustrativo */}
      <article
        id="rad-exemplo"
        className="mt-12 bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden scroll-mt-24"
      >
        <div className="p-6 bg-[#082852] text-white flex items-center gap-3">
          <Banknote className="w-5 h-5 text-[#22C55E]" />
          <h3 className="font-serif text-lg sm:text-xl font-bold">
            Exemplo numérico ilustrativo — como o RAD funciona na prática
          </h3>
        </div>

        <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-sm sm:text-base text-slate-700 font-sans leading-relaxed">
              Uma empresa do <strong>regime regular</strong> compra mercadorias de um fornecedor
              pelo valor total de <strong>R$ 100.000,00</strong>, com destaque de CBS (~8,8%) e IBS
              (~17,7%). O pagamento é feito <strong>em dinheiro</strong> — instrumento que não
              permite a segregação automática pelo split payment — e as partes pactuaram cláusula de
              RAD no contrato de fornecimento.
            </p>
            <p className="text-sm sm:text-base text-slate-700 font-sans leading-relaxed">
              Pelo RAD, o comprador recolhe <strong>R$ 26.500,00</strong> (CBS + IBS da operação)
              diretamente ao Fisco, via DARF do RAD, e paga ao fornecedor{' '}
              <strong>R$ 73.500,00</strong> — o líquido. A quitação integral do preço se dá com o
              líquido + a prova do recolhimento, nos termos da cláusula. Sem o acordo, o comprador
              não poderia reter a diferença unilateralmente.
            </p>
            <p className="text-xs sm:text-sm text-slate-600 font-sans leading-relaxed bg-amber-50 border border-amber-200 rounded-xl p-4">
              <strong className="text-amber-800 font-mono uppercase text-[11px] block mb-1">
                Atenção
              </strong>
              Se o recolhimento superasse o débito da operação, o excedente seria devolvido{' '}
              <strong>ao fornecedor</strong> em até 3 dias úteis (art. 36, § 3º) — motivo pelo qual
              a conciliação documento fiscal × recolhimento × contas a pagar deve ser feita por
              nota. Alíquotas usadas apenas para ilustrar a mecânica.
            </p>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-[#F0F4F8]/70 rounded-2xl border border-stone-200 overflow-hidden h-full">
              <div className="p-4 bg-[#0B3B7A]/5 border-b border-stone-200">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#082852] font-bold">
                  Fluxo da operação
                </span>
              </div>
              <ul role="list" className="divide-y divide-stone-100">
                {[
                  { rotulo: 'Valor da compra', valor: 'R$ 100.000,00' },
                  { rotulo: 'CBS (~8,8%)', valor: 'R$ 8.800,00' },
                  { rotulo: 'IBS (~17,7%)', valor: 'R$ 17.700,00' },
                  { rotulo: 'RAD recolhido ao Fisco', valor: 'R$ 26.500,00' },
                ].map((linha) => (
                  <li
                    key={linha.rotulo}
                    className="px-4 py-3 flex items-center justify-between gap-4"
                  >
                    <span className="text-xs sm:text-sm text-slate-600 font-sans">
                      {linha.rotulo}
                    </span>
                    <span className="font-mono text-sm font-bold text-[#082852] tabular-nums">
                      {linha.valor}
                    </span>
                  </li>
                ))}
                <li className="px-4 py-3.5 flex items-center justify-between gap-4 bg-[#16A34A]/10 border-t border-[#16A34A]/20">
                  <span className="text-xs sm:text-sm font-bold text-[#082852] font-sans">
                    Líquido pago ao fornecedor
                  </span>
                  <span className="font-mono text-base font-bold text-[#15803D] tabular-nums">
                    R$ 73.500,00
                  </span>
                </li>
              </ul>
              <p className="px-4 py-3 text-[11px] text-slate-500 font-sans border-t border-stone-100">
                Valores meramente ilustrativos — a alíquota efetiva de CBS e IBS depende da alíquota
                de referência fixada em lei e dos reduutores setoriais.
              </p>
            </div>
          </div>
        </div>
      </article>

      {/* Tabela comparativa RAD × Split Payment */}
      <article
        id="rad-vs-split"
        className="mt-12 bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden scroll-mt-24"
      >
        <div className="p-6 bg-[#082852] text-white flex items-center gap-3">
          <Scale className="w-5 h-5 text-[#22C55E]" />
          <h3 className="font-serif text-lg sm:text-xl font-bold">
            RAD × Split Payment — os dois mecanismos lado a lado
          </h3>
        </div>

        {/* Tabela em telas médias e grandes */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left">
            <caption className="sr-only">
              Comparação entre o RAD (art. 36) e o split payment (arts. 31 a 35) da LC 214/2025
            </caption>
            <thead>
              <tr className="bg-[#F0F4F8]/70 border-b border-stone-200">
                <th
                  scope="col"
                  className="px-6 py-3.5 text-[11px] font-mono uppercase tracking-wider text-slate-600 font-bold w-1/5"
                >
                  Aspecto
                </th>
                <th
                  scope="col"
                  className="px-6 py-3.5 text-[11px] font-mono uppercase tracking-wider text-[#15803D] font-bold"
                >
                  RAD (art. 36)
                </th>
                <th
                  scope="col"
                  className="px-6 py-3.5 text-[11px] font-mono uppercase tracking-wider text-[#0B3B7A] font-bold"
                >
                  Split Payment (arts. 31–35)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {RAD_COMPARATIVO.map((linha) => (
                <tr key={linha.aspecto} className="hover:bg-stone-50/70 transition-colors">
                  <th
                    scope="row"
                    className="px-6 py-4 text-sm font-serif font-bold text-[#082852] align-top"
                  >
                    {linha.aspecto}
                  </th>
                  <td className="px-6 py-4 text-xs sm:text-sm text-slate-700 font-sans leading-relaxed">
                    {linha.rad}
                  </td>
                  <td className="px-6 py-4 text-xs sm:text-sm text-slate-700 font-sans leading-relaxed">
                    {linha.split}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Cards empilhados no mobile */}
        <div className="md:hidden divide-y divide-stone-100">
          {RAD_COMPARATIVO.map((linha) => (
            <div key={linha.aspecto} className="p-5">
              <h4 className="font-serif text-base font-bold text-[#082852] mb-3">
                {linha.aspecto}
              </h4>
              <div className="space-y-2.5">
                <div className="flex items-start gap-2">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#15803D] bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5 shrink-0 mt-0.5">
                    RAD
                  </span>
                  <span className="text-xs text-slate-700 font-sans leading-relaxed">
                    {linha.rad}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#0B3B7A] bg-[#E5EDF5] border border-[#0B3B7A]/20 rounded px-1.5 py-0.5 shrink-0 mt-0.5">
                    Split
                  </span>
                  <span className="text-xs text-slate-700 font-sans leading-relaxed">
                    {linha.split}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="p-5 sm:p-6 bg-amber-50 border-t border-amber-200">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-amber-900 font-sans leading-relaxed">
              <strong>Atenção:</strong> o procedimento <strong>simplificado</strong> de split
              payment (art. 33, § 7º, II) <strong>não gera crédito ao adquirente</strong> — ao
              contrário do RAD. Os dois mecanismos não competem: respondem a situações distintas.
            </p>
          </div>
        </div>
      </article>

      {/* FAQ do RAD */}
      <article
        id="rad-faq"
        className="mt-12 max-w-4xl mx-auto bg-white rounded-3xl border border-stone-200 shadow-sm p-6 sm:p-10 scroll-mt-24"
      >
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2 mb-2">
            <HelpCircle className="w-5 h-5 text-[#16A34A]" />
            <span className="text-xs font-mono uppercase tracking-widest text-[#15803D] font-bold">
              Perguntas Frequentes
            </span>
          </div>
          <h3 className="font-serif text-xl sm:text-3xl font-bold text-[#082852]">
            FAQ do RAD — as dúvidas que os empresários mais fazem
          </h3>
        </div>

        <Accordion type="single" collapsible value={openFaq} onValueChange={setOpenFaq}>
          {RAD_FAQ.map((faq, idx) => (
            <AccordionItem key={faq.q} value={`faq-${idx}`}>
              <AccordionTrigger className="text-left font-serif text-sm sm:text-base font-bold text-[#082852] hover:text-[#16A34A] hover:no-underline py-4">
                {faq.q}
              </AccordionTrigger>
              <AccordionContent className="text-xs sm:text-sm text-slate-700 font-sans leading-relaxed">
                {faq.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </article>

      {/* Aviso informativo + CTA */}
      <div className="mt-12 space-y-6">
        <p
          role="note"
          className="max-w-4xl mx-auto text-xs sm:text-sm text-slate-600 font-sans leading-relaxed bg-[#F0F4F8]/70 border border-stone-200 rounded-2xl p-5 text-center"
        >
          <strong className="text-[#082852]">Aviso:</strong> este conteúdo tem caráter{' '}
          <strong>exclusivamente informativo e educativo</strong>, com base na LC 214/2025 e nas
          divulgações da Receita Federal até novembro/2026. Não constitui recomendação de
          investimento, parecer jurídico ou tributário. A operacionalização do RAD depende de atos
          normativos complementares — consulte um especialista antes de tomar decisões.
        </p>

        <div className="max-w-4xl mx-auto bg-[#082852] text-white rounded-3xl p-8 sm:p-10 border border-[#0B3B7A] shadow-xl relative overflow-hidden text-center">
          <div className="absolute top-0 right-0 w-64 h-64 bg-[#16A34A]/10 rounded-full blur-3xl pointer-events-none" />
          <div className="relative z-10 space-y-5">
            <h3 className="font-serif text-xl sm:text-3xl font-bold text-white leading-snug">
              Precisa de ajuda para avaliar o RAD nos seus contratos de fornecimento?
            </h3>
            <p className="text-sm sm:text-base text-slate-300 font-sans leading-relaxed max-w-2xl mx-auto">
              Nossa equipe analisa cláusulas, fluxo de caixa e a cadeia de fornecedores da sua
              empresa para preparar a operação do RAD com segurança jurídica — e garantir o crédito
              de IBS/CBS sem depender do fornecedor.
            </p>
            <a
              href={MAIL_RAD}
              className="inline-flex items-center justify-center gap-2.5 px-8 py-4 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-mono font-bold uppercase tracking-wider rounded-lg transition-all shadow-lg hover:shadow-2xl border border-[#22C55E]/40 group"
            >
              <Mail className="w-4 h-4 sm:w-5 sm:h-5 group-hover:scale-110 transition-transform" />
              <span>Fale com um especialista</span>
              <ArrowRight className="w-4 h-4 text-emerald-100 group-hover:translate-x-0.5 transition-transform" />
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
