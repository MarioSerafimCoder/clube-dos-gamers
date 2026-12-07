# API do Clube dos Gamers

Base `/api`, mesma origem. Use cookie de sessão e Origin igual à URL configurada para POST, PUT, PATCH e DELETE. Envie JSON salvo no upload binário. IDs de pessoas são strings. Demais IDs são inteiros. Horários são segundos Unix. Os objetos de escrita de jogo, encontro, perfil e publicação estão em [shared/contracts.ts](../shared/contracts.ts).

Erros de domínio retornam `{error}` e, em validação, `fields`. Better Auth também pode retornar `{code,message}`. Estados relevantes incluem 400 (validação), 401 (sem sessão), 403 (permissão), 404 (registro inacessível ou janela fechada), 409 (unicidade, referência ou cota), 413/415 (mídia) e 429 (limite). Listagens retornam arrays, salvo feed. Inserções simples retornam `{id,changes}` ou `{id}`. Em atualizações, use `changes` ou o campo retornado. Valores `details` de jogos e `profile` de membros são strings JSON na leitura.

## Acesso

| Método e caminho | Corpo ou resposta |
|---|---|
| GET /providers | Disponibilidade `{google:boolean,recovery:boolean,emailSignup:boolean}` |
| POST /register | `{name,email,password}`. Cadastro por senha habilitado somente em desenvolvimento local. Cria sessão e integrante pendente de aprovação administrativa. |
| POST /auth/sign-in/email | `{email,password}`. Sessão persistente no cookie. |
| POST /auth/sign-out | Objeto vazio. Invalida a sessão. |
| POST /google | Objeto vazio. Navegar para `url` retornada pelo Better Auth. Exige provedor configurado. Novas contas Google ficam pendentes de aprovação administrativa; para uma conta existente, o e-mail confirmado precisa corresponder. |
| GET /auth/callback/google | Retorno do Google com state e code. Gerenciado pelo Better Auth. |
| GET /me | `{id,role,status}` e nome, nickname, avatar, capa, personagem e `appearance` do próprio integrante. |
| GET /appearance | Preferências visuais do integrante ativo da sessão: tema legado, `consoleTheme`, `mode`, movimento, som, volume e vibração. |
| PUT /appearance | Atualiza as preferências da própria sessão. `consoleTheme` aceita `snes`, `playstation`, `gameboy`, `gameboy-color`, `megadrive` ou `null`; `mode` aceita `system`, `light` ou `dark`. Clientes antigos podem omitir os dois campos novos e o servidor preserva os valores atuais. |

## Feed e imagens

| Método e caminho | Comportamento |
|---|---|
| GET /posts | `{items:FeedPost[],next:string|null,revision:number}`. 10 itens por padrão, limite 20. Repasse next como cursor. Filtros author, game, meeting, externalGame, reviewsOnly e saved. A sequência global é `created DESC,id DESC`; fixados não mudam a ordem. Retorna contagens, campos essenciais do autor e `likedByMe` e `savedByMe` da conta atual. |
| GET /posts/updates?since=:revision | Sincronização incremental do feed global: `{reset,revision,posts,deleted,hasMore?,next?}`. Usa reset quando o histórico de alterações já expirou. |
| GET /posts/:id | Abre uma publicação diretamente, sem percorrer páginas antigas. Retorna o mesmo conteúdo compartilhado e as interações da conta atual. |
| GET /posts/interactions?ids=1,2 | Interações da conta atual para até 100 IDs, em lote. |
| POST /posts | PostInput. Imagens e menções são arrays de IDs. Retorna ID, HTTP 201. |
| PATCH /posts/:id | Autor envia `{body,spoiler,link?}`. |
| DELETE /posts/:id | Autor ou administrador. Remove conteúdo associado. |
| PUT /posts/:id/pin | Administrador envia `{pinned:boolean}`. |
| PUT ou DELETE /posts/:id/like | Curtir ou retirar curtida de forma idempotente. Retorna `{changes,likes,likedByMe}`. |
| GET ou POST /posts/:id/comments | Lista até 30, aceita before. Para comentar, envie `{body}`. |
| PATCH ou DELETE /comments/:id | Autor edita com `{body}`. Autor ou administrador exclui. |
| POST /images | Enviar bytes JPEG ou WebP, no máximo 512 KiB. Usar compressImage em src/images.ts. Retorna `{id}`, HTTP 201. |
| GET /images/:id | Bytes JPEG ou WebP. Rascunho visível ao dono. Imagem vinculada visível aos integrantes ativos. A autorização é checada também em respostas 304; mídia usa ETag e `private, max-age=0, must-revalidate`. |

Comentários aceitam `requestId` opcional (UUID) por tentativa. Repetir o mesmo identificador para a mesma conta e publicação devolve o comentário já registrado.

As respostas HTTP da API permanecem `Cache-Control: private, no-store`. O cache compartilhado do feed armazena apenas a projeção coletiva da primeira página, após checar membro ativo; as interações são anexadas depois da leitura. `/posts?saved=1` não compartilha cache. `Server-Timing` e `X-Feed-Cache` identificam duração e HIT/MISS/BYPASS sem incluir dados pessoais.

A tela deve ocultar texto, link e fotos de posts com spoiler até o clique. Vincule imagens recém-enviadas ao criar o post ou atualizar o perfil. O álbum de encontro usa GET /posts?meeting=ID.

## Jogos, acervo e votação

| Método e caminho | Comportamento |
|---|---|
| GET /games ou /games/:id | Lista paginada por before ou ficha individual. |
| POST /games ou PUT /games/:id | Administrador envia GameInput com ficha manual. |
| POST /cycles | Administrador envia `{game,month:"YYYY-MM"}`. |
| GET /cycles/current ou /cycles/:id | Ciclo mais recente cujo mês já começou em `America/Fortaleza`, mantido ativo até registrar o próximo, ou ciclo por ID. Inclui dados do jogo, média e participantes. A rota `current` também retorna `myProgress` e `myRating` da sessão. |
| GET /archive | Filtros platform, genre, year, before. Até 30 ciclos. |
| GET /cycles/:id/participants | Membro, progresso e nota quando disponível. |
| PUT /cycles/:id/progress | `{status}` em new, playing, tried, finished, skip. |
| PUT /cycles/:id/rating | `{score}`, inteiro de 1 a 5. |
| GET /club/month | Projeção autenticada com `cycle`, `poll` mensal aberta, `meeting` do mês civil de Fortaleza e `draw` mais recente encerrado. Cada campo pode ser nulo. A prioridade do encontro é confirmado futuro, disponibilidade aberta e realizado. O campo `poll.hasVoted` indica se o integrante já votou. O campo `meeting.myAvailability` indica se ele marcou pelo menos uma opção de data. A lista `/meetings` inclui os demais meses. |
| GET /polls/monthly | Detalhe da primeira votação mensal aberta no mesmo formato de `/polls/:id`, incluindo autor das indicações e voto da sessão. Responde `null` quando a janela estiver fechada. Requer integrante ativo. |
| GET ou POST /polls | Lista por before. Administrador cria com `{title,opens,closes}`. |
| GET /nominations | Banco histórico de indicações, paginado por before. |
| POST /polls/:id/nominations | `{game,reason?}`, até o encerramento; no máximo três indicações próprias e um uso por jogo no ciclo. `reason` é opcional. |
| PUT /polls/:id/nominations/:nomination | Substitui uma indicação própria antes do encerramento. |
| DELETE /polls/:id/nominations/:nomination | Remove uma indicação própria antes do encerramento. |
| PUT /polls/:id/vote | `{nomination}`. Substitui o voto durante a janela [opens,closes). |
| GET /polls/:id/results | Indicações com total, ordenadas por votos. |
| PUT /polls/:id/winner | Administrador confirma `{game}` após o prazo. Apenas um dos líderes pode vencer. A escolha registrada é definitiva. |

## Encontros e perfis

| Método e caminho | Comportamento |
|---|---|
| GET /meetings | Histórico e próximos encontros, paginados por before. |
| POST /meetings | Administrador envia MeetingInput com slots opcionais. HTTP 201. |
| POST /meetings/planning | Administrador envia `{title,month:"YYYY-MM",slots:[unixSeconds...]}` para abrir uma enquete com 1–12 horários futuros dentro do mês. |
| GET /meetings/:id | Dados do encontro, disponibilidade por horário/membro, presenças e contribuições. |
| PATCH /meetings/:id | Administrador envia dados do encontro, exceto slots. |
| PUT /meetings/:id/attendance | `{status}` em yes, maybe, no. |
| PUT ou DELETE /slots/:id/availability | Marca ou remove a própria disponibilidade. |
| POST /meetings/:id/contributions | `{item}`. |
| DELETE /contributions/:id | Próprio integrante ou administrador. |
| GET /members ou /members/:id | Diretório ou perfil. |

O cron do Worker usa `*/15 * * * *` em UTC para processar a fila de Web Push e tarefas de limpeza. O sorteio mensal só é executado quando a data local é dia 02 em `America/Fortaleza`; a votação fecha à meia-noite local. Os três primeiros na classificação participam, incluindo todos os empatados na última vaga. Sem votos, todas as indicações são elegíveis. Sem candidatos, `draw_state=needs_admin` mantém o resultado em aberto para decisão administrativa. O resultado, horário e finalistas ficam em `polls`; a inclusão do vencedor em `cycles` é idempotente e nunca substitui um ciclo existente.

`GET /polls/:id` inclui `month`, `finalists`, `drawn_at` e `draw_state` nas votações mensais. `PUT /polls/:id/winner` permite decisão administrativa em uma votação mensal somente quando o agendamento marcou `needs_admin`; nos demais casos mensais, o sorteio é definitivo. Dezembro de 2026 é preservado sem sorteio; o primeiro ciclo automatizado ocorre em 02/01/2027.
| PUT /profile | ProfileInput. Substitui o perfil próprio. avatar e cover recebem IDs de uploads privados próprios. |
| GET /members/:id/history ou /members/:id/meetings | Participação individual em ciclos ou encontros. Publicações via GET /posts?author=ID. |
| GET /settings | Configurações do clube. |
| GET /notifications | Notificações próprias, paginadas por before. |
| PUT /notifications/:id/read | Marca uma notificação própria como lida. |
| PUT /notifications/read-all | Marca todas as notificações próprias como lidas. |
| PUT /notifications/read-through | Recebe `{through}` e marca as notificações próprias visíveis no aplicativo com ID até esse limite. |

A página de notificações chama `PUT /notifications/read-through` com o maior ID exibido na abertura. Atualizações com ID maior continuam não lidas. A confirmação atualiza o sino. Em caso de falha, o usuário pode marcar as notificações manualmente.

## Administração

| Método e caminho | Comportamento |
|---|---|
| GET /admin/members | Lista e-mail, papel e status dos integrantes. A administração exige sessão ativa do email marioserafim.da@gmail.com. |
| PUT /admin/members/:id | `{status}` em active ou blocked. Bloqueio revoga sessões. |
| POST /admin/notices | `{message}`. Distribui aviso aos membros ativos. |
| PUT /admin/settings | `{welcome}`. Configura mensagem de boas-vindas. |

## Exemplo para o Sol

```ts
import type { PostInput } from '../shared/contracts';

const post: PostInput = { body: 'Experimentei o jogo deste mês.', spoiler: false };
const response = await fetch('/api/posts', {
  method: 'POST',
  credentials: 'same-origin',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(post),
});
if (!response.ok) throw new Error('Falha ao publicar');
const { id } = await response.json();
```

### Evolução 02

- `GET /polls/:id` retorna datas, opções e totais, `myVote`, `totalVotes`, `status`, `tied` e `winner`. A rota antiga `/results` mantém seu formato.
- `GET /catalog` indica se a IGDB está habilitada e o ano limite. `GET /catalog/search?q=…&platform=…`, `GET /catalog/platforms`, `GET /catalog/games/:id` e `POST /catalog/import` com `{externalId}` exigem membro ativo. O administrador pode consultar metadados atuais em `GET /catalog/games/:id/refresh` e escolher quais mudanças aplicar pela edição manual.
- `GET /admin/image-usage` retorna consumo agregado, por membro e limites em bytes.
- `POST /auth/request-password-reset` recebe `{email}` e confirma a solicitação genericamente. `POST /auth/reset-password` recebe `{token,newPassword}`. Ambas dependem de remetente e credencial configurados.
- O ciclo retorna `participants`, `activeMembers` e `participation` como objeto JSON serializado de contagens por estado. Avaliação sem progresso é contabilizada como `tried`.

### Evolução 03.1 — explorar jogos e fichas IGDB

Todas as rotas de catálogo abaixo exigem membro ativo. A busca e a exploração usam o recorte de jogos retrô definido por `IGDB_MAX_YEAR` (padrão 2006). Nenhuma ficha é importada automaticamente.

- `GET /catalog/filters` retorna plataformas, gêneros e temas da IGDB com IDs originais e rótulos em português quando há tradução conhecida.
- `GET /catalog/explore` aceita `q`, listas CSV `platforms`, `genres`, `themes`, `decade`, `year`, `from`, `to`, `sort` e `offset`. A resposta contém até 24 fichas, `next` e `metric`. Ordenações: `popular` (visitas IGDB), `rating`, `rated`, `newest`, `oldest`, `az` e `za`. `year` é exato; `from`/`to` são limites inclusivos de ano.
- `GET /catalog/games/:id` retorna a ficha IGDB, avaliações públicas dos integrantes e resenhas do clube. `personal`, `myReview` e `experiences` pertencem apenas ao integrante autenticado.
- A ficha completa inclui `video`, `videos`, `images` (id, width, height, url, source, kind), `banner`, `coverOriginal`, `coverImageId` e `media` (schema 3, updated/expires em ms, status pending/resolved/absent/retry, retryAt e diagnostic opcionais). Cada vídeo traz id/kind, thumbnail/source/name opcionais e `validated`; somente `true` significa confirmação via YouTube Data API. Metadados disponíveis chegam antes da descoberta complementar em background. O cliente reconsulta apenas fichas pending, com limite. `X-Catalog-Cache` identifica L2/L3/miss quando aplicável. Dados pessoais continuam separados. Fichas limitadas não são persistidas sobre fichas completas. Consulta, orçamento, fontes, prazos e bloqueios estão em [GAME_PROVIDERS.md](GAME_PROVIDERS.md).
- `PUT /catalog/games/:id/state` recebe `{status,wishlist,favorite,experience?}`. `status` aceita `want`, `playing`, `played`, `finished`, `paused`, `abandoned` ou `null`; `experience` pode ser `played`, `finished` ou `null`. Estado atual e novo registro de experiência são gravados em D1 batch. `DELETE /catalog/games/:id/state` remove o estado atual, sem apagar o histórico de experiências.
- `PATCH /catalog/games/:id/state` aplica apenas os campos informados, preservando alterações independentes.
- `PUT /catalog/games/:id/rating` recebe `{score}` de 1 a 5; `DELETE /catalog/games/:id/rating` remove a avaliação pessoal. A média comunitária não altera as avaliações do ciclo mensal.
- `DELETE /catalog/games/:id/experiences/:experience` remove apenas o registro pertencente ao integrante autenticado.
- `POST /catalog/games/:id/reviews` recebe `{body,spoiler,score?}` e cria, em lote atômico, um post vinculado à ficha e uma resenha. `PATCH /catalog/reviews/:postId` edita a própria resenha; `DELETE /catalog/reviews/:postId` apaga o post e os dados associados. Curtidas e comentários usam as rotas existentes do feed.
- `GET /posts?externalGame=:id&reviewsOnly=1` lista resenhas de uma ficha da IGDB. `GET /posts` também expõe `gameProvider`, `externalGameId`, `reviewScore` e `isReview`. `POST /posts` aceita `externalGame:{provider:"igdb",id}` no lugar de `game` local.

## Personagens

`GET /api/members` e `GET /api/members/:id` incluem `character`, uma string JSON de configuração v1 ou v2, ou `null`. Ambas as rotas mantêm a autorização de membro ativo e `Cache-Control: private, no-store`. `PUT /api/profile/character` recebe `{ character, previous }`. `character` é o objeto de peças ou `null` para mostrar a foto ou iniciais novamente. `previous` é a string exata da leitura anterior ou `null`. Uma alteração concorrente retorna HTTP 409. A API valida as peças, os sprites permitidos e os cosméticos de nível antes de gravar e usa a identidade da sessão na atualização. O motor novo usa os atlas estáticos em `public/assets/avatar/`, sem migration ou serviço externo; configurações v1/v2 antigas continuam legíveis. Consulte o [Estúdio de avatar](AVATAR_STUDIO.md).

## Jornada e conquistas

`GET /api/progression` retorna o nível, XP, progresso e histórico recente da própria conta. `POST /api/progression/sync` avalia elegibilidade à luz dos registros existentes. `PUT /api/progression/featured` recebe `{ codes: string[] }`, com até três conquistas da própria conta. `GET /api/members/:id/featured` retorna apenas conquistas destacadas do integrante ativo, sem XP.

`GET /api/members/:id/achievements` retorna as conquistas realmente desbloqueadas de um integrante ativo, incluindo descrição, raridade, XP, data de obtenção e indicação de destaque. A rota exige sessão de integrante ativo, faz uma consulta em lote e não revela conquistas secretas ainda não obtidas.

`GET /api/members/:id/progress-summary` retorna somente os indicadores públicos do cartão do perfil (`level`, `title`, `xp` e `played`) calculados dos registros persistidos de progressão do integrante ativo. A resposta não inclui histórico de atividade nem dados de jogos individuais.

`GET /api/progression/xp` retorna regras, recompensas efetivas, contadores diários e histórico recente da própria conta. `GET /api/me` registra o primeiro acesso elegível de cada dia. `POST /api/progression/active` registra o uso ativo elegível depois de dois minutos do primeiro acesso, no máximo uma vez por dia. O servidor calcula todos os valores. O dia usa o fuso de Fortaleza.

`PUT /api/meetings/:id/attended` recebe `{member}` e permite ao administrador confirmar a presença de um integrante ativo que marcou “Sim”, depois que o encontro começa. A confirmação fica registrada durante uma pausa da Jornada. O XP só é concedido na confirmação inicial, se a Jornada estiver habilitada.

## Introdução, acervo, listas e recomendações

O retorno privado de `GET /api/me` inclui `onboardingStep`. Contas anteriores podem iniciar a introdução por `POST /api/onboarding/start`. O `PUT /api/onboarding` aceita a etapa numérica original ou um bloco opcional (`block` igual a `identity`, `preferences` ou `month`). Cada bloco grava respostas e avanço em lote. O progresso numérico continua monotônico: 0–2 correspondem à identidade, 3–5 às preferências, 6–9 ao jogo do mês e 10 à conclusão. O progresso pode ser retomado em outro dispositivo.

`GET /api/collection?filter=want&before=ID` retorna `{items,next,counts}` da conta autenticada, com até 24 jogos. Os filtros incluem `all`, `want`, `favorite`, `playing`, `played`, `finished`, `rated` e `reviewed`. `GET|POST /api/game-lists` consulta ou cria listas. A lista coletiva aceita `scope=club&owner=ID` e mostra apenas listas compartilhadas de integrantes ativos. `GET|PUT|DELETE /api/game-lists/:id` exige autoria ou compartilhamento conforme o método. Inclusão de jogos exige autoria em `POST /api/game-lists/:id/items`. Remoções usam `DELETE /api/game-lists/:id/items/:item`. A ordenação recebe o conjunto completo de itens em `PUT /api/game-lists/:id/order`.

`GET /api/recommendations` retorna grupos personalizados à própria conta. O parâmetro `related=1` permite consultar jogos similares de um título favorito, reaproveitando o cache da IGDB. Em `PUT /api/recommendations/feedback`, `choice` aceita `like`, `hide` ou `null` para remover o feedback.

O filtro `all` do acervo inclui jogos das listas próprias, com deduplicação por identidade e aproveitamento de título e capa. Com `counts=0`, a resposta traz apenas `{items,next}` e pula a consulta de totais. O app usa os totais da primeira página de `all` para os filtros e demais páginas. `GET /api/game-lists` retorna `{items,next}` com até 30 listas. O seletor usa `before` para carregar mais listas sob demanda. Em `GET /api/game-lists/:id`, cada item informa `favorite` e `saved` (0 ou 1) relativos ao visitante autenticado, inclusive em listas compartilhadas.

## Notificações do navegador

`GET /api/push` retorna chave pública e preferências. `PUT /api/push/preferences` atualiza categorias e silêncio. `POST /api/push/subscriptions` associa uma inscrição do navegador à conta. `POST /api/push/unsubscribe` remove uma inscrição própria. O envio permanece desligado se o segredo `WEB_PUSH_PRIVATE_JWK` estiver ausente ou inválido.

## Retrospectiva, memórias e calendário

`GET /api/retrospective?year=AAAA&month=M&scope=mine|club` gera uma retrospectiva com dados registrados. O mês é opcional. A versão coletiva usa sessões históricas compartilhadas e participação pública nos ciclos. Experiências pessoais de catálogo entram apenas na retrospectiva do dono. A versão pessoal inclui a progressão e os códigos de até oito conquistas obtidas naquele período; a versão coletiva retorna `badgeCodes: null`.

`GET /api/memories` lista fotos publicadas, com filtros por álbum, encontro, jogo, integrante e período. `GET /api/memories/options` apresenta opções. Criação e edição de álbum usam `POST /api/memories/albums` e `PUT /api/memories/albums/:id`, sem duplicar os arquivos. A remoção do álbum preserva as publicações.

`GET /api/calendar?year=AAAA&month=M` organiza datas do clube. Aniversários de membros exigem adesão em `GET|PUT /api/calendar/preferences`. Eventos especiais usam `POST /api/admin/calendar` e `DELETE /api/admin/calendar/:id`. O aplicativo exporta cada evento como ICS sem endereço.

## Aparência e governança

`GET|PUT /api/appearance` consulta ou atualiza preferências da própria conta. O aplicativo recebe o estado inicial em `GET /api/me`. `GET /api/admin/social` exibe indicadores agregados, disponibilidade dos serviços, catálogo de regras e histórico. `PUT /api/admin/feature-flags` atualiza os módulos pausados, com registro da conta administrativa. Um recurso pausado retorna 503 e mantém seus registros.
# Evolução 05

`GET /api/admin/diagnostics` exige administrador ativo e retorna contagens medidas de progressão, push e imagens, estado de configuração de IGDB/Push, última migration conhecida e métricas indisponíveis. `GET /api/admin/progression-queue` exige administrador ativo e retorna o total pendente e falhas persistentes limitadas a 20 registros. Nenhuma rota pública de concessão de XP foi criada.

## Social & Game Feel (Evolução 07)

Todas as rotas abaixo exigem sessão ativa. `GET /celebrations` consulta até 30 eventos pendentes da própria conta; `PUT /celebrations/:id/claim` recebe `{client}` (UUID) para reservar o evento por 60 segundos e `PUT /celebrations/:id/ack` recebe o mesmo cliente ao concluir/dispensar a exibição. Uma reserva concorrente retorna `claimed:false`; uma confirmação sem a reserva correta retorna 409.

`GET /activity/preferences` lista compartilhamentos automáticos por categoria. `PUT /activity/preferences` recebe `{kind,enabled}`. Categorias: `catalog.playing`, `catalog.finished`, `cycle.played`, `cycle.finished`, `achievement`, `level`, `list` e `meeting`. Os valores iniciais são `false`; a adesão afeta eventos futuros.

No feed, `GET /posts` aceita `saved=1`, retorna ordem cronológica e inclui `activityKind`, `activityRef` e `activityTitle`, além das interações individuais da sessão. `PUT|DELETE /posts/:id/save` salva ou remove uma publicação da própria coleção. Publicações aceitam curtidas, comentários e salvamento; reações temáticas estão disponíveis somente em comentários.

`POST /posts/:id/comments` aceita `{body,parent?,mentions?}`; `parent` deve ser comentário raiz da mesma publicação e `mentions` aceita até oito IDs de integrantes ativos. `GET /posts/:id/comments` inclui `parent`, reação própria, totais e participantes. `PUT|DELETE /comments/:id/reaction` cria/remove uma reação temática. `PATCH|DELETE /comments/:id` edita/exclui comentário com as permissões existentes; excluir uma resposta raiz também remove suas respostas em cascata. Respostas têm somente um nível. Notificações de resposta e menção referenciam a publicação e o comentário para abrir o ponto correto. `POST /recommendations/share` recebe `{provider:"club"|"igdb",game}` e cria uma recomendação direta no feed.

A Evolução 10 encerrou as rotas de diário, afinidade, desafios, missões e Jogando agora. Consulte o [relatório de homologação](../EVOLUCAO_10.md).

`PATCH /api/games/:id/preferences` aceita `{favorite?,wishlist?}` em jogos manuais e grava apenas os campos enviados para a conta ativa. A ficha local e o acervo retornam esses marcadores para a mesma conta.
