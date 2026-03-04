import { supabase } from '../lib/supabase'
import type { AgenteConfig } from '../types/database'

// Função para sanitizar nome de arquivo
const sanitizeFileName = (fileName: string): string => {
  return fileName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .toLowerCase()
}

export const agenteService = {
  async obterConfig(workspaceId: string): Promise<AgenteConfig | null> {
    const { data, error } = await supabase
      .from('agentes_config')
      .select('*')
      .eq('workspace_id', workspaceId)
      .single()

    if (error && error.code !== 'PGRST116') throw error // PGRST116 = no rows
    return data
  },

  async salvarConfig(
    workspaceId: string,
    config: {
      openai_api_key?: string
      base_conhecimento?: string
      base_conhecimento_url?: string
      base_conhecimento_nome?: string
      base_conhecimento_base64?: string
      base_conhecimento_rag_status?: string
      script_agente?: string
      script_agente_url?: string
      script_agente_nome?: string
      script_agente_base64?: string
      script_agente_rag_status?: string
    }
  ): Promise<AgenteConfig> {
    // Primeiro, verifica se já existe configuração
    const existing = await this.obterConfig(workspaceId)

    if (existing) {
      const { data, error } = await supabase
        .from('agentes_config')
        .update({
          ...config,
          updated_at: new Date().toISOString(),
        })
        .eq('workspace_id', workspaceId)
        .select()
        .single()

      if (error) throw error
      return data
    } else {
      const { data, error } = await supabase
        .from('agentes_config')
        .insert([{
          workspace_id: workspaceId,
          ...config,
        }])
        .select()
        .single()

      if (error) throw error
      return data
    }
  },

  async uploadArquivo(
    file: File, 
    workspaceId: string, 
    tipo: 'base_conhecimento' | 'script'
  ): Promise<{ url: string; content: string | null; base64: string }> {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
    const timestamp = Date.now()
    const sanitizedName = sanitizeFileName(file.name)
    const filePath = `agente/${workspaceId}/${tipo}_${timestamp}_${sanitizedName}`

    // Converter arquivo para base64
    const arrayBuffer = await file.arrayBuffer()
    const bytes = new Uint8Array(arrayBuffer)
    let binary = ''
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i])
    }
    const base64 = btoa(binary)

    // Upload do arquivo para o storage
    const { error: uploadError } = await supabase.storage
      .from('analises')
      .upload(filePath, file, { upsert: true })

    if (uploadError) throw uploadError

    // Obtém URL pública
    const { data: urlData } = supabase.storage
      .from('analises')
      .getPublicUrl(filePath)

    const url = urlData.publicUrl

    // Se for PDF, não extrai texto (será feito no n8n)
    // Se não for PDF, lê o conteúdo como texto
    const content = isPdf ? null : await file.text()

    return { url, content, base64 }
  },
}
