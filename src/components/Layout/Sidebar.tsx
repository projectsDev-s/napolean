import { NavLink, useNavigate } from 'react-router-dom'
import { 
  LayoutDashboard, 
  Bot, 
  Users, 
  FilePlus,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
  Loader2
} from 'lucide-react'
import { useTheme } from '../../contexts/ThemeContext'
import { useAuth } from '../../contexts/AuthContext'
import { ROLE_LABELS, ROLE_COLORS } from '../../types/auth'

interface SidebarProps {
  collapsed: boolean
  onToggleCollapse: () => void
}

export default function Sidebar({ collapsed, onToggleCollapse }: SidebarProps) {
  const navigate = useNavigate()
  const { toggleTheme, isDark } = useTheme()

  const { profile, signOut, loading } = useAuth()

  // Menu items com permissões
  const menuItems = [
    { 
      path: '/dashboard', 
      icon: LayoutDashboard, 
      label: 'Dashboard',
      roles: ['master', 'admin']
    },
    { 
      path: '/agente-ia', 
      icon: Bot, 
      label: 'Agente de IA',
      roles: ['master', 'admin']
    },
    { 
      path: '/equipe', 
      icon: Users, 
      label: 'Equipe',
      roles: ['master', 'admin']
    },
    { 
      path: '/nova-analise', 
      icon: FilePlus, 
      label: 'Nova Análise',
      roles: ['master', 'admin', 'user']
    },
  ]

  // Filtrar itens baseado no role do usuário
  const visibleMenuItems = menuItems.filter(item => 
    profile && item.roles.includes(profile.role)
  )

  const handleLogout = async () => {
    await signOut()
    navigate('/login')
  }

  return (
    <aside 
      className={`
        fixed left-0 top-0 h-full z-40
        bg-white dark:bg-surface-900 
        border-r border-surface-200 dark:border-surface-800
        transition-all duration-300 ease-in-out
        flex flex-col
        ${collapsed ? 'w-20' : 'w-64'}
      `}
    >
      {/* Logo */}
      <div className="h-16 flex items-center justify-center border-b border-surface-200 dark:border-surface-800">
        <div className={`flex items-center gap-3 ${collapsed ? 'px-2' : 'px-6'}`}>
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center shadow-glow">
            <span className="text-white font-bold text-xl font-display">N</span>
          </div>
          {!collapsed && (
            <div className="overflow-hidden">
              <h1 className="text-xl font-bold font-display gradient-text">Napolia</h1>
              <p className="text-[10px] text-surface-500 dark:text-surface-400 -mt-0.5">Performance Comercial</p>
            </div>
          )}
        </div>
      </div>

      {/* User Info */}
      {profile && !collapsed && (
        <div className="px-4 py-4 border-b border-surface-200 dark:border-surface-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-400 to-accent-400 flex items-center justify-center text-white font-medium">
              {profile.name.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-surface-900 dark:text-surface-50 truncate text-sm">
                {profile.name}
              </p>
              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${ROLE_COLORS[profile.role]}`}>
                {ROLE_LABELS[profile.role]}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Collapsed User Avatar */}
      {profile && collapsed && (
        <div className="py-4 flex justify-center border-b border-surface-200 dark:border-surface-800">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-400 to-accent-400 flex items-center justify-center text-white font-medium text-sm">
            {profile.name.charAt(0).toUpperCase()}
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 py-6 px-3 overflow-y-auto scrollbar-thin">
        <ul className="space-y-1">
          {visibleMenuItems.map((item) => (
            <li key={item.path}>
              <NavLink
                to={item.path}
                className={({ isActive }) => `
                  flex items-center gap-3 px-4 py-3 rounded-xl
                  transition-all duration-200
                  group relative
                  ${collapsed ? 'justify-center' : ''}
                  ${isActive 
                    ? 'bg-primary-500/10 text-primary-600 dark:text-primary-400 font-medium' 
                    : 'text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800 hover:text-surface-900 dark:hover:text-surface-100'
                  }
                `}
              >
                {({ isActive }) => (
                  <>
                    <item.icon className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-primary-500' : ''}`} />
                    {!collapsed && <span>{item.label}</span>}
                    {isActive && (
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-primary-500 rounded-r-full" />
                    )}
                    {/* Tooltip quando colapsado */}
                    {collapsed && (
                      <div className="
                        absolute left-full ml-3 px-3 py-2 
                        bg-surface-900 dark:bg-surface-700 text-white text-sm
                        rounded-lg opacity-0 invisible
                        group-hover:opacity-100 group-hover:visible
                        transition-all duration-200
                        whitespace-nowrap z-50
                        shadow-lg
                      ">
                        {item.label}
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1 w-2 h-2 bg-surface-900 dark:bg-surface-700 rotate-45" />
                      </div>
                    )}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {/* Bottom Section */}
      <div className="p-3 border-t border-surface-200 dark:border-surface-800 space-y-2">
        {/* Dark Mode Toggle */}
        <button
          onClick={toggleTheme}
          className={`
            w-full flex items-center gap-3 px-4 py-3 rounded-xl
            text-surface-600 dark:text-surface-400 
            hover:bg-surface-100 dark:hover:bg-surface-800
            transition-all duration-200
            ${collapsed ? 'justify-center' : ''}
          `}
        >
          {isDark ? (
            <Sun className="w-5 h-5 text-amber-500" />
          ) : (
            <Moon className="w-5 h-5 text-indigo-500" />
          )}
          {!collapsed && (
            <span className="flex-1 text-left">
              {isDark ? 'Modo Claro' : 'Modo Escuro'}
            </span>
          )}
          {!collapsed && (
            <div className={`
              w-11 h-6 rounded-full p-0.5 transition-colors duration-200
              ${isDark ? 'bg-primary-500' : 'bg-surface-300'}
            `}>
              <div className={`
                w-5 h-5 rounded-full bg-white shadow-sm
                transition-transform duration-200
                ${isDark ? 'translate-x-5' : 'translate-x-0'}
              `} />
            </div>
          )}
        </button>

        {/* Logout */}
        <button
          onClick={handleLogout}
          disabled={loading}
          className={`
            w-full flex items-center gap-3 px-4 py-3 rounded-xl
            text-red-600 dark:text-red-400
            hover:bg-red-50 dark:hover:bg-red-900/20
            transition-all duration-200
            disabled:opacity-50
            ${collapsed ? 'justify-center' : ''}
          `}
        >
          {loading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <LogOut className="w-5 h-5" />
          )}
          {!collapsed && <span>Sair</span>}
        </button>

        {/* Collapse Button */}
        <button
          onClick={onToggleCollapse}
          className={`
            w-full flex items-center gap-3 px-4 py-3 rounded-xl
            text-surface-600 dark:text-surface-400
            hover:bg-surface-100 dark:hover:bg-surface-800
            transition-all duration-200
            ${collapsed ? 'justify-center' : ''}
          `}
        >
          {collapsed ? (
            <ChevronRight className="w-5 h-5" />
          ) : (
            <>
              <ChevronLeft className="w-5 h-5" />
              <span>Recolher</span>
            </>
          )}
        </button>
      </div>
    </aside>
  )
}
