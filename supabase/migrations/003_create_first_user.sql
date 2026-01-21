-- ============================================
-- NAPOLIA - Criar Primeiro Usuário Master
-- ============================================
-- 
-- INSTRUÇÕES:
-- 
-- 1. Primeiro, vá em Authentication > Users > Add user
--    - Email: admin@napolia.com
--    - Password: escolha uma senha segura
--    - Marque "Auto Confirm User"
--    - Clique em "Create user"
-- 
-- 2. Copie o "User UID" do usuário criado
-- 
-- 3. Substitua 'SEU-USER-UID-AQUI' abaixo pelo UID copiado
-- 
-- 4. Execute este script
-- ============================================

-- Substitua o UID abaixo pelo UID real do usuário criado no Auth
INSERT INTO users_profile (id, name, email, role, company_name)
VALUES (
    'SEU-USER-UID-AQUI'::uuid,  -- ← SUBSTITUA PELO UID DO AUTH
    'Administrador Master',
    'admin@napolia.com',
    'master',
    'Napolia'
)
ON CONFLICT (email) DO UPDATE SET
    name = EXCLUDED.name,
    role = EXCLUDED.role,
    company_name = EXCLUDED.company_name;

SELECT 'Usuário master criado com sucesso!' as status;
