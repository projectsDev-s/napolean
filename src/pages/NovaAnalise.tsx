import { useState, useEffect, useRef } from 'react'
import { 
  Upload,
  FileText,
  Eye,
  FileType,
  Loader2,
  X,
  AlertCircle,
  Check,
  Play,
  Music,
  FileIcon,
  Trash2,
  Download,
  Search,
  Calendar
} from 'lucide-react'
import jsPDF from 'jspdf'
import { analisesService } from '../services/analises.service'
import { fileConverterService } from '../services/fileConverter.service'
import { webhookService } from '../services/webhook.service'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { UserProfile } from '../types/auth'
import type { Analise, Relatorio, Transcricao } from '../types/database'

// Labels das etapas conforme tabela relatorios
const ETAPAS_CONFIG = [
  { key: 'nota_boas_vindas', label: 'Boas-vindas', short: 'E1' },
  { key: 'nota_identificacao', label: 'Identificação', short: 'E2' },
  { key: 'nota_historia', label: 'História', short: 'E3' },
  { key: 'nota_pilares', label: 'Pilares', short: 'E4' },
  { key: 'nota_objecoes', label: 'Objeções', short: 'E5' },
  { key: 'nota_impacto', label: 'Impacto', short: 'E6' },
  { key: 'nota_proposta', label: 'Proposta', short: 'E7' },
] as const

const DEMO_TRANSCRICAO: Transcricao = {
  id: '1',
  analise_id: '1',
  conteudo: `[00:00] Vendedor: Bom dia! Aqui é o Carlos da TechCorp. Tudo bem?
[00:05] Cliente: Bom dia, tudo bem sim.
[00:08] Vendedor: Que ótimo! Vi que você demonstrou interesse em nossa solução...
[00:15] Cliente: Sim, estamos procurando uma ferramenta para melhorar nossos processos.
[00:22] Vendedor: Me conta um pouco mais sobre os principais desafios que vocês enfrentam hoje?
[00:30] Cliente: Nosso maior problema é a falta de integração entre os setores...`,
  usuario_avaliado_id: null,
  nome_avaliado: 'Cliente Demo',
  created_at: ''
}

interface PendingFile {
  file: File
  fileName: string
  fileType: 'audio' | 'documento'
  textContent: string | null
  converting: boolean
  conversionError: string | null
}

export default function NovaAnalise() {
  const { profile, activeWorkspace, getTeamMembers } = useAuth()
  const [analises, setAnalises] = useState<(Analise & { relatorio: Relatorio | null; transcricao: Transcricao | null })[]>([])
  const [loading, setLoading] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [modalRelatorio, setModalRelatorio] = useState<string | null>(null)
  const [modalTranscricao, setModalTranscricao] = useState<string | null>(null)
  const [relatorioAtual, setRelatorioAtual] = useState<Relatorio | null>(null)
  const [analiseAtual, setAnaliseAtual] = useState<(Analise & { relatorio: Relatorio | null; transcricao: Transcricao | null }) | null>(null)
  const [pdfPreview, setPdfPreview] = useState<{ url: string; filename: string } | null>(null)
  const [transcricao, setTranscricao] = useState<Transcricao | null>(null)
  const [usuarioAvaliadoId, setUsuarioAvaliadoId] = useState('') // ID do usuário selecionado
  const [teamMembers, setTeamMembers] = useState<UserProfile[]>([])
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [pendingFile, setPendingFile] = useState<PendingFile | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  
  // Filtros de pesquisa
  const [searchTerm, setSearchTerm] = useState('')
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month' | 'custom'>('all')
  const [customDateStart, setCustomDateStart] = useState('') // formato ISO yyyy-mm-dd
  const [customDateEnd, setCustomDateEnd] = useState('') // formato ISO yyyy-mm-dd

  // Converter ISO para formato brasileiro (dd/mm/yyyy)
  const formatDateBR = (isoDate: string): string => {
    if (!isoDate) return ''
    const [year, month, day] = isoDate.split('-')
    return `${day}/${month}/${year}`
  }

  // Converter formato brasileiro para ISO (mantido para uso futuro)
  const _parseDateBR = (brDate: string): string => {
    // Remove caracteres não numéricos exceto /
    const cleaned = brDate.replace(/[^\d/]/g, '')
    const parts = cleaned.split('/')
    if (parts.length === 3 && parts[0].length === 2 && parts[1].length === 2 && parts[2].length === 4) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`
    }
    return ''
  }
  void _parseDateBR // Silencia warning de variável não utilizada

  // Máscara para input de data brasileira
  const handleDateInputBR = (value: string, setter: (v: string) => void) => {
    // Remove tudo que não é número
    let numbers = value.replace(/\D/g, '')
    
    // Limita a 8 dígitos
    numbers = numbers.slice(0, 8)
    
    // Aplica a máscara dd/mm/yyyy
    let formatted = ''
    if (numbers.length > 0) {
      formatted = numbers.slice(0, 2)
    }
    if (numbers.length > 2) {
      formatted += '/' + numbers.slice(2, 4)
    }
    if (numbers.length > 4) {
      formatted += '/' + numbers.slice(4, 8)
    }
    
    // Converte para ISO se completo
    if (numbers.length === 8) {
      const day = numbers.slice(0, 2)
      const month = numbers.slice(2, 4)
      const year = numbers.slice(4, 8)
      setter(`${year}-${month}-${day}`)
    } else {
      // Guarda temporariamente como está (para permitir digitação)
      setter(formatted)
    }
  }

  const inputRef = useRef<HTMLInputElement>(null)

  // Carregar dados apenas uma vez quando o contexto estiver pronto
  useEffect(() => {
    // Esperar o perfil estar disponível
    if (!profile) return
    
    loadData()
    loadTeamMembers()
    
    // Se usuário é 'user', definir automaticamente o ID dele como avaliado
    if (profile.role === 'user') {
      setUsuarioAvaliadoId(profile.id)
    }
  }, [profile?.id, activeWorkspace?.id])

  // Realtime: escutar mudanças na tabela analises
  useEffect(() => {
    console.log('Iniciando Realtime subscription...')
    
    const channel = supabase
      .channel('analises-changes')
      .on(
        'postgres_changes',
        {
          event: '*', // INSERT, UPDATE, DELETE
          schema: 'public',
          table: 'analises',
        },
        (payload) => {
          console.log('Realtime: mudança em analises', payload)
          
          if (payload.eventType === 'UPDATE') {
            // Atualizar análise específica no state
            setAnalises(prev => prev.map(a => 
              a.id === payload.new.id 
                ? { ...a, ...payload.new }
                : a
            ))
          } else if (payload.eventType === 'INSERT') {
            // Recarregar dados para pegar relatorio e transcricao
            loadData()
          } else if (payload.eventType === 'DELETE') {
            setAnalises(prev => prev.filter(a => a.id !== payload.old.id))
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*', // INSERT e UPDATE
          schema: 'public',
          table: 'relatorios',
        },
        (payload) => {
          console.log('Realtime: mudança em relatorios', payload)
          
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            // Atualizar ou adicionar relatório no state
            setAnalises(prev => prev.map(a => 
              a.id === payload.new.analise_id 
                ? { ...a, relatorio: payload.new as Relatorio }
                : a
            ))
          }
        }
      )
      .subscribe((status) => {
        console.log('Realtime subscription status:', status)
      })

    return () => {
      console.log('Removendo Realtime channel...')
      supabase.removeChannel(channel)
    }
  }, [])

  const loadTeamMembers = async () => {
    try {
      const members = await getTeamMembers()
      // Filtrar usuários master - eles não devem aparecer como opção de avaliado
      const filteredMembers = members.filter(m => m.role !== 'master')
      const list = [...filteredMembers]
      if (profile && profile.role !== 'master' && !list.some(m => m.id === profile.id)) {
        list.unshift(profile)
      }
      setTeamMembers(list)
    } catch (err) {
      console.error('Erro ao carregar usuários:', err)
      setTeamMembers(profile && profile.role !== 'master' ? [profile] : [])
    }
  }

  const loadData = async () => {
    if (!profile) return
    
    setLoading(true)
    try {
      // Determinar workspace para filtro
      const workspaceId = activeWorkspace?.id || profile?.workspace_id || undefined
      let data = await analisesService.listarComRelatorios(workspaceId)
      
      // Filtrar por role: user só vê análises onde foi avaliado
      if (profile.role === 'user') {
        data = data.filter(a => 
          a.transcricao?.usuario_avaliado_id === profile.id || // Novo: filtro por ID
          a.transcricao?.nome_avaliado === profile.name ||     // Compatibilidade: filtro por nome
          a.usuario_id === profile.id
        )
      }
      // admin e master veem todas
      
      setAnalises(data)
    } catch (err) {
      console.error('Erro ao carregar análises:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleFileSelect = async (file: File) => {
    const validAudioTypes = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/m4a']
    const fileName = file.name.toLowerCase()
    
    const isAudio = validAudioTypes.includes(file.type) || fileName.match(/\.(mp3|wav|ogg|m4a)$/i)
    const isDocument = fileName.match(/\.(pdf|docx|txt|md)$/i) || fileConverterService.isSupported(file)

    if (!isAudio && !isDocument) {
      setError('Tipo de arquivo não suportado. Use MP3, WAV, PDF, DOCX, TXT ou MD.')
      return
    }

    setError(null)
    setSuccess(null)

    const pending: PendingFile = {
      file,
      fileName: file.name,
      fileType: isAudio ? 'audio' : 'documento',
      textContent: null,
      converting: false,
      conversionError: null,
    }

    setPendingFile(pending)

    if (isDocument) {
      // Para PDF, não tenta extrair texto (será feito no n8n)
      const isPdf = file.type === 'application/pdf' || fileName.toLowerCase().endsWith('.pdf')
      
      if (isPdf) {
        // PDF: apenas marca como pronto, sem extrair texto
        setPendingFile(prev => prev ? { ...prev, converting: false } : null)
        return
      }

      setPendingFile(prev => prev ? { ...prev, converting: true } : null)
      
      try {
        const conversionResult = await fileConverterService.convertToText(file)
        
        if (conversionResult.success && conversionResult.text.trim().length > 0) {
          setPendingFile(prev => prev ? {
            ...prev,
            textContent: conversionResult.text,
            converting: false,
          } : null)
        } else {
          setPendingFile(prev => prev ? {
            ...prev,
            converting: false,
            conversionError: conversionResult.error || 'Não foi possível extrair texto do documento',
          } : null)
        }
      } catch (err) {
        setPendingFile(prev => prev ? {
          ...prev,
          converting: false,
          conversionError: 'Erro ao processar documento',
        } : null)
      }
    }
  }

  const handleProcessar = async () => {
    if (!pendingFile) {
      setError('Nenhum arquivo carregado.')
      return
    }

    if (!usuarioAvaliadoId) {
      setError('Selecione a pessoa avaliada antes de processar.')
      return
    }

    if (!profile) {
      setError('Usuário não autenticado.')
      return
    }

    setProcessing(true)
    setError(null)
    setSuccess(null)

    try {
      const avaliado = teamMembers.find(m => m.id === usuarioAvaliadoId)
      
      console.log('Processando análise...', {
        fileName: pendingFile.fileName,
        fileType: pendingFile.fileType,
        usuarioAvaliadoId: usuarioAvaliadoId,
        avaliadoNome: avaliado?.name,
        profileId: profile.id,
        hasTextContent: !!pendingFile.textContent,
      })

      let arquivoBase64: string | null = null
      const isPdf = pendingFile.file.name.toLowerCase().endsWith('.pdf')
      if (isPdf) {
        const arrayBuffer = await pendingFile.file.arrayBuffer()
        const bytes = new Uint8Array(arrayBuffer)
        let binary = ''
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i])
        }
        arquivoBase64 = btoa(binary)
      }

      const workspaceId = activeWorkspace?.id || profile.workspace_id || null
      const analise = await analisesService.uploadArquivo(pendingFile.file, profile.id, {
        conteudoTexto: pendingFile.textContent,
        usuarioAvaliadoId: usuarioAvaliadoId,
        nomeAvaliado: avaliado?.name || null, // Mantido para compatibilidade
        workspaceId,
      })

      await webhookService.dispararAnalise({
        source: 'nova_analise',
        analise_id: analise.id,
        timestamp: new Date().toISOString(),
        
        workspace_id: activeWorkspace?.id || profile.workspace_id,
        workspace_nome: activeWorkspace?.name || null,
        workspace_slug: activeWorkspace?.slug || null,
        
        avaliado: {
          id: usuarioAvaliadoId,
          nome: avaliado?.name || null,
          telefone: avaliado?.phone || null,
          email: avaliado?.email || null,
        },
        
        arquivo: {
          nome: analise.arquivo_nome,
          tipo: analise.arquivo_tipo,
          url: analise.arquivo_url,
          is_pdf: isPdf,
          base64: arquivoBase64,
        },
        
        transcricao: {
          conteudo: pendingFile.textContent || null,
          tem_texto: !!pendingFile.textContent,
          caracteres: pendingFile.textContent?.length || 0,
        },
        
        enviado_por: {
          id: profile.id,
          nome: profile.name,
          email: profile.email,
        },
      })

      setSuccess('Análise enviada para processamento!')
      setPendingFile(null)
      setUsuarioAvaliadoId('')
      
      if (inputRef.current) {
        inputRef.current.value = ''
      }

      await loadData()
      setTimeout(() => setSuccess(null), 5000)

    } catch (err) {
      console.error('Erro ao processar:', err)
      setError(`Erro ao processar: ${err instanceof Error ? err.message : 'Erro desconhecido'}`)
    } finally {
      setProcessing(false)
    }
  }

  const handleClearPending = () => {
    setPendingFile(null)
    setSuccess(null)
    setError(null)
    if (inputRef.current) {
      inputRef.current.value = ''
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFileSelect(file)
  }

  const openRelatorio = (analise: Analise & { relatorio: Relatorio | null; transcricao: Transcricao | null }) => {
    setModalRelatorio(analise.id)
    setRelatorioAtual(analise.relatorio)
    setAnaliseAtual(analise)
  }

  const downloadRelatorioPDF = () => {
    if (!relatorioAtual || !analiseAtual) return

    const doc = new jsPDF()
    const pageWidth = doc.internal.pageSize.getWidth()
    const margin = 20
    const contentWidth = pageWidth - (margin * 2)
    let yPosition = 20

    // Função para remover formatação Markdown (mantendo estrutura)
    const cleanMarkdown = (text: string): string => {
      // Primeiro, remove caracteres não suportados pelo jsPDF (apenas Latin-1 básico)
      // Mantém letras, números, pontuação básica, acentos comuns e quebras de linha
      let clean = text.replace(/[^\x20-\x7E\xA0-\xFF\n\r\t]/g, '')

      return clean
        .replace(/\*\*([^*]+)\*\*/g, '$1') // Remove **negrito**
        .replace(/\*([^*]+)\*/g, '$1') // Remove *itálico*
        .replace(/__([^_]+)__/g, '$1') // Remove __negrito__
        .replace(/_([^_]+)_/g, '$1') // Remove _itálico_
        .replace(/`([^`]+)`/g, '$1') // Remove `código`
        .replace(/~~([^~]+)~~/g, '$1') // Remove ~~riscado~~
        .replace(/^\s*[-*+]\s+/gm, '• ') // Converte listas em bullet
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // Remove links, mantém texto
        .replace(/^>\s*/gm, '') // Remove citações
        .replace(/%{2,}/g, '') // Remove sequências de %%% (2 ou mais % juntos)
        .replace(/(% ){2,}%?/g, '') // Remove sequências de % % % % (separados por espaço)
        .replace(/={3,}/g, '') // Remove sequências de ===
        .replace(/-{3,}/g, '') // Remove sequências de ---
        .replace(/_{3,}/g, '') // Remove sequências de ___
        .replace(/#{3,}\s*$/gm, '') // Remove ### no final de linha (decorativo)
        .replace(/^[\s%=\-_#*~]+$/gm, '') // Remove linhas que só têm símbolos
        .replace(/\n{3,}/g, '\n\n') // Remove múltiplas quebras de linha
        .trim()
    }

    // Função para verificar se linha é um subtítulo
    const isSubtitle = (line: string): boolean => {
      const subtitlePatterns = [
        /^#{1,6}\s+/,                    // ### Título markdown
        /^etapa\s*\d+/i,                 // Etapa 1, Etapa 2
        /^fase\s*\d+/i,                  // Fase 1, Fase 2
        /^passo\s*\d+/i,                 // Passo 1
        /^item\s*\d+/i,                  // Item 1
        /^\d+\.\s+[A-Z]/,                // 1. Título (número seguido de maiúscula)
        /^[A-Z][^.!?]*:$/,               // Título terminando com :
      ]
      return subtitlePatterns.some(pattern => pattern.test(line.trim()))
    }

    // Função para limpar subtítulo
    const cleanSubtitle = (line: string): string => {
      return line
        .replace(/^#{1,6}\s+/, '')       // Remove # de markdown
        .replace(/^\d+\.\s+/, '')        // Remove número de lista
        .replace(/:$/, '')               // Remove : do final
        .trim()
    }

    // Função auxiliar para adicionar texto com formatação hierárquica
    const addFormattedText = (text: string, startY: number): number => {
      const cleanText = cleanMarkdown(text)
      const paragraphs = cleanText.split('\n')
      let currentY = startY
      const pageHeight = doc.internal.pageSize.getHeight()
      
      paragraphs.forEach((paragraph) => {
        const trimmedParagraph = paragraph.trim()
        if (!trimmedParagraph) {
          currentY += 3 // Espaço entre parágrafos
          return
        }

        // Verificar se precisa nova página
        if (currentY > pageHeight - 25) {
          doc.addPage()
          currentY = 20
        }

        if (isSubtitle(trimmedParagraph)) {
          // Subtítulo - fonte 11, negrito
          currentY += 4 // Espaço antes do subtítulo
          doc.setFontSize(11)
          doc.setFont('helvetica', 'bold')
          const subtitleText = cleanSubtitle(trimmedParagraph)
          doc.text(subtitleText, margin, currentY)
          currentY += 7
        } else {
          // Texto normal - fonte 10, normal
          doc.setFontSize(10)
          doc.setFont('helvetica', 'normal')
          const lines = doc.splitTextToSize(trimmedParagraph, contentWidth)
          lines.forEach((line: string) => {
            if (currentY > pageHeight - 20) {
              doc.addPage()
              currentY = 20
            }
            doc.text(line, margin, currentY)
            currentY += 4.5
          })
        }
      })
      
      return currentY + 5
    }

    // Função auxiliar simples para texto sem subtítulos
    const addWrappedText = (text: string, y: number, fontSize: number = 10): number => {
      doc.setFontSize(fontSize)
      doc.setFont('helvetica', 'normal')
      const cleanText = cleanMarkdown(text)
      const lines = doc.splitTextToSize(cleanText, contentWidth)
      doc.text(lines, margin, y)
      return y + (lines.length * (fontSize * 0.45)) + 5
    }

    // Cabeçalho
    doc.setFillColor(30, 41, 59) // slate-800
    doc.rect(0, 0, pageWidth, 40, 'F')
    
    doc.setTextColor(255, 255, 255)
    doc.setFontSize(22)
    doc.setFont('helvetica', 'bold')
    doc.text('NAPOLEAN', margin, 25)
    
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    doc.text('Sistema de Análise de Performance Comercial', margin, 33)

    yPosition = 55

    // Informações do relatório
    doc.setTextColor(0, 0, 0)
    doc.setFontSize(12)
    doc.setFont('helvetica', 'bold')
    doc.text('RELATÓRIO DE AVALIAÇÃO', margin, yPosition)
    yPosition += 10

    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    
    const nomeAvaliadoPdf = getNomeAvaliado(analiseAtual.transcricao)
    const dataAnalise = new Date(analiseAtual.created_at).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
    
    doc.text(`Avaliado: ${nomeAvaliadoPdf}`, margin, yPosition)
    yPosition += 6
    doc.text(`Data: ${dataAnalise}`, margin, yPosition)
    yPosition += 6
    doc.text(`Arquivo: ${analiseAtual.arquivo_nome}`, margin, yPosition)
    yPosition += 15

    // Linha separadora
    doc.setDrawColor(180, 180, 180)
    doc.line(margin, yPosition, pageWidth - margin, yPosition)
    yPosition += 10

    // Notas por etapa
    doc.setFontSize(12)
    doc.setFont('helvetica', 'bold')
    doc.text('NOTAS POR ETAPA', margin, yPosition)
    yPosition += 10

    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    
    // Desenhar tabela de notas
    const etapasNotas = [
      { etapa: 'E1', nome: 'Boas-vindas', value: relatorioAtual.nota_boas_vindas },
      { etapa: 'E2', nome: 'Identificação', value: relatorioAtual.nota_identificacao },
      { etapa: 'E3', nome: 'História', value: relatorioAtual.nota_historia },
      { etapa: 'E4', nome: 'Pilares', value: relatorioAtual.nota_pilares },
      { etapa: 'E5', nome: 'Objeções', value: relatorioAtual.nota_objecoes },
      { etapa: 'E6', nome: 'Impacto', value: relatorioAtual.nota_impacto },
      { etapa: 'E7', nome: 'Proposta', value: relatorioAtual.nota_proposta },
    ]

    // Cabeçalho da tabela
    doc.setFillColor(240, 240, 240)
    doc.rect(margin, yPosition - 4, contentWidth, 10, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.text('Etapa', margin + 5, yPosition + 2)
    doc.text('Descrição', margin + 30, yPosition + 2)
    doc.text('Nota', margin + contentWidth - 25, yPosition + 2)
    yPosition += 12

    // Linhas da tabela
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    
    etapasNotas.forEach((item, index) => {
      // Linha alternada
      if (index % 2 === 0) {
        doc.setFillColor(250, 250, 250)
        doc.rect(margin, yPosition - 4, contentWidth, 10, 'F')
      }
      
      doc.text(item.etapa, margin + 5, yPosition + 2)
      doc.text(item.nome, margin + 30, yPosition + 2)
      doc.setFont('helvetica', 'bold')
      doc.text(item.value !== null ? String(item.value) : '-', margin + contentWidth - 20, yPosition + 2)
      doc.setFont('helvetica', 'normal')
      yPosition += 10
    })

    yPosition += 5

    // Média
    doc.setFillColor(240, 240, 240)
    doc.rect(margin, yPosition - 5, contentWidth, 12, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(0, 0, 0)
    doc.text(`NOTA MÉDIA: ${relatorioAtual.nota_media !== null ? Number(relatorioAtual.nota_media).toFixed(1) : '-'}`, margin + 5, yPosition + 3)
    yPosition += 20

    // Pontos Fortes
    if (relatorioAtual.resumo_pontos_fortes) {
      doc.setFontSize(13)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(0, 0, 0)
      doc.text('PONTOS FORTES', margin, yPosition)
      yPosition += 10
      
      yPosition = addWrappedText(relatorioAtual.resumo_pontos_fortes, yPosition, 10)
      yPosition += 8
    }

    // Pontos de Melhoria (mantém na mesma página que Notas e Pontos Fortes)
    if (relatorioAtual.resumo_melhorias) {
      doc.setFontSize(13)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(0, 0, 0)
      doc.text('OPORTUNIDADES DE MELHORIA', margin, yPosition)
      yPosition += 10
      
      yPosition = addWrappedText(relatorioAtual.resumo_melhorias, yPosition, 10)
      yPosition += 8
    }

    // Análise Detalhada - SEMPRE em nova página
    if (relatorioAtual.texto_relatorio_completo) {
      // Forçar nova página para Análise Detalhada
      doc.addPage()
      yPosition = 25
      
      doc.setFontSize(14)
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(0, 0, 0)
      doc.text('ANÁLISE DETALHADA', margin, yPosition)
      
      // Linha decorativa abaixo do título
      yPosition += 5
      doc.setDrawColor(180, 180, 180)
      doc.line(margin, yPosition, pageWidth - margin, yPosition)
      yPosition += 12
      
      // Usar função com formatação hierárquica (detecta subtítulos como Etapa 1, Etapa 2, etc)
      yPosition = addFormattedText(relatorioAtual.texto_relatorio_completo, yPosition)
    }

    // Rodapé em todas as páginas
    const totalPages = doc.getNumberOfPages()
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i)
      doc.setFontSize(8)
      doc.setTextColor(120, 120, 120)
      doc.text(
        `Napolean - Relatório gerado em ${new Date().toLocaleDateString('pt-BR')} - Página ${i} de ${totalPages}`,
        margin,
        doc.internal.pageSize.getHeight() - 10
      )
    }

    // Gerar nome do arquivo
    const nomeArquivo = `Napolean_Relatorio_${nomeAvaliadoPdf.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`
    
    // Gerar blob URL para preview
    const pdfBlob = doc.output('blob')
    const pdfUrl = URL.createObjectURL(pdfBlob)
    
    // Abrir modal de preview
    setPdfPreview({ url: pdfUrl, filename: nomeArquivo })
  }

  // Função para fazer o download real do PDF
  const handleDownloadPDF = () => {
    if (!pdfPreview) return
    
    const link = document.createElement('a')
    link.href = pdfPreview.url
    link.download = pdfPreview.filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // Função para fechar o preview e limpar URL
  const closePdfPreview = () => {
    if (pdfPreview) {
      URL.revokeObjectURL(pdfPreview.url)
    }
    setPdfPreview(null)
  }

  // Função para baixar transcrição como PDF
  const handleDownloadTranscricaoPDF = () => {
    if (!transcricao) return

    const analise = analises.find(a => a.id === modalTranscricao)
    const nomeAvaliado = getNomeAvaliado(transcricao as Transcricao & { usuario_avaliado?: { id: string; name: string } | null })
    const dataAtual = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')
    const filename = `Napolean_Transcricao_${nomeAvaliado.replace(/\s+/g, '_')}_${dataAtual}.pdf`

    const doc = new jsPDF()
    const pageWidth = doc.internal.pageSize.getWidth()
    const margin = 20
    const maxWidth = pageWidth - (margin * 2)
    let y = 20

    // Header
    doc.setFontSize(14)
    doc.setFont('helvetica', 'bold')
    doc.text('NAPOLEAN - Sistema de Análise de Performance Comercial', pageWidth / 2, y, { align: 'center' })
    y += 10

    doc.setFontSize(12)
    doc.text('TRANSCRIÇÃO', pageWidth / 2, y, { align: 'center' })
    y += 15

    // Info
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    doc.text(`Avaliado: ${nomeAvaliado}`, margin, y)
    y += 6
    if (analise) {
      doc.text(`Arquivo: ${analise.arquivo_nome}`, margin, y)
      y += 6
      doc.text(`Data: ${new Date(analise.created_at).toLocaleDateString('pt-BR')}`, margin, y)
      y += 6
    }

    // Linha separadora
    y += 5
    doc.setDrawColor(200)
    doc.line(margin, y, pageWidth - margin, y)
    y += 10

    // Conteúdo da transcrição
    doc.setFontSize(9)
    doc.setFont('courier', 'normal')
    
    const lines = doc.splitTextToSize(transcricao.conteudo || '', maxWidth)
    
    for (const line of lines) {
      if (y > 280) {
        doc.addPage()
        y = 20
      }
      doc.text(line, margin, y)
      y += 5
    }

    doc.save(filename)
  }

  // Verificar se usuário pode excluir a análise
  const canDeleteAnalise = (analise: Analise & { relatorio: Relatorio | null; transcricao: Transcricao | null }): boolean => {
    if (!profile) return false
    
    // Admin e Master podem excluir qualquer análise
    if (profile.role === 'admin' || profile.role === 'master') {
      return true
    }
    
    // User só pode excluir análises que ELE CRIOU (não as que foi avaliado)
    if (profile.role === 'user') {
      return analise.usuario_id === profile.id
    }
    
    return false
  }

  // Excluir análise
  const handleDeleteAnalise = async (analise: Analise & { relatorio: Relatorio | null; transcricao: Transcricao | null }) => {
    if (!canDeleteAnalise(analise)) {
      setError('Você não tem permissão para excluir esta análise.')
      return
    }
    
    const confirmDelete = window.confirm(
      `Tem certeza que deseja excluir esta análise?\n\nAvaliado: ${getNomeAvaliado(analise.transcricao)}\nArquivo: ${analise.arquivo_nome}\n\nEsta ação não pode ser desfeita.`
    )
    
    if (!confirmDelete) return
    
    setDeletingId(analise.id)
    try {
      await analisesService.excluir(analise.id)
      setAnalises(prev => prev.filter(a => a.id !== analise.id))
      setSuccess('Análise excluída com sucesso.')
      setTimeout(() => setSuccess(null), 3000)
    } catch (err) {
      console.error('Erro ao excluir análise:', err)
      setError('Erro ao excluir análise. Tente novamente.')
    } finally {
      setDeletingId(null)
    }
  }

  const openTranscricao = async (analiseId: string) => {
    setModalTranscricao(analiseId)
    try {
      const data = await analisesService.obterTranscricao(analiseId)
      setTranscricao(data || DEMO_TRANSCRICAO)
    } catch (err) {
      console.error('Erro ao carregar transcrição:', err)
      setTranscricao(DEMO_TRANSCRICAO)
    }
  }

  // Helper para obter nome do avaliado (prioriza JOIN, fallback para nome_avaliado)
  const getNomeAvaliado = (transcricao: Transcricao & { usuario_avaliado?: { id: string; name: string } | null } | null): string => {
    if (!transcricao) return '-'
    // Prioriza dados do JOIN (usuario_avaliado)
    if (transcricao.usuario_avaliado?.name) {
      return transcricao.usuario_avaliado.name
    }
    // Fallback para nome_avaliado (compatibilidade com dados antigos)
    return transcricao.nome_avaliado || '-'
  }

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  const getNotaEtapa = (relatorio: Relatorio | null, key: string): number | null => {
    if (!relatorio) return null
    return (relatorio as unknown as Record<string, unknown>)[key] as number | null
  }

  const getStatusLabel = (status: Analise['status']) => {
    switch (status) {
      case 'pendente': return 'Pendente'
      case 'processando': return 'Processando'
      case 'concluido': return 'Concluído'
      case 'erro': return 'Erro'
    }
  }

  // Filtrar análises
  const filteredAnalises = analises.filter(analise => {
    // Filtro de pesquisa por texto
    if (searchTerm) {
      const search = searchTerm.toLowerCase()
      const matchNome = getNomeAvaliado(analise.transcricao).toLowerCase().includes(search)
      const matchArquivo = analise.arquivo_nome?.toLowerCase().includes(search)
      const matchStatus = getStatusLabel(analise.status).toLowerCase().includes(search)
      
      if (!matchNome && !matchArquivo && !matchStatus) {
        return false
      }
    }

    // Filtro de data
    if (dateFilter !== 'all') {
      const analiseDate = new Date(analise.created_at)
      const now = new Date()
      
      if (dateFilter === 'today') {
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        if (analiseDate < today) return false
      } else if (dateFilter === 'week') {
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        if (analiseDate < weekAgo) return false
      } else if (dateFilter === 'month') {
        const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
        if (analiseDate < monthAgo) return false
      } else if (dateFilter === 'custom') {
        // customDateStart e customDateEnd estão em formato ISO (yyyy-mm-dd) quando completos
        if (customDateStart && customDateStart.includes('-')) {
          const startDate = new Date(customDateStart)
          if (analiseDate < startDate) return false
        }
        if (customDateEnd && customDateEnd.includes('-')) {
          const endDate = new Date(customDateEnd)
          endDate.setHours(23, 59, 59, 999) // Fim do dia
          if (analiseDate > endDate) return false
        }
      }
    }

    return true
  })

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Nova Análise</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">Envie arquivos de áudio ou documento para análise</p>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)} className="ml-auto">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Success */}
      {success && (
        <div className="mb-4 p-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-400 text-sm flex items-center gap-2">
          <Check className="w-4 h-4 flex-shrink-0" />
          <span className="flex-1">{success}</span>
          <button onClick={() => setSuccess(null)} className="ml-auto">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Seleção de Avaliado */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-4 mb-4">
        <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
          Pessoa Avaliada
        </label>
        {profile?.role === 'user' ? (
          // Usuário comum só pode avaliar a si mesmo
          <div className="w-full px-3 py-2 text-sm bg-gray-100 dark:bg-gray-600 text-gray-900 dark:text-gray-100 border border-gray-300 dark:border-gray-600">
            {profile.name}
            <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">(você só pode avaliar a si mesmo)</span>
          </div>
        ) : (
          // Admin e Master podem escolher qualquer pessoa
          <select
            value={usuarioAvaliadoId}
            onChange={(e) => setUsuarioAvaliadoId(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 border border-gray-300 dark:border-gray-600 focus:outline-none focus:border-gray-500"
          >
            <option value="">Selecione um usuário</option>
            {teamMembers.map(member => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Upload Area */}
      <div
        onDrop={handleDrop}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onClick={() => !pendingFile && inputRef.current?.click()}
        className={`
          bg-white dark:bg-gray-800 border-2 border-dashed p-8 mb-4 transition-colors
          ${pendingFile ? 'border-gray-300 dark:border-gray-600' : ''}
          ${dragOver ? 'border-gray-400 bg-gray-50 dark:bg-gray-700' : 'border-gray-300 dark:border-gray-600 hover:border-gray-400'}
          ${pendingFile ? '' : 'cursor-pointer'}
        `}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".mp3,.wav,.ogg,.m4a,.pdf,.docx,.txt,.md,audio/*"
          onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
          className="hidden"
        />

        <div className="flex flex-col items-center gap-4">
          {pendingFile ? (
            <>
              <div className="w-full">
                <div className="flex items-center gap-3 p-4 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600">
                  {pendingFile.fileType === 'audio' ? (
                    <Music className="w-8 h-8 text-blue-500" />
                  ) : (
                    <FileIcon className="w-8 h-8 text-green-500" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                      {pendingFile.fileName}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {formatFileSize(pendingFile.file.size)} • {pendingFile.fileType === 'audio' ? 'Áudio' : 'Documento'}
                    </p>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleClearPending() }}
                    className="p-2 text-gray-400 hover:text-red-500 transition-colors"
                    title="Remover arquivo"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>

                {pendingFile.converting && (
                  <div className="mt-2 p-2 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 text-xs flex items-center gap-2">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Extraindo texto do documento...
                  </div>
                )}

                {pendingFile.textContent && (
                  <div className="mt-2 p-2 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-400 text-xs flex items-center gap-2">
                    <Check className="w-3 h-3" />
                    Texto extraído ({pendingFile.textContent.length} caracteres)
                  </div>
                )}

                {pendingFile.conversionError && (
                  <div className="mt-2 p-2 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 text-yellow-700 dark:text-yellow-400 text-xs flex items-center gap-2">
                    <AlertCircle className="w-3 h-3" />
                    {pendingFile.conversionError} (o arquivo será salvo normalmente)
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Upload className="w-8 h-8 text-gray-400" />
              <div className="text-center">
                <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                  Arraste e solte ou clique para selecionar
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  MP3, WAV, PDF, DOCX, TXT, MD (máx. 100MB)
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Botão Processar */}
      {pendingFile && (
        <div className="mb-6">
          <button
            onClick={handleProcessar}
            disabled={processing || !usuarioAvaliadoId || pendingFile.converting}
            className="w-full btn-primary py-3 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {processing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Processando...
              </>
            ) : (
              <>
                <Play className="w-5 h-5" />
                Processar Análise
              </>
            )}
          </button>
        </div>
      )}

      {/* Histórico */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
        <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Histórico de Análises</h2>
            
            <div className="flex flex-wrap items-center gap-2">
              {/* Pesquisa por texto */}
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Pesquisar..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-sm bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:border-gray-500 w-48"
                />
              </div>

              {/* Filtro de data */}
              <div className="relative">
                <Calendar className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <select
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value as typeof dateFilter)}
                  className="pl-8 pr-8 py-1.5 text-sm bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 text-gray-900 dark:text-gray-100 focus:outline-none focus:border-gray-500 appearance-none cursor-pointer"
                >
                  <option value="all">Todas as datas</option>
                  <option value="today">Hoje</option>
                  <option value="week">Última semana</option>
                  <option value="month">Último mês</option>
                  <option value="custom">Período personalizado</option>
                </select>
              </div>

              {/* Datas personalizadas - formato brasileiro */}
              {dateFilter === 'custom' && (
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    placeholder="DD/MM/AAAA"
                    value={customDateStart.includes('-') ? formatDateBR(customDateStart) : customDateStart}
                    onChange={(e) => handleDateInputBR(e.target.value, setCustomDateStart)}
                    maxLength={10}
                    className="px-2 py-1.5 text-sm bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 text-gray-900 dark:text-gray-100 focus:outline-none focus:border-gray-500 w-28 text-center"
                  />
                  <span className="text-gray-400 text-xs">até</span>
                  <input
                    type="text"
                    placeholder="DD/MM/AAAA"
                    value={customDateEnd.includes('-') ? formatDateBR(customDateEnd) : customDateEnd}
                    onChange={(e) => handleDateInputBR(e.target.value, setCustomDateEnd)}
                    maxLength={10}
                    className="px-2 py-1.5 text-sm bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 text-gray-900 dark:text-gray-100 focus:outline-none focus:border-gray-500 w-28 text-center"
                  />
                </div>
              )}

              {/* Contador de resultados */}
              {(searchTerm || dateFilter !== 'all') && (
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {filteredAnalises.length} de {analises.length}
                </span>
              )}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
          </div>
        ) : filteredAnalises.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-gray-500 dark:text-gray-400">
            <FileText className="w-10 h-10 mb-2 text-gray-300 dark:text-gray-600" />
            <p className="text-sm">
              {analises.length === 0 
                ? 'Nenhuma análise encontrada' 
                : 'Nenhum resultado para os filtros aplicados'}
            </p>
            {analises.length > 0 && (searchTerm || dateFilter !== 'all') && (
              <button
                onClick={() => { setSearchTerm(''); setDateFilter('all'); setCustomDateStart(''); setCustomDateEnd(''); }}
                className="mt-2 text-xs text-blue-500 hover:text-blue-600 dark:text-blue-400"
              >
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                  <th className="text-left px-4 py-2 font-medium text-gray-600 dark:text-gray-400">Data</th>
                  <th className="text-left px-4 py-2 font-medium text-gray-600 dark:text-gray-400">Avaliado</th>
                  <th className="text-left px-4 py-2 font-medium text-gray-600 dark:text-gray-400">Arquivo</th>
                  <th className="text-left px-4 py-2 font-medium text-gray-600 dark:text-gray-400">Status</th>
                  {ETAPAS_CONFIG.map(etapa => (
                    <th key={etapa.key} className="text-center px-2 py-2 font-medium text-gray-600 dark:text-gray-400 w-10" title={etapa.label}>
                      {etapa.short}
                    </th>
                  ))}
                  <th className="text-center px-3 py-2 font-medium text-gray-600 dark:text-gray-400">Média</th>
                  <th className="text-center px-4 py-2 font-medium text-gray-600 dark:text-gray-400">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filteredAnalises.map((analise) => (
                  <tr key={analise.id} className="border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50">
                    <td className="px-4 py-2.5 text-gray-600 dark:text-gray-400 whitespace-nowrap">
                      {formatDate(analise.created_at)}
                    </td>
                    <td className="px-4 py-2.5 text-gray-900 dark:text-gray-100 max-w-[150px] truncate">
                      {getNomeAvaliado(analise.transcricao)}
                    </td>
                    <td className="px-4 py-2.5 text-gray-900 dark:text-gray-100 max-w-[200px] truncate">
                      {analise.arquivo_nome}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`text-xs font-medium ${
                        analise.status === 'concluido' ? 'text-gray-900 dark:text-gray-100' :
                        analise.status === 'processando' ? 'text-gray-500 dark:text-gray-400' :
                        analise.status === 'erro' ? 'text-gray-500 dark:text-gray-400' : 'text-gray-400 dark:text-gray-500'
                      }`}>
                        {(analise.status === 'pendente' || analise.status === 'processando') && (
                          <Loader2 className="w-3 h-3 animate-spin inline mr-1" />
                        )}
                        {getStatusLabel(analise.status)}
                      </span>
                    </td>
                    {ETAPAS_CONFIG.map((etapa) => {
                      const nota = getNotaEtapa(analise.relatorio, etapa.key)
                      return (
                        <td key={etapa.key} className="px-2 py-2.5 text-center text-gray-700 dark:text-gray-300">
                          {nota !== null ? nota : '-'}
                        </td>
                      )
                    })}
                    <td className="px-3 py-2.5 text-center font-semibold text-gray-900 dark:text-gray-100">
                      {analise.relatorio?.nota_media !== null && analise.relatorio?.nota_media !== undefined 
                        ? Number(analise.relatorio.nota_media).toFixed(1) 
                        : '-'}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-center gap-1">
                        {analise.relatorio && (
                          <button
                            onClick={() => openRelatorio(analise)}
                            className="p-1.5 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700"
                            title="Ver Relatório"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => openTranscricao(analise.id)}
                          className="p-1.5 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700"
                          title="Ver Transcrição"
                        >
                          <FileType className="w-4 h-4" />
                        </button>
                        {canDeleteAnalise(analise) && (
                          <button
                            onClick={() => handleDeleteAnalise(analise)}
                            disabled={deletingId === analise.id}
                            className="p-1.5 text-red-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-50"
                            title="Excluir Análise"
                          >
                            {deletingId === analise.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Legenda */}
        <div className="px-4 py-2 bg-gray-50 dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400">
          E1=Boas-vindas • E2=Identificação • E3=História • E4=Pilares • E5=Objeções • E6=Impacto • E7=Proposta
        </div>
      </div>

      {/* Modal Relatório */}
      {modalRelatorio && (
        <div className="modal-overlay" onMouseDown={() => { setModalRelatorio(null); setRelatorioAtual(null); setAnaliseAtual(null) }}>
          <div className="modal-content w-full max-w-2xl max-h-[80vh] flex flex-col" onMouseDown={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Relatório de Análise</h3>
              <div className="flex items-center gap-2">
                {relatorioAtual && (
                  <button 
                    onClick={downloadRelatorioPDF}
                    className="flex items-center gap-1 px-3 py-1.5 text-sm bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    Baixar PDF
                  </button>
                )}
                <button onClick={() => { setModalRelatorio(null); setRelatorioAtual(null); setAnaliseAtual(null) }} className="text-gray-400 hover:text-gray-300">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="modal-body flex-1 overflow-auto">
              {relatorioAtual ? (
                <div className="space-y-4">
                  {/* Notas */}
                  <div className="grid grid-cols-4 gap-2 text-sm">
                    {ETAPAS_CONFIG.map(etapa => {
                      const nota = getNotaEtapa(relatorioAtual, etapa.key)
                      return (
                        <div key={etapa.key} className="bg-gray-50 dark:bg-gray-700 p-2 text-center">
                          <div className="text-xs text-gray-500 dark:text-gray-400">{etapa.label}</div>
                          <div className="font-semibold text-gray-900 dark:text-gray-100">{nota ?? '-'}</div>
                        </div>
                      )
                    })}
                    <div className="bg-gray-100 dark:bg-gray-600 p-2 text-center">
                      <div className="text-xs text-gray-500 dark:text-gray-400">Média</div>
                      <div className="font-bold text-gray-900 dark:text-gray-100">
                        {relatorioAtual.nota_media !== null ? Number(relatorioAtual.nota_media).toFixed(1) : '-'}
                      </div>
                    </div>
                  </div>

                  {/* Pontos Fortes */}
                  {relatorioAtual.resumo_pontos_fortes && (
                    <div>
                      <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-1">Pontos Fortes</h4>
                      <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                        {relatorioAtual.resumo_pontos_fortes}
                      </p>
                    </div>
                  )}

                  {/* Melhorias */}
                  {relatorioAtual.resumo_melhorias && (
                    <div>
                      <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-1">Pontos de Melhoria</h4>
                      <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                        {relatorioAtual.resumo_melhorias}
                      </p>
                    </div>
                  )}

                  {/* Relatório Completo */}
                  {relatorioAtual.texto_relatorio_completo && (
                    <div>
                      <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-1">Relatório Completo</h4>
                      <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                        {relatorioAtual.texto_relatorio_completo}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-center py-12">
                  <p className="text-gray-500 dark:text-gray-400">Nenhum relatório disponível</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Transcrição */}
      {modalTranscricao && (
        <div className="modal-overlay" onMouseDown={() => { setModalTranscricao(null); setTranscricao(null) }}>
          <div className="modal-content w-full max-w-2xl max-h-[80vh] flex flex-col" onMouseDown={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Transcrição</h3>
              <div className="flex items-center gap-2">
                {transcricao && (
                  <button 
                    onClick={() => handleDownloadTranscricaoPDF()}
                    className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Baixar PDF
                  </button>
                )}
                <button onClick={() => { setModalTranscricao(null); setTranscricao(null) }} className="text-gray-400 hover:text-gray-300">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="modal-body flex-1 overflow-auto">
              {transcricao ? (
                <div className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap font-mono bg-gray-50 dark:bg-gray-900 p-4">
                  {transcricao.conteudo}
                </div>
              ) : (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Preview PDF */}
      {pdfPreview && (
        <div className="modal-overlay" onMouseDown={closePdfPreview}>
          <div 
            className="bg-white dark:bg-gray-800 w-full max-w-5xl h-[90vh] flex flex-col rounded-lg shadow-2xl overflow-hidden" 
            onMouseDown={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
              <div className="flex items-center gap-3">
                <FileText className="w-5 h-5 text-gray-500" />
                <div>
                  <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                    Preview do Relatório
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {pdfPreview.filename}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={handleDownloadPDF}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded transition-colors"
                >
                  <Download className="w-4 h-4" />
                  Baixar PDF
                </button>
                <button 
                  onClick={closePdfPreview} 
                  className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            
            {/* PDF Viewer */}
            <div className="flex-1 bg-gray-100 dark:bg-gray-900">
              <iframe
                src={pdfPreview.url}
                className="w-full h-full border-0"
                title="Preview do PDF"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
