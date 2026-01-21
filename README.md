# 🎯 Napolia — Sistema de Análise de Performance Comercial

Sistema web moderno para análise de performance de vendas, integrado com Supabase e preparado para execução de lógicas via n8n.

![Napolia Dashboard](https://via.placeholder.com/800x400?text=Napolia+Dashboard)

## 🚀 Stack Tecnológica

- **Frontend**: React 18 + TypeScript + Vite
- **Estilização**: Tailwind CSS
- **Gráficos**: Recharts
- **Ícones**: Lucide React
- **Backend**: Supabase (PostgreSQL + Edge Functions)
- **Processamento de IA**: n8n (via webhooks)

## 📦 Instalação

### 1. Clone e instale as dependências

```bash
# Instalar dependências
npm install
```

### 2. Configure o Supabase

#### 2.1. Crie um projeto no Supabase
1. Acesse [supabase.com](https://supabase.com)
2. Crie um novo projeto
3. Anote as credenciais (Project URL e Anon Key)

#### 2.2. Configure as variáveis de ambiente

Crie um arquivo `.env` na raiz do projeto:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-anon-key-aqui
```

#### 2.3. Execute as migrations do banco

No SQL Editor do Supabase, execute o conteúdo do arquivo:
```
supabase/migrations/001_initial_schema.sql
```

#### 2.4. Configure o Storage

No Supabase Dashboard, crie um bucket chamado `analises`:
1. Vá em Storage > New Bucket
2. Nome: `analises`
3. Marque como público

### 3. Deploy das Edge Functions (opcional)

```bash
# Instale o Supabase CLI
npm install -g supabase

# Login
supabase login

# Link ao projeto
supabase link --project-ref seu-project-ref

# Deploy das functions
supabase functions deploy upload-analise
supabase functions deploy callback-analise
supabase functions deploy dashboard-metrics
```

### 4. Inicie o servidor de desenvolvimento

```bash
npm run dev
```

Acesse: [http://localhost:5173](http://localhost:5173)

## 📂 Estrutura do Projeto

```
napolia/
├── public/
│   └── favicon.svg
├── src/
│   ├── components/
│   │   └── Layout/
│   │       ├── Layout.tsx
│   │       └── Sidebar.tsx
│   ├── contexts/
│   │   └── ThemeContext.tsx
│   ├── lib/
│   │   └── supabase.ts
│   ├── pages/
│   │   ├── Dashboard.tsx
│   │   ├── AgenteIA.tsx
│   │   ├── Equipe.tsx
│   │   └── NovaAnalise.tsx
│   ├── services/
│   │   ├── agente.service.ts
│   │   ├── analises.service.ts
│   │   └── usuarios.service.ts
│   ├── types/
│   │   └── database.ts
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── supabase/
│   ├── functions/
│   │   ├── callback-analise/
│   │   ├── dashboard-metrics/
│   │   └── upload-analise/
│   └── migrations/
│       └── 001_initial_schema.sql
├── package.json
├── tailwind.config.js
├── tsconfig.json
└── vite.config.ts
```

## 🗄️ Modelo de Dados

### Tabelas

| Tabela | Descrição |
|--------|-----------|
| `equipe_usuarios` | Usuários do sistema (master, admin, user) |
| `agentes_config` | Configurações do agente de IA por workspace |
| `analises` | Análises de vendas enviadas |
| `etapas_notas` | Notas por etapa de cada análise |
| `transcricoes` | Transcrições das análises |
| `relatorios` | Relatórios gerados pelo agente de IA |

### Relacionamentos

```
equipe_usuarios (1) ──────── (N) analises
       │
       └── gestor_id → equipe_usuarios (self-reference)

analises (1) ──────── (N) etapas_notas
         │
         ├──────── (1) transcricoes
         │
         └──────── (1) relatorios
```

## 🔄 Integração com n8n

O sistema foi projetado para funcionar com n8n como motor de processamento de IA:

### Fluxo de Processamento

1. **Upload**: Usuário envia arquivo no frontend
2. **Edge Function**: `upload-analise` cria registro e dispara webhook
3. **n8n**: Recebe webhook, processa (transcrição + análise com GPT)
4. **Callback**: n8n chama `callback-analise` com resultados
5. **Atualização**: Banco de dados é atualizado com notas e relatório

### Configuração do n8n

1. Crie um webhook no n8n
2. Configure a variável `N8N_WEBHOOK_URL` nas Edge Functions
3. No workflow do n8n:
   - Receba os dados (arquivo_url, config)
   - Transcreva o áudio (se necessário)
   - Analise com GPT usando o script e base de conhecimento
   - Gere notas por etapa
   - Chame o callback com os resultados

## 🎨 Funcionalidades

### Dashboard
- Cards de métricas (Nota Média, Total de Transcrições, Melhor Vendedor)
- Gráfico de performance por etapa (barra e radar)
- Ranking de vendedores

### Agente de IA
- Configuração da API Key OpenAI
- Upload de Base de Conhecimento (.txt, .md, .docx)
- Upload de Script do Agente

### Equipe
- CRUD completo de usuários
- Tipos: Master, Admin (Gestor), User (Colaborador)
- Hierarquia: User → Gestor

### Nova Análise
- Upload de arquivos (áudio ou texto)
- Drag & drop
- Histórico de relatórios com notas por etapa
- Visualização de relatórios e transcrições

## 🌙 Dark Mode

O sistema suporta modo escuro com toggle no sidebar. A preferência é salva no localStorage.

## 🔐 Credenciais Necessárias

Antes de finalizar a integração, você precisará:

- [ ] **Supabase Project URL**: `https://xxx.supabase.co`
- [ ] **Supabase Anon Key**: Para o frontend
- [ ] **Supabase Service Role Key**: Para Edge Functions
- [ ] **OpenAI API Key**: Configurada pelo usuário no painel
- [ ] **n8n Webhook URL**: Para integração do processamento

## 📝 Scripts Disponíveis

```bash
# Desenvolvimento
npm run dev

# Build de produção
npm run build

# Preview do build
npm run preview

# Lint
npm run lint
```

## 🤝 Contribuição

1. Fork o projeto
2. Crie uma branch (`git checkout -b feature/nova-funcionalidade`)
3. Commit suas mudanças (`git commit -m 'Adiciona nova funcionalidade'`)
4. Push para a branch (`git push origin feature/nova-funcionalidade`)
5. Abra um Pull Request

## 📄 Licença

Este projeto é privado e de uso exclusivo.

---

Desenvolvido com 💚 para análise de performance comercial.
