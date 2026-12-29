# API do Clube dos Gamers

Base `/api`, mesma origem. Use cookie de sessão e Origin igual à URL configurada para POST, PUT, PATCH e DELETE. Envie JSON salvo no upload binário. IDs de pessoas são strings. Demais IDs são inteiros. Horários são segundos Unix. Os objetos de escrita de jogo, encontro, perfil e publicação estão em [shared/contracts.ts](../shared/contracts.ts).

Erros de domínio retornam `{error}` e, em validação, `fields`. Better Auth também pode retornar `{code,message}`. Estados relevantes incluem 400 (validação), 401 (sem sessão), 403 (permissão), 404 (registro inacessível ou janela fechada), 409 (unicidade, referência ou cota), 413/415 (mídia) e 429 (limite). Listagens retornam arrays, salvo feed. Inserções simples retornam `{id,changes}` ou `{id}`. Em atualizações, use `changes` ou o campo retornado. Valores `details` de jogos e `profile` de membros são strings JSON na leitura. Na edição administrativa dos jogos, `details.banner` aceita URL HTTPS opcional e `details.screenshots` aceita até oito URLs HTTPS, sem novas integrações. A omissão desses campos preserva metadados existentes.

## Manual do Jogador

| Método e caminho | Autorização e comportamento |
|---|---|
| GET /manual | Integrante ativo recebe documento e metadados da revisão publicada. |
| GET /manual/media/:revision/:asset | Integrante ativo recebe JPEG/WebP vinculado à revisão publicada. Administração também pode ler revisões privadas. |
| GET /admin/manual | Administração recebe rascunho, publicação atual e histórico. |
| GET /admin/manual/revisions/:id | Administração consulta uma revisão imutável. |
| POST /admin/manual/media | Administração envia um JPEG ou WebP comprimido, recebe `{asset}` (SHA-256). |
| PUT /admin/manual/draft | Administração envia `{expected,summary,document}`. `expected` é a revisão de rascunho esperada ou `null`. |
| POST /admin/manual/publish | Administração publica `{revision}` correspondente exatamente ao rascunho atual. |

Todas as operações exigem prova vigente da franquia, reserva diária atômica e sessão ativa. O contrato de texto e os limites estão em [Manual do Jogador](MANUAL.md).

## Acesso

| Método e caminho | Corpo ou resposta |
|---|---|
| GET /providers | Disponibilidade `{google:boolean,recovery:boolean,emailSignup:boolean}` |
| POST /register | `{name,email,password}`. Cadastro por senha habilitado somente em desenvolvimento local. Cria sessão e integrante pendente de aprovação administrativa. |
| POST /auth/sign-in/email | `{email,password}`. Sessão persistente no cookie. |
| POST /auth/sign-out | Objeto vazio. Invalida a sessão. |
| POST /google | Objeto vazio. Navegar para `url` retornada pelo Better Auth. Exige provedor configurado. Novas contas Google ficam pendentes de aprovação administrativa; para uma conta existente, o e-mail confirmado precisa corresponder. |
| GET /auth/callback/google | Retorno do Google com state e code. Gerenciado pelo Better Auth. |
| GET /me | `{id,role,status}` e nome, nickname, avatar, capa e `appearance` do próprio integrante. |
| GET /appearance | Preferências visuais do integrante ativo da sessão: tema legado, `consoleTheme`, `mode`, movimento, som, volume e vibração. |
| PUT /appearance | Aplica apenas os campos enviados. O objeto opcional expected compara os valores editados com a base da gravação e retorna 409 em conflito. `consoleTheme` aceita `snes`, `playstation`, `gameboy`, `gameboy-color`, `megadrive` ou `null`; `mode` aceita `system`, `light` ou `dark`. Clientes antigos podem omitir os dois campos novos e o servidor preserva os valores atuais. |

## Feed e imagens

| Método e caminho | Comportamento |
|---|---|
| GET /posts | `{items:FeedPost[],next:string|null,revision:number}`. 10 itens por padrão, limite 20. Repasse next como cursor. Filtros author, game, meeting, externalGame, reviewsOnly e saved. A sequência global é `created DESC,id DESC`; fixados não mudam a ordem. Retorna contagens, campos essenciais do autor e `likedByMe` e `savedByMe` da conta atual. |
| GET /posts/updates?since=:revision | Sincronização incremental do feed global: `{reset,revision,posts,deleted,authors?,hasMore?,next?}`. Lê até 40 revisões por página e retorna as projeções de autores separadas. Usa reset quando o histórico de alterações já expirou. |
| GET /posts/:id | Abre uma publicação diretamente, sem percorrer páginas antigas. Retorna o mesmo conteúdo compartilhado e as interações da conta atual. |
| GET /posts/interactions?ids=1,2 | Interações da conta atual para até 100 IDs, em lote. |
| POST /posts | PostInput. Imagens e menções são arrays de IDs. O UUID opcional operation pertence ao titular. A repetição equivalente retorna o mesmo ID e uma divergência retorna 409. Retorna HTTP 201. |
| PATCH /posts/:id | Autor envia `{body,spoiler,link?}`. |
| DELETE /posts/:id | Autor ou administrador. Remove conteúdo associado. |
| PUT /posts/:id/pin | Administrador envia `{pinned:boolean}`. |
| PUT ou DELETE /posts/:id/like | Curtir ou retirar curtida de forma idempotente. Retorna `{changes,likes,likedByMe}`. |
| GET ou POST /posts/:id/comments | GET lista até 30 em ordem decrescente de ID e aceita `before`. Com `focus=ID` (inteiro positivo), anexa ao fim o comentário e seu pai da mesma publicação que faltarem na página, sem duplicatas, até 32 itens. Foco inexistente ou de outro post mantém a página. Para paginar, use o ID do 30º item em `before`, sem `focus`. Para comentar, envie `{body}`. |
| PATCH ou DELETE /comments/:id | Autor edita com `{body}`. Autor ou administrador exclui. |
| POST /images | Enviar bytes JPEG ou WebP, no máximo 512 KiB. Usar compressImage em src/images.ts. Retorna `{id}`, HTTP 201. |
| GET /images/:id | Bytes JPEG ou WebP. Rascunho visível ao dono. Imagem vinculada visível aos integrantes ativos. A autorização é checada também em respostas 304; mídia usa ETag e `private, max-age=0, must-revalidate`. |

Comentários aceitam `requestId` opcional (UUID) por tentativa. Repetir o mesmo identificador para a mesma conta e publicação devolve o comentário já registrado.

As respostas HTTP da API permanecem `Cache-Control: private, no-store`. O cache compartilhado do feed armazena apenas a projeção coletiva da primeira página, após checar membro ativo; as interações são anexadas depois da leitura. `/posts?saved=1` não compartilha cache. `Server-Timing` e `X-Feed-Cache` identificam duração e HIT/MISS/BYPASS sem incluir dados pessoais.

A tela deve ocultar texto, link e fotos de posts com spoiler até o clique. Vincule imagens recém-enviadas ao criar o post ou atualizar o perfil. O álbum de encontro usa GET /posts?meeting=ID.

## Jogos, acervo e votação

| Método e caminho | Comportamento |
|---|---|
| GET /games ou /games/:id | Lista paginada por before ou ficha individual com `nomination`. |
| POST /games ou PUT /games/:id | Administrador envia GameInput com ficha manual. |
| POST /cycles | Administrador registra um ciclo anterior ou contingência após rodada vazia com `{game,month:"YYYY-MM"}`. Aplica elegibilidade e histórico. |
| GET /cycles/current ou /cycles/:id | Ciclo mais recente cujo mês já começou em `America/Fortaleza`, mantido ativo até registrar o próximo, ou ciclo por ID. Inclui dados do jogo, média e participantes. Ambas retornam `myProgress` e `myRating` da sessão, além de `phase` e `meeting`. |
| GET /cycles/open | Resumo dos ciclos abertos com mês, título, estado e encontro. |
| GET /archive | Filtros platform, genre, year, before. Até 30 ciclos. |
| GET /cycles/:id/participants | Apenas Membros com progresso em playing, tried ou finished e nota opcional. |
| PUT /cycles/:id/progress | `{status}` em new, playing, tried, finished, skip. |
| PUT /cycles/:id/rating | `{score}`, inteiro de 1 a 5. |
| GET /club/month | Projeção com `cycle`, `poll` aberta, `meeting`, `draw` e `openCycles`. Prioriza qualquer encontro em andamento, inclusive de ciclo anterior. Em seguida considera o encontro vinculado ao jogo em destaque. Sem vínculo, considera encontros gerais no mês civil de Fortaleza. `poll.myNominations` conta as indicações da sessão, `poll.nominatingMembers` conta integrantes ativos que indicaram, `meeting.myAvailability` indica se a sessão marcou horário, e `meeting.intentions` e `meeting.checkedIn` distinguem respostas afirmativas de presenças validadas. |
| GET /polls/monthly | Detalhe da primeira rodada de indicações aberta, com autor de cada entrada. Responde `null` quando a janela estiver fechada. |
| GET ou POST /polls | Lista por before. Administrador cria com `{title,opens,closes}`. |
| GET /nominations | Banco histórico de indicações, paginado por before. |
| POST /polls/:id/nominations | `{game,reason?}`, até o encerramento; no máximo três indicações próprias e um uso por jogo no ciclo. Em rodadas mensais, aplica plataformas autorizadas, equivalências e exclusão do histórico. `reason` é opcional. |
| PUT /polls/:id/nominations/:nomination | Substitui uma indicação própria antes do encerramento. |
| DELETE /polls/:id/nominations/:nomination | Remove uma indicação própria antes do encerramento. |
| PUT /polls/:id/vote | `{nomination}`. Substitui o voto durante a janela [opens,closes) de votações sobre decisões. Rodadas de sorteio respondem 409. |
| GET /polls/:id/results | Votações sobre decisões ordenam pelo total de votos. Rodadas mensais retornam a ordem de indicação. |
| PUT /polls/:id/winner | Administrador confirma `{game}` após o prazo somente em votações sobre decisões. Basta um dos líderes e a confirmação é definitiva. |

O cron existente executa o sorteio após a meia-noite do dia 2 em America/Fortaleza. A rotina retoma uma rodada vencida que permaneça sem resultado. Cada jogo elegível tem uma chance igual. O resultado, horário e lista usada ficam em `polls.winner`, `drawn_at` e `draw_entries`. Uma lista vazia resulta em `needs_admin` e aviso privado. Ciclos preexistentes são preservados. Votos registrados antes do V4 permanecem no histórico.

## Encontros e perfis

| Método e caminho | Comportamento |
|---|---|
| GET /meetings | Histórico e próximos encontros, paginados por before. |
| POST /meetings | Administrador envia MeetingInput com slots opcionais e `cycle` opcional para o vínculo explícito. HTTP 201 com comunicado oficial no mesmo lote do agendamento. |
| POST /meetings/planning | Administrador envia `{title,month:"YYYY-MM",slots:[unixSeconds...],cycle?}` para abrir uma enquete com 1–12 horários futuros dentro do mês. |
| GET /meetings/:id | Dados do encontro, disponibilidade por horário/membro, presenças e contribuições. |
| PATCH /meetings/:id | Administrador confirma ou reagenda um encontro. Aceita `cycle` em encontro que ainda está sem vínculo. Edições reais incrementam a revisão e atualizam a confirmação no feed. |
| PUT /meetings/:id/attendance | `{status}` em yes, maybe, no. |
| PUT ou DELETE /slots/:id/availability | Marca ou remove a própria disponibilidade em planejamento, encontro agendado ou em andamento. Fora dessas fases retorna 409. |
| POST /meetings/:id/contributions | `{item}`. |
| DELETE /contributions/:id | Próprio integrante ou administrador. |
| GET /members | Diretório com ID, nome, apelido e avatar. |
| GET /members/:id | Perfil compartilhado com preferências públicas dentro do clube e dia e mês do aniversário quando preenchido. O ano só é retornado ao titular. |
| GET /game-options | Página de até 30 jogos oficiais com items e next. Envie before=next para abrir outra página. |

| PUT /profile | ProfileInput. Substitui o perfil próprio. avatar e cover recebem IDs de uploads privados próprios. |
| GET /members/:id/history ou /members/:id/meetings | Participação individual em ciclos ou encontros. O histórico de encontros reúne intenções e check-ins sem resposta prévia, com `status` anulável, `verified`, `mode`, `cycle`, `published`, `officialScore` e a nota individual publicada `individualScore`. Os ciclos incluem título, mês, capa e avaliação pessoal. Publicações via GET /posts?author=ID. |
| GET /settings | Configurações do clube. |
| GET /notifications | Notificações próprias, paginadas por before. |
| PUT /notifications/:id/read | Marca uma notificação própria como lida. |
| PUT /notifications/read-all | Marca todas as notificações próprias como lidas. |
| PUT /notifications/read-through | Recebe `{through}` e marca as notificações próprias visíveis no aplicativo com ID até esse limite. |

A página de notificações chama `PUT /notifications/read-through` com o maior ID exibido na abertura. Atualizações com ID maior continuam não lidas. A confirmação atualiza o sino. Em caso de falha, o usuário pode marcar as notificações manualmente.

## Administração

| Método e caminho | Comportamento |
|---|---|
| GET /admin/members | Lista e-mail, papel efetivo e status dos integrantes. A administração exige filiação ativa, papel administrativo gravado e e-mail verificado. A identidade do proprietário é vinculada ao ID interno e protegida contra bloqueio por esta API. Somente o proprietário pode mudar o status de outro administrador. |
| PUT /admin/members/:id | `{status}` em active ou blocked. A primeira aprovação emite o QR no mesmo lote. Bloqueio revoga sessões e a reativação conserva a credencial. |
| GET ou PUT /admin/games/:id/draw-review | Consulta ou verifica compatibilidade especial, registro equivalente e evidência. `{compatibility,equivalent?,evidence}`. |
| PUT /admin/cycles/:id/phase | `{phase,reason}` para `awaiting_meeting` ou `closed`, respeitando a ordem das etapas. |
| PUT /admin/meetings/:id/phase | `{phase,reason}` para iniciar, encerrar, adiar ou cancelar. Adiamento e cancelamento atualizam os comunicados. |
| GET /admin/diagnostics | Administração ativa. Estado das provas, validade, contadores do álbum, administradores efetivos, filas e integrações. |
| GET /admin/absences | Total por integrante, com `review` a partir de três ausências. |
| GET /admin/meetings/:id/absences | Registros de um encontro encerrado. |
| PUT /admin/meetings/:id/absences/:member | `{result,reason}`. Resultados `present`, `absent`, `excused` e `excluded`. |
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

- `GET /polls/:id` retorna datas, opções e totais, `myVote`, `totalVotes`, `status`, `tied` e `winner`. Esses campos de votação se referem a decisões do clube. Rodadas mensais devolvem indicações sem totais e incluem `draw_entries`.
- `GET /catalog` indica se a IGDB está habilitada e o ano limite. `GET /catalog/search?q=…&platform=…`, `GET /catalog/platforms`, `GET /catalog/games/:id` e `POST /catalog/import` com `{externalId}` exigem membro ativo. O administrador pode consultar metadados atuais em `GET /catalog/games/:id/refresh` e escolher quais mudanças aplicar pela edição manual.
- `GET /admin/image-usage` retorna consumo agregado, por membro e limites em bytes.
- `POST /auth/request-password-reset` recebe `{email}` e confirma a solicitação genericamente. `POST /auth/reset-password` recebe `{token,newPassword}`. O envio por e-mail exige remetente, credencial, comprovação de plano Free e reserva de cota. A solicitação pública continua genérica se o envio estiver fechado. Um token válido ainda pode redefinir a senha com o provedor configurado.
- O ciclo retorna `participants`, `activeMembers` e `participation` como objeto JSON serializado de contagens por estado. Avaliações sem progresso ficam no acervo e na média do ciclo, enquanto a participação oficial exige progresso.

### Evolução 03.1 — explorar jogos e fichas IGDB

Todas as rotas de catálogo abaixo exigem membro ativo. A busca e a exploração usam o recorte de jogos retrô definido por `IGDB_MAX_YEAR` (padrão 2006). Nenhuma ficha é importada automaticamente.

- `GET /catalog/games/:id/nomination` consulta a disponibilidade oficial. A ficha usa a fonte oficial já vinculada ou envia seus metadados locais como prévia. A escrita revalida tudo com os dados do catálogo importado no servidor.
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

A leitura de perfis e do feed expõe fotos de perfil somente a integrantes ativos. As antigas rotas `PUT /api/profile/character` e `GET /api/progression/cosmetics` retornam HTTP 410 a integrantes autorizados. Consulte a [descontinuação do editor](CHARACTER_DECOMMISSION.md).

## Jornada e conquistas

`GET /api/progression` retorna o nível, XP, progresso e histórico recente da própria conta. `POST /api/progression/sync` processa a revisão pendente pela mesma fila das atualizações em segundo plano e retorna as conquistas concedidas nessa tentativa. `PUT /api/progression/featured` recebe `{ codes: string[] }`, com até três conquistas da própria conta. `GET /api/members/:id/featured` retorna apenas conquistas destacadas do integrante ativo, sem XP.

`GET /api/members/:id/achievements` retorna as conquistas realmente desbloqueadas de um integrante ativo, incluindo descrição, raridade, XP, data de obtenção e indicação de destaque. A rota exige sessão de integrante ativo, faz uma consulta em lote e não revela conquistas secretas ainda não obtidas.

`GET /api/members/:id/progress-summary` exige integrante ativo e retorna `level`, `title`, `xp`, `played` e `credential` (`number` e `joined` em segundos Unix). `badgeCodes` contém até cinco conquistas desbloqueadas, ordenadas por destaque e data, e `badgeCount` informa o total desbloqueado. A rota retorna 404 para perfil indisponível. Durante a pausa de Jornada retorna paused e a credencial, com os campos de progresso vazios. A variante `?credential=1` retorna a mesma projeção da carteirinha, omitindo `played` para evitar calcular uma estatística que ela não apresenta. A rota sem o parâmetro mantém o contrato completo.

`GET /api/progression/xp` retorna regras, recompensas efetivas, contadores diários e histórico recente da própria conta. `GET /api/me` registra o primeiro acesso elegível de cada dia. `POST /api/progression/active` registra o uso diário após dois minutos do primeiro acesso, no máximo uma vez por dia. O cliente acumula intervalos entre interações reais, e o servidor comprova a visita anterior e o intervalo mínimo. O servidor calcula todos os valores. O dia usa o fuso de Fortaleza.

`PUT /api/meetings/:id/attended` recebe `{member}` ou `{qr}` do administrador em encontro iniciado. O servidor deriva `player` ou `listener` pelo progresso oficial e ignora o campo legado `mode`. A intenção de comparecimento é independente. A confirmação fica registrada durante uma pausa da Jornada. O XP só é concedido na confirmação inicial, se a Jornada estiver habilitada.

## Introdução, acervo, listas e recomendações

O retorno privado de `GET /api/me` inclui `onboardingStep`. Contas anteriores podem iniciar a introdução por `POST /api/onboarding/start`. O `PUT /api/onboarding` aceita a etapa numérica original ou um bloco opcional (`block` igual a `identity`, `preferences` ou `month`). Cada bloco grava respostas e avanço em lote. O progresso numérico continua monotônico: 0–2 correspondem à identidade, 3–5 às preferências, 6–9 ao jogo do mês e 10 à conclusão. O progresso pode ser retomado em outro dispositivo.

`GET /api/collection?filter=want&before=ID` retorna `{items,next,counts}` da conta autenticada, com até 24 jogos. Os filtros incluem `all`, `want`, `favorite`, `playing`, `played`, `finished`, `rated` e `reviewed`. `GET|POST /api/game-lists` consulta ou cria listas. A lista coletiva aceita `scope=club&owner=ID` e mostra apenas listas compartilhadas de integrantes ativos. `GET|PUT|DELETE /api/game-lists/:id` exige autoria ou compartilhamento conforme o método. Inclusão de jogos exige autoria em `POST /api/game-lists/:id/items`. Remoções usam `DELETE /api/game-lists/:id/items/:item`. A ordenação recebe o conjunto completo de itens em `PUT /api/game-lists/:id/order`.

`GET /api/recommendations` retorna grupos personalizados à própria conta. O parâmetro `related=1` permite consultar jogos similares de um título favorito, reaproveitando o cache da IGDB. Em `PUT /api/recommendations/feedback`, `choice` aceita `like`, `hide` ou `null` para remover o feedback.

O filtro `all` do acervo inclui jogos das listas próprias, com deduplicação por identidade e aproveitamento de título e capa. Com `counts=0`, a resposta traz apenas `{items,next}` e pula a consulta de totais. O app usa os totais da primeira página de `all` para os filtros e demais páginas. `GET /api/game-lists` retorna `{items,next}` com até 30 listas. O seletor usa `before` para carregar mais listas sob demanda. Em `GET /api/game-lists/:id`, cada item informa `favorite` e `saved` (0 ou 1) relativos ao visitante autenticado, inclusive em listas compartilhadas.

## Notificações do navegador

`GET /api/push` retorna chave pública e preferências. `PUT /api/push/preferences` atualiza categorias e silêncio. `POST /api/push/subscriptions` associa uma inscrição do navegador à conta. `POST /api/push/unsubscribe` remove uma inscrição própria. O envio permanece desligado se o segredo `WEB_PUSH_PRIVATE_JWK` estiver ausente ou inválido.

## Retrospectiva, memórias e calendário

`GET /api/retrospective?year=AAAA&month=M&scope=mine|club` gera uma retrospectiva com dados registrados. O mês é opcional. A versão coletiva usa sessões históricas compartilhadas e participação pública nos ciclos. Experiências pessoais de catálogo entram apenas na retrospectiva do dono. Encontros contam check-ins vigentes em eventos concluídos, incluindo ouvintes. O coletivo conta cada evento uma vez. Jogos em andamento entram no total. A versão pessoal inclui a progressão e os códigos de até oito conquistas obtidas naquele período; a versão coletiva retorna `badgeCodes: null`.

`GET /api/memories` lista fotos publicadas, com filtros por álbum, encontro, jogo, integrante e período. `GET /api/memories/options` apresenta opções. Criação e edição de álbum usam `POST /api/memories/albums` e `PUT /api/memories/albums/:id`, sem duplicar os arquivos. A remoção do álbum preserva as publicações.

`GET /api/calendar?year=AAAA&month=M` retorna os itens do mês e os indicadores em truncated para eventos com horário (timed, até 140), aniversários de integrantes (birthdays, até 100) e de jogos (releases, até 100). Cada limite é independente e o ciclo é incluído à parte. Aniversários de membros exigem adesão em `GET|PUT /api/calendar/preferences`. Eventos especiais usam `POST /api/admin/calendar` e `DELETE /api/admin/calendar/:id`. O aplicativo exporta cada evento como ICS sem endereço.

## Aparência e governança

`GET|PUT /api/appearance` consulta ou atualiza preferências da própria conta. O aplicativo recebe o estado inicial em `GET /api/me`. `GET /api/admin/social` exibe indicadores agregados, disponibilidade dos serviços, catálogo de regras e histórico. `PUT /api/admin/feature-flags` atualiza os módulos pausados, com registro da conta administrativa. Pausar Web Push descarta a fila de entregas do navegador e mantém os avisos internos. Pausar o compartilhamento interrompe novas publicações sociais automáticas e recomendações manuais. O integrante ainda pode retirar consentimento. Publicações históricas e comunicados oficiais permanecem disponíveis.
# Evolução 05

`GET /api/admin/diagnostics` exige administrador ativo e retorna contagens medidas de progressão, push e imagens, estado de configuração de IGDB/Push, última migration conhecida e métricas indisponíveis. `GET /api/admin/progression-queue` exige administrador ativo e retorna o total pendente e falhas persistentes limitadas a 20 registros. Nenhuma rota pública de concessão de XP foi criada.

## Social & Game Feel (Evolução 07)

Todas as rotas abaixo exigem sessão ativa. `GET /celebrations` consulta até 30 eventos pendentes da própria conta; `PUT /celebrations/:id/claim` recebe `{client}` (UUID) para reservar o evento por 60 segundos e `PUT /celebrations/:id/ack` recebe o mesmo cliente ao concluir/dispensar a exibição. Uma reserva concorrente retorna `claimed:false`; uma confirmação sem a reserva correta retorna 409.

`GET /activity/preferences` lista compartilhamentos automáticos por categoria. `PUT /activity/preferences` recebe `{kind,enabled}`. Categorias: `catalog.playing`, `catalog.finished`, `cycle.played`, `cycle.finished`, `achievement`, `level`, `list` e `meeting`. Os valores iniciais são `false`; a adesão afeta eventos futuros.

No feed, `GET /posts` aceita `saved=1`, retorna ordem cronológica e inclui `activityKind`, `activityRef` e `activityTitle`, além das interações individuais da sessão. `PUT|DELETE /posts/:id/save` salva ou remove uma publicação da própria coleção. Publicações aceitam curtidas, comentários e salvamento; reações temáticas estão disponíveis somente em comentários.

`POST /posts/:id/comments` aceita `{body,parent?,mentions?}`; `parent` deve ser comentário raiz da mesma publicação e `mentions` aceita até oito IDs de integrantes ativos. `GET /posts/:id/comments` inclui `parent`, reação própria, totais e participantes. `PUT|DELETE /comments/:id/reaction` cria/remove uma reação temática. `PATCH|DELETE /comments/:id` edita/exclui comentário com as permissões existentes; excluir uma resposta raiz também remove suas respostas em cascata. Respostas têm somente um nível. Notificações de resposta e menção referenciam a publicação e o comentário para abrir o ponto correto. `POST /recommendations/share` recebe `{provider:"club"|"igdb",game}` e cria uma recomendação direta no feed.

A Evolução 10 encerrou as rotas de diário, afinidade, desafios, missões e Jogando agora. Consulte o [relatório de homologação](../EVOLUCAO_10.md).

`PATCH /api/games/:id/preferences` aceita `{favorite?,wishlist?}` em jogos manuais e grava apenas os campos enviados para a conta ativa. A ficha local e o acervo retornam esses marcadores para a mesma conta.

### Experiência presencial · Fase 02

Todas as rotas abaixo usam o prefixo `/api` e exigem conta ativa. As mutações exigem a origem do aplicativo.

| Método e rota | Autorização e contrato |
| --- | --- |
| GET /credential/qr | Titular ativo. Devolve o QR original da primeira aprovação. Apenas leitura. A rota PUT foi removida. |
| POST /admin/credential | Administração. Recebe `{qr,meeting}` e devolve ID, nome e número para conferência. Exige membro ativo e elegível no encontro em andamento, com presença ainda pendente. A confirmação usa PUT /meetings/:id/attended e revalida a elegibilidade. |
| POST /admin/credentials/export | Administração ativa. Recebe `{}` e retorna `cards` com `name`, `number`, `joined` (segundos Unix) e `qr` original de todos os integrantes ativos com QR emitido, inclusive administradores. Cada registro exportado é auditado no mesmo lote. O painel monta até 24 SVGs por página. |
| PUT /admin/meetings/:id/revoke | Administração. `{member,reason}` remove check-in enquanto o encontro está em andamento. Se o Final Score já foi publicado, a auditoria indica se o integrante tem cédula publicada e preserva o resultado. Após o encerramento, usar a correção de ausências. |
| PUT /admin/contributions/:id/validate | Administração. Confirma o item de um presente no encontro em curso. O item validado fica preservado. |
| GET /meetings/:id/lobby | Presente ou administração. Retorna jogo, mês, estado, turno, `startedTurn`, `turnBlocked`, revisão, participantes, marcas próprias em JSON, comentário próprio e resultado publicado. A mesa de recepção pode ser montada por qualquer membro ativo a partir de GET /meetings/:id. |
| GET /meetings/:id/sync | Membro ativo com franquia vigente. Revisão da recepção e dos detalhes do encontro, fase, revisão de cédulas e janela de atualização. HTTP 503 quando prova ou reserva indisponível. |
| PUT /meetings/:id/lobby | Administração usa `{action:"start",order:[ids]}`, `{action:"next",revision,member}` ou `{action:"reveal",revision}`. Só o jogador da vez pode enviar `{action:"start_turn",revision}`; durante seu turno usa `{action:"draft" ou "done",revision,marks:[…],comment?}` (comentário opcional de até 1000 caracteres) ou `{action:"waive",revision,confirmed:true}`. Após a resolução, o próximo elegível pode iniciar. A administração pode enviar `{action:"block_turn" ou "release_turn" ou "interrupt_turn",revision,reason}`. Interromper devolve o jogador pendente ao fim da fila e preserva seus dados; se estiver sozinho, poderá reiniciar. Cada ação exige revisão atual. Em conflito 409, atualizar a sala. Só o rascunho aceita null nas cinco posições. |
| GET /admin/meetings/:id/summary | Administração. Contadores de presenças, ausências previstas, contribuições, avaliações concluídas e pendentes e publicação, enquanto o encontro está em andamento. |
| GET /verdicts/:id | ID de encontro. Retorna null até publicar. Depois inclui jogo, ciclo, encontro, nota, categorias e avaliações completas. |
| GET /official/:provider/:id | Fichas club e igdb. Retorna os resultados oficiais do jogo, inclusive sem veredito. |
| GET /hall | Resultados com nota e posição compartilhada nos empates. |

| Estado do encontro | Operação administrativa de presença |
| --- | --- |
| Planejamento ou agendamento | Planejar e confirmar horários. O check-in ainda está fechado. |
| Em andamento com Final Score em aberto | Validar presença elegível ou remover check-in com motivo. |
| Em andamento com Final Score publicado | Corrigir check-in com motivo e manter a cédula publicada. |
| Concluído | Registrar correção de ausência na rota administrativa de ausências. |
| Cancelado ou adiado | Check-in e revogação indisponíveis. |

O encontro de ciclo exige início do Final Score antes de registrar `completed`. Esse registro consolida ausências e inicia o prazo excepcional se houver pendências. A transição para `awaiting_close` exige publicação e encerramento presencial. Só então a administração confirma `closed`.

## Cartas colecionáveis

As respostas de listagem e resgate incluem `remaining`, saldo observado da reserva compartilhada do dia UTC. Ao esgotar, HTTP 429 com código `collectibles_daily_quota_reached`.

Rotas sob `/api`. Exigem sessão de membro ativo e cota atestada. A pausa de Acervo bloqueia as rotas do jogador. As rotas administrativas exigem papel efetivo de administrador. Respostas privadas usam `Cache-Control: private, no-store`.

| Rota | Contrato |
| --- | --- |
| GET /collectibles?before= | Página de até 12 edições lançadas em ordem decrescente. `{cards,next,released,collected}`. Cada edição sem posse aparece uma vez, com `serial`, `claimedAt` e `front` nulos. Edições possuídas incluem os exemplares da sessão. |
| POST /collectibles/redeem | `{qr}` com prefixo `CDG-CARD:` e UUIDv4. Retorna `{card,alreadyOwned,firstOfEdition,collected,released}`. `firstOfEdition` só é verdadeiro no primeiro resgate do titular naquela edição. Não exige encontro ou presença. O mesmo QR pode ser resgatado por qualquer conta ativa, uma vez por carta. |
| GET /collectibles/:edition/art/:side | WebP privado. `side` aceita `front` ou `back`. Frente exige titularidade e ambas exigem lançamento. `v` é a revisão de cache da URL, não um parâmetro para seleção de arquivo. |
| GET /admin/collectibles?before= | `{editions,next}`, até 12 cartas cadastradas, com artes, número de titulares e `releasedAt`. |
| GET /admin/collectibles/preview?path= | Prévia de WebP instalado, sob o prefixo de artes. Até 350 KiB. |
| POST /admin/collectibles | `{edition,title,game,front,back,existingQrCode?}`. Emissão de um QR imutável por carta, lançamento automático e auditoria atômicos. Retorna 201 e `{edition}`. |
| PATCH /admin/collectibles/:edition | `{title,game,front,back}`. Corrige metadados e audita. |
| POST /admin/collectibles/:edition/release | Somente tiragens legadas: revalida as artes e publica a tiragem definitivamente. |
| POST /admin/collectibles/:edition/export | `[{serial:1,qr}]`. Um QR permanente por carta; exportação auditada. O campo serial é legado e não identifica uma cópia. |

Carimbos de tempo usam segundos Unix. O resgate retorna 400 para formato inválido, 404 genérico para código desconhecido ou indisponível à conta, 429 ao atingir os limites e 503 quando a cota não pode ser verificada. Valem os 401 e 403 da autorização do Clube dos Gamers.
