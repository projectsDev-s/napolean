// Supabase Edge Function: upload-analise
// Processa upload de arquivos e dispara webhook para n8n

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface UploadRequest {
  usuario_id: string
  arquivo_nome: string
  arquivo_tipo: 'audio' | 'texto' | 'transcricao'
  arquivo_url: string
  conteudo_texto?: string // Para arquivos de texto, o conteúdo já extraído
  nome_avaliado?: string
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders })
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    const body: UploadRequest = await req.json()

    // 1. Criar registro da análise
    const { data: analise, error: analiseError } = await supabaseClient
      .from('analises')
      .insert({
        usuario_id: body.usuario_id,
        arquivo_nome: body.arquivo_nome,
        arquivo_tipo: body.arquivo_tipo,
        arquivo_url: body.arquivo_url, 
        status: 'pendente',
      })
      .select()
      .single()

    if (analiseError) {
      throw new Error(`Erro ao criar análise: ${analiseError.message}`)
    }

    // 2. Se for texto/transcrição e tiver conteúdo, salvar transcrição
    if (body.conteudo_texto && (body.arquivo_tipo === 'texto' || body.arquivo_tipo === 'transcricao')) {
      await supabaseClient
        .from('transcricoes')
        .insert({
          analise_id: analise.id,
          conteudo: body.conteudo_texto,
          nome_avaliado: body.nome_avaliado || null,
        })
    }

    // 3. Atualizar status para processando
    await supabaseClient
      .from('analises')
      .update({ status: 'processando' })
      .eq('id', analise.id)

    // 4. Disparar webhook para n8n
    const n8nWebhookUrl = Deno.env.get('N8N_WEBHOOK_URL')
    if (n8nWebhookUrl) {
      // Buscar configuração do agente
      const { data: agenteConfig } = await supabaseClient
        .from('agentes_config')
        .select('*')
        .eq('workspace_id', 'default')
        .single()

      const webhookPayload = {
        analise_id: analise.id,
        usuario_id: body.usuario_id,
        arquivo_nome: body.arquivo_nome,
        arquivo_tipo: body.arquivo_tipo,
        arquivo_url: body.arquivo_url,
        conteudo_texto: body.conteudo_texto,
        nome_avaliado: body.nome_avaliado || null,
        config: {
          openai_api_key: agenteConfig?.openai_api_key,
          base_conhecimento: agenteConfig?.base_conhecimento,
          script_agente: agenteConfig?.script_agente,
        },
        callback_url: `${Deno.env.get('SUPABASE_URL')}/functions/v1/callback-analise`,
      }

      await fetch(n8nWebhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(webhookPayload),
      })
    }

    return new Response(
      JSON.stringify({
        success: true,
        analise_id: analise.id,
        message: 'Análise criada e enviada para processamento',
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    )
  } catch (error) {
    console.error('Erro:', error)
    return new Response(
      JSON.stringify({
        success: false,
        error: error.message,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    )
  }
})
