-- Migration: Adicionar usuario_avaliado_id na tabela transcricoes
-- Isso permite relacionar o avaliado por ID (chave única) em vez de nome (pode ter duplicados)

-- Adicionar coluna usuario_avaliado_id
ALTER TABLE transcricoes 
ADD COLUMN IF NOT EXISTS usuario_avaliado_id UUID REFERENCES users_profile(id);

-- Criar índice para performance
CREATE INDEX IF NOT EXISTS idx_transcricoes_usuario_avaliado ON transcricoes(usuario_avaliado_id);

-- Comentário explicativo
COMMENT ON COLUMN transcricoes.usuario_avaliado_id IS 'ID do usuário que foi avaliado (referência ao users_profile)';
COMMENT ON COLUMN transcricoes.nome_avaliado IS 'DEPRECADO: Use usuario_avaliado_id. Mantido para compatibilidade com dados antigos.';

-- Tentar popular usuario_avaliado_id a partir de nome_avaliado existente
-- Isso faz match pelo nome (pode não funcionar 100% se houver nomes duplicados)
DO $$
BEGIN
  UPDATE transcricoes t
  SET usuario_avaliado_id = (
    SELECT up.id 
    FROM users_profile up 
    WHERE up.name = t.nome_avaliado
    LIMIT 1
  )
  WHERE t.usuario_avaliado_id IS NULL 
    AND t.nome_avaliado IS NOT NULL;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Não foi possível popular usuario_avaliado_id automaticamente: %', SQLERRM;
END $$;
