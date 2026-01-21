import { useEffect, useState } from 'react'
import { AlertCircle, Check, Loader2, Save, X } from 'lucide-react'
import { webhookConfigService } from '../../services/webhookConfig.service'
import type { WebhookConfig } from '../../types/database'

export default function WebhookConfig() {
  const [urlRag, setUrlRag] = useState('')
  const [urlAnalise, setUrlAnalise] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [existing, setExisting] = useState<WebhookConfig | null>(null)

  useEffect(() => {
    loadConfig()
  }, [])

  const loadConfig = async () => {
    setLoading(true)
    try {
      const config = await webhookConfigService.obterConfig()
      if (config) {
        setExisting(config)
        setUrlRag(config.url_rag || '')
        setUrlAnalise(config.url_analise || '')
      }
    } catch (err) {
      console.error('Erro ao carregar webhook:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async () => {
    if (!urlRag.trim() && !urlAnalise.trim()) {
      setError('Informe pelo menos uma URL de webhook')
      return
    }

    setSaving(true)
    setError(null)

    try {
      const savedConfig = await webhookConfigService.salvarConfig(
        urlRag.trim(),
        urlAnalise.trim()
      )
      setExisting(savedConfig)
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (err) {
      setError('Erro ao salvar webhooks')
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
      </div>
    )
  }

  return (
    <div className="p-6 max-w-2xl">
      <div className="mb-6">
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Configuração Webhooks</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          URLs que receberão os eventos do sistema
        </p>
      </div>

      <div className="mb-6 p-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-600 dark:text-gray-400">
        <strong>Nota:</strong> Essas URLs serão usadas para todos os workspaces.
      </div>

      {error && (
        <div className="mb-6 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="space-y-4">
        {/* Webhook RAG */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-4 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Webhook RAG</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Dispara quando o Documento Mestre ou configurações do Agente são salvos
            </p>
          </div>

          <input
            type="url"
            value={urlRag}
            onChange={(e) => setUrlRag(e.target.value)}
            placeholder="https://seu-n8n.com/webhook/rag"
            className="w-full px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 border border-gray-300 dark:border-gray-600 focus:outline-none focus:border-gray-500"
          />
        </div>

        {/* Webhook Análise */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-4 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Webhook Análise de Arquivo</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Dispara quando um arquivo é enviado para análise (áudio, PDF, DOCX, etc)
            </p>
          </div>

          <input
            type="url"
            value={urlAnalise}
            onChange={(e) => setUrlAnalise(e.target.value)}
            placeholder="https://seu-n8n.com/webhook/analise"
            className="w-full px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 border border-gray-300 dark:border-gray-600 focus:outline-none focus:border-gray-500"
          />
        </div>
      </div>

      <div className="flex justify-end pt-4 mt-4 border-t border-gray-200 dark:border-gray-700">
        <button onClick={handleSave} disabled={saving} className="btn-primary min-w-[160px]">
          {saving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Salvando...
            </>
          ) : saved ? (
            <>
              <Check className="w-4 h-4" />
              Salvo!
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              {existing ? 'Salvar Alterações' : 'Salvar Webhooks'}
            </>
          )}
        </button>
      </div>
    </div>
  )
}
