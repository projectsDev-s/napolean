// Supabase Edge Function: dashboard-metrics
// Retorna métricas agregadas para o dashboard

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders })
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    )

    // 1. Nota média da equipe
    const { data: analises } = await supabaseClient
      .from('analises')
      .select('nota_geral')
      .not('nota_geral', 'is', null)
      .eq('status', 'concluido')

    const notaMediaEquipe = analises && analises.length > 0
      ? analises.reduce((acc, a) => acc + (a.nota_geral || 0), 0) / analises.length
      : 0

    // 2. Total de transcrições analisadas
    const { count: totalTranscricoes } = await supabaseClient
      .from('analises')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'concluido')

    // 3. Performance por etapa
    const { data: etapasData } = await supabaseClient
      .from('etapas_notas')
      .select('etapa, nota')

    const etapasOrdem = ['conexao', 'investigacao', 'diagnostico', 'apresentacao', 'negociacao', 'fechamento', 'pos_venda']
    const etapasLabels: Record<string, string> = {
      conexao: 'Conexão',
      investigacao: 'Investigação',
      diagnostico: 'Diagnóstico',
      apresentacao: 'Apresentação',
      negociacao: 'Negociação',
      fechamento: 'Fechamento',
      pos_venda: 'Pós-venda',
    }

    let performanceEtapas = etapasOrdem.map(etapa => ({
      etapa,
      label: etapasLabels[etapa],
      media: 0,
    }))

    if (etapasData && etapasData.length > 0) {
      const agrupado: Record<string, number[]> = {}
      etapasData.forEach(item => {
        if (!agrupado[item.etapa]) agrupado[item.etapa] = []
        agrupado[item.etapa].push(item.nota)
      })

      performanceEtapas = etapasOrdem.map(etapa => ({
        etapa,
        label: etapasLabels[etapa],
        media: agrupado[etapa]
          ? Number((agrupado[etapa].reduce((a, b) => a + b, 0) / agrupado[etapa].length).toFixed(1))
          : 0,
      }))
    }

    // 4. Ranking de vendedores
    const { data: vendedores } = await supabaseClient
      .from('equipe_usuarios')
      .select(`
        id,
        nome,
        analises:analises(nota_geral)
      `)
      .eq('tipo', 'user')

    let rankingVendedores: Array<{
      id: string
      nome: string
      mediaGeral: number
      totalAnalises: number
    }> = []

    let melhorVendedor = null

    if (vendedores && vendedores.length > 0) {
      rankingVendedores = vendedores
        .map(v => {
          const analisesList = (v.analises as any[]) || []
          const notasValidas = analisesList.filter(a => a.nota_geral !== null)
          const totalAnalises = notasValidas.length
          const mediaGeral = totalAnalises > 0
            ? notasValidas.reduce((acc, a) => acc + (a.nota_geral || 0), 0) / totalAnalises
            : 0

          return {
            id: v.id,
            nome: v.nome,
            mediaGeral: Number(mediaGeral.toFixed(1)),
            totalAnalises,
          }
        })
        .sort((a, b) => b.mediaGeral - a.mediaGeral)

      if (rankingVendedores.length > 0 && rankingVendedores[0].mediaGeral > 0) {
        melhorVendedor = {
          nome: rankingVendedores[0].nome,
          media: rankingVendedores[0].mediaGeral,
        }
      }
    }

    return new Response(
      JSON.stringify({
        metrics: {
          notaMediaEquipe: Number(notaMediaEquipe.toFixed(1)),
          totalTranscricoes: totalTranscricoes || 0,
          melhorVendedor,
        },
        performanceEtapas,
        rankingVendedores,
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
        error: error.message,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    )
  }
})
