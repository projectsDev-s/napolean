-- =====================================================
-- MIGRAÇÃO: Correção de RLS users_profile (sem recursão)
-- =====================================================

-- 1. Remover políticas antigas relacionadas
DROP POLICY IF EXISTS "users_profile_all" ON users_profile;
DROP POLICY IF EXISTS "admin_view_workspace_users" ON users_profile;
DROP POLICY IF EXISTS "master_full_access" ON users_profile;
DROP POLICY IF EXISTS "users_can_read_own_profile" ON users_profile;
DROP POLICY IF EXISTS "users_can_update_own_profile" ON users_profile;

-- 2. Funções SECURITY DEFINER (evitam recursão)
CREATE OR REPLACE FUNCTION get_user_role(user_id UUID)
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT role FROM users_profile WHERE id = user_id;
$$;

CREATE OR REPLACE FUNCTION get_user_workspace_id(user_id UUID)
RETURNS UUID
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT workspace_id FROM users_profile WHERE id = user_id;
$$;

-- 3. Políticas essenciais
-- Usuário autenticado pode ler o próprio perfil (necessário para login)
CREATE POLICY "users_can_read_own_profile" ON users_profile
  FOR SELECT
  USING (id = auth.uid());

-- Usuário pode atualizar o próprio perfil (campos básicos)
CREATE POLICY "users_can_update_own_profile" ON users_profile
  FOR UPDATE
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Master pode tudo
CREATE POLICY "master_full_access" ON users_profile
  FOR ALL
  USING (get_user_role(auth.uid()) = 'master')
  WITH CHECK (get_user_role(auth.uid()) = 'master');

-- Admin pode ver usuários do mesmo workspace (exceto master)
CREATE POLICY "admin_view_workspace_users" ON users_profile
  FOR SELECT
  USING (
    get_user_role(auth.uid()) = 'admin'
    AND workspace_id = get_user_workspace_id(auth.uid())
    AND role <> 'master'
  );

-- 4. Garantir RLS ativo
ALTER TABLE users_profile ENABLE ROW LEVEL SECURITY;

COMMENT ON FUNCTION get_user_workspace_id IS 'Retorna workspace_id do usuário (SECURITY DEFINER) para uso em RLS';
