-- =====================================================
-- WEBHOOK CONFIG (GLOBAL)
-- =====================================================

CREATE TABLE IF NOT EXISTS webhook_config (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS webhook_config_updated_at ON webhook_config;
CREATE TRIGGER webhook_config_updated_at
  BEFORE UPDATE ON webhook_config
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE webhook_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "master_full_access_webhook_config" ON webhook_config;
CREATE POLICY "master_full_access_webhook_config" ON webhook_config
  FOR ALL
  USING (get_user_role(auth.uid()) = 'master')
  WITH CHECK (get_user_role(auth.uid()) = 'master');
