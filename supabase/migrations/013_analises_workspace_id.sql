-- Migration: Adicionar workspace_id na tabela analises
-- Para suporte multi-tenant

-- Adicionar coluna workspace_id
ALTER TABLE analises
ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES workspaces(id);

-- Criar índice para performance
CREATE INDEX IF NOT EXISTS idx_analises_workspace_id ON analises(workspace_id);
