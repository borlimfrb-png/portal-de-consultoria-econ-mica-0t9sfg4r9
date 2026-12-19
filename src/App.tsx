/* Main App Component - Handles routing (using react-router-dom), query client and other providers - use this file to add all routes */
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import Layout from './components/Layout'
import Index from './pages/Index'
import Indicadores from './pages/Indicadores'
import Noticias from './pages/Noticias'
import NoticiaDetalhe from './pages/NoticiaDetalhe'
import Biblioteca from './pages/Biblioteca'
import AdminBiblioteca from './pages/AdminBiblioteca'
import Sobre from './pages/Sobre'
import Valuation from './pages/Valuation'
import Planejamento from './pages/Planejamento'
import FormacaoPreco from './pages/FormacaoPreco'
import BalancedScorecard from './pages/BalancedScorecard'
import GestaoFinanceira from './pages/GestaoFinanceira'
import MatematicaFinanceira from './pages/MatematicaFinanceira'
import AgendaTributaria from './pages/AgendaTributaria'
import ReformaTributaria from './pages/ReformaTributaria'
import CalculadoraReformaTributaria from './pages/CalculadoraReformaTributaria'
import BolsaDeValores from './pages/BolsaDeValores'
import Ecommerce from './pages/Ecommerce'
import Trabalhista from './pages/Trabalhista'
import ESocial from './pages/ESocial'
import NotFound from './pages/NotFound'

const App = () => (
  <BrowserRouter>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Index />} />
          <Route path="/indicadores" element={<Indicadores />} />
          <Route path="/biblioteca" element={<Biblioteca />} />
          <Route path="/noticias" element={<Noticias />} />
          <Route path="/noticias/:id" element={<NoticiaDetalhe />} />
          <Route path="/bolsa-de-valores" element={<BolsaDeValores />} />
          <Route path="/bolsa" element={<BolsaDeValores />} />
          <Route path="/gestao-financeira" element={<GestaoFinanceira />} />
          <Route path="/gestao-financeira-empresarial" element={<GestaoFinanceira />} />
          <Route path="/matematica-financeira" element={<MatematicaFinanceira />} />
          <Route path="/hp12c" element={<MatematicaFinanceira />} />
          <Route path="/valuation" element={<Valuation />} />
          <Route path="/avaliacao-de-empresas" element={<Valuation />} />
          <Route path="/planejamento" element={<Planejamento />} />
          <Route path="/planejamento-economico-financeiro" element={<Planejamento />} />
          <Route path="/formacao-de-preco" element={<FormacaoPreco />} />
          <Route path="/formacao-preco" element={<FormacaoPreco />} />
          <Route path="/balanced-scorecard" element={<BalancedScorecard />} />
          <Route path="/bsc" element={<BalancedScorecard />} />
          <Route path="/ecommerce" element={<Ecommerce />} />
          <Route path="/e-commerce" element={<Ecommerce />} />
          <Route path="/agenda-tributaria" element={<AgendaTributaria />} />
          <Route path="/reforma-tributaria" element={<ReformaTributaria />} />
          <Route path="/reforma" element={<ReformaTributaria />} />
          <Route
            path="/calculadora-reforma-tributaria"
            element={<CalculadoraReformaTributaria />}
          />
          <Route path="/calculadora-rtc" element={<CalculadoraReformaTributaria />} />
          <Route path="/calculadora-reforma" element={<CalculadoraReformaTributaria />} />
          <Route path="/trabalhista" element={<Trabalhista />} />
          <Route path="/esocial" element={<ESocial />} />
          <Route path="/sobre" element={<Sobre />} />
        </Route>
        {/* Painel Administrativo Interno da Biblioteca */}
        <Route path="/admin/biblioteca" element={<AdminBiblioteca />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </TooltipProvider>
  </BrowserRouter>
)

export default App
