import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, Eye, Loader2, AlertCircle, Pencil, Trash2, X, Check } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import type { Workspace } from '../../types/database'
import { WORKSPACE_STATUS_LABELS } from '../../types/database'

export default function Empresas() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const { setActiveWorkspace } = useAuth()
  const navigate = useNavigate()
  
  // Estados para edição
  const [editingWorkspace, setEditingWorkspace] = useState<Workspace | null>(null)
  const [editForm, setEditForm] = useState({ name: '', slug: '', status: 'active' as Workspace['status'] })
  const [saving, setSaving] = useState(false)
  
  // Estados para exclusão
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    loadWorkspaces()
  }, [])

  const loadWorkspaces = async () => {
    setLoading(true)
    setError(null)
    try {
      const { data, error: fetchError } = await supabase
        .from('workspaces')
        .select('*')
        .order('name')

      if (fetchError) throw fetchError
      setWorkspaces(data || [])
    } catch (err) {
      console.error('Erro ao carregar empresas:', err)
      setError('Erro ao carregar empresas')
    } finally {
      setLoading(false)
    }
  }

  const handleVisualizarEmpresa = (workspace: Workspace) => {
    setActiveWorkspace(workspace)
    navigate('/app/dashboard')
  }

  // Abrir modal de edição
  const handleEditarEmpresa = (workspace: Workspace) => {
    setEditForm({
      name: workspace.name,
      slug: workspace.slug,
      status: workspace.status
    })
    setEditingWorkspace(workspace)
  }

  // Salvar edição
  const handleSaveEdit = async () => {
    if (!editingWorkspace) return
    
    setSaving(true)
    setError(null)
    
    try {
      const { error: updateError } = await supabase
        .from('workspaces')
        .update({
          name: editForm.name,
          slug: editForm.slug,
          status: editForm.status,
          updated_at: new Date().toISOString()
        })
        .eq('id', editingWorkspace.id)
      
      if (updateError) throw updateError
      
      // Atualizar lista local
      setWorkspaces(prev => prev.map(w => 
        w.id === editingWorkspace.id 
          ? { ...w, name: editForm.name, slug: editForm.slug, status: editForm.status }
          : w
      ))
      
      setSuccess('Empresa atualizada com sucesso!')
      setEditingWorkspace(null)
      setTimeout(() => setSuccess(null), 3000)
    } catch (err) {
      console.error('Erro ao atualizar empresa:', err)
      setError('Erro ao atualizar empresa')
    } finally {
      setSaving(false)
    }
  }

  // Excluir empresa
  const handleExcluirEmpresa = async (workspace: Workspace) => {
    const confirmDelete = window.confirm(
      `Tem certeza que deseja excluir a empresa "${workspace.name}"?\n\nATENÇÃO: Esta ação excluirá todos os dados relacionados (usuários, análises, relatórios, etc.) e não pode ser desfeita.`
    )
    
    if (!confirmDelete) return
    
    // Segunda confirmação
    const confirmAgain = window.confirm(
      `CONFIRMAÇÃO FINAL:\n\nVocê está prestes a excluir PERMANENTEMENTE a empresa "${workspace.name}" e TODOS os seus dados.\n\nDigite OK para confirmar.`
    )
    
    if (!confirmAgain) return
    
    setDeletingId(workspace.id)
    setError(null)
    
    try {
      // Excluir registros relacionados primeiro
      // Relatórios das análises
      const { data: analises } = await supabase
        .from('analises')
        .select('id')
        .eq('workspace_id', workspace.id)
      
      if (analises && analises.length > 0) {
        const analiseIds = analises.map(a => a.id)
        
        // Excluir relatórios
        await supabase.from('relatorios').delete().in('analise_id', analiseIds)
        // Excluir transcrições
        await supabase.from('transcricoes').delete().in('analise_id', analiseIds)
        // Excluir análises
        await supabase.from('analises').delete().eq('workspace_id', workspace.id)
      }
      
      // Excluir configurações de agente
      await supabase.from('agentes_config').delete().eq('workspace_id', workspace.id)
      
      // Excluir usuários do workspace
      await supabase.from('users_profile').delete().eq('workspace_id', workspace.id)
      
      // Finalmente, excluir o workspace
      const { error: deleteError } = await supabase
        .from('workspaces')
        .delete()
        .eq('id', workspace.id)
      
      if (deleteError) throw deleteError
      
      // Atualizar lista local
      setWorkspaces(prev => prev.filter(w => w.id !== workspace.id))
      setSuccess('Empresa excluída com sucesso!')
      setTimeout(() => setSuccess(null), 3000)
    } catch (err) {
      console.error('Erro ao excluir empresa:', err)
      setError('Erro ao excluir empresa. Verifique se há dados vinculados.')
    } finally {
      setDeletingId(null)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-400'
      case 'inactive':
        return 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-300'
      case 'suspended':
        return 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-400'
      default:
        return 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-300'
    }
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Empresas</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">Gerencie os workspaces cadastrados na plataforma</p>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded flex items-center gap-2 text-sm text-red-700 dark:text-red-400">
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}

      {/* Success */}
      {success && (
        <div className="mb-4 p-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded flex items-center gap-2 text-sm text-green-700 dark:text-green-400">
          <Check className="w-4 h-4" />
          {success}
        </div>
      )}

      {/* Content */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
          </div>
        ) : workspaces.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-gray-500 dark:text-gray-400">
            <Building2 className="w-10 h-10 mb-2 text-gray-300 dark:text-gray-600" />
            <p className="text-sm">Nenhuma empresa cadastrada</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-400">NOME</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-400">SLUG</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-400">STATUS</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600 dark:text-gray-400">CRIADO EM</th>
                <th className="text-right px-4 py-3 font-medium text-gray-600 dark:text-gray-400">AÇÕES</th>
              </tr>
            </thead>
            <tbody>
              {workspaces.map((workspace) => (
                <tr key={workspace.id} className="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50">
                  <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-100">{workspace.name}</td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{workspace.slug}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded ${getStatusColor(workspace.status)}`}>
                      {WORKSPACE_STATUS_LABELS[workspace.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                    {new Date(workspace.created_at).toLocaleDateString('pt-BR')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => handleVisualizarEmpresa(workspace)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors"
                        title="Visualizar"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Visualizar
                      </button>
                      <button
                        onClick={() => handleEditarEmpresa(workspace)}
                        className="inline-flex items-center justify-center w-8 h-8 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-600 rounded transition-colors"
                        title="Editar"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleExcluirEmpresa(workspace)}
                        disabled={deletingId === workspace.id}
                        className="inline-flex items-center justify-center w-8 h-8 text-red-500 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/30 rounded transition-colors disabled:opacity-50"
                        title="Excluir"
                      >
                        {deletingId === workspace.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal de Edição */}
      {editingWorkspace && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onMouseDown={() => setEditingWorkspace(null)}>
          <div 
            className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl w-full max-w-md mx-4"
            onMouseDown={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Editar Empresa</h3>
              <button
                onClick={() => setEditingWorkspace(null)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Nome da Empresa
                </label>
                <input
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm(prev => ({ ...prev, name: e.target.value }))}
                  autoComplete="off"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 border border-gray-300 dark:border-gray-600 rounded focus:outline-none focus:border-gray-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Slug
                </label>
                <input
                  type="text"
                  value={editForm.slug}
                  onChange={(e) => setEditForm(prev => ({ ...prev, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') }))}
                  autoComplete="off"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 border border-gray-300 dark:border-gray-600 rounded focus:outline-none focus:border-gray-500 font-mono"
                />
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Identificador único (apenas letras minúsculas, números e hífens)</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Status
                </label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm(prev => ({ ...prev, status: e.target.value as Workspace['status'] }))}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 border border-gray-300 dark:border-gray-600 rounded focus:outline-none focus:border-gray-500"
                >
                  <option value="active">Ativo</option>
                  <option value="inactive">Inativo</option>
                  <option value="suspended">Suspenso</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-gray-200 dark:border-gray-700">
              <button
                onClick={() => setEditingWorkspace(null)}
                className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveEdit}
                disabled={saving || !editForm.name.trim() || !editForm.slug.trim()}
                className="px-4 py-2 text-sm font-medium text-white bg-gray-900 dark:bg-gray-100 dark:text-gray-900 rounded hover:bg-gray-800 dark:hover:bg-gray-200 transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
