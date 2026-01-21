import { useState, useEffect } from 'react'
import { Loader2, TrendingUp, FileText, Trophy, AlertCircle } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { DashboardMetrics, VendedorRanking } from '../types/database'

// Configuração das etapas conforme tabela relatorios
const ETAPAS_CONFIG = [
  { key: 'nota_boas_vindas', label: 'Boas-vindas' },
  { key: 'nota_identificacao', label: 'Identificação' },
  { key: 'nota_historia', label: 'História' },
  { key: 'nota_pilares', label: 'Pilares' },
  { key: 'nota_objecoes', label: 'Objeções' },
  { key: 'nota_impacto', label: 'Impacto' },
  { key: 'nota_proposta', label: 'Proposta' },
] as const

interface EtapaPerformanceDash {
  key: string
  label: string
  media: number
}

export default function Dashboard() {
  const { activeWorkspace, profile } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null)
  const [etapas, setEtapas] = useState<EtapaPerformanceDash[]>([])
  const [ranking, setRanking] = useState<VendedorRanking[]>([])

  useEffect(() => {
    if (profile) {
      loadDashboard()
    }
  }, [activeWorkspace, profile?.id])

  const loadDashboard = async () => {
    setLoading(true)
    setError(null)

    try {
      const workspaceId = activeWorkspace?.id || profile?.workspace_id

      // Buscar relatórios diretamente (que têm os dados de notas)
      const { data: relatorios, error: relatoriosError } = await supabase
        .from('relatorios')
        .select('*')
      
      if (relatoriosError) throw relatoriosError
      
      // Buscar transcrições com dados do usuário avaliado (incluindo role para filtrar)
      const { data: transcricoes, error: transcricoesError } = await supabase
        .from('transcricoes')
        .select(`
          analise_id, 
          nome_avaliado,
          usuario_avaliado_id,
          usuario_avaliado:users_profile!transcricoes_usuario_avaliado_id_fkey(id, name, role)
        `)
      
      if (transcricoesError) throw transcricoesError

      // Buscar análises para filtrar por workspace e status
      const { data: todasAnalises, error: analisesError } = await supabase
        .from('analises')
        .select('id, status, workspace_id')
        .eq('status', 'concluido')
      
      if (analisesError) throw analisesError

      // Filtrar análises por workspace - SOMENTE do workspace atual
      // Não incluir análises sem workspace_id para evitar vazamento entre workspaces
      let analisesFiltradas = todasAnalises || []
      if (workspaceId) {
        analisesFiltradas = analisesFiltradas.filter(a => a.workspace_id === workspaceId)
      }

      // Combinar dados: relatórios com suas transcrições
      const analisesProcessadas = analisesFiltradas.map(analise => {
        const relatorio = relatorios?.find(r => r.analise_id === analise.id) || null
        const transcricao = transcricoes?.find(t => t.analise_id === analise.id) || null
        return {
          ...analise,
          relatorio,
          transcricao,
        }
      }).filter(a => {
        // Só análises com relatório
        if (!a.relatorio) return false
        
        // Excluir análises de usuários admin e master do ranking
        // Apenas vendedores (role: 'user') entram nas estatísticas
        const transcricao = a.transcricao as any
        const usuarioRole = transcricao?.usuario_avaliado?.role
        
        // Se tem o role definido, só inclui se for 'user'
        // Se não tem role (dados legados), inclui para compatibilidade
        if (usuarioRole && usuarioRole !== 'user') {
          return false
        }
        
        return true
      })

      const totalAnalises = analisesProcessadas.length

      // Calcular nota média geral
      const notasMedias = analisesProcessadas
        .map(a => a.relatorio?.nota_media)
        .filter((n): n is number => n !== null && n !== undefined)

      const notaMediaGeral = notasMedias.length > 0
        ? notasMedias.reduce((acc, n) => acc + Number(n), 0) / notasMedias.length
        : 0

      // Calcular performance por etapa
      const performanceEtapas: EtapaPerformanceDash[] = ETAPAS_CONFIG.map(etapa => {
        const notas = analisesProcessadas
          .map(a => a.relatorio?.[etapa.key as keyof typeof a.relatorio])
          .filter((n): n is number => n !== null && n !== undefined)

        const media = notas.length > 0
          ? notas.reduce((acc, n) => acc + Number(n), 0) / notas.length
          : 0

        return {
          key: etapa.key,
          label: etapa.label,
          media: Number(media.toFixed(1)),
        }
      })

      // Ranking por avaliado (prioriza usuario_avaliado_id, fallback para nome_avaliado)
      const rankingMap = new Map<string, { id: string; nome: string; total: number; soma: number; count: number }>()
      
      analisesProcessadas.forEach(a => {
        const transcricao = a.transcricao as any
        // Prioriza dados do JOIN (usuario_avaliado)
        const usuarioId = transcricao?.usuario_avaliado?.id || transcricao?.usuario_avaliado_id
        const nomeAvaliado = transcricao?.usuario_avaliado?.name || transcricao?.nome_avaliado
        const notaMedia = a.relatorio?.nota_media
        
        if (nomeAvaliado && notaMedia !== null && notaMedia !== undefined) {
          const key = usuarioId || nomeAvaliado // Usa ID se disponível, senão nome
          const existing = rankingMap.get(key) || { id: usuarioId || nomeAvaliado, nome: nomeAvaliado, total: 0, soma: 0, count: 0 }
          rankingMap.set(key, {
            id: existing.id,
            nome: nomeAvaliado,
            total: existing.total + 1,
            soma: existing.soma + Number(notaMedia),
            count: existing.count + 1,
          })
        }
      })

      const rankingData: VendedorRanking[] = Array.from(rankingMap.values())
        .map((data) => ({
          id: data.id,
          nome: data.nome,
          mediaGeral: Number((data.soma / data.count).toFixed(1)),
          totalAnalises: data.total,
        }))
        .sort((a, b) => b.mediaGeral - a.mediaGeral)

      // Melhor vendedor
      const melhorVendedor = rankingData.length > 0
        ? { nome: rankingData[0].nome, media: rankingData[0].mediaGeral }
        : null

      setMetrics({
        notaMediaEquipe: Number(notaMediaGeral.toFixed(1)),
        totalTranscricoes: totalAnalises,
        melhorVendedor,
      })
      setEtapas(performanceEtapas)
      setRanking(rankingData)
    } catch (err) {
      console.error('Erro ao carregar dashboard:', err)
      setError('Erro ao carregar dados do dashboard')
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
      </div>
    )
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Dashboard</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Visão geral da performance
          {activeWorkspace && <span className="ml-1">• {activeWorkspace.name}</span>}
        </p>
      </div>

      {error && (
        <div className="mb-4 alert-error">
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="stat-card">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 flex items-center justify-center">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <p className="stat-label">Nota Média</p>
              <p className="stat-value">{metrics?.notaMediaEquipe || 0}</p>
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <p className="stat-label">Total de Análises</p>
              <p className="stat-value">{metrics?.totalTranscricoes || 0}</p>
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 flex items-center justify-center">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <p className="stat-label">Melhor Vendedor</p>
              <p className="stat-value text-base">
                {metrics?.melhorVendedor ? (
                  <>
                    {metrics.melhorVendedor.nome}
                    <span className="text-sm font-normal text-gray-500 dark:text-gray-400 ml-1">
                      ({metrics.melhorVendedor.media})
                    </span>
                  </>
                ) : (
                  '-'
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Performance por Etapa */}
        <div className="card p-4">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-4">Performance por Etapa</h2>
          <div className="space-y-3">
            {etapas.map((etapa, index) => (
              <div key={etapa.key}>
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="text-gray-600 dark:text-gray-400">
                    <span className="text-xs text-gray-400 mr-1">E{index + 1}</span>
                    {etapa.label}
                  </span>
                  <span className="font-medium text-gray-900 dark:text-gray-100">{etapa.media}</span>
                </div>
                <div className="h-2 bg-gray-100 dark:bg-gray-700 overflow-hidden">
                  <div
                    className="h-full bg-gray-600 dark:bg-gray-400 transition-all"
                    style={{ width: `${(etapa.media / 10) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Ranking */}
        <div className="card p-4">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-4">Ranking da Equipe</h2>
          {ranking.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-8">
              Nenhuma análise concluída ainda
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700">
                  <th className="text-left py-2 text-xs font-medium text-gray-500 dark:text-gray-400">#</th>
                  <th className="text-left py-2 text-xs font-medium text-gray-500 dark:text-gray-400">Nome</th>
                  <th className="text-right py-2 text-xs font-medium text-gray-500 dark:text-gray-400">Média</th>
                  <th className="text-right py-2 text-xs font-medium text-gray-500 dark:text-gray-400">Análises</th>
                </tr>
              </thead>
              <tbody>
                {ranking.slice(0, 10).map((vendedor, index) => (
                  <tr key={vendedor.id} className="border-b border-gray-50 dark:border-gray-700">
                    <td className="py-2 text-gray-400">{index + 1}</td>
                    <td className="py-2 font-medium text-gray-900 dark:text-gray-100">{vendedor.nome}</td>
                    <td className="py-2 text-right text-gray-700 dark:text-gray-300">{vendedor.mediaGeral}</td>
                    <td className="py-2 text-right text-gray-500 dark:text-gray-400">{vendedor.totalAnalises}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
