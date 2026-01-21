import { createBrowserRouter, Navigate } from 'react-router-dom'
import ProtectedRoute from './components/Auth/ProtectedRoute'
import DefaultRedirect from './components/Auth/DefaultRedirect'

// Layouts
import MasterLayout from './components/Layout/MasterLayout'
import AppLayout from './components/Layout/AppLayout'

// Páginas de autenticação
import Login from './pages/Login'

// Páginas do Painel Master
import Empresas from './pages/master/Empresas'
import NovaEmpresa from './pages/master/NovaEmpresa'
import WebhookConfig from './pages/master/WebhookConfig'

// Páginas do Painel Operacional (Workspace)
import Dashboard from './pages/Dashboard'
import AgenteIA from './pages/AgenteIA'
import Equipe from './pages/Equipe'
import NovaAnalise from './pages/NovaAnalise'

export const router = createBrowserRouter(
  [
    // Login
    { path: '/login', element: <Login /> },
    
    // Redirect raiz
    { path: '/', element: <DefaultRedirect /> },

    // =====================================================
    // PAINEL MASTER (apenas usuários master)
    // =====================================================
    {
      path: '/master',
      element: (
        <ProtectedRoute allowedRoles={['master']}>
          <MasterLayout />
        </ProtectedRoute>
      ),
      children: [
        { index: true, element: <Navigate to="/master/empresas" replace /> },
        { path: 'empresas', element: <Empresas /> },
        { path: 'empresas/nova', element: <NovaEmpresa /> },
        { path: 'webhook', element: <WebhookConfig /> },
      ],
    },

    // =====================================================
    // PAINEL OPERACIONAL (admin, user, e master visualizando)
    // =====================================================
    {
      path: '/app',
      element: (
        <ProtectedRoute allowedRoles={['master', 'admin', 'user']}>
          <AppLayout />
        </ProtectedRoute>
      ),
      children: [
        { index: true, element: <Navigate to="/app/dashboard" replace /> },
        { 
          path: 'dashboard', 
          element: (
            <ProtectedRoute allowedRoles={['master', 'admin']}>
              <Dashboard />
            </ProtectedRoute>
          ),
        },
        { 
          path: 'agente-ia', 
          element: (
            <ProtectedRoute allowedRoles={['master', 'admin']}>
              <AgenteIA />
            </ProtectedRoute>
          ),
        },
        { 
          path: 'equipe', 
          element: (
            <ProtectedRoute allowedRoles={['master', 'admin']}>
              <Equipe />
            </ProtectedRoute>
          ),
        },
        { 
          path: 'nova-analise', 
          element: <NovaAnalise />,
        },
      ],
    },

    // =====================================================
    // ROTAS LEGADAS (redirecionar para /app/*)
    // =====================================================
    { path: '/dashboard', element: <Navigate to="/app/dashboard" replace /> },
    { path: '/agente-ia', element: <Navigate to="/app/agente-ia" replace /> },
    { path: '/equipe', element: <Navigate to="/app/equipe" replace /> },
    { path: '/nova-analise', element: <Navigate to="/app/nova-analise" replace /> },

    // Fallback
    { path: '*', element: <DefaultRedirect /> },
  ],
  {
    future: {
      v7_relativeSplatPath: true,
    },
  },
)
