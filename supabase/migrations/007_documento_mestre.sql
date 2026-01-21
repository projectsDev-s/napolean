-- =====================================================
-- DOCUMENTO MESTRE (GLOBAL)
-- =====================================================

-- Tabela para o documento mestre usado em todas as empresas
CREATE TABLE IF NOT EXISTS documento_mestre (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  arquivo_nome TEXT,
  conteudo TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Trigger de updated_at
DROP TRIGGER IF EXISTS documento_mestre_updated_at ON documento_mestre;
CREATE TRIGGER documento_mestre_updated_at
  BEFORE UPDATE ON documento_mestre
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- RLS
ALTER TABLE documento_mestre ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "master_full_access_documento_mestre" ON documento_mestre;
CREATE POLICY "master_full_access_documento_mestre" ON documento_mestre
  FOR ALL
  USING (get_user_role(auth.uid()) = 'master')
  WITH CHECK (get_user_role(auth.uid()) = 'master');
