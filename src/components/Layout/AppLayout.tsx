import { useEffect } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Bot, Users, FileUp, LogOut, ArrowLeft } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'

const menuItems = [
  { path: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['master', 'admin'] },
  { path: '/app/agente-ia', label: 'Agente de IA', icon: Bot, roles: ['master', 'admin'] },
  { path: '/app/equipe', label: 'Equipe', icon: Users, roles: ['master', 'admin'] },
  { path: '/app/nova-analise', label: 'Nova Análise', icon: FileUp, roles: ['master', 'admin', 'user'] },
]

export default function AppLayout() {
  const { signOut, profile, activeWorkspace, isMaster, exitWorkspace } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const navigate = useNavigate()

  // Redirecionar master sem workspace selecionado para lista de empresas
  useEffect(() => {
    if (profile && isMaster() && !activeWorkspace) {
      console.log('Master sem workspace selecionado, redirecionando...')
      navigate('/master/empresas')
    }
  }, [profile, activeWorkspace, isMaster, navigate])

  const handleLogout = async () => {
    await signOut()
    navigate('/login')
  }

  const handleExitWorkspace = () => {
    exitWorkspace()
    navigate('/master/empresas')
  }

  const visibleMenuItems = menuItems.filter(item => 
    item.roles.includes(profile?.role || 'user')
  )

  return (
    <div className="h-screen bg-gray-100 dark:bg-gray-900 flex overflow-hidden">
      {/* Sidebar - fixa */}
      <aside className="w-56 h-screen bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 flex flex-col flex-shrink-0">
        {/* Header */}
        <div className="h-14 border-b border-gray-200 dark:border-gray-700 flex items-center px-4">
          <div className="flex-1 min-w-0">
            <span className="font-semibold text-gray-900 dark:text-gray-100 text-sm truncate block">
              {activeWorkspace?.name || profile?.company_name || 'Napolean'}
            </span>
            {activeWorkspace && (
              <span className="text-xs text-gray-500 dark:text-gray-400">Visualizando como admin</span>
            )}
          </div>
        </div>

        {/* Back to Master (se for master visualizando empresa) */}
        {isMaster() && activeWorkspace && (
          <button
            onClick={handleExitWorkspace}
            className="flex items-center gap-2 px-4 py-2 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 border-b border-gray-100 dark:border-gray-700"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar ao Painel Master
          </button>
        )}

        {/* Navigation */}
        <nav className="flex-1 py-2">
          <ul className="space-y-0.5">
            {visibleMenuItems.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center gap-2 px-4 py-2 text-sm transition-colors ${
                      isActive
                        ? 'bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-gray-100 font-medium border-l-2 border-gray-900 dark:border-gray-100'
                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-gray-100 border-l-2 border-transparent'
                    }`
                  }
                >
                  <item.icon className="w-4 h-4" />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        {/* Footer */}
        <div className="border-t border-gray-200 dark:border-gray-700 p-3 space-y-2">
          <div className="text-xs text-gray-500 dark:text-gray-400 px-1 truncate">
            {profile?.name}
          </div>
          
          {/* Dark Mode Toggle */}
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-gray-500 dark:text-gray-400">Modo escuro</span>
            <button
              onClick={toggleTheme}
              className={`relative w-8 h-4 rounded-full transition-colors ${
                isDark ? 'bg-gray-600' : 'bg-gray-300'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-3 h-3 bg-white rounded-full transition-transform ${
                  isDark ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <button
            onClick={handleLogout}
            className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-gray-100 rounded transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sair
          </button>
        </div>
      </aside>

      {/* Main Content - com scroll próprio */}
      <main className="flex-1 h-screen overflow-auto">
        <Outlet />
      </main>
    </div>
  )
}
