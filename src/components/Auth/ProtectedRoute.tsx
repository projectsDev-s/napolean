import { ReactNode, useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import type { UserRole } from '../../types/auth'

interface ProtectedRouteProps {
  children: ReactNode
  allowedRoles?: UserRole[]
  redirectTo?: string
}

export default function ProtectedRoute({ 
  children, 
  allowedRoles,
  redirectTo = '/login' 
}: ProtectedRouteProps) {
  const { user, profile, loading, initialized } = useAuth()
  const location = useLocation()
  const [showTimeout, setShowTimeout] = useState(false)

  // Timeout para evitar loading infinito
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!initialized || loading) {
        setShowTimeout(true)
      }
    }, 5000)

    return () => clearTimeout(timer)
  }, [initialized, loading])

  // Se timeout, mostrar opção de ir para login
  if (showTimeout && (!initialized || loading)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="w-12 h-12 bg-gray-900 text-white font-bold text-xl flex items-center justify-center">
            N
          </div>
          <p className="text-gray-500 text-sm">Carregamento demorado...</p>
          <a 
            href="/login" 
            className="px-4 py-2 text-sm font-medium text-white bg-gray-900 hover:bg-gray-800"
          >
            Ir para Login
          </a>
        </div>
      </div>
    )
  }

  // Aguardar inicialização
  if (!initialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 bg-gray-900 text-white font-bold text-xl flex items-center justify-center">
            N
          </div>
          <div className="flex items-center gap-2 text-gray-500 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Carregando...</span>
          </div>
        </div>
      </div>
    )
  }

  // Não autenticado - ir para login
  if (!user) {
    return <Navigate to={redirectTo} state={{ from: location }} replace />
  }

  // Usuário sem perfil
  if (!profile && !loading) {
    console.warn('Usuário sem perfil:', user.id)
    return <Navigate to={redirectTo} state={{ from: location }} replace />
  }

  // Verificar roles permitidas
  if (profile && allowedRoles && !allowedRoles.includes(profile.role)) {
    // Redirecionar para página padrão da role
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

  return <>{children}</>
}

// Componente para mostrar conteúdo baseado em role
interface RoleGuardProps {
  children: ReactNode
  allowedRoles: UserRole[]
  fallback?: ReactNode
}

export function RoleGuard({ children, allowedRoles, fallback = null }: RoleGuardProps) {
  const { profile } = useAuth()

  if (!profile || !allowedRoles.includes(profile.role)) {
    return <>{fallback}</>
  }

  return <>{children}</>
}
