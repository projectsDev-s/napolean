// Supabase Edge Function: update-user
// Atualiza perfil de usuário (com validação de permissões)

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface UpdateUserRequest {
  user_id: string
  name?: string
  phone?: string
  password?: string  // Nova senha (opcional)
  role?: 'master' | 'admin' | 'user'
  manager_id?: string | null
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

    if (!currentProfile) {
      throw new Error('Perfil não encontrado')
    }

    const body: UpdateUserRequest = await req.json()

    if (!body.user_id) {
      throw new Error('user_id é obrigatório')
    }

    // Buscar usuário alvo
    const { data: targetUser, error: targetError } = await supabaseAdmin
      .from('users_profile')
      .select('*')
      .eq('id', body.user_id)
      .single()

    if (targetError || !targetUser) {
      throw new Error('Usuário não encontrado')
    }

    // Verificar permissões
    const canEdit = 
      currentProfile.role === 'master' || // Master pode tudo
      body.user_id === currentUser.id || // Pode editar a si mesmo
      (currentProfile.role === 'admin' && targetUser.manager_id === currentUser.id) // Admin pode editar sua equipe

    if (!canEdit) {
      throw new Error('Sem permissão para editar este usuário')
    }

    // Restrições de alteração de role
    if (body.role) {
      // Apenas master pode alterar roles
      if (currentProfile.role !== 'master') {
        throw new Error('Apenas master pode alterar o tipo de usuário')
      }

      // Validar manager_id se mudar para user
      if (body.role === 'user' && !body.manager_id && !targetUser.manager_id) {
        throw new Error('Colaboradores devem ter um gestor')
      }
    }

    // Preparar dados para update do perfil
    const updateData: Record<string, unknown> = {}
    if (body.name !== undefined) updateData.name = body.name
    if (body.phone !== undefined) updateData.phone = body.phone
    
    // Campos restritos (apenas master)
    if (currentProfile.role === 'master') {
      if (body.role !== undefined) updateData.role = body.role
      if (body.manager_id !== undefined) updateData.manager_id = body.manager_id
    }

    // Preparar dados para update do Auth (senha)
    const authUpdateData: Record<string, unknown> = {}
    
    // Atualizar senha se fornecida (mínimo 6 caracteres)
    if (body.password && body.password.length > 0) {
      if (body.password.length < 6) {
        throw new Error('A senha deve ter pelo menos 6 caracteres')
      }
      authUpdateData.password = body.password
    }

    // Verificar se há algo para atualizar
    const hasProfileUpdate = Object.keys(updateData).length > 0
    const hasAuthUpdate = Object.keys(authUpdateData).length > 0

    if (!hasProfileUpdate && !hasAuthUpdate) {
      throw new Error('Nenhum campo para atualizar')
    }

    let updated = targetUser

    // Atualizar perfil se necessário
    if (hasProfileUpdate) {
      const { data: profileUpdated, error: updateError } = await supabaseAdmin
        .from('users_profile')
        .update(updateData)
        .eq('id', body.user_id)
        .select()
        .single()

      if (updateError) {
        throw new Error(`Erro ao atualizar: ${updateError.message}`)
      }
      updated = profileUpdated
    }

    // Atualizar Auth (nome e/ou senha)
    if (body.name) {
      authUpdateData.user_metadata = { name: body.name, role: updated.role }
    }
    
    if (Object.keys(authUpdateData).length > 0) {
      const { error: authUpdateError } = await supabaseAdmin.auth.admin.updateUserById(
        body.user_id, 
        authUpdateData
      )
      
      if (authUpdateError) {
        throw new Error(`Erro ao atualizar autenticação: ${authUpdateError.message}`)
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        user: updated,
        message: 'Usuário atualizado com sucesso',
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
