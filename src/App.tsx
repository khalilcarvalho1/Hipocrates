import { ReactNode, Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from 'react-router-dom'
import { AuthProvider, useAuthContext } from '@/contexts/AuthContext'
import { StoreProvider } from '@/lib/store'
import { ToastProvider, Empty, Loading } from '@/ui/kit'
import { Shell, usePageTitle } from '@/ui/Shell'
import { InicioPage } from '@/app/InicioPage'
import { BancoPage } from '@/app/BancoPage'
import { ResolverPage } from '@/app/ResolverPage'
import { ListasPage } from '@/app/ListasPage'
import { SimuladoPage } from '@/app/SimuladoPage'
import { CadernoPage } from '@/app/CadernoPage'
import { FlashcardsPage } from '@/app/FlashcardsPage'
import { FavoritasPage } from '@/app/FavoritasPage'
import { ProvaAlvoPage } from '@/app/ProvaAlvoPage'
import { AvisosPage } from '@/app/AvisosPage'
const DesempenhoPage = lazy(() => import('@/app/DesempenhoPage').then(m => ({ default: m.DesempenhoPage })))
const RankingPage = lazy(() => import('@/app/RankingPage'))
import { AuthCallbackPage, CadastroPage, EsqueciSenhaPage, LoginPage, NovaSenhaPage } from '@/app/AuthPages'

function NaoEncontrada() {
  usePageTitle('Página não encontrada')
  return <div className="page"><Empty title="Página não encontrada" text="O endereço pode ter mudado." /></div>
}

function StoreDoUsuario({ children }: { children: ReactNode }) {
  const { user } = useAuthContext()
  return <StoreProvider userId={user?.id ?? null}>{children}</StoreProvider>
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <StoreDoUsuario>
          <ToastProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/cadastro" element={<CadastroPage />} />
              <Route path="/esqueci-a-senha" element={<EsqueciSenhaPage />} />
              <Route path="/reset-password" element={<NovaSenhaPage />} />
              <Route path="/auth/callback" element={<AuthCallbackPage />} />
              {/* endereços antigos da LAMMI */}
              <Route path="/register" element={<Navigate to="/cadastro" replace />} />
              <Route path="/forgot-password" element={<Navigate to="/esqueci-a-senha" replace />} />

              <Route element={<Shell />}>
                <Route path="/" element={<InicioPage />} />
                <Route path="/questoes" element={<BancoPage />} />
                <Route path="/questoes/resolver" element={<ResolverWrap />} />
                <Route path="/listas" element={<ListasPage />} />
                <Route path="/listas/:id" element={<ResolverPage key="lista" modo="lista" />} />
                <Route path="/simulados/:id" element={<SimuladoPage />} />
                <Route path="/caderno-de-erros" element={<CadernoPage />} />
                <Route path="/caderno-de-erros/revisar" element={<ResolverPage key="caderno" modo="caderno" />} />
                <Route path="/flashcards" element={<FlashcardsPage />} />
                <Route path="/favoritas" element={<FavoritasPage />} />
                <Route path="/favoritas/resolver" element={<ResolverPage key="favoritas" modo="favoritas" />} />
                <Route path="/favoritas/anotadas" element={<ResolverPage key="anotadas" modo="anotadas" />} />
                <Route path="/prova-alvo" element={<ProvaAlvoPage />} />
                <Route path="/avisos" element={<AvisosPage />} />
                <Route path="/ranking" element={<Suspense fallback={<div className="page"><Loading /></div>}><RankingPage /></Suspense>} />
                <Route path="/desempenho" element={<Suspense fallback={<div className="page"><Loading /></div>}><DesempenhoPage /></Suspense>} />
                <Route path="/banco" element={<Navigate to="/questoes" replace />} />
                <Route path="/dashboard" element={<Navigate to="/desempenho" replace />} />
                <Route path="/revisao-erros" element={<Navigate to="/caderno-de-erros" replace />} />
                <Route path="*" element={<NaoEncontrada />} />
              </Route>
            </Routes>
          </ToastProvider>
        </StoreDoUsuario>
      </AuthProvider>
    </BrowserRouter>
  )
}

function ResolverWrap() {
  const [sp] = useSearchParams()
  const ids = sp.get('ids')
  const busca = sp.get('busca')
  if (busca) return <ResolverPage key={`busca-${busca}`} modo="busca" />
  return ids ? <ResolverPage key={`ids-${ids.slice(0, 40)}`} modo="ids" /> : <ResolverPage key="filtro" modo="filtro" />
}
