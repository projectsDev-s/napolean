import { supabase } from '../lib/supabase'
import type { Analise, EtapaNota, Transcricao, Relatorio, DashboardMetrics, EtapaPerformance, VendedorRanking } from '../types/database'

export const analisesService = {
  async listar(usuarioId?: string): Promise<Analise[]> {
    let query = supabase
      .from('analises')
      .select('*')
      .order('created_at', { ascending: false })

    if (usuarioId) {
      query = query.eq('usuario_id', usuarioId)
    }

    const { data, error } = await query

    if (error) throw error
    return data || []
  },

  async obter(id: string): Promise<Analise | null> {
    const { data, error } = await supabase
      .from('analises')
      .select('*')
      .eq('id', id)
      .single()

    if (error) throw error
    return data
  },

  async obterEtapasNotas(analiseId: string): Promise<EtapaNota[]> {
    const { data, error } = await supabase
      .from('etapas_notas')
      .select('*')
      .eq('analise_id', analiseId)

    if (error) throw error
    return data || []
  },

  async obterTranscricao(analiseId: string): Promise<Transcricao | null> {
    const { data, error } = await supabase
      .from('transcricoes')
      .select('*')
      .eq('analise_id', analiseId)
      .single()

    if (error && error.code !== 'PGRST116') throw error
    return data
  },

  async obterRelatorio(analiseId: string): Promise<Relatorio | null> {
    const { data, error } = await supabase
      .from('relatorios')
      .select('*')
      .eq('analise_id', analiseId)
      .single()

    if (error && error.code !== 'PGRST116') throw error
    return data
  },

  async uploadArquivo(
    file: File,
    usuarioId: string,
    options?: { 
      conteudoTexto?: string | null
      usuarioAvaliadoId?: string | null  // ID do usuário avaliado (chave única)
      nomeAvaliado?: string | null       // DEPRECADO: mantido para compatibilidade
      workspaceId?: string | null 
    }
  ): Promise<Analise> {
    // Determina o tipo do arquivo
    let tipoArquivo: 'audio' | 'texto' | 'transcricao' = 'texto'
    if (file.type.startsWith('audio/')) {
      tipoArquivo = 'audio'
    } else if (file.name.endsWith('.txt') || file.name.endsWith('.md')) {
      tipoArquivo = 'transcricao'
    }

    // Sanitizar nome do arquivo (remover acentos, espaços e caracteres especiais)
    const sanitizeFileName = (name: string): string => {
      return name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '') // Remove acentos
        .replace(/[^a-zA-Z0-9._-]/g, '_') // Substitui caracteres especiais por _
        .replace(/_+/g, '_') // Remove múltiplos underscores
        .toLowerCase()
    }

    // Upload do arquivo para o storage
    const fileName = `${Date.now()}_${sanitizeFileName(file.name)}`
    const { error: uploadError } = await supabase.storage
      .from('analises')
      .upload(fileName, file)

    if (uploadError) throw uploadError

    // Obter URL pública
    const { data: urlData } = supabase.storage
      .from('analises')
      .getPublicUrl(fileName)

    // Criar registro da análise
    const { data, error } = await supabase
      .from('analises')
      .insert([{
        usuario_id: usuarioId,
        arquivo_nome: file.name,
        arquivo_tipo: tipoArquivo,
        arquivo_url: urlData.publicUrl,
        status: 'pendente',
        workspace_id: options?.workspaceId || null,
      }])
      .select()
      .single()

    if (error) throw error

    // Criar transcrição se houver texto OU se houver avaliado definido
    if (options?.conteudoTexto || options?.usuarioAvaliadoId || options?.nomeAvaliado) {
      const { error: transcricaoError } = await supabase
        .from('transcricoes')
        .upsert({
          analise_id: data.id,
          conteudo: options?.conteudoTexto || '', // Texto vazio se for PDF (será preenchido pelo n8n)
          usuario_avaliado_id: options?.usuarioAvaliadoId || null, // Chave única
          nome_avaliado: options?.nomeAvaliado || null, // Mantido para compatibilidade
        }, { onConflict: 'analise_id' })

      if (transcricaoError) throw transcricaoError
    }

    // Disparar webhook para n8n (a URL seria configurada no Supabase Edge Function)
    // Isso seria feito via Edge Function ou Database Webhook
    
    return data
  },

  // Dashboard Metrics
  async obterMetricasDashboard(): Promise<DashboardMetrics> {
    // Nota média da equipe
    const { data: analises } = await supabase
      .from('analises')
      .select('nota_geral')
      .not('nota_geral', 'is', null)

    const notaMedia = analises && analises.length > 0
      ? analises.reduce((acc, a) => acc + (a.nota_geral || 0), 0) / analises.length
      : 0

    // Total de transcrições
    const { count: totalTranscricoes } = await supabase
      .from('analises')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'concluido')

    // Melhor vendedor
    const { data: vendedores } = await supabase
      .from('equipe_usuarios')
      .select(`
        id,
        nome,
        analises:analises(nota_geral)
      `)
      .eq('tipo', 'user')

    let melhorVendedor = null
    if (vendedores && vendedores.length > 0) {
      const vendedoresComMedia = vendedores
        .map(v => {
          const analisesList = v.analises as unknown as { nota_geral: number | null }[]
          const notasValidas = analisesList?.filter(a => a.nota_geral !== null) || []
          const media = notasValidas.length > 0
            ? notasValidas.reduce((acc, a) => acc + (a.nota_geral || 0), 0) / notasValidas.length
            : 0
          return { nome: v.nome, media }
        })
        .filter(v => v.media > 0)
        .sort((a, b) => b.media - a.media)

      if (vendedoresComMedia.length > 0) {
        melhorVendedor = vendedoresComMedia[0]
      }
    }

    return {
      notaMediaEquipe: Number(notaMedia.toFixed(1)),
      totalTranscricoes: totalTranscricoes || 0,
      melhorVendedor,
    }
  },

  async obterPerformanceEtapas(): Promise<EtapaPerformance[]> {
    const { data } = await supabase
      .from('etapas_notas')
      .select('etapa, nota')

    if (!data || data.length === 0) {
      // Retornar dados vazios
      const etapasOrdem = ['conexao', 'investigacao', 'diagnostico', 'apresentacao', 'negociacao', 'fechamento', 'pos_venda'] as const
      const etapasLabels = {
        conexao: 'Conexão',
        investigacao: 'Investigação',
        diagnostico: 'Diagnóstico',
        apresentacao: 'Apresentação',
        negociacao: 'Negociação',
        fechamento: 'Fechamento',
        pos_venda: 'Pós-venda',
      }
      return etapasOrdem.map(etapa => ({
        etapa,
        label: etapasLabels[etapa],
        media: 0,
      }))
    }

    // Agrupar por etapa e calcular média
    const etapasOrdem = ['conexao', 'investigacao', 'diagnostico', 'apresentacao', 'negociacao', 'fechamento', 'pos_venda'] as const
    const etapasLabels = {
      conexao: 'Conexão',
      investigacao: 'Investigação',
      diagnostico: 'Diagnóstico',
      apresentacao: 'Apresentação',
      negociacao: 'Negociação',
      fechamento: 'Fechamento',
      pos_venda: 'Pós-venda',
    }

    const agrupado = data.reduce((acc, item) => {
      if (!acc[item.etapa]) {
        acc[item.etapa] = []
      }
      acc[item.etapa].push(item.nota)
      return acc
    }, {} as Record<string, number[]>)

    return etapasOrdem.map(etapa => ({
      etapa,
      label: etapasLabels[etapa],
      media: agrupado[etapa]
        ? Number((agrupado[etapa].reduce((a, b) => a + b, 0) / agrupado[etapa].length).toFixed(1))
        : 0,
    }))
  },

  async obterRankingVendedores(): Promise<VendedorRanking[]> {
    const { data: vendedores } = await supabase
      .from('equipe_usuarios')
      .select(`
        id,
        nome,
        analises:analises(nota_geral)
      `)
      .eq('tipo', 'user')

    if (!vendedores) return []

    return vendedores
      .map(v => {
        const analisesList = v.analises as unknown as { nota_geral: number | null }[]
        const notasValidas = analisesList?.filter(a => a.nota_geral !== null) || []
        const totalAnalises = notasValidas.length
        const mediaGeral = totalAnalises > 0
          ? notasValidas.reduce((acc, a) => acc + (a.nota_geral || 0), 0) / totalAnalises
          : 0

        return {
          id: v.id,
          nome: v.nome,
          mediaGeral: Number(mediaGeral.toFixed(1)),
          totalAnalises,
        }
      })
      .sort((a, b) => b.mediaGeral - a.mediaGeral)
  },

  async excluir(analiseId: string): Promise<void> {
    // Primeiro, excluir registros relacionados
    // Excluir relatório
    await supabase
      .from('relatorios')
      .delete()
      .eq('analise_id', analiseId)

    // Excluir transcrição
    await supabase
      .from('transcricoes')
      .delete()
      .eq('analise_id', analiseId)

    // Excluir etapas_notas se existir
    await supabase
      .from('etapas_notas')
      .delete()
      .eq('analise_id', analiseId)

    // Por fim, excluir a análise
    const { error } = await supabase
      .from('analises')
      .delete()
      .eq('id', analiseId)

    if (error) throw error
  },

  async listarComRelatorios(workspaceId?: string): Promise<(Analise & { relatorio: Relatorio | null; transcricao: (Transcricao & { usuario_avaliado?: { id: string; name: string } | null }) | null })[]> {
    // Buscar todas as análises com dados do usuário avaliado
    const { data: analises, error } = await supabase
      .from('analises')
      .select(`
        *,
        relatorio:relatorios(*),
        transcricao:transcricoes(
          *,
          usuario_avaliado:users_profile(id, name)
        )
      `)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Erro ao buscar análises:', error)
      throw error
    }
    
    // Filtrar por workspace - SOMENTE análises do workspace atual
    // Não incluir análises sem workspace_id para evitar vazamento entre workspaces
    let filtered = analises || []
    if (workspaceId) {
      filtered = filtered.filter(a => a.workspace_id === workspaceId)
    }
    
    // Transformar arrays em objetos únicos
    return filtered.map(a => ({
      ...a,
      relatorio: Array.isArray(a.relatorio) && a.relatorio.length > 0 
        ? a.relatorio[0] 
        : (a.relatorio && !Array.isArray(a.relatorio) ? a.relatorio : null),
      transcricao: Array.isArray(a.transcricao) && a.transcricao.length > 0
        ? a.transcricao[0]
        : (a.transcricao && !Array.isArray(a.transcricao) ? a.transcricao : null)
    })) as (Analise & { relatorio: Relatorio | null; transcricao: Transcricao | null })[]
  },
}
