# syntax=docker/dockerfile:1
# check=skip=SecretsUsedInArgOrEnv

# Etapa 1 - Build com Node
FROM node:18-alpine AS build

WORKDIR /app

# Argumentos de build para variáveis do Vite
# Nota: VITE_SUPABASE_ANON_KEY é uma chave PÚBLICA do Supabase, segura para frontend
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ARG GIT_SHA

# Copia somente os manifests primeiro (melhora cache)
COPY package*.json ./
RUN npm install

# Copia o restante do código
COPY . .

# Cria arquivo .env com as variáveis (necessário para o Vite)
RUN echo "VITE_SUPABASE_URL=${VITE_SUPABASE_URL}" > .env && \
    echo "VITE_SUPABASE_ANON_KEY=${VITE_SUPABASE_ANON_KEY}" >> .env

# Corrige permissão do bin do vite (evita sh: vite: Permission denied)
RUN chmod +x node_modules/.bin/vite

# Compila o projeto
RUN npm run build

# Etapa 2 - Servidor web com Nginx
FROM nginx:alpine

# Remove o config padrão do nginx
RUN rm /etc/nginx/conf.d/default.conf

# Copia nosso config customizado
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copia os arquivos buildados para o servidor
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
