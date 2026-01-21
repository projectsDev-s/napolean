// Supabase Edge Function: delete-user
// Deleta usuário do sistema (apenas master)

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface DeleteUserRequest {
  user_id: string
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders })
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    )

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      throw new Error('Token de autorização não fornecido')
    }

    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: { Authorization: authHeader },
        },
      }
    )

    const { data: { user: currentUser }, error: authError } = await supabaseClient.auth.getUser()
    if (authError || !currentUser) {
      throw new Error('Usuário não autenticado')
    }

    const { data: currentProfile } = await supabaseClient
      .from('users_profile')
      .select('role')
      .eq('id', currentUser.id)
      .single()

    if (!currentProfile || currentProfile.role !== 'master') {
      throw new Error('Apenas master pode deletar usuários')
    }

    const body: DeleteUserRequest = await req.json()

    if (!body.user_id) {
      throw new Error('user_id é obrigatório')
    }

    if (body.user_id === currentUser.id) {
      throw new Error('Não é possível deletar a si mesmo')
    }

    // Verificar se usuário existe
    const { data: targetUser } = await supabaseAdmin
      .from('users_profile')
      .select('id, name, role')
      .eq('id', body.user_id)
      .single()

    if (!targetUser) {
      throw new Error('Usuário não encontrado')
    }

    // Verificar se tem membros vinculados (se for admin/master)
    if (['admin', 'master'].includes(targetUser.role)) {
      const { count } = await supabaseAdmin
        .from('users_profile')
        .select('*', { count: 'exact', head: true })
        .eq('manager_id', body.user_id)

      if (count && count > 0) {
        throw new Error(`Este gestor possui ${count} membro(s) vinculado(s). Reatribua-os antes de deletar.`)
      }
    }

    // Deletar do Auth (isso também deleta o profile por CASCADE)
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(body.user_id)

    if (deleteError) {
      throw new Error(`Erro ao deletar: ${deleteError.message}`)
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Usuário ${targetUser.name} deletado com sucesso`,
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
        status: 400,
      }
    )
  }
})
