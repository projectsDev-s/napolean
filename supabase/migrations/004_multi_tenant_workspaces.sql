-- =====================================================
-- MIGRAÇÃO: Sistema Multi-Tenant (Workspaces)
-- =====================================================

-- 1. Criar tabela de Workspaces (Empresas)
CREATE TABLE IF NOT EXISTS workspaces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índices para workspaces
CREATE INDEX IF NOT EXISTS idx_workspaces_slug ON workspaces(slug);
CREATE INDEX IF NOT EXISTS idx_workspaces_status ON workspaces(status);

-- Trigger para updated_at
CREATE TRIGGER set_workspaces_updated_at
    BEFORE UPDATE ON workspaces
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- 2. Adicionar workspace_id na tabela users_profile
ALTER TABLE users_profile 
ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES workspaces(id) ON DELETE SET NULL;

-- Índice para workspace_id
CREATE INDEX IF NOT EXISTS idx_users_profile_workspace ON users_profile(workspace_id);

-- 3. Atualizar constraint de role para incluir master corretamente
-- (master não precisa de workspace_id, admin e user sim)

-- 4. Adicionar workspace_id nas tabelas operacionais
ALTER TABLE analises 
ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE;

ALTER TABLE agentes_config 
ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE;

-- Índices
CREATE INDEX IF NOT EXISTS idx_analises_workspace ON analises(workspace_id);
CREATE INDEX IF NOT EXISTS idx_agentes_config_workspace ON agentes_config(workspace_id);

-- 5. Habilitar RLS nas novas tabelas
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;

-- 6. Políticas RLS para workspaces

-- Master pode ver todos os workspaces
DROP POLICY IF EXISTS "master_view_all_workspaces" ON workspaces;
CREATE POLICY "master_view_all_workspaces" ON workspaces
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM users_profile 
            WHERE id = auth.uid() AND role = 'master'
        )
    );

-- Admin pode ver apenas seu workspace
DROP POLICY IF EXISTS "admin_view_own_workspace" ON workspaces;
CREATE POLICY "admin_view_own_workspace" ON workspaces
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM users_profile 
            WHERE id = auth.uid() 
            AND role = 'admin' 
            AND workspace_id = workspaces.id
        )
    );

-- 7. Atualizar políticas de users_profile para multi-tenant

-- Remover políticas antigas
DROP POLICY IF EXISTS "users_profile_select" ON users_profile;
DROP POLICY IF EXISTS "users_profile_insert" ON users_profile;
DROP POLICY IF EXISTS "users_profile_update" ON users_profile;
DROP POLICY IF EXISTS "users_profile_delete" ON users_profile;
DROP POLICY IF EXISTS "allow_all_users_profile" ON users_profile;

-- Master vê todos (exceto outros masters nas listagens de workspace)
CREATE POLICY "master_full_access" ON users_profile
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM users_profile up 
            WHERE up.id = auth.uid() AND up.role = 'master'
        )
    );

-- Admin vê usuários do seu workspace (exceto master)
CREATE POLICY "admin_view_workspace_users" ON users_profile
    FOR SELECT
    USING (
        -- Próprio perfil
        id = auth.uid()
        OR
        -- Usuários do mesmo workspace (exceto master)
        (
            EXISTS (
                SELECT 1 FROM users_profile up 
                WHERE up.id = auth.uid() 
                AND up.role = 'admin'
            )
            AND workspace_id = (
                SELECT workspace_id FROM users_profile WHERE id = auth.uid()
            )
            AND role != 'master'
        )
    );

-- User vê apenas seu próprio perfil
CREATE POLICY "user_view_own_profile" ON users_profile
    FOR SELECT
    USING (
        id = auth.uid()
        AND EXISTS (
            SELECT 1 FROM users_profile up 
            WHERE up.id = auth.uid() AND up.role = 'user'
        )
    );

-- 8. Atualizar políticas de analises para multi-tenant

DROP POLICY IF EXISTS "allow_all_analises" ON analises;

-- Master vê todas as análises
CREATE POLICY "master_view_all_analises" ON analises
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM users_profile 
            WHERE id = auth.uid() AND role = 'master'
        )
    );

-- Admin vê análises do seu workspace
CREATE POLICY "admin_view_workspace_analises" ON analises
    FOR ALL
    USING (
        workspace_id = (
            SELECT workspace_id FROM users_profile WHERE id = auth.uid()
        )
        AND EXISTS (
            SELECT 1 FROM users_profile 
            WHERE id = auth.uid() AND role IN ('admin')
        )
    );

-- User vê apenas suas próprias análises
CREATE POLICY "user_view_own_analises" ON analises
    FOR SELECT
    USING (
        usuario_id = auth.uid()
        AND EXISTS (
            SELECT 1 FROM users_profile 
            WHERE id = auth.uid() AND role = 'user'
        )
    );

-- User pode criar análises
CREATE POLICY "user_create_analises" ON analises
    FOR INSERT
    WITH CHECK (
        usuario_id = auth.uid()
    );

-- 9. Função para obter usuários do workspace (excluindo master)
CREATE OR REPLACE FUNCTION get_workspace_users(p_workspace_id UUID)
RETURNS TABLE (
    id UUID,
    name VARCHAR,
    email VARCHAR,
    phone VARCHAR,
    company_name VARCHAR,
    role VARCHAR,
    manager_id UUID,
    workspace_id UUID,
    created_at TIMESTAMPTZ
)
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        up.id, up.name, up.email, up.phone, 
        up.company_name, up.role, up.manager_id, 
        up.workspace_id, up.created_at
    FROM users_profile up
    WHERE up.workspace_id = p_workspace_id
    AND up.role != 'master'
    ORDER BY up.name;
END;
$$ LANGUAGE plpgsql;

-- 10. Função para verificar se usuário é master
CREATE OR REPLACE FUNCTION is_master()
RETURNS BOOLEAN
SECURITY DEFINER
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM users_profile 
        WHERE id = auth.uid() AND role = 'master'
    );
END;
$$ LANGUAGE plpgsql;

-- 11. Comentários
COMMENT ON TABLE workspaces IS 'Empresas/Tenants do sistema multi-tenant';
COMMENT ON COLUMN users_profile.workspace_id IS 'Workspace ao qual o usuário pertence (null para master)';
