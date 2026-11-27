# Arquitetura do Clube dos Gamers

Um Worker serve assets Vite/React e rotas Hono de mesma origem. O D1 armazena autenticação, relações e fotografias comprimidas. O banco decide unicidade, expiração de convite e integridade referencial. Operações compostas como publicar com imagens e criar encontro com horários usam batch transacional. Os módulos compartilham esquemas Zod com o cliente. A PWA instala um service worker que informa falta de conexão ao abrir a página inicial. Dados privados usam no-store.

## Autenticação

Better Auth usa o adaptador D1 nativo. O servidor expõe somente as rotas necessárias. Cadastro por senha exige o código de um convite atribuído ao e-mail. A inserção do usuário cria o membro e consome o convite na mesma instrução SQL. A primeira sessão só lê o estado da própria aprovação. A API confere a situação no D1 em cada acesso privado. Bloquear um membro também revoga suas sessões. Cookies de sessão gerenciados pelo Better Auth usam HttpOnly e, sob HTTPS, Secure. Escritas exigem Origin exato.

Para Google, crie um cliente OAuth do tipo aplicação web, configure o consentimento e registre exatamente `https://clubedosgamers.marioserafim.com.br/api/auth/callback/google`. Em testes locais use `http://127.0.0.1:8787/api/auth/callback/google`. Identidade básica usa openid, email e profile. Configure GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET apenas no servidor. O botão aparece quando ambos existem. O primeiro cadastro requer um convite vigente para o e-mail verificado do Google. Em seguida o administrador aprova o membro. Vinculação automática por e-mail está desabilitada. Uma conta cadastrada por senha continua usando senha. [Configuração Google](https://better-auth.com/docs/authentication/google)

## Custos e produção

No plano Workers Free, a referência consultada informa 100 mil requisições por dia e 10 ms de CPU por invocação. D1 Free inclui 5 milhões de linhas lidas e 100 mil escritas por dia, com 5 GB totais na conta. Os limites são compartilhados e o contador antiabuso consome escritas inclusive em leituras. Antes de publicar, verificar o plano, capacidade disponível e CPU real do login. [Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [D1](https://developers.cloudflare.com/d1/platform/pricing/)

R2 Standard oferece 10 GB-mês, 1 milhão de operações classe A e 10 milhões classe B mensais. Excedentes são tarifados. O projeto usa BLOBs privados no D1. A Evolução 02 aumenta os limites e adiciona WebP. Veja as cotas e a estratégia de reversão em [Armazenamento](STORAGE.md). Uploads sem vínculo expiram após um dia. A limpeza ocorre no próximo upload. A execução diária está disponível no código, e a produção usa crons vazios porque a cota gratuita da conta está ocupada. [R2](https://developers.cloudflare.com/r2/pricing/)

O arquivo wrangler.json usa um UUID fictício e um banco local. wrangler.production.example.json descreve o domínio e um D1 exclusivo. Para produção, configurar o UUID real, o segredo BETTER_AUTH_SECRET e, opcionalmente, o par OAuth. Usar migrations em um banco novo e convite inicial individual com founder=1, hash SHA-256 e validade curta. O seed é exclusivo do desenvolvimento. A interface administrativa está integrada. Os testes do provedor real e a validação de custo em conta são etapas de lançamento.

Consultas do React compartilham respostas em memória por 15 segundos. Mutações de feed, votação, perfil e encontros invalidam as consultas afetadas. O logout limpa o cache. O contador de autenticação e operações de dados continua no D1. O fluxo opcional de recuperação usa o Better Auth com token hasheado por 15 minutos, consumo único e revogação de sessões.
