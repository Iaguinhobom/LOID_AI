 HEAD
# LOID AI — primeira versão funcional

Uma plataforma web de chat com interface própria, histórico local e backend intermediário para conectar provedores compatíveis com a API de Chat Completions da OpenAI. Preparada para Cloudflare Workers + Static Assets.

## O que já está pronto

- Interface responsiva para celular e desktop, com identidade visual LOID (grafite, vermelho e prata).
- Conversas novas, histórico local, exclusão individual e limpeza do histórico.
- Seletor preenchido dinamicamente com os provedores configurados no servidor.
- Login por senha compartilhada, sessão em cookie `HttpOnly`, `Secure` em HTTPS e `SameSite=Lax`.
- Proxy de API no Worker: as chaves não chegam ao navegador.
- Mensagens com formatação básica de Markdown e blocos de código.
- Tratamento de erros de provedor, timeout de 55 segundos e limite de tamanho das mensagens.
- Não expõe campos `reasoning` como resposta final quando o provedor não retorna `content`.

## O que ainda não está pronto nesta versão

- Não há cadastro individual, banco de dados ou sincronização de conversas entre dispositivos. O histórico fica no `localStorage` do navegador.
- Não há upload de imagens/arquivos, voz ou geração de imagens.
- O chat usa resposta JSON normal (`stream: false`); streaming ainda depende de validar a compatibilidade do provedor.
- A API NabeesTech ainda precisa ser testada com uma chave válida. O site não contém token e não deve ser considerado conectado antes dessa configuração.
- Não há domínio próprio. O primeiro deploy pode usar o subdomínio gratuito `*.workers.dev`, sujeito à disponibilidade e às condições da Cloudflare.

## Requisitos

- Node.js 20 ou superior.
- Conta Cloudflare com Workers habilitado.
- Uma chave válida de pelo menos um provedor compatível com `POST /v1/chat/completions`.

## Rodar localmente

1. Extraia o ZIP e entre na pasta `loid-ai`.
2. Instale as dependências: `npm install`.
3. Copie `.dev.vars.example` para `.dev.vars`.
4. Edite `.dev.vars` e substitua os valores de exemplo. Nunca compartilhe o token nem envie `.dev.vars` ao GitHub.
5. Inicie: `npm run dev`.

Exemplo do conteúdo de `PROVIDERS_JSON` (substitua o token no seu ambiente local):

```json
[
  {
    "id": "nabees-uncensored",
    "name": "NabeesTech Uncensored",
    "model": "uncensored",
    "endpoint": "https://uncensored.nabeestech.com/v1/chat/completions",
    "apiKey": "SUA_CHAVE_AQUI",
    "enabled": true,
    "description": "Modelo experimental via NabeesTech"
  }
]
```

Para adicionar outros modelos, acrescente novos objetos com `id` único, `name`, `model`, `endpoint`, `apiKey` e `enabled: true`. O seletor recebe apenas IDs e nomes; endpoints e tokens não são enviados ao navegador.

## Publicar na Cloudflare Workers

1. Faça login no Wrangler: `npx wrangler login`.
2. Defina os três Secrets no projeto:
   - `npx wrangler secret put APP_ACCESS_PASSWORD` — senha compartilhada para entrar no site (use uma senha longa e não reutilize sua senha pessoal).
   - `npx wrangler secret put SESSION_SECRET` — segredo aleatório com pelo menos 32 caracteres.
   - `npx wrangler secret put PROVIDERS_JSON` — cole o JSON completo com os provedores e suas chaves.
3. Publique: `npm run deploy`.
4. O Wrangler informará o endereço `https://loid-ai.<seu-identificador>.workers.dev` se o subdomínio Workers estiver habilitado.

Também é possível criar os Secrets no painel Cloudflare: Workers & Pages → selecione o Worker → Settings → Variables and Secrets → Add → Secret. Use exatamente os nomes acima.

**Atenção:** `wrangler secret put` cria uma nova versão e pode publicar imediatamente. Configure primeiro os Secrets no painel e depois faça o deploy, ou siga com cuidado o fluxo do Wrangler. Não coloque chaves em `[vars]`, `wrangler.toml`, HTML, JavaScript do navegador ou repositório Git.

## Testes

- Checagem de sintaxe: `npm run check`
- Testes de rotas e sessão: `npm test`

Os testes usam um endpoint fictício e não fazem chamadas à API NabeesTech. Para validar a API real, configure a sua chave e faça um teste manual com uma mensagem simples.

## Limites e segurança do protótipo

O login é uma senha compartilhada para uma versão de testes, não um sistema de contas. Antes de abrir publicamente, adicione autenticação por usuário, proteção antiabuso no edge, observabilidade e armazenamento persistente. Não publique a senha de acesso nem as chaves das APIs. As mensagens enviadas ao chat são encaminhadas ao provedor selecionado; confira a política de privacidade do provedor antes de enviar informações pessoais.

# LOID_AI
 3951859e4cef74e11054fa5f559a484599a1a82e
