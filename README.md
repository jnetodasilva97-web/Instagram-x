# Instagram X — Android

Projeto inicial em React Native + Expo + Supabase. O repositório entrega uma base executável, autenticação, feed, upload de mídia, curtidas, comentários e busca/seguir usuários. O SQL já cria tabelas-base para Stories, Reels, Direct e notificações; esses módulos ainda precisam de telas e fluxos completos.

## Requisitos
- Node.js LTS
- Conta Supabase
- Conta Expo (para gerar APK com EAS)

## 1. Criar o backend
1. Crie um projeto em https://supabase.com/
2. Abra SQL Editor e execute todo o arquivo `supabase/schema.sql`.
3. Em Project Settings > API, copie Project URL e publishable key.
4. Copie `.env.example` para `.env` e preencha:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

A chave `anon` é destinada ao cliente e protegida por RLS. **Nunca coloque a service_role key no aplicativo.**

## 2. Rodar no Android
```bash
npm install
npx expo start
```
Instale Expo Go no Android para testar o projeto durante o desenvolvimento e leia o QR code.

## 3. Gerar APK instalável
```bash
npm install
npx eas-cli login
npx eas-cli build:configure
npm run build:apk
```
O EAS gera um link para baixar o APK quando a compilação terminar.

## Situação dos módulos
- Implementado nesta base: cadastro/login por e-mail, feed, upload de foto/vídeo, curtidas, comentários, busca de perfis, seguir/deixar de seguir, perfil básico.
- Estrutura de banco incluída, ainda sem interface/fluxo completo: Stories, visualizações de Stories, Reels, Direct, notificações.
- Próximos passos: completar esses módulos, privacidade de contas e feed por seguidores, recuperação de senha, edição de perfil/avatar, paginação, moderação/denúncia/bloqueio, notificações push, testes e publicação na Play Store.

## Segurança e produção
Antes de abrir ao público, revisar as políticas RLS, adicionar limites de upload, validação de conteúdo, mecanismos de denúncia/bloqueio, proteção contra spam, exclusão/exportação de conta, política de privacidade e termos de uso. O bucket de mídia está público nesta versão inicial para facilitar a exibição de posts; Stories e mensagens privadas devem usar buckets privados e URLs assinadas.
