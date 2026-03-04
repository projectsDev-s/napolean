// Tipos do banco de dados Supabase para o sistema Napolia

export type UserType = 'master' | 'admin' | 'user'
export type WorkspaceStatus = 'active' | 'inactive' | 'suspended'

// Workspace (Empresa/Tenant)
export interface Workspace {
  id: string
  name: string
  slug: string
  status: WorkspaceStatus
  settings: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface Usuario {
  id: string
  nome: string
  email: string
  telefone: string | null
  empresa: string | null
  tipo: UserType
  gestor_id: string | null
  workspace_id: string | null
  created_at: string
  updated_at: string
}

export type RagStatus = 'pendente' | 'processando' | 'concluido' | 'erro'

export interface AgenteConfig {
  id: string
  workspace_id: string
  openai_api_key: string | null
  base_conhecimento: string | null
  base_conhecimento_url: string | null
  base_conhecimento_nome: string | null
  base_conhecimento_base64: string | null
  base_conhecimento_rag_status: RagStatus | null
  script_agente: string | null
  script_agente_url: string | null
  script_agente_nome: string | null
  script_agente_base64: string | null
  script_agente_rag_status: RagStatus | null
  created_at: string
  updated_at: string
}

export interface DocumentoMestre {
  id: string
  arquivo_nome: string | null
  arquivo_url: string | null
  conteudo: string | null
  created_at: string
  updated_at: string
}

export interface WebhookConfig {
  id: string
  url: string | null // Mantido para compatibilidade
  url_rag: string | null
  url_analise: string | null
  created_at: string
  updated_at: string
}

export interface Analise {
  id: string
  usuario_id: string
  workspace_id: string | null
  arquivo_nome: string
  arquivo_tipo: 'audio' | 'texto' | 'transcricao'
  arquivo_url: string | null
  status: 'pendente' | 'processando' | 'concluido' | 'erro'
  nota_geral: number | null
  created_at: string
  updated_at: string
}

export interface EtapaNota {
  id: string
  analise_id: string
  etapa: EtapaTipo
  nota: number
  observacoes: string | null
  created_at: string
}

export type EtapaTipo = 
  | 'conexao'
  | 'investigacao'
  | 'diagnostico'
  | 'apresentacao'
  | 'negociacao'
  | 'fechamento'
  | 'pos_venda'

export const ETAPAS_LABELS: Record<EtapaTipo, string> = {
  conexao: 'Conexão',
  investigacao: 'Investigação',
  diagnostico: 'Diagnóstico',
  apresentacao: 'Apresentação',
  negociacao: 'Negociação',
  fechamento: 'Fechamento',
  pos_venda: 'Pós-venda',
}

export const ETAPAS_ORDEM: EtapaTipo[] = [
  'conexao',
  'investigacao',
  'diagnostico',
  'apresentacao',
  'negociacao',
  'fechamento',
  'pos_venda',
]

export interface Transcricao {
  id: string
  analise_id: string
  conteudo: string
  usuario_avaliado_id: string | null  // ID do usuário avaliado (chave única)
  nome_avaliado: string | null        // DEPRECADO: mantido para compatibilidade
  created_at: string
}

// Interface para transcrição com dados do usuário avaliado (após JOIN)
export interface TranscricaoComUsuario extends Transcricao {
  usuario_avaliado?: {
    id: string
    name: string
    email: string
  } | null
}

export interface Relatorio {
  id: string
  analise_id: string
  workspace_id: string
  // Notas por etapa (0, 5 ou 10)
  nota_boas_vindas: number | null      // E1
  nota_identificacao: number | null    // E2
  nota_historia: number | null         // E3
  nota_pilares: number | null          // E4
  nota_objecoes: number | null         // E5
  nota_impacto: number | null          // E6
  nota_proposta: number | null         // E7
  nota_media: number | null            // Média geral
  // Textos
  resumo: string | null
  resumo_pontos_fortes: string | null
  resumo_melhorias: string | null
  texto_relatorio_completo: string | null
  // Legado (manter compatibilidade)
  pontos_fortes: string[] | null
  pontos_melhoria: string[] | null
  created_at: string
}

// Tipos auxiliares para o Dashboard
export interface DashboardMetrics {
  notaMediaEquipe: number
  totalTranscricoes: number
  melhorVendedor: {
    nome: string
    media: number
  } | null
}

export interface EtapaPerformance {
  etapa: EtapaTipo
  label: string
  media: number
}

export interface VendedorRanking {
  id: string
  nome: string
  mediaGeral: number
  totalAnalises: number
}

// Tipos para formulários
export interface NovoUsuarioForm {
  nome: string
  email: string
  telefone: string
  empresa: string
  tipo: UserType
  gestor_id: string | null
  workspace_id: string | null
}

export interface AgenteConfigForm {
  openai_api_key: string
  base_conhecimento_file: File | null
  script_agente_file: File | null
}

export interface NovoWorkspaceForm {
  name: string
  slug: string
  status: WorkspaceStatus
}

// Status labels
export const WORKSPACE_STATUS_LABELS: Record<WorkspaceStatus, string> = {
  active: 'Ativo',
  inactive: 'Inativo',
  suspended: 'Suspenso',
}
