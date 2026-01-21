-- ============================================
-- NAPOLIA - Setup Completo (VERSÃO CORRIGIDA)
-- Execute este script no SQL Editor do Supabase
-- ============================================

-- Habilitar extensões
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- 1. FUNÇÃO para updated_at
-- ============================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- ============================================
-- 2. TABELAS (sem foreign keys complexas primeiro)
-- ============================================

-- users_profile
CREATE TABLE IF NOT EXISTS users_profile (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    phone VARCHAR(50),
    company_name VARCHAR(255),
    role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('master', 'admin', 'user')),
    manager_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Adicionar FK de manager_id separadamente
ALTER TABLE users_profile 
    DROP CONSTRAINT IF EXISTS users_profile_manager_id_fkey;
ALTER TABLE users_profile 
    ADD CONSTRAINT users_profile_manager_id_fkey 
    FOREIGN KEY (manager_id) REFERENCES users_profile(id) ON DELETE SET NULL;

-- agentes_config
CREATE TABLE IF NOT EXISTS agentes_config (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    workspace_id VARCHAR(100) NOT NULL UNIQUE,
    openai_api_key TEXT,
    base_conhecimento TEXT,
    script_agente TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- analises
CREATE TABLE IF NOT EXISTS analises (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    usuario_id UUID NOT NULL REFERENCES users_profile(id) ON DELETE CASCADE,
    arquivo_nome VARCHAR(500) NOT NULL,
    arquivo_tipo VARCHAR(20) NOT NULL CHECK (arquivo_tipo IN ('audio', 'texto', 'transcricao')),
    arquivo_url TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'processando', 'concluido', 'erro')),
    nota_geral DECIMAL(3,1) CHECK (nota_geral >= 0 AND nota_geral <= 10),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- etapas_notas
CREATE TABLE IF NOT EXISTS etapas_notas (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    analise_id UUID NOT NULL REFERENCES analises(id) ON DELETE CASCADE,
    etapa VARCHAR(20) NOT NULL CHECK (etapa IN (
        'conexao', 'investigacao', 'diagnostico', 
        'apresentacao', 'negociacao', 'fechamento', 'pos_venda'
    )),
    nota DECIMAL(3,1) NOT NULL CHECK (nota >= 0 AND nota <= 10),
    observacoes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(analise_id, etapa)
);

-- transcricoes
CREATE TABLE IF NOT EXISTS transcricoes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    analise_id UUID NOT NULL REFERENCES analises(id) ON DELETE CASCADE UNIQUE,
    conteudo TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- relatorios
CREATE TABLE IF NOT EXISTS relatorios (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    analise_id UUID NOT NULL REFERENCES analises(id) ON DELETE CASCADE UNIQUE,
    conteudo TEXT NOT NULL,
    resumo TEXT,
    pontos_fortes TEXT[],
    pontos_melhoria TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- 3. ÍNDICES
-- ============================================
CREATE INDEX IF NOT EXISTS idx_users_profile_role ON users_profile(role);
CREATE INDEX IF NOT EXISTS idx_users_profile_manager ON users_profile(manager_id);
CREATE INDEX IF NOT EXISTS idx_agentes_config_workspace ON agentes_config(workspace_id);
CREATE INDEX IF NOT EXISTS idx_analises_usuario ON analises(usuario_id);
CREATE INDEX IF NOT EXISTS idx_analises_status ON analises(status);
CREATE INDEX IF NOT EXISTS idx_etapas_notas_analise ON etapas_notas(analise_id);
CREATE INDEX IF NOT EXISTS idx_transcricoes_analise ON transcricoes(analise_id);
CREATE INDEX IF NOT EXISTS idx_relatorios_analise ON relatorios(analise_id);

-- ============================================
-- 4. TRIGGERS
-- ============================================
DROP TRIGGER IF EXISTS update_users_profile_updated_at ON users_profile;
CREATE TRIGGER update_users_profile_updated_at
    BEFORE UPDATE ON users_profile
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_agentes_config_updated_at ON agentes_config;
CREATE TRIGGER update_agentes_config_updated_at
    BEFORE UPDATE ON agentes_config
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_analises_updated_at ON analises;
CREATE TRIGGER update_analises_updated_at
    BEFORE UPDATE ON analises
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- 5. ROW LEVEL SECURITY
-- ============================================
ALTER TABLE users_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE agentes_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE analises ENABLE ROW LEVEL SECURITY;
ALTER TABLE etapas_notas ENABLE ROW LEVEL SECURITY;
ALTER TABLE transcricoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE relatorios ENABLE ROW LEVEL SECURITY;

-- ============================================
-- 6. POLÍTICAS SIMPLES (sem subqueries complexas)
-- ============================================

-- Limpar políticas antigas
DROP POLICY IF EXISTS "users_profile_all" ON users_profile;
DROP POLICY IF EXISTS "agentes_config_all" ON agentes_config;
DROP POLICY IF EXISTS "analises_all" ON analises;
DROP POLICY IF EXISTS "etapas_notas_all" ON etapas_notas;
DROP POLICY IF EXISTS "transcricoes_all" ON transcricoes;
DROP POLICY IF EXISTS "relatorios_all" ON relatorios;

-- Políticas públicas para desenvolvimento (simplificadas)
-- IMPORTANTE: Ajustar para produção!
CREATE POLICY "users_profile_all" ON users_profile FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "agentes_config_all" ON agentes_config FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "analises_all" ON analises FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "etapas_notas_all" ON etapas_notas FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "transcricoes_all" ON transcricoes FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "relatorios_all" ON relatorios FOR ALL USING (true) WITH CHECK (true);

-- ============================================
-- 7. FUNÇÕES AUXILIARES
-- ============================================
CREATE OR REPLACE FUNCTION get_current_user_profile()
RETURNS TABLE (
    id UUID,
    name VARCHAR,
    email VARCHAR,
    phone VARCHAR,
    company_name VARCHAR,
    role VARCHAR,
    manager_id UUID
) 
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT 
        up.id,
        up.name,
        up.email,
        up.phone,
        up.company_name,
        up.role,
        up.manager_id
    FROM users_profile up
    WHERE up.id = auth.uid();
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION get_team_members()
RETURNS TABLE (
    id UUID,
    name VARCHAR,
    email VARCHAR,
    phone VARCHAR,
    company_name VARCHAR,
    role VARCHAR,
    manager_id UUID,
    created_at TIMESTAMPTZ
)
SECURITY DEFINER
AS $$
DECLARE
    current_role VARCHAR;
BEGIN
    SELECT up.role INTO current_role
    FROM users_profile up
    WHERE up.id = auth.uid();

    IF current_role = 'master' THEN
        RETURN QUERY
        SELECT up.id, up.name, up.email, up.phone, 
               up.company_name, up.role, up.manager_id, up.created_at
        FROM users_profile up
        ORDER BY up.name;
    ELSIF current_role = 'admin' THEN
        RETURN QUERY
        SELECT up.id, up.name, up.email, up.phone, 
               up.company_name, up.role, up.manager_id, up.created_at
        FROM users_profile up
        WHERE up.id = auth.uid() OR up.manager_id = auth.uid()
        ORDER BY up.name;
    ELSE
        RETURN QUERY
        SELECT up.id, up.name, up.email, up.phone, 
               up.company_name, up.role, up.manager_id, up.created_at
        FROM users_profile up
        WHERE up.id = auth.uid();
    END IF;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- 8. DADOS INICIAIS
-- ============================================
INSERT INTO agentes_config (workspace_id)
VALUES ('default')
ON CONFLICT (workspace_id) DO NOTHING;

-- ============================================
-- FIM - Setup básico completo!
-- ============================================
SELECT 'Setup completo! Agora crie o usuário master.' as resultado;
