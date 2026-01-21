-- Migration: Adicionar colunas de notas e detalhes na tabela relatorios
-- Executar no SQL Editor do Supabase

-- Adicionar workspace_id
ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES workspaces(id);

-- Adicionar notas por etapa (E1 a E7)
ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS nota_boas_vindas NUMERIC(3,1);
ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS nota_identificacao NUMERIC(3,1);
ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS nota_historia NUMERIC(3,1);
ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS nota_pilares NUMERIC(3,1);
ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS nota_objecoes NUMERIC(3,1);
ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS nota_impacto NUMERIC(3,1);
ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS nota_proposta NUMERIC(3,1);

-- Nota média
ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS nota_media NUMERIC(4,2);

-- Campos de texto detalhado
ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS resumo_pontos_fortes TEXT;
ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS resumo_melhorias TEXT;
ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS texto_relatorio_completo TEXT;

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_relatorios_workspace ON relatorios(workspace_id);
CREATE INDEX IF NOT EXISTS idx_relatorios_nota_media ON relatorios(nota_media);

-- Verificar estrutura atualizada
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'relatorios'
ORDER BY ordinal_position;
