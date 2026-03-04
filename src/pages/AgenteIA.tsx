import { useState, useEffect, useRef, useCallback } from 'react'
import { 
  Key, 
  FileText, 
  Upload,
  Save,
  Check,
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Trash2,
  X,
  RefreshCw
} from 'lucide-react'
import { agenteService } from '../services/agente.service'
import { webhookService } from '../services/webhook.service'
import { useAuth } from '../contexts/AuthContext'
import type { AgenteConfig, RagStatus } from '../types/database'

interface FileUploadState {
  file: File | null
  content: string | null
  fileName: string | null
  url: string | null
  ragStatus: RagStatus | null
}

export default function AgenteIA() {
  const { activeWorkspace, profile } = useAuth()
  const [apiKey, setApiKey] = useState('')
  const [showApiKey, setShowApiKey] = useState(false)
  const [baseConhecimento, setBaseConhecimento] = useState<FileUploadState>({
    file: null,
    content: null,
    fileName: null,
    url: null,
    ragStatus: null
  })
  const [scriptAgente, setScriptAgente] = useState<FileUploadState>({
    file: null,
    content: null,
    fileName: null,
    url: null,
    ragStatus: null
  })
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [, setExistingConfig] = useState<AgenteConfig | null>(null)
  const pollingRef = useRef<NodeJS.Timeout | null>(null)

  const baseConhecimentoRef = useRef<HTMLInputElement>(null)
  const scriptRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    // Esperar o profile estar carregado
    if (!profile) return
    
    // Se for master, esperar activeWorkspace estar definido (carregado do sessionStorage)
    // Dar um pequeno delay para garantir que o sessionStorage foi processado
    const timer = setTimeout(() => {
      loadConfig()
    }, 100)
    
    return () => clearTimeout(timer)
  }, [activeWorkspace?.id, profile?.workspace_id, profile?.id])

  const loadConfig = async (isPolling = false) => {
    const workspaceId = activeWorkspace?.id || profile?.workspace_id
    
    // Se não tem workspace, não fazer nada (o AppLayout vai redirecionar se for master)
    if (!workspaceId) {
      setLoading(false)
      return
    }

    // Limpar erro se tinha (apenas no carregamento inicial)
    if (!isPolling) {
      setError(null)
      setLoading(true)
    }
    
    try {
      const config = await agenteService.obterConfig(workspaceId)
      if (config) {
        setExistingConfig(config)
        if (!isPolling) {
          setApiKey(config.openai_api_key || '')
        }
        
        // Atualizar base_conhecimento
        if (isPolling) {
          // Durante polling, apenas atualizar o status mantendo o resto
          setBaseConhecimento(prev => ({
            ...prev,
            ragStatus: config.base_conhecimento_rag_status || null
          }))
        } else if (config.base_conhecimento || config.base_conhecimento_url || config.base_conhecimento_nome) {
          setBaseConhecimento({
            file: null,
            content: config.base_conhecimento,
            fileName: config.base_conhecimento_nome || 'documento_mestre (salvo)',
            url: config.base_conhecimento_url || null,
            ragStatus: config.base_conhecimento_rag_status || null
          })
        }
        
        // Atualizar script_agente
        if (isPolling) {
          // Durante polling, apenas atualizar o status mantendo o resto
          setScriptAgente(prev => ({
            ...prev,
            ragStatus: config.script_agente_rag_status || null
          }))
        } else if (config.script_agente || config.script_agente_url || config.script_agente_nome) {
          setScriptAgente({
            file: null,
            content: config.script_agente,
            fileName: config.script_agente_nome || 'script_agente (salvo)',
            url: config.script_agente_url || null,
            ragStatus: config.script_agente_rag_status || null
          })
        }
        
        // Verificar se precisa continuar polling
        const stillProcessing = 
          config.base_conhecimento_rag_status === 'processando' ||
          config.script_agente_rag_status === 'processando'
        
        if (!stillProcessing && pollingRef.current) {
          clearInterval(pollingRef.current)
          pollingRef.current = null
        }
      }
    } catch (err) {
      console.error('Erro ao carregar configuração:', err)
    } finally {
      if (!isPolling) {
        setLoading(false)
      }
    }
  }

  // Iniciar polling para verificar status do RAG
  const startPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current)
    }
    
    pollingRef.current = setInterval(() => {
      loadConfig(true)
    }, 3000) // Verificar a cada 3 segundos
  }, [activeWorkspace?.id, profile?.workspace_id])

  // Limpar polling ao desmontar
  useEffect(() => {
    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current)
      }
    }
  }, [])

  const handleFileUpload = async (
    file: File,
    setter: React.Dispatch<React.SetStateAction<FileUploadState>>
  ) => {
    const validTypes = [
      'text/plain',
      'text/markdown',
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
    const validExtensions = ['.txt', '.md', '.docx', '.pdf']
    
    const hasValidExtension = validExtensions.some(ext => 
      file.name.toLowerCase().endsWith(ext)
    )

    if (!validTypes.includes(file.type) && !hasValidExtension) {
      setError('Tipo de arquivo inválido. Use .txt, .md, .docx ou .pdf')
      return
    }

    try {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
      // Para PDF, não extrai texto (será feito no n8n)
      // Para outros tipos, lê como texto
      const content = isPdf ? null : await file.text()

      setter({
        file,
        content,
        fileName: file.name,
        url: null,
        ragStatus: null
      })
      setError(null)
    } catch (err) {
      setError('Erro ao ler arquivo')
      console.error(err)
    }
  }

  const handleSave = async () => {
    if (!apiKey.trim()) {
      setError('A API Key da OpenAI é obrigatória')
      return
    }

    const workspaceId = activeWorkspace?.id || profile?.workspace_id
    if (!workspaceId) {
      setError('Selecione uma empresa antes de salvar.')
      return
    }

    setSaving(true)
    setError(null)

    try {
      const dbData: {
        openai_api_key: string
        base_conhecimento?: string
        base_conhecimento_url?: string
        base_conhecimento_nome?: string
        base_conhecimento_rag_status?: string
        script_agente?: string
        script_agente_url?: string
        script_agente_nome?: string
        script_agente_rag_status?: string
      } = {
        openai_api_key: apiKey,
      }

      let baseConhecimentoBase64: string | null = null
      let scriptAgenteBase64: string | null = null
      let hasNewFiles = false

      // Upload do Documento Mestre se houver arquivo novo
      if (baseConhecimento.file) {
        try {
          const result = await agenteService.uploadArquivo(
            baseConhecimento.file, 
            workspaceId, 
            'base_conhecimento'
          )
          dbData.base_conhecimento = result.content || undefined
          dbData.base_conhecimento_url = result.url
          dbData.base_conhecimento_nome = baseConhecimento.fileName || undefined
          dbData.base_conhecimento_rag_status = 'processando'
          baseConhecimentoBase64 = result.base64
          hasNewFiles = true
          setBaseConhecimento(prev => ({ ...prev, url: result.url, ragStatus: 'processando' }))
        } catch (uploadErr) {
          console.error('Erro no upload do Documento Mestre:', uploadErr)
          throw new Error(`Falha no upload do Documento Mestre: ${uploadErr instanceof Error ? uploadErr.message : JSON.stringify(uploadErr)}`)
        }
      } else if (baseConhecimento.url) {
        dbData.base_conhecimento = baseConhecimento.content || undefined
        dbData.base_conhecimento_url = baseConhecimento.url
        dbData.base_conhecimento_nome = baseConhecimento.fileName || undefined
      }

      // Upload do Script Nota 10 se houver arquivo novo
      if (scriptAgente.file) {
        try {
          const result = await agenteService.uploadArquivo(
            scriptAgente.file, 
            workspaceId, 
            'script'
          )
          dbData.script_agente = result.content || undefined
          dbData.script_agente_url = result.url
          dbData.script_agente_nome = scriptAgente.fileName || undefined
          dbData.script_agente_rag_status = 'processando'
          scriptAgenteBase64 = result.base64
          hasNewFiles = true
          setScriptAgente(prev => ({ ...prev, url: result.url, ragStatus: 'processando' }))
        } catch (uploadErr) {
          console.error('Erro no upload do Script:', uploadErr)
          throw new Error(`Falha no upload do Script: ${uploadErr instanceof Error ? uploadErr.message : JSON.stringify(uploadErr)}`)
        }
      } else if (scriptAgente.url) {
        dbData.script_agente = scriptAgente.content || undefined
        dbData.script_agente_url = scriptAgente.url
        dbData.script_agente_nome = scriptAgente.fileName || undefined
      }

      // Salvar no banco
      let savedConfig: AgenteConfig
      try {
        console.log('Salvando config no banco, campos:', Object.keys(dbData))
        savedConfig = await agenteService.salvarConfig(workspaceId, dbData)
      } catch (dbErr) {
        console.error('Erro ao salvar no banco:', dbErr)
        const e = dbErr as { message?: string; code?: string; details?: string; hint?: string }
        throw new Error(`Falha ao salvar no banco: ${e?.message || e?.details || e?.hint || JSON.stringify(dbErr)}`)
      }

      // Webhooks
      const workspaceData = activeWorkspace
        ? { id: activeWorkspace.id, name: activeWorkspace.name, slug: activeWorkspace.slug }
        : null

      if (baseConhecimentoBase64) {
        await webhookService.dispararRag({
          source: 'agente_config',
          tipo: 'documento_mestre',
          config_id: savedConfig.id,
          workspace_id: workspaceId,
          workspace: workspaceData,
          openai_api_key: savedConfig.openai_api_key,
          arquivo: {
            nome: savedConfig.base_conhecimento_nome,
            url: savedConfig.base_conhecimento_url,
            texto: savedConfig.base_conhecimento,
            base64: baseConhecimentoBase64,
          },
        })
      }

      if (scriptAgenteBase64) {
        await webhookService.dispararRag({
          source: 'agente_config',
          tipo: 'script_nota_10',
          config_id: savedConfig.id,
          workspace_id: workspaceId,
          workspace: workspaceData,
          openai_api_key: savedConfig.openai_api_key,
          arquivo: {
            nome: savedConfig.script_agente_nome,
            url: savedConfig.script_agente_url,
            texto: savedConfig.script_agente,
            base64: scriptAgenteBase64,
          },
        })
      }

      if (hasNewFiles) {
        startPolling()
      }

      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : JSON.stringify(err)
      setError(msg)
      console.error('Erro ao salvar configurações:', err)
    } finally {
      setSaving(false)
    }
  }

  const clearFile = (
    setter: React.Dispatch<React.SetStateAction<FileUploadState>>,
    inputRef: React.RefObject<HTMLInputElement>
  ) => {
    setter({ file: null, content: null, fileName: null, url: null, ragStatus: null })
    if (inputRef.current) {
      inputRef.current.value = ''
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
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Agente de IA</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">Configure o agente para análise de vendas</p>
      </div>

      {/* Info Box */}
      <div className="mb-6 p-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-600 dark:text-gray-400">
        <strong>Nota:</strong> Os dados configurados aqui são usados pelo fluxo de automação para análise.
      </div>

      {/* Error */}
      {error && (
        <div className="mb-6 alert-error">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="space-y-6">
        {/* API Key */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-4">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">API Key OpenAI</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">Chave para integração com o GPT</p>
          </div>

          <div className="relative">
            <Key className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type={showApiKey ? 'text' : 'password'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-..."
              className="w-full pl-10 pr-10 py-2 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 border border-gray-300 dark:border-gray-600 font-mono focus:outline-none focus:border-gray-500"
            />
            <button
              onClick={() => setShowApiKey(!showApiKey)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">
            A chave é armazenada de forma segura
          </p>
        </div>

        {/* Documento Mestre */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-4">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Documento Mestre</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">Documento com informações sobre produtos/serviços</p>
          </div>

          <input
            ref={baseConhecimentoRef}
            type="file"
            accept=".txt,.md,.docx,.pdf"
            onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0], setBaseConhecimento)}
            className="hidden"
          />

          {baseConhecimento.fileName ? (
            <div className="space-y-2">
              <div className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600">
                <FileText className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                <span className="flex-1 text-sm text-gray-700 dark:text-gray-300 truncate">
                  {baseConhecimento.fileName}
                </span>
                <button
                  onClick={() => clearFile(setBaseConhecimento, baseConhecimentoRef)}
                  className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              {/* Status do RAG */}
              {baseConhecimento.ragStatus && (
                <div className={`flex items-center gap-2 px-3 py-2 text-xs rounded ${
                  baseConhecimento.ragStatus === 'processando' 
                    ? 'bg-yellow-50 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-400 border border-yellow-200 dark:border-yellow-800'
                    : baseConhecimento.ragStatus === 'concluido'
                    ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800'
                    : baseConhecimento.ragStatus === 'erro'
                    ? 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800'
                    : 'bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
                }`}>
                  {baseConhecimento.ragStatus === 'processando' && (
                    <>
                      <RefreshCw className="w-3 h-3 animate-spin" />
                      <span>Processando RAG... Aguarde a conclusão.</span>
                    </>
                  )}
                  {baseConhecimento.ragStatus === 'concluido' && (
                    <>
                      <Check className="w-3 h-3" />
                      <span>RAG processado com sucesso!</span>
                    </>
                  )}
                  {baseConhecimento.ragStatus === 'erro' && (
                    <>
                      <AlertCircle className="w-3 h-3" />
                      <span>Erro no processamento RAG</span>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={() => baseConhecimentoRef.current?.click()}
              className="w-full p-6 border-2 border-dashed border-gray-300 dark:border-gray-600 hover:border-gray-400 dark:hover:border-gray-500 transition-colors"
            >
              <div className="flex flex-col items-center gap-2">
                <Upload className="w-5 h-5 text-gray-400" />
                <div className="text-center">
                  <p className="text-sm text-gray-600 dark:text-gray-400">Clique para fazer upload</p>
                  <p className="text-xs text-gray-400 dark:text-gray-500">.txt, .docx, .md ou .pdf</p>
                </div>
              </div>
            </button>
          )}
        </div>

        {/* Script Nota 10 */}
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-4">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Script Nota 10</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">Instruções e prompts para o agente de IA</p>
          </div>

          <input
            ref={scriptRef}
            type="file"
            accept=".txt,.md,.docx,.pdf"
            onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0], setScriptAgente)}
            className="hidden"
          />

          {scriptAgente.fileName ? (
            <div className="space-y-2">
              <div className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600">
                <FileText className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                <span className="flex-1 text-sm text-gray-700 dark:text-gray-300 truncate">
                  {scriptAgente.fileName}
                </span>
                <button
                  onClick={() => clearFile(setScriptAgente, scriptRef)}
                  className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              {/* Status do RAG */}
              {scriptAgente.ragStatus && (
                <div className={`flex items-center gap-2 px-3 py-2 text-xs rounded ${
                  scriptAgente.ragStatus === 'processando' 
                    ? 'bg-yellow-50 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-400 border border-yellow-200 dark:border-yellow-800'
                    : scriptAgente.ragStatus === 'concluido'
                    ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800'
                    : scriptAgente.ragStatus === 'erro'
                    ? 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800'
                    : 'bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
                }`}>
                  {scriptAgente.ragStatus === 'processando' && (
                    <>
                      <RefreshCw className="w-3 h-3 animate-spin" />
                      <span>Processando RAG... Aguarde a conclusão.</span>
                    </>
                  )}
                  {scriptAgente.ragStatus === 'concluido' && (
                    <>
                      <Check className="w-3 h-3" />
                      <span>RAG processado com sucesso!</span>
                    </>
                  )}
                  {scriptAgente.ragStatus === 'erro' && (
                    <>
                      <AlertCircle className="w-3 h-3" />
                      <span>Erro no processamento RAG</span>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={() => scriptRef.current?.click()}
              className="w-full p-6 border-2 border-dashed border-gray-300 dark:border-gray-600 hover:border-gray-400 dark:hover:border-gray-500 transition-colors"
            >
              <div className="flex flex-col items-center gap-2">
                <Upload className="w-5 h-5 text-gray-400" />
                <div className="text-center">
                  <p className="text-sm text-gray-600 dark:text-gray-400">Clique para fazer upload</p>
                  <p className="text-xs text-gray-400 dark:text-gray-500">.txt, .docx, .md ou .pdf</p>
                </div>
              </div>
            </button>
          )}
        </div>

        {/* Save Button */}
        <div className="flex justify-end pt-4 border-t border-gray-200">
          <button
            onClick={handleSave}
            disabled={saving}
            className="btn-primary min-w-[160px]"
          >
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
                Salvar Configurações
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
