// Supabase Edge Function: create-user
// Cria um novo usuário no sistema (Auth + Profile)

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface CreateUserRequest {
  name: string
  email: string
  password: string
  phone?: string
  role: 'admin' | 'user'
  manager_id?: string
  workspace_id?: string
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders })
  }

  try {
    // Criar cliente admin (com service role key)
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

    // Criar cliente com token do usuário logado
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

    // Verificar usuário logado
    const { data: { user: currentUser }, error: authError } = await supabaseClient.auth.getUser()
    if (authError || !currentUser) {
      throw new Error('Usuário não autenticado')
    }

    // Obter perfil do usuário logado
    const { data: currentProfile, error: profileError } = await supabaseClient
      .from('users_profile')
      .select('role')
      .eq('id', currentUser.id)
      .single()

    if (profileError || !currentProfile) {
      throw new Error('Perfil não encontrado')
    }

    // Verificar permissão
    if (!['master', 'admin'].includes(currentProfile.role)) {
      throw new Error('Sem permissão para criar usuários')
    }

    const body: CreateUserRequest = await req.json()

    // Validações
    if (!body.name || !body.email || !body.password || !body.role) {
      throw new Error('Campos obrigatórios: name, email, password, role')
    }

    // Admin só pode criar users
    if (currentProfile.role === 'admin' && body.role !== 'user') {
      throw new Error('Gestores só podem criar colaboradores (users)')
    }

    // Validar workspace_id para admin e user
    if (!body.workspace_id && body.role !== 'master') {
      throw new Error('workspace_id é obrigatório para admin e user')
    }

    // Verificar se workspace existe (se fornecido)
    if (body.workspace_id) {
      const { data: workspace, error: workspaceError } = await supabaseAdmin
        .from('workspaces')
        .select('id, status')
        .eq('id', body.workspace_id)
        .single()

      if (workspaceError || !workspace) {
        throw new Error('Workspace não encontrado')
      }

      if (workspace.status !== 'active') {
        throw new Error('Workspace não está ativo')
      }
    }

    // User deve ter manager_id
    if (body.role === 'user' && !body.manager_id) {
      // Se admin está criando, usa seu próprio ID como manager
      if (currentProfile.role === 'admin') {
        body.manager_id = currentUser.id
      } else {
        throw new Error('Colaboradores devem ter um gestor vinculado')
      }
    }

    // Verificar se manager_id é válido (admin ou master)
    if (body.manager_id) {
      const { data: manager, error: managerError } = await supabaseAdmin
        .from('users_profile')
        .select('role, workspace_id')
        .eq('id', body.manager_id)
        .single()

      if (managerError || !manager || !['master', 'admin'].includes(manager.role)) {
        throw new Error('Gestor inválido')
      }

      // Se não for master, gestor deve ser do mesmo workspace
      if (manager.role === 'admin' && manager.workspace_id !== body.workspace_id) {
        throw new Error('Gestor deve pertencer ao mesmo workspace')
      }
    }

    // 1. Criar usuário no Auth
    const { data: authData, error: createAuthError } = await supabaseAdmin.auth.admin.createUser({
      email: body.email,
      password: body.password,
      email_confirm: true, // Confirma email automaticamente
      user_metadata: {
        name: body.name,
        role: body.role,
      },
    })

    if (createAuthError) {
      throw new Error(`Erro ao criar usuário no Auth: ${createAuthError.message}`)
    }

    if (!authData.user) {
      throw new Error('Falha ao criar usuário')
    }

    // 2. Criar perfil do usuário
    const { data: profile, error: createProfileError } = await supabaseAdmin
      .from('users_profile')
      .insert({
        id: authData.user.id,
        name: body.name,
        email: body.email,
        phone: body.phone,
        role: body.role,
        manager_id: body.manager_id,
        workspace_id: body.workspace_id,
      })
      .select()
      .single()

    if (createProfileError) {
      // Rollback: deletar usuário do Auth se falhar ao criar perfil
      await supabaseAdmin.auth.admin.deleteUser(authData.user.id)
      throw new Error(`Erro ao criar perfil: ${createProfileError.message}`)
    }

    return new Response(
      JSON.stringify({
        success: true,
        user: {
          id: profile.id,
          name: profile.name,
          email: profile.email,
          role: profile.role,
        },
        message: 'Usuário criado com sucesso',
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
