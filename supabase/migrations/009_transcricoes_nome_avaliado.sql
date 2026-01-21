-- =====================================================
-- Adicionar nome do avaliado em transcricoes
-- =====================================================

ALTER TABLE transcricoes
  ADD COLUMN IF NOT EXISTS nome_avaliado TEXT;

CREATE INDEX IF NOT EXISTS idx_transcricoes_nome_avaliado
  ON transcricoes (nome_avaliado);
