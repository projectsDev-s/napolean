import { useState, useEffect } from 'react'
import { 
  Search, 
  Plus, 
  Edit2, 
  Trash2,
  X,
  Loader2,
  AlertCircle,
  Users,
  Eye,
  EyeOff
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { RoleGuard } from '../components/Auth/ProtectedRoute'
import type { UserProfile, CreateUserPayload } from '../types/auth'
import { ROLE_LABELS } from '../types/auth'

export default function Equipe() {
  const { profile: currentUser, getTeamMembers, activeWorkspace } = useAuth()
  const [usuarios, setUsuarios] = useState<UserProfile[]>([])
  const [gestores, setGestores] = useState<UserProfile[]>([])
  const [busca, setBusca] = useState('')
  const [loading, setLoading] = useState(true)
  const [modalAberto, setModalAberto] = useState(false)
  const [editando, setEditando] = useState<UserProfile | null>(null)
  const [deletando, setDeletando] = useState<UserProfile | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [form, setForm] = useState<Omit<CreateUserPayload, 'workspace_id'> & { password: string }>({
    name: '',
    email: '',
    password: '',
    phone: '',
    role: 'user',
    manager_id: undefined
  })

  useEffect(() => {
    loadData()
  }, [activeWorkspace])

  const loadData = async () => {
    setLoading(true)
    setError(null)
    try {
      const members = await getTeamMembers()
      setUsuarios(members)

      // Carregar gestores (admin) para o select - excluir master
      let query = supabase
        .from('users_profile')
        .select('*')
        .eq('role', 'admin')
        .order('name')

      if (activeWorkspace) {
        query = query.eq('workspace_id', activeWorkspace.id)
      }

      const { data: gestoresData } = await query
      setGestores(gestoresData || [])
    } catch (err) {
      console.error('Erro ao carregar usuários:', err)
      setError('Erro ao carregar dados')
    } finally {
      setLoading(false)
    }
  }

  const usuariosFiltrados = usuarios.filter(u => 
    !busca || 
    u.name.toLowerCase().includes(busca.toLowerCase()) ||
    u.email.toLowerCase().includes(busca.toLowerCase()) ||
    u.phone?.includes(busca)
  )

  const abrirModal = (usuario?: UserProfile) => {
    setError(null)
    setShowPassword(false)
    if (usuario) {
      setEditando(usuario)
      setForm({
        name: usuario.name,
        email: usuario.email,
        password: '',
        phone: usuario.phone || '',
        role: usuario.role as 'admin' | 'user',
        manager_id: usuario.manager_id || undefined
      })
    } else {
      setEditando(null)
      setForm({
        name: '',
        email: '',
        password: '',
        phone: '',
        role: 'user',
        manager_id: currentUser?.role === 'admin' ? currentUser.id : undefined
      })
    }
    setModalAberto(true)
  }

  const fecharModal = () => {
    setModalAberto(false)
    setEditando(null)
    setDeletando(null)
    setError(null)
  }

  const handleSalvar = async () => {
    if (!form.name || !form.email) {
      setError('Nome e email são obrigatórios')
      return
    }
    
    if (!editando && !form.password) {
      setError('Senha é obrigatória para novos usuários')
      return
    }

    // Validar tamanho da senha (nova ou alteração)
    if (form.password && form.password.length > 0 && form.password.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres')
      return
    }

    if (form.role === 'user' && !form.manager_id) {
      setError('Selecione um gestor responsável')
      return
    }

    setSalvando(true)
    setError(null)

    try {
      const { data: { session } } = await supabase.auth.getSession()
      
      // O workspace_id vem do contexto ativo (activeWorkspace)
      const workspaceId = activeWorkspace?.id || currentUser?.workspace_id

      if (!workspaceId && !editando) {
        throw new Error('Workspace não identificado. Entre em uma empresa primeiro.')
      }

      if (editando) {
        // Monta payload de edição (senha é opcional)
        const updatePayload: Record<string, unknown> = {
          user_id: editando.id,
          name: form.name,
          phone: form.phone || null,
          role: form.role,
          manager_id: form.manager_id,
        }
        
        // Só envia senha se foi preenchida
        if (form.password && form.password.trim().length > 0) {
          updatePayload.password = form.password
        }

        const response = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL || 'https://pvbibgtwrkjkynmtfjiz.supabase.co'}/functions/v1/update-user`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${session?.access_token}`,
            },
            body: JSON.stringify(updatePayload),
          }
        )

        const result = await response.json()
        if (!result.success) {
          throw new Error(result.error)
        }
      } else {
        const response = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL || 'https://pvbibgtwrkjkynmtfjiz.supabase.co'}/functions/v1/create-user`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${session?.access_token}`,
            },
            body: JSON.stringify({
              name: form.name,
              email: form.email,
              password: form.password,
              phone: form.phone || null,
              role: form.role,
              manager_id: form.manager_id,
              workspace_id: workspaceId,
            }),
          }
        )

        const result = await response.json()
        if (!result.success) {
          throw new Error(result.error)
        }
      }

      await loadData()
      fecharModal()
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Erro ao salvar usuário'
      console.error('Erro ao salvar:', err)
      setError(errorMessage)
    } finally {
      setSalvando(false)
    }
  }

  const handleDeletar = async () => {
    if (!deletando) return

    setSalvando(true)
    setError(null)

    try {
      const { data: { session } } = await supabase.auth.getSession()
      
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL || 'https://pvbibgtwrkjkynmtfjiz.supabase.co'}/functions/v1/delete-user`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session?.access_token}`,
          },
          body: JSON.stringify({
            user_id: deletando.id,
          }),
        }
      )

      const result = await response.json()
      if (!result.success) {
        throw new Error(result.error)
      }

      await loadData()
      fecharModal()
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Erro ao deletar usuário'
      console.error('Erro ao deletar:', err)
      setError(errorMessage)
    } finally {
      setSalvando(false)
    }
  }

  const getGestorNome = (managerId: string | null) => {
    if (!managerId) return '-'
    const gestor = gestores.find(g => g.id === managerId)
    return gestor?.name || '-'
  }

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'admin':
        return 'badge-blue'
      case 'user':
        return 'badge-gray'
      default:
        return 'badge-gray'
    }
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Equipe</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">Gerencie os usuários do sistema</p>
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between gap-4 mb-4">
        <RoleGuard allowedRoles={['master', 'admin']}>
          <button
            onClick={() => abrirModal()}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" />
            Adicionar Novo
          </button>
        </RoleGuard>

        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Buscar por nome, email..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-gray-300 dark:border-gray-600 focus:outline-none focus:border-gray-500"
          />
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-4 alert-error">
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}

      {/* Table */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
          </div>
        ) : usuariosFiltrados.length === 0 ? (
          <div className="empty-state">
            <Users className="empty-state-icon" />
            <p className="empty-state-text">Nenhum usuário encontrado</p>
          </div>
        ) : (
          <table className="table-corporate">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Email</th>
                <th>Telefone</th>
                <th>Tipo</th>
                <th>Gestor</th>
                <th className="text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {usuariosFiltrados.map((usuario) => {
                const isCurrentUser = usuario.id === currentUser?.id

                return (
                  <tr key={usuario.id}>
                    <td className="font-medium text-gray-900 dark:text-gray-100">
                      {usuario.name}
                      {isCurrentUser && (
                        <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">(você)</span>
                      )}
                    </td>
                    <td>{usuario.email}</td>
                    <td>{usuario.phone || '-'}</td>
                    <td>
                      <span className={`badge ${getRoleBadge(usuario.role)}`}>
                        {ROLE_LABELS[usuario.role]}
                      </span>
                    </td>
                    <td>{getGestorNome(usuario.manager_id)}</td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <RoleGuard allowedRoles={['master', 'admin']}>
                          <button
                            onClick={() => abrirModal(usuario)}
                            className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                            title="Editar"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        </RoleGuard>
                        
                        <RoleGuard allowedRoles={['master']}>
                          {!isCurrentUser && (
                            <button
                              onClick={() => setDeletando(usuario)}
                              className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50"
                              title="Excluir"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </RoleGuard>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal de Criar/Editar */}
      {modalAberto && (
        <div className="modal-overlay" onMouseDown={fecharModal}>
          <div className="modal-content w-full max-w-md" onMouseDown={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">
                {editando ? 'Editar Usuário' : 'Novo Usuário'}
              </h3>
              <button onClick={fecharModal} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="modal-body space-y-4">
              {error && (
                <div className="alert-error">
                  <AlertCircle className="w-4 h-4" />
                  {error}
                </div>
              )}

              <div>
                <label className="label">Nome *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="input"
                  autoComplete="off"
                  disabled={salvando}
                />
              </div>

              <div>
                <label className="label">Email *</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="input"
                  autoComplete="off"
                  disabled={editando !== null || salvando}
                />
              </div>

              <div>
                <label className="label">
                  {editando ? 'Nova Senha (deixe vazio para manter)' : 'Senha *'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="input pr-10"
                    autoComplete="new-password"
                    placeholder={editando ? '••••••••' : ''}
                    disabled={salvando}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {editando && (
                  <p className="text-xs text-gray-500 mt-1">Mínimo 6 caracteres</p>
                )}
              </div>

              <div>
                <label className="label">Telefone</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="input"
                  autoComplete="off"
                  disabled={salvando}
                />
              </div>

              <RoleGuard allowedRoles={['master']}>
                <div>
                  <label className="label">Tipo</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value as 'admin' | 'user' })}
                    className="input"
                    disabled={salvando}
                  >
                    <option value="user">Colaborador</option>
                    <option value="admin">Gestor</option>
                  </select>
                </div>
              </RoleGuard>

              {form.role === 'user' && (
                <div>
                  <label className="label">Gestor Responsável *</label>
                  <select
                    value={form.manager_id || ''}
                    onChange={(e) => setForm({ ...form, manager_id: e.target.value || undefined })}
                    className="input"
                    disabled={salvando || (currentUser?.role === 'admin')}
                  >
                    <option value="">Selecione...</option>
                    {gestores.map((g) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button
                onClick={fecharModal}
                className="btn-secondary"
                disabled={salvando}
              >
                Cancelar
              </button>
              <button
                onClick={handleSalvar}
                className="btn-primary"
                disabled={salvando}
              >
                {salvando ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Salvando...
                  </span>
                ) : (
                  'Salvar'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Exclusão */}
      {deletando && (
        <div className="modal-overlay" onMouseDown={fecharModal}>
          <div className="modal-content w-full max-w-sm" onMouseDown={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Confirmar Exclusão</h3>
              <button onClick={fecharModal} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="modal-body">
              {error && (
                <div className="alert-error mb-4">
                  <AlertCircle className="w-4 h-4" />
                  {error}
                </div>
              )}
              
              <p className="text-sm text-gray-600">
                Tem certeza que deseja excluir o usuário <strong>{deletando.name}</strong>?
              </p>
              <p className="text-sm text-gray-500 mt-2">
                Esta ação não pode ser desfeita.
              </p>
            </div>

            <div className="modal-footer">
              <button
                onClick={fecharModal}
                className="btn-secondary"
                disabled={salvando}
              >
                Cancelar
              </button>
              <button
                onClick={handleDeletar}
                className="btn-danger"
                disabled={salvando}
              >
                {salvando ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Excluindo...
                  </span>
                ) : (
                  'Excluir'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
