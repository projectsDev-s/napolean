import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Check, FileText, Loader2, Save, Trash2, Upload, X } from 'lucide-react'
import { documentoMestreService } from '../../services/documentoMestre.service'
import { webhookService } from '../../services/webhook.service'
import { fileConverterService } from '../../services/fileConverter.service'
import type { DocumentoMestre } from '../../types/database'

interface FileUploadState {
  file: File | null
  content: string | null
  fileName: string | null
  url: string | null
}

export default function DocumentoMestrePage() {
  const [documento, setDocumento] = useState<FileUploadState>({
    file: null,
    content: null,
    fileName: null,
    url: null,
  })
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [existing, setExisting] = useState<DocumentoMestre | null>(null)

  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    loadDocumento()
  }, [])

  const loadDocumento = async () => {
    setLoading(true)
    try {
      const data = await documentoMestreService.obterDocumento()
      if (data) {
        setExisting(data)
        setDocumento({
          file: null,
          content: data.conteudo,
          fileName: data.arquivo_nome || 'documento_mestre (salvo)',
          url: data.arquivo_url || null,
        })
      }
    } catch (err) {
      console.error('Erro ao carregar documento mestre:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleFileUpload = async (file: File) => {
    if (!fileConverterService.isSupported(file)) {
      setError('Tipo de arquivo inválido. Use .pdf, .docx, .txt ou .md')
      return
    }

    try {
      // Para PDF, não extrai texto (será feito no n8n via URL)
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
      
      if (isPdf) {
        setDocumento({
          file,
          content: null,
          fileName: file.name,
          url: null, // URL será gerada no momento do save
        })
        setError(null)
        return
      }

      const result = await fileConverterService.convertToText(file)
      if (!result.success) {
        setError(result.error || 'Erro ao converter arquivo')
        return
      }

      setDocumento({
        file,
        content: result.text,
        fileName: file.name,
        url: null,
      })
      setError(null)
    } catch (err) {
      setError('Erro ao ler arquivo')
      console.error(err)
    }
  }

  const handleSave = async () => {
    if (!documento.file && !documento.content && !documento.url) {
      setError('Envie um documento antes de salvar')
      return
    }

    setSaving(true)
    setError(null)

    try {
      let fileUrl = documento.url
      let fileContent = documento.content

      // Se tem arquivo novo, fazer upload
      if (documento.file) {
        const uploadResult = await documentoMestreService.uploadArquivo(documento.file)
        fileUrl = uploadResult.url
        fileContent = uploadResult.content

        // Atualizar estado local com a URL
        setDocumento(prev => ({ ...prev, url: fileUrl, content: fileContent }))
      }

      const savedDoc = await documentoMestreService.salvarDocumento({
        arquivo_nome: documento.fileName,
        arquivo_url: fileUrl,
        conteudo: fileContent,
      })

      await webhookService.dispararRag({
        source: 'documento_mestre',
        scope: 'master',
        master: true,
        documento: {
          id: savedDoc.id,
          arquivo_nome: savedDoc.arquivo_nome,
          arquivo_url: savedDoc.arquivo_url,
          conteudo: savedDoc.conteudo,
        },
      })

      setExisting(savedDoc)
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (err) {
      setError('Erro ao salvar documento mestre')
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  const clearFile = () => {
    setDocumento({ file: null, content: null, fileName: null, url: null })
    if (fileRef.current) {
      fileRef.current.value = ''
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
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Documento Mestre</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Documento global usado na avaliação de todas as empresas
        </p>
      </div>

      <div className="mb-6 p-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-600 dark:text-gray-400">
        <strong>Nota:</strong> Este documento não possui workspace e é aplicado de forma geral.
      </div>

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
        <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-4">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Upload do Documento</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Formatos aceitos: .pdf, .docx, .txt, .md
            </p>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
            onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
            className="hidden"
          />

          {documento.fileName ? (
            <div className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600">
              <FileText className="w-4 h-4 text-gray-500 dark:text-gray-400" />
              <div className="flex-1 min-w-0">
                <span className="text-sm text-gray-700 dark:text-gray-300 truncate block">
                  {documento.fileName}
                </span>
                {documento.url && (
                  <span className="text-xs text-green-600 dark:text-green-400">
                    ✓ Arquivo salvo no storage
                  </span>
                )}
              </div>
              <button
                onClick={clearFile}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => fileRef.current?.click()}
              className="w-full p-6 border-2 border-dashed border-gray-300 dark:border-gray-600 hover:border-gray-400 dark:hover:border-gray-500 transition-colors"
            >
              <div className="flex flex-col items-center gap-2">
                <Upload className="w-5 h-5 text-gray-400" />
                <div className="text-center">
                  <p className="text-sm text-gray-600 dark:text-gray-400">Clique para fazer upload</p>
                  <p className="text-xs text-gray-400 dark:text-gray-500">.pdf, .docx, .txt ou .md</p>
                </div>
              </div>
            </button>
          )}
        </div>

        <div className="flex justify-end pt-4 border-t border-gray-200">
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
                {existing ? 'Salvar Alterações' : 'Salvar Documento'}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
