-- Migration: Permitir leitura de webhook_config para todos os usuários autenticados
-- Mantém escrita apenas para master

-- Remover política existente
DROP POLICY IF EXISTS "master_full_access_webhook_config" ON webhook_config;

-- Política de leitura para todos autenticados
CREATE POLICY "authenticated_read_webhook_config" ON webhook_config
  FOR SELECT
  USING (auth.role() = 'authenticated');

-- Política de escrita apenas para master
CREATE POLICY "master_write_webhook_config" ON webhook_config
  FOR ALL
  USING (get_user_role(auth.uid()) = 'master')
  WITH CHECK (get_user_role(auth.uid()) = 'master');
