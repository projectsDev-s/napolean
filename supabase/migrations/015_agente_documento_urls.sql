-- Migration: Adicionar colunas de URL para arquivos no agentes_config e documento_mestre

-- Adicionar colunas de URL e nome do arquivo em agentes_config
ALTER TABLE agentes_config ADD COLUMN IF NOT EXISTS base_conhecimento_url TEXT;
ALTER TABLE agentes_config ADD COLUMN IF NOT EXISTS base_conhecimento_nome TEXT;
ALTER TABLE agentes_config ADD COLUMN IF NOT EXISTS script_agente_url TEXT;
ALTER TABLE agentes_config ADD COLUMN IF NOT EXISTS script_agente_nome TEXT;

-- Adicionar coluna de URL em documento_mestre
ALTER TABLE documento_mestre ADD COLUMN IF NOT EXISTS arquivo_url TEXT;
