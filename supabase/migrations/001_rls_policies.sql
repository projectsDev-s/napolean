-- ============================================
-- NAPOLIA - Políticas RLS (executar DEPOIS do setup)
-- Execute este script APÓS o 000_complete_setup.sql
-- ============================================

-- Remover políticas simples
DROP POLICY IF EXISTS "users_profile_all" ON users_profile;
DROP POLICY IF EXISTS "agentes_config_all" ON agentes_config;
DROP POLICY IF EXISTS "analises_all" ON analises;
DROP POLICY IF EXISTS "etapas_notas_all" ON etapas_notas;
DROP POLICY IF EXISTS "transcricoes_all" ON transcricoes;
DROP POLICY IF EXISTS "relatorios_all" ON relatorios;

-- ============================================
-- POLÍTICAS - users_profile
-- ============================================
CREATE POLICY "users_profile_select" ON users_profile
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM users_profile up WHERE up.id = auth.uid() AND up.role = 'master')
        OR (
            EXISTS (SELECT 1 FROM users_profile up WHERE up.id = auth.uid() AND up.role = 'admin')
            AND (id = auth.uid() OR manager_id = auth.uid())
        )
        OR id = auth.uid()
    );

CREATE POLICY "users_profile_insert" ON users_profile
    FOR INSERT WITH CHECK (
        EXISTS (SELECT 1 FROM users_profile up WHERE up.id = auth.uid() AND up.role = 'master')
        OR (
            EXISTS (SELECT 1 FROM users_profile up WHERE up.id = auth.uid() AND up.role = 'admin')
            AND role = 'user' AND manager_id = auth.uid()
        )
        OR id = auth.uid()
    );

CREATE POLICY "users_profile_update" ON users_profile
    FOR UPDATE USING (
        EXISTS (SELECT 1 FROM users_profile up WHERE up.id = auth.uid() AND up.role = 'master')
        OR (
            EXISTS (SELECT 1 FROM users_profile up WHERE up.id = auth.uid() AND up.role = 'admin')
            AND (id = auth.uid() OR manager_id = auth.uid())
        )
        OR id = auth.uid()
    );

CREATE POLICY "users_profile_delete" ON users_profile
    FOR DELETE USING (
        EXISTS (SELECT 1 FROM users_profile up WHERE up.id = auth.uid() AND up.role = 'master')
        AND id != auth.uid()
    );

-- ============================================
-- POLÍTICAS - agentes_config
-- ============================================
CREATE POLICY "agentes_config_all" ON agentes_config
    FOR ALL USING (
        EXISTS (SELECT 1 FROM users_profile up WHERE up.id = auth.uid() AND up.role IN ('master', 'admin'))
    );

-- ============================================
-- POLÍTICAS - analises
-- ============================================
CREATE POLICY "analises_select" ON analises
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM users_profile up WHERE up.id = auth.uid() AND up.role = 'master')
        OR (
            EXISTS (SELECT 1 FROM users_profile up WHERE up.id = auth.uid() AND up.role = 'admin')
            AND (
                usuario_id = auth.uid()
                OR usuario_id IN (SELECT id FROM users_profile WHERE manager_id = auth.uid())
            )
        )
        OR usuario_id = auth.uid()
    );

CREATE POLICY "analises_insert" ON analises
    FOR INSERT WITH CHECK (usuario_id = auth.uid());

CREATE POLICY "analises_update" ON analises
    FOR UPDATE USING (
        EXISTS (SELECT 1 FROM users_profile up WHERE up.id = auth.uid() AND up.role IN ('master', 'admin'))
    );

-- ============================================
-- POLÍTICAS - etapas_notas
-- ============================================
CREATE POLICY "etapas_notas_select" ON etapas_notas
    FOR SELECT USING (
        analise_id IN (SELECT id FROM analises)
    );

CREATE POLICY "etapas_notas_insert" ON etapas_notas
    FOR INSERT WITH CHECK (
        EXISTS (SELECT 1 FROM users_profile up WHERE up.id = auth.uid() AND up.role IN ('master', 'admin'))
    );

-- ============================================
-- POLÍTICAS - transcricoes
-- ============================================
CREATE POLICY "transcricoes_select" ON transcricoes
    FOR SELECT USING (
        analise_id IN (SELECT id FROM analises)
    );

CREATE POLICY "transcricoes_insert" ON transcricoes
    FOR INSERT WITH CHECK (
        EXISTS (SELECT 1 FROM users_profile up WHERE up.id = auth.uid() AND up.role IN ('master', 'admin'))
    );

-- ============================================
-- POLÍTICAS - relatorios
-- ============================================
CREATE POLICY "relatorios_select" ON relatorios
    FOR SELECT USING (
        analise_id IN (SELECT id FROM analises)
    );

CREATE POLICY "relatorios_insert" ON relatorios
    FOR INSERT WITH CHECK (
        EXISTS (SELECT 1 FROM users_profile up WHERE up.id = auth.uid() AND up.role IN ('master', 'admin'))
    );

SELECT 'Políticas RLS aplicadas com sucesso!' as resultado;
