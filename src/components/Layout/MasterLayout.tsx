import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { Building2, Plus, Link, LogOut } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'

const menuItems = [
  { path: '/master/empresas', label: 'Empresas', icon: Building2 },
  { path: '/master/empresas/nova', label: 'Cadastrar Empresa', icon: Plus },
  { path: '/master/webhook', label: 'Configuração Webhook', icon: Link },
]

export default function MasterLayout() {
  const { signOut, profile } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await signOut()
    navigate('/login')
  }

  return (
    <div className="h-screen bg-gray-100 dark:bg-gray-900 flex overflow-hidden">
      {/* Sidebar - fixa */}
      <aside className="w-56 h-screen bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 flex flex-col flex-shrink-0">
        {/* Header */}
        <div className="h-14 border-b border-gray-200 dark:border-gray-700 flex items-center px-4">
          <span className="font-semibold text-gray-900 dark:text-gray-100 text-sm">Painel Master</span>
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-2">
          <ul className="space-y-0.5">
            {menuItems.map((item) => (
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
          <div className="text-xs text-gray-500 dark:text-gray-400 px-1">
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
