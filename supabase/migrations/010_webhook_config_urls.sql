-- Migration: Adicionar URLs separadas para RAG e Análise
-- Tabela: webhook_config

-- Adicionar coluna url_rag
ALTER TABLE webhook_config
ADD COLUMN IF NOT EXISTS url_rag TEXT;

-- Adicionar coluna url_analise
ALTER TABLE webhook_config
ADD COLUMN IF NOT EXISTS url_analise TEXT;

-- Migrar dados da coluna url para url_rag (se existir)
UPDATE webhook_config
SET url_rag = url
WHERE url IS NOT NULL AND url_rag IS NULL;
