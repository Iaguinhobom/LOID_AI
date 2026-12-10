# Guia para IAs que ajudarem no LOID AI

## Objetivo
Construir uma plataforma web de chat com múltiplos provedores de IA, visual premium próprio da marca LOID e boa experiência em Android/mobile e desktop.

## Arquitetura atual
- Frontend sem framework: `public/index.html`, `public/styles.css`, `public/app.js`.
- Backend: Cloudflare Worker em `src/worker.js`.
- Hospedagem dos arquivos estáticos e API no mesmo Worker, configurada em `wrangler.toml`.
- Segredos do provedor são lidos somente no Worker por `PROVIDERS_JSON`.
- Sessão de acesso compartilhado usa `APP_ACCESS_PASSWORD` e `SESSION_SECRET`.
- Histórico é local no navegador (`localStorage`); não existe banco ou sincronização ainda.

## Regras de contribuição
1. Não coloque tokens, senhas ou endpoints privados no frontend.
2. Nunca exponha `reasoning`, chain-of-thought ou campos internos como resposta final. Só mostre conteúdo final público retornado pelo modelo.
3. Não invente que um provedor funciona: valide com teste real e registre claramente o que foi testado.
4. Preserve a identidade visual original LOID. Inspiração em padrões de UX de produtos de IA não significa copiar código, marcas ou layouts pixel a pixel.
5. Não introduza dependências pesadas sem necessidade. O site deve continuar leve em celulares Android.
6. Não remova a proteção de sessão compartilhada sem propor uma alternativa segura.
7. Mantenha `README.md`, `CHANGELOG.md` e testes atualizados.
8. Antes de alterar, rode `npm run check` e `npm test`; depois rode novamente.

## Próximas tarefas candidatas
- Testar NabeesTech com chave válida, confirmando formato de erro, resposta final, limites e suporte a streaming.
- Adicionar e validar novos provedores sem expor tokens.
- Avaliar D1/KV para histórico sincronizado e contas individuais.
- Implementar anexos/imagens somente após definir armazenamento, limites e validação.
- Adicionar proteções antiabuso antes de disponibilizar o site publicamente.
- Adicionar testes de interface mobile e navegação por teclado.

## Validação
`npm run check`
`npm test`

Os testes atuais usam um endpoint fictício. Eles verificam autenticação e o proxy, não a disponibilidade real da NabeesTech.
