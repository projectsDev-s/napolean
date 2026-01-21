import { useState, useEffect, useRef } from 'react'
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
  X
} from 'lucide-react'
import { agenteService } from '../services/agente.service'
import { webhookService } from '../services/webhook.service'
import { useAuth } from '../contexts/AuthContext'
import type { AgenteConfig } from '../types/database'

interface FileUploadState {
  file: File | null
  content: string | null
  fileName: string | null
  url: string | null
}

export default function AgenteIA() {
  const { activeWorkspace, profile } = useAuth()
  const [apiKey, setApiKey] = useState('')
  const [showApiKey, setShowApiKey] = useState(false)
  const [baseConhecimento, setBaseConhecimento] = useState<FileUploadState>({
    file: null,
    content: null,
    fileName: null,
    url: null
  })
  const [scriptAgente, setScriptAgente] = useState<FileUploadState>({
    file: null,
    content: null,
    fileName: null,
    url: null
  })
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [, setExistingConfig] = useState<AgenteConfig | null>(null)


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

  const loadConfig = async () => {
    const workspaceId = activeWorkspace?.id || profile?.workspace_id
    
    // Se não tem workspace, não fazer nada (o AppLayout vai redirecionar se for master)
    if (!workspaceId) {
      setLoading(false)
      return
    }

    // Limpar erro se tinha
    setError(null)
    setLoading(true)
    try {
      const config = await agenteService.obterConfig(workspaceId)
      if (config) {
        setExistingConfig(config)
        setApiKey(config.openai_api_key || '')
        if (config.base_conhecimento || config.base_conhecimento_url) {
          setBaseConhecimento({
            file: null,
            content: config.base_conhecimento,
            fileName: config.base_conhecimento_nome || 'documento_mestre (salvo)',
            url: config.base_conhecimento_url || null
          })
        }
        if (config.script_agente || config.script_agente_url) {
          setScriptAgente({
            file: null,
            content: config.script_agente,
            fileName: config.script_agente_nome || 'script_agente (salvo)',
            url: config.script_agente_url || null
          })
        }
      }
    } catch (err) {
      console.error('Erro ao carregar configuração:', err)
    } finally {
      setLoading(false)
    }
  }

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
      // Para PDF, não extrai texto (será feito no n8n via URL)
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
      const content = isPdf ? null : await file.text()

      setter({
        file,
        content,
        fileName: file.name,
        url: null // URL será gerada no momento do save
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
      // Preparar dados para salvar
      const configData: {
        openai_api_key: string
        base_conhecimento?: string
        base_conhecimento_url?: string
        base_conhecimento_nome?: string
        script_agente?: string
        script_agente_url?: string
        script_agente_nome?: string
      } = {
        openai_api_key: apiKey,
      }

      // Upload do Documento Mestre se houver arquivo novo
      if (baseConhecimento.file) {
        const result = await agenteService.uploadArquivo(
          baseConhecimento.file, 
          workspaceId, 
          'base_conhecimento'
        )
        configData.base_conhecimento = result.content || undefined
        configData.base_conhecimento_url = result.url
        configData.base_conhecimento_nome = baseConhecimento.fileName || undefined

        // Atualizar estado local com a URL
        setBaseConhecimento(prev => ({ ...prev, url: result.url }))
      } else if (baseConhecimento.content || baseConhecimento.url) {
        // Manter dados existentes
        configData.base_conhecimento = baseConhecimento.content || undefined
        configData.base_conhecimento_url = baseConhecimento.url || undefined
        configData.base_conhecimento_nome = baseConhecimento.fileName || undefined
      }

      // Upload do Script Nota 10 se houver arquivo novo
      if (scriptAgente.file) {
        const result = await agenteService.uploadArquivo(
          scriptAgente.file, 
          workspaceId, 
          'script'
        )
        configData.script_agente = result.content || undefined
        configData.script_agente_url = result.url
        configData.script_agente_nome = scriptAgente.fileName || undefined

        // Atualizar estado local com a URL
        setScriptAgente(prev => ({ ...prev, url: result.url }))
      } else if (scriptAgente.content || scriptAgente.url) {
        // Manter dados existentes
        configData.script_agente = scriptAgente.content || undefined
        configData.script_agente_url = scriptAgente.url || undefined
        configData.script_agente_nome = scriptAgente.fileName || undefined
      }

      const savedConfig = await agenteService.salvarConfig(workspaceId, configData)

      await webhookService.dispararRag({
        source: 'agente_config',
        scope: 'workspace',
        workspace_id: workspaceId,
        workspace: activeWorkspace
          ? {
              id: activeWorkspace.id,
              name: activeWorkspace.name,
              slug: activeWorkspace.slug,
            }
          : null,
        config: savedConfig,
        // Incluir URLs no payload para o n8n
        arquivos: {
          documento_mestre: {
            nome: savedConfig.base_conhecimento_nome,
            url: savedConfig.base_conhecimento_url,
            conteudo: savedConfig.base_conhecimento,
          },
          script_agente: {
            nome: savedConfig.script_agente_nome,
            url: savedConfig.script_agente_url,
            conteudo: savedConfig.script_agente,
          },
        },
      })

      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (err) {
      setError('Erro ao salvar configurações')
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  const clearFile = (
    setter: React.Dispatch<React.SetStateAction<FileUploadState>>,
    inputRef: React.RefObject<HTMLInputElement>
  ) => {
    setter({ file: null, content: null, fileName: null, url: null })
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
