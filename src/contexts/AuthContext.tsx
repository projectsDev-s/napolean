import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import type { AuthContextType, AuthState, UserProfile, UserRole } from '../types/auth'
import type { Workspace } from '../types/database'

// Chave para persistir workspace no sessionStorage (apenas durante a sessão do navegador)
const ACTIVE_WORKSPACE_KEY = 'napolean_active_workspace'

// Recuperar workspace do sessionStorage
const getStoredWorkspace = (): Workspace | null => {
  try {
    const stored = sessionStorage.getItem(ACTIVE_WORKSPACE_KEY)
    return stored ? JSON.parse(stored) : null
  } catch {
    return null
  }
}

// Salvar workspace no sessionStorage
const saveWorkspace = (workspace: Workspace | null) => {
  try {
    if (workspace) {
      sessionStorage.setItem(ACTIVE_WORKSPACE_KEY, JSON.stringify(workspace))
    } else {
      sessionStorage.removeItem(ACTIVE_WORKSPACE_KEY)
    }
  } catch {
    // Ignora erros de storage
  }
}

const initialState: AuthState = {
  user: null,
  profile: null,
  loading: true,
  initialized: false,
  activeWorkspace: null,
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(initialState)

  // Buscar perfil do usuário
  const fetchProfile = useCallback(async (userId: string): Promise<UserProfile | null> => {
    try {
      const { data, error } = await supabase
        .from('users_profile')
        .select('*')
        .eq('id', userId)
        .single()

      if (error) {
        console.error('Erro ao buscar perfil:', error.message)
        return null
      }

      return data
    } catch (err) {
      console.error('Erro ao buscar perfil:', err)
      return null
    }
  }, [])

  // Buscar workspace do usuário (se não for master)
  const fetchWorkspace = useCallback(async (workspaceId: string): Promise<Workspace | null> => {
    try {
      const { data, error } = await supabase
        .from('workspaces')
        .select('*')
        .eq('id', workspaceId)
        .single()

      if (error) {
        console.error('Erro ao buscar workspace:', error.message)
        return null
      }

      return data
    } catch (err) {
      console.error('Erro ao buscar workspace:', err)
      return null
    }
  }, [])

  // Inicializar autenticação (executar apenas uma vez)
  useEffect(() => {
    let mounted = true
    let initCalled = false

    const hydrateFromSession = async (session: { user: any } | null) => {
      if (!mounted) return

      if (!session?.user) {
        setState({
          user: null,
          profile: null,
          loading: false,
          initialized: true,
          activeWorkspace: null,
        })
        return
      }

      setState(prev => ({
        ...prev,
        user: {
          id: session.user.id,
          email: session.user.email || '',
          user_metadata: session.user.user_metadata,
        },
        loading: true,
        initialized: true,
      }))

      const profile = await fetchProfile(session.user.id)

      if (!mounted) return

      if (!profile) {
        await supabase.auth.signOut()
        setState({
          user: null,
          profile: null,
          loading: false,
          initialized: true,
          activeWorkspace: null,
        })
        return
      }

      // Determinar workspace ativo
      let workspace: Workspace | null = null
      
      if (profile.role === 'master') {
        // Master: recuperar workspace do storage (se estava visualizando alguma empresa)
        workspace = getStoredWorkspace()
      } else if (profile.workspace_id) {
        // Admin/User: carregar seu próprio workspace
        workspace = await fetchWorkspace(profile.workspace_id)
      }

      setState({
        user: {
          id: session.user.id,
          email: session.user.email || '',
          user_metadata: session.user.user_metadata,
        },
        profile,
        loading: false,
        initialized: true,
        activeWorkspace: workspace,
      })
    }

    const initAuth = async () => {
      if (initCalled) return
      initCalled = true

      try {
        const { data: { session }, error } = await supabase.auth.getSession()

        if (error) {
          console.error('Erro ao obter sessão:', error.message)
          if (mounted) hydrateFromSession(null)
          return
        }

        await hydrateFromSession(session ? { user: session.user } : null)
      } catch (err) {
        console.error('Erro na inicialização:', err)
        if (mounted) hydrateFromSession(null)
      }
    }

    initAuth()

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (!mounted) return

        if (event === 'SIGNED_OUT') {
          setState({
            user: null,
            profile: null,
            loading: false,
            initialized: true,
            activeWorkspace: null,
          })
        } else if (event === 'TOKEN_REFRESHED' && session?.user) {
          setState(prev => ({
            ...prev,
            user: {
              id: session.user.id,
              email: session.user.email || '',
              user_metadata: session.user.user_metadata,
            },
          }))
        }
      }
    )

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  // Login
  const signIn = async (email: string, password: string): Promise<{ error?: string }> => {
    try {
      setState(prev => ({ ...prev, loading: true }))

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        setState(prev => ({ ...prev, loading: false }))
        return { error: error.message }
      }

      if (data.user) {
        const profile = await fetchProfile(data.user.id)

        if (!profile) {
          await supabase.auth.signOut()
          setState(prev => ({ ...prev, loading: false }))
          return { error: 'Perfil de usuário não encontrado. Contate o administrador.' }
        }

        // Determinar workspace ativo
        let workspace: Workspace | null = null
        
        if (profile.role === 'master') {
          // Master: recuperar workspace do storage (se estava visualizando alguma empresa)
          workspace = getStoredWorkspace()
        } else if (profile.workspace_id) {
          // Admin/User: carregar seu próprio workspace
          workspace = await fetchWorkspace(profile.workspace_id)
        }

        setState({
          user: {
            id: data.user.id,
            email: data.user.email || '',
            user_metadata: data.user.user_metadata,
          },
          profile,
          loading: false,
          initialized: true,
          activeWorkspace: workspace,
        })
      }

      return {}
    } catch (err) {
      console.error('Erro no login:', err)
      setState(prev => ({ ...prev, loading: false }))
      return { error: 'Erro ao fazer login' }
    }
  }

  // Logout
  const signOut = async () => {
    try {
      setState(prev => ({ ...prev, loading: true }))
      saveWorkspace(null) // Limpar workspace do storage
      await supabase.auth.signOut()
      setState({
        user: null,
        profile: null,
        loading: false,
        initialized: true,
        activeWorkspace: null,
      })
    } catch (err) {
      console.error('Erro no logout:', err)
      setState(prev => ({ ...prev, loading: false }))
    }
  }

  // Atualizar perfil
  const refreshProfile = async () => {
    if (state.user) {
      const profile = await fetchProfile(state.user.id)
      setState(prev => ({ ...prev, profile }))
    }
  }

  // Verificar se usuário tem uma das roles
  const isRole = (...roles: UserRole[]): boolean => {
    if (!state.profile) return false
    return roles.includes(state.profile.role)
  }

  // Verificar se é master
  const isMaster = (): boolean => {
    return state.profile?.role === 'master'
  }

  // Verificar se pode gerenciar usuário
  const canManageUser = (userId: string): boolean => {
    if (!state.profile) return false
    if (state.profile.role === 'master') return true
    if (state.profile.role === 'admin') {
      return true
    }
    return state.profile.id === userId
  }

  // Definir workspace ativo (para master navegando em empresas)
  const setActiveWorkspace = (workspace: Workspace | null) => {
    saveWorkspace(workspace) // Persistir no sessionStorage
    setState(prev => ({ ...prev, activeWorkspace: workspace }))
  }

  // Sair do workspace (voltar ao painel master)
  const exitWorkspace = () => {
    saveWorkspace(null) // Limpar do sessionStorage
    setState(prev => ({ ...prev, activeWorkspace: null }))
  }

  // Obter membros da equipe (respeitando workspace)
  const getTeamMembers = async (): Promise<UserProfile[]> => {
    try {
      let query = supabase
        .from('users_profile')
        .select('*')
        .neq('role', 'master') // Master nunca aparece na lista
        .order('name')

      // Se tem workspace ativo, filtrar por ele
      if (state.activeWorkspace) {
        query = query.eq('workspace_id', state.activeWorkspace.id)
      } else if (state.profile?.role !== 'master' && state.profile?.workspace_id) {
        // Admin/User vê apenas seu workspace
        query = query.eq('workspace_id', state.profile.workspace_id)
      }

      const { data, error } = await query

      if (error) {
        console.error('Erro ao obter equipe:', error)
        return []
      }

      // Filtrar adicionalmente baseado na role
      if (!state.profile) return data || []

      if (state.profile.role === 'master' || state.profile.role === 'admin') {
        return data || []
      } else {
        // User vê apenas a si mesmo
        return (data || []).filter(u => u.id === state.profile!.id)
      }
    } catch (err) {
      console.error('Erro ao obter equipe:', err)
      return []
    }
  }

  const value: AuthContextType = {
    ...state,
    signIn,
    signOut,
    refreshProfile,
    isRole,
    isMaster,
    canManageUser,
    getTeamMembers,
    setActiveWorkspace,
    exitWorkspace,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider')
  }
  return context
}
