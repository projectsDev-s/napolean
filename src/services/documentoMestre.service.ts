import { supabase } from '../lib/supabase'
import type { DocumentoMestre } from '../types/database'

// Função para sanitizar nome de arquivo
const sanitizeFileName = (fileName: string): string => {
  return fileName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .toLowerCase()
}

export const documentoMestreService = {
  async obterDocumento(): Promise<DocumentoMestre | null> {
    const { data, error } = await supabase
      .from('documento_mestre')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error) throw error
    return data || null
  },

  async salvarDocumento(payload: {
    arquivo_nome: string | null
    arquivo_url?: string | null
    conteudo: string | null
  }): Promise<DocumentoMestre> {
    const existente = await this.obterDocumento()

    if (existente) {
      const { data, error } = await supabase
        .from('documento_mestre')
        .update({
          ...payload,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existente.id)
        .select()
        .single()

      if (error) throw error
      return data
    }

    const { data, error } = await supabase
      .from('documento_mestre')
      .insert([payload])
      .select()
      .single()

    if (error) throw error
    return data
  },

  async uploadArquivo(file: File): Promise<{ url: string; content: string | null }> {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
    const timestamp = Date.now()
    const sanitizedName = sanitizeFileName(file.name)
    const filePath = `documento_mestre/${timestamp}_${sanitizedName}`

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
    const content = isPdf ? null : await file.text()

    return { url, content }
  },
}
