import { supabase } from '../lib/supabase'
import type { WebhookConfig } from '../types/database'

export const webhookConfigService = {
  async obterConfig(): Promise<WebhookConfig | null> {
    const { data, error } = await supabase
      .from('webhook_config')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error) throw error
    return data || null
  },

  async salvarConfig(urlRag: string, urlAnalise: string): Promise<WebhookConfig> {
    const existente = await this.obterConfig()

    if (existente) {
      const { data, error } = await supabase
        .from('webhook_config')
        .update({
          url_rag: urlRag || null,
          url_analise: urlAnalise || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existente.id)
        .select()
        .single()

      if (error) throw error
      return data
    }

    const { data, error } = await supabase
      .from('webhook_config')
      .insert([{ 
        url_rag: urlRag || null, 
        url_analise: urlAnalise || null 
      }])
      .select()
      .single()

    if (error) throw error
    return data
  },
}
