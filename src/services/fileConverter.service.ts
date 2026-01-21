// Serviço de conversão de arquivos para texto
import mammoth from 'mammoth'

export interface ConversionResult {
  text: string
  originalType: string
  success: boolean
  error?: string
}

export const fileConverterService = {
  /**
   * Detecta o tipo de arquivo e converte para texto
   */
  async convertToText(file: File): Promise<ConversionResult> {
    const fileName = file.name.toLowerCase()
    const fileType = file.type

    try {
      // PDF - extração de texto desabilitada temporariamente
      // O arquivo será salvo normalmente, apenas sem extração automática
      if (fileType === 'application/pdf' || fileName.endsWith('.pdf')) {
        return {
          text: '',
          originalType: 'pdf',
          success: false,
          error: 'PDF será salvo. Extração de texto será feita pelo n8n.'
        }
      }

      // DOCX
      if (
        fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        fileName.endsWith('.docx')
      ) {
        return await this.convertDocxToText(file)
      }

      // DOC (formato antigo - não suportado diretamente)
      if (fileType === 'application/msword' || fileName.endsWith('.doc')) {
        return {
          text: '',
          originalType: 'doc',
          success: false,
          error: 'Formato .doc não suportado. Por favor, salve como .docx'
        }
      }

      // TXT, MD (texto simples)
      if (
        fileType === 'text/plain' ||
        fileType === 'text/markdown' ||
        fileName.endsWith('.txt') ||
        fileName.endsWith('.md')
      ) {
        const text = await file.text()
        return {
          text,
          originalType: fileName.endsWith('.md') ? 'markdown' : 'text',
          success: true
        }
      }

      // Tipo não suportado
      return {
        text: '',
        originalType: 'unknown',
        success: false,
        error: 'Tipo de arquivo não suportado'
      }
    } catch (error) {
      console.error('Erro na conversão:', error)
      return {
        text: '',
        originalType: 'unknown',
        success: false,
        error: error instanceof Error ? error.message : 'Erro ao converter arquivo'
      }
    }
  },

  /**
   * Converte DOCX para texto
   */
  async convertDocxToText(file: File): Promise<ConversionResult> {
    try {
      const arrayBuffer = await file.arrayBuffer()
      const result = await mammoth.extractRawText({ arrayBuffer })
      
      return {
        text: result.value.trim(),
        originalType: 'docx',
        success: true
      }
    } catch (error) {
      console.error('Erro ao converter DOCX:', error)
      return {
        text: '',
        originalType: 'docx',
        success: false,
        error: 'Erro ao processar arquivo DOCX'
      }
    }
  },

  /**
   * Verifica se o arquivo é suportado
   */
  isSupported(file: File): boolean {
    const fileName = file.name.toLowerCase()
    const supportedExtensions = ['.pdf', '.docx', '.txt', '.md']
    const supportedTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
      'text/markdown'
    ]

    return (
      supportedTypes.includes(file.type) ||
      supportedExtensions.some(ext => fileName.endsWith(ext))
    )
  },

  /**
   * Retorna os tipos de arquivo aceitos para o input
   */
  getAcceptedTypes(): string {
    return '.pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,audio/*,.mp3,.wav,.ogg,.m4a'
  }
}
