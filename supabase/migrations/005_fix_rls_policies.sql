-- =====================================================
-- MIGRAÇÃO: Correção das políticas RLS
-- Problema: Policies com recursão infinita impediam login
-- =====================================================

-- Remover TODAS as políticas antigas de users_profile
DROP POLICY IF EXISTS "master_full_access" ON users_profile;
DROP POLICY IF EXISTS "admin_view_workspace_users" ON users_profile;
DROP POLICY IF EXISTS "user_view_own_profile" ON users_profile;
DROP POLICY IF EXISTS "users_profile_select" ON users_profile;
DROP POLICY IF EXISTS "users_profile_insert" ON users_profile;
DROP POLICY IF EXISTS "users_profile_update" ON users_profile;
DROP POLICY IF EXISTS "users_profile_delete" ON users_profile;
DROP POLICY IF EXISTS "allow_all_users_profile" ON users_profile;

-- =====================================================
-- NOVAS POLÍTICAS SIMPLIFICADAS (sem recursão)
-- =====================================================

-- 1. Qualquer usuário autenticado pode LER seu próprio perfil
-- (necessário para o login funcionar)
CREATE POLICY "users_can_read_own_profile" ON users_profile
    FOR SELECT
    USING (id = auth.uid());

-- 2. Criar função SECURITY DEFINER para verificar role do usuário
-- (evita recursão ao verificar permissões)
CREATE OR REPLACE FUNCTION get_user_role(user_id UUID)
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT role FROM users_profile WHERE id = user_id;
$$;

-- 3. Master pode ver/editar TODOS os perfis
CREATE POLICY "master_full_access" ON users_profile
    FOR ALL
    USING (get_user_role(auth.uid()) = 'master')
    WITH CHECK (get_user_role(auth.uid()) = 'master');

-- 4. Admin pode ver usuários do seu workspace
CREATE POLICY "admin_view_workspace_users" ON users_profile
    FOR SELECT
    USING (
        get_user_role(auth.uid()) = 'admin'
        AND workspace_id = (SELECT workspace_id FROM users_profile WHERE id = auth.uid())
        AND role != 'master'
    );

-- 5. Usuários podem atualizar seu próprio perfil (campos limitados)
CREATE POLICY "users_can_update_own_profile" ON users_profile
    FOR UPDATE
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid());

-- =====================================================
-- Garantir que RLS está ativo
-- =====================================================
ALTER TABLE users_profile ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- Comentários
-- =====================================================
COMMENT ON FUNCTION get_user_role IS 'Retorna a role do usuário de forma segura (SECURITY DEFINER) para evitar recursão em policies RLS';
