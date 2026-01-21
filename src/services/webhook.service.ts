import { webhookConfigService } from './webhookConfig.service'

export const webhookService = {
  /**
   * Dispara webhook de RAG (Documento Mestre, Agente IA)
   */
  async dispararRag(payload: Record<string, unknown>): Promise<void> {
    try {
      const config = await webhookConfigService.obterConfig()
      const url = config?.url_rag?.trim()
      if (!url) {
        console.log('Webhook RAG não configurado')
        return
      }

      console.log('Disparando webhook RAG:', url)
      await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })
    } catch (error) {
      console.error('Erro ao disparar webhook RAG:', error)
    }
  },

  /**
   * Dispara webhook de Análise de Arquivo
   */
  async dispararAnalise(payload: Record<string, unknown>): Promise<void> {
    try {
      const config = await webhookConfigService.obterConfig()
      const url = config?.url_analise?.trim()
      if (!url) {
        console.log('Webhook Análise não configurado')
        return
      }

      console.log('Disparando webhook Análise:', url)
      await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })
    } catch (error) {
      console.error('Erro ao disparar webhook Análise:', error)
    }
  },

  /**
   * @deprecated Use dispararRag ou dispararAnalise
   */
  async disparar(payload: Record<string, unknown>): Promise<void> {
    return this.dispararRag(payload)
  },
}
