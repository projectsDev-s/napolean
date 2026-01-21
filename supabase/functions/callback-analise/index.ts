// Supabase Edge Function: callback-analise
// Recebe o resultado do processamento do n8n e atualiza o banco de dados

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface EtapaNota {
  etapa: 'conexao' | 'investigacao' | 'diagnostico' | 'apresentacao' | 'negociacao' | 'fechamento' | 'pos_venda'
  nota: number
  observacoes?: string
}

interface CallbackRequest {
  analise_id: string
  status: 'concluido' | 'erro'
  nota_geral?: number
  etapas?: EtapaNota[]
  transcricao?: string
  nome_avaliado?: string
  relatorio?: {
    conteudo: string
    resumo?: string
    pontos_fortes?: string[]
    pontos_melhoria?: string[]
  }
  erro_mensagem?: string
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

    const body: CallbackRequest = await req.json()

    // Verificar se a análise existe
    const { data: analise, error: analiseError } = await supabaseClient
      .from('analises')
      .select('id')
      .eq('id', body.analise_id)
      .single()

    if (analiseError || !analise) {
      throw new Error(`Análise não encontrada: ${body.analise_id}`)
    }

    // Se houve erro no processamento
    if (body.status === 'erro') {
      await supabaseClient
        .from('analises')
        .update({ status: 'erro' })
        .eq('id', body.analise_id)

      return new Response(
        JSON.stringify({
          success: true,
          message: 'Status de erro registrado',
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        }
      )
    }

    // Processamento bem-sucedido
    // 1. Atualizar análise com nota geral
    await supabaseClient
      .from('analises')
      .update({
        status: 'concluido',
        nota_geral: body.nota_geral,
      })
      .eq('id', body.analise_id)

    // 2. Inserir notas por etapa
    if (body.etapas && body.etapas.length > 0) {
      const etapasToInsert = body.etapas.map(etapa => ({
        analise_id: body.analise_id,
        etapa: etapa.etapa,
        nota: etapa.nota,
        observacoes: etapa.observacoes,
      }))

      await supabaseClient
        .from('etapas_notas')
        .upsert(etapasToInsert, { onConflict: 'analise_id,etapa' })
    }

    // 3. Inserir/Atualizar transcrição
    if (body.transcricao) {
      await supabaseClient
        .from('transcricoes')
        .upsert({
          analise_id: body.analise_id,
          conteudo: body.transcricao,
          nome_avaliado: body.nome_avaliado || null,
        }, { onConflict: 'analise_id' })
    }

    // 4. Inserir/Atualizar relatório
    if (body.relatorio) {
      await supabaseClient
        .from('relatorios')
        .upsert({
          analise_id: body.analise_id,
          conteudo: body.relatorio.conteudo,
          resumo: body.relatorio.resumo,
          pontos_fortes: body.relatorio.pontos_fortes,
          pontos_melhoria: body.relatorio.pontos_melhoria,
        }, { onConflict: 'analise_id' })
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Análise atualizada com sucesso',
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
