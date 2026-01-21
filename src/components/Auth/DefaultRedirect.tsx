import { Navigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { Loader2 } from 'lucide-react'

/**
 * Redireciona para a rota padrão com base no role do usuário:
 * - master → /master/empresas (Painel Master)
 * - admin → /app/dashboard (Painel Operacional)
 * - user → /app/nova-analise (Painel Operacional)
 */
export default function DefaultRedirect() {
  const { profile, initialized, loading } = useAuth()

  // Aguardar inicialização
  if (!initialized || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
      </div>
    )
  }

  // Não autenticado → Login
  if (!profile) {
    return <Navigate to="/login" replace />
  }

  // Redirecionar baseado na role
  switch (profile.role) {
    case 'master':
      return <Navigate to="/master/empresas" replace />
    case 'admin':
      return <Navigate to="/app/dashboard" replace />
    case 'user':
      return <Navigate to="/app/nova-analise" replace />
    default:
      return <Navigate to="/login" replace />
  }
}
