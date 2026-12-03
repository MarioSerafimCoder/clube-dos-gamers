# Arquitetura do Clube dos Gamers

Um Worker serve assets Vite/React e rotas Hono de mesma origem. O D1 armazena autenticação, relações e fotografias comprimidas. O banco decide unicidade e integridade referencial. Operações compostas como publicar com imagens e criar encontro com horários usam batch transacional. Os módulos compartilham esquemas Zod com o cliente. A PWA instala um service worker que informa falta de conexão ao abrir a página inicial. Dados privados usam no-store.

## Autenticação

Better Auth usa o adaptador D1 nativo. Em produção, qualquer conta Google pode criar um integrante ativo; contas Google existentes só são associadas quando o Google confirma o mesmo e-mail. O cadastro por senha fica habilitado somente em desenvolvimento local; contas por senha existentes continuam podendo entrar em produção. A primeira conta em um banco sem administrador recebe o papel de administradora. A API confere a sessão e a situação do integrante no D1 em cada acesso privado. Bloquear um integrante também revoga suas sessões. Cookies de sessão gerenciados pelo Better Auth usam HttpOnly e, sob HTTPS, Secure. Escritas exigem Origin exato. O cadastro aberto pelo Google usa os recursos existentes: cada conta grava usuário, conta de autenticação, membro e sessão no D1; as rotas de autenticação continuam limitadas a 30 solicitações por minuto por IP. Não adiciona serviços, planos ou bancos.

Para Google, crie um cliente OAuth do tipo aplicação web, configure o consentimento e registre exatamente `https://clubedosgamers.marioserafim.com.br/api/auth/callback/google`. Em testes locais use `http://127.0.0.1:8787/api/auth/callback/google`. Identidade básica usa openid, email e profile. Configure GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET apenas no servidor. O botão aparece quando ambos existem. Qualquer conta Google pode se cadastrar; contas existentes só são vinculadas quando o provedor confirma o mesmo e-mail. [Configuração Google](https://better-auth.com/docs/authentication/google)

## Custos e produção

No plano Workers Free, a referência consultada informa 100 mil requisições por dia e 10 ms de CPU por invocação. D1 Free inclui 5 milhões de linhas lidas e 100 mil escritas por dia, com 5 GB totais na conta. Os limites são compartilhados. O limitador de leituras roda no próprio Worker, com 240 requisições por minuto por IP e por localização da Cloudflare. O IP é pseudonimizado. O D1 preserva os limites estritos de autenticação, recuperação e mutações. Antes de publicar, verificar o plano, capacidade disponível e CPU real do login. [Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [D1](https://developers.cloudflare.com/d1/platform/pricing/)

R2 Standard oferece 10 GB-mês, 1 milhão de operações classe A e 10 milhões classe B mensais. Excedentes são tarifados. O projeto usa BLOBs privados no D1. A Evolução 02 aumenta os limites e adiciona WebP. Veja as cotas e a estratégia de reversão em [Armazenamento](STORAGE.md). Uploads sem vínculo expiram após um dia. A limpeza ocorre no próximo upload. A execução diária está disponível no código, e a produção usa crons vazios porque a cota gratuita da conta está ocupada. [R2](https://developers.cloudflare.com/r2/pricing/)

O arquivo wrangler.json usa um UUID fictício e um banco local. wrangler.production.example.json descreve o domínio e um D1 exclusivo. Para produção, configurar o UUID real, o segredo BETTER_AUTH_SECRET e, opcionalmente, o par OAuth. Em um banco vazio, a primeira conta criada se torna administradora. O seed é exclusivo do desenvolvimento. A interface administrativa está integrada. Os testes do provedor real e a validação de custo em conta são etapas de lançamento.

## Feed First

O bootstrap valida a sessão em `/me` e inicia `/posts`; a primeira página tem 10 publicações em ordem cronológica por `created DESC,id DESC`. A lista de integrantes e jogos só é carregada em rotas que precisam delas, no compositor ou no painel desktop após o feed. Destaques entram quando se aproximam da área visível; notificações e celebrações usam período ocioso. Composer, catálogo, jogos, perfil, encontros e painel do clube ficam em chunks sob demanda.

O conteúdo coletivo é produzido para uma página de IDs e suas agregações relacionadas; as interações de cada conta são anexadas em uma consulta por lote. O cache interno usa Cloudflare Cache API apenas para a primeira página global, por 30 segundos e com chave por versão do contrato e revisão D1. O cache é local ao ponto de presença; erros fazem fallback para D1. A resposta externa segue `private, no-store`, e a autorização de membro ativo é verificada antes do cache. Consultas de salvos nunca entram no cache compartilhado.

IndexedDB `clube-feed-v1` separa por ID de integrante e filtro, guarda no máximo 100 publicações por vista e até 8 vistas por conta, expira em 7 dias e troca atualizações entre abas por BroadcastChannel. `/posts/updates` sincroniza alterações do feed; logout e perda de autorização removem o cache da conta. O cache não guarda imagens. Avatares do feed são estáticos, composição/recoloração têm caches limitados e mídia privada usa ETag com revalidação após autorização.

Consultas do React compartilham respostas em memória por categoria: 20 segundos para notificações, 60 para jogo do mês e central, 120 para membros e jogos, 300 para configuração e 30 para as demais consultas. Respostas vencidas do mesmo filtro são exibidas durante a revalidação. A paginação cancela a leitura anterior ao sair da tela ou trocar o filtro. Mutações de feed, votação, perfil e encontros invalidam as consultas afetadas. O logout limpa o cache. O contador de autenticação e mutações continua no D1, que também funciona como alternativa quando o ambiente não possui o binding de leitura. Os limites da IGDB têm contador próprio. O fluxo opcional de recuperação usa o Better Auth com token hasheado por 15 minutos, consumo único e revogação de sessões.

## Cache de catálogo

A Cache API nomeada guarda exclusivamente respostas da IGDB já validadas, com chave versionada por credencial de aplicação, endpoint e consulta normalizada. O Worker continua autorizando cada acesso à API do clube. Reutiliza consultas concorrentes na mesma instância e mantém a cota existente antes de consultar a IGDB. Uma região fria pode consultar o provedor. A escolha evita uma tabela, escritas e manutenção de cache no D1.

No navegador, IndexedDB guarda fichas e resumos separados por ID IGDB, e guarda listas com referências aos IDs. O limite é de 450 registros ou aproximadamente 8 MB de conteúdo serializado, com descarte por último acesso. Resultados e popularidade duram 24 horas. Fichas e filtros duram 30 dias. Páginas antigas podem ser exibidas durante revalidação ou falha de conexão. O service worker guarda até 120 imagens públicas da IGDB com validade de 30 dias. O navegador pode descartar esses caches.

Metadados e overlays pessoais usam rotas separadas e Cache-Control privado com no-store nas respostas HTTP. Favoritos, notas, resenhas e histórico pessoal ficam em memória no cliente, com invalidação após mutações. A posição do catálogo e os filtros têm chave por conta, são apagados no logout e podem restaurar até sete páginas adicionais disponíveis. O cache de imagens aceita somente URLs HTTPS de formatos e tamanhos reconhecidos da IGDB. [Documentação IGDB](https://api-docs.igdb.com/) · [Cache API da Cloudflare](https://developers.cloudflare.com/workers/reference/how-the-cache-works/)

## Personagens e eventos de atividade

A configuração do personagem usa IDs do manifesto v1 em JSON. Perfil e diretório privado disponibilizam a configuração ao componente de avatar existente, com a foto de perfil como alternativa. A edição usa comparação com a versão lida para proteger alterações recentes em outras abas. O ZIP fornecido contém camadas alinhadas de 64 × 64. O script de empacotamento reúne os PNGs em uma imagem transparente e valida dimensões e pares de cabelo e olhos. O editor é carregado sob demanda. Cada navegador carrega o atlas ao exibir o primeiro personagem, sem uma requisição por peça.

A tabela `member_activity` registra a primeira ocorrência por membro, tipo e origem na mesma transação da ação. Os gatilhos ficam no D1 e evitam uma chamada adicional de API. A chave composta evita repetições por troca de voto, troca de progresso e recriação de uma experiência, personagem ou resenha. A tabela guarda tipo, referência numérica e instante, sem corpo de resenha, escolhas de voto ou imagens. Retirar um registro da interface mantém a primeira ocorrência interna para evitar abuso futuro. A exclusão de um integrante remove suas ocorrências por chave estrangeira. Não há rota pública ou de leitura direta do registro.

A migration inicial não estima datas de fatos anteriores nem varre o banco. A projeção retroativa de conquistas deve usar os registros históricos que ainda existem. Votar e escolher um jogo são fatos distintos. Confirmar presença em um encontro não comprova comparecimento. Para XP por título, use a identidade do IGDB quando existir correspondência entre ciclo e acervo.

## Web Push

O Worker usa Web Crypto para o envelope aes128gcm e assinatura VAPID. A chave privada EC P-256 em JWK deve ser provisionada como segredo `WEB_PUSH_PRIVATE_JWK` em uma versão de homologação, depois promovida junto às migrations. Não trocar o segredo depois de inscrever dispositivos sem prever a renovação das inscrições. A permissão é solicitada pelo navegador a partir da ação do membro e a inscrição pertence a um dispositivo. O iOS precisa de um app Web instalado na Tela de Início. [RFC 8291](https://www.rfc-editor.org/rfc/rfc8291) · [RFC 8292](https://www.rfc-editor.org/rfc/rfc8292) · [WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)

Notificações internas elegíveis geram itens por inscrição. A entrega em lote de até quatro vagas ocorre após ações ou ao abrir as notificações internas, com lease, tentativas limitadas, horário silencioso e remoção de inscrições retornadas como expiradas. O payload contém texto genérico da categoria. O serviço aceita origens conhecidas de Push e não segue redirecionamentos. Sem atividade no aplicativo, a fila aguarda nova interação, por isso lembretes agendados de prazo e encontro dependem do calendário e não recebem garantia de execução do Worker.

## Publicação da evolução social

O painel Administração › Recursos pausa o acesso aos módulos sem remover registros. A consulta de sessão entrega configuração e aparência junto do bootstrap existente. O resumo da jornada na home usa carregamento sob demanda. Os caminhos de acervo, feed, autenticação e encontros continuam disponíveis quando um módulo secundário é pausado.

Aplique 0007–0021 depois de registrar o bookmark Time Travel do D1 dedicado e a versão ativa do Worker. Use a conexão exclusiva de produção e preserve os segredos atuais. A chave Web Push nova é adicionada via arquivo temporário ignorado preparado para a publicação. O rollback normal restaura o Worker anterior mantendo o esquema aditivo. Restauração no tempo só cabe em incidente de dados, após avaliar as escritas posteriores ao bookmark. O teste de compatibilidade executa o Worker da correção de catálogo e a suíte anterior sobre todas as migrations novas em workerd.
# Evolução 05

`progression_queue` guarda uma revisão por integrante. Triggers em eventos e ativações marcam a revisão como pendente. Um `UPDATE ... RETURNING` reserva o trabalho por 90 segundos; o processamento usa as chaves únicas de conquistas e missões para manter a concessão idempotente. Falhas liberam a reserva com espera exponencial e limite de cinco tentativas. O processamento é retomado por atividade autenticada no app. A fila não depende da tela de conquistas.

O service worker só armazena recursos públicos com tipo de resposta esperado. A API e imagens privadas ficam fora do cache. O diagnóstico administrativo consulta contagens sob demanda.
