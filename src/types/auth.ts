// Tipos para o sistema de autenticação RBAC
import type { Workspace } from './database'

export type UserRole = 'master' | 'admin' | 'user'

export interface UserProfile {
  id: string
  name: string
  email: string
  phone: string | null
  company_name: string | null
  role: UserRole
  manager_id: string | null
  workspace_id: string | null
  created_at: string
  updated_at: string
}

export interface AuthUser {
  id: string
  email: string
  user_metadata: {
    name?: string
    role?: UserRole
  }
}

export interface AuthState {
  user: AuthUser | null
  profile: UserProfile | null
  loading: boolean
  initialized: boolean
  activeWorkspace: Workspace | null
}

export interface AuthContextType extends AuthState {
  signIn: (email: string, password: string) => Promise<{ error?: string }>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  isRole: (...roles: UserRole[]) => boolean
  isMaster: () => boolean
  canManageUser: (userId: string) => boolean
  getTeamMembers: () => Promise<UserProfile[]>
  setActiveWorkspace: (workspace: Workspace | null) => void
  exitWorkspace: () => void
}

// Constantes de roles com labels
export const ROLE_LABELS: Record<UserRole, string> = {
  master: 'Super Admin',
  admin: 'Gestor',
  user: 'Colaborador'
}

export const ROLE_COLORS: Record<UserRole, string> = {
  master: 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400',
  admin: 'bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-400',
  user: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400'
}

// Permissões por página
export const PAGE_PERMISSIONS: Record<string, UserRole[]> = {
  // Painel Master (apenas master)
  '/master': ['master'],
  '/master/empresas': ['master'],
  '/master/empresas/nova': ['master'],
  // Painel Operacional (workspace)
  '/app/dashboard': ['master', 'admin'],
  '/app/agente-ia': ['master', 'admin'],
  '/app/equipe': ['master', 'admin'],
  '/app/nova-analise': ['master', 'admin', 'user'],
  // Rotas legadas (manter compatibilidade temporária)
  '/dashboard': ['master', 'admin'],
  '/agente-ia': ['master', 'admin'],
  '/equipe': ['master', 'admin'],
  '/nova-analise': ['master', 'admin', 'user'],
}

// Tipos para criação de usuário
export interface CreateUserPayload {
  name: string
  email: string
  password: string
  phone?: string
  role: 'admin' | 'user'
  manager_id?: string
  workspace_id?: string
}

export interface UpdateUserPayload {
  user_id: string
  name?: string
  phone?: string
  role?: UserRole
  manager_id?: string | null
}

// Tipos para workspace
export interface CreateWorkspacePayload {
  name: string
  slug: string
  status?: 'active' | 'inactive' | 'suspended'
}
