# Auditoria de performance V2 — Clube dos Gamers

Data de execução 02/12/2026. Referência anterior `9386d95`.

## Alterações implementadas

- Home preservada no DOM entre rotas, mantendo cards, imagens e rolagem. Removida a repetição de scrollTo durante 1,5 segundo.
- Até oito feeds em memória, separados por usuário e filtro, com até 100 posts por cópia. Retorno rápido ao perfil reaproveita o feed. A Home continua com sincronização incremental.
- Cache de consultas com validade por categoria, revalidação silenciosa e deduplicação. Configurações usam 300 segundos, membros/jogos 120, central/jogo do mês 60, notificações 20 e demais consultas 30. Mutações continuam forçando atualização por versão ou invalidação explícita. Logout limpa o cache e respostas sem autorização retiram os dados da consulta.
- Diretório de integrantes restrito a rotas que o utilizam. Histórico e encontros do perfil consultados somente na aba Participação.
- Gravações de feed agrupadas por 200 ms. A limpeza consulta chaves, evitando copiar todos os posts do IndexedDB a cada gravação.
- Agendador compartilhado de feed e jogo do mês, suspenso em página oculta ou offline, com backoff. A Home oculta cancela sua inscrição. Atualização manual preservada.
- Pré-carregamento dos módulos Perfil, Jogos e Clube após 2,5 segundos, somente para sessão validada, respeitando economia de dados e conexão 2G.
- Contexto de sessão separado do diretório e jogos para os cards e avatares. Retratos estáticos dos personagens reutilizados no feed, com limite de 100 composições.
- Primeira foto do feed prioritária, demais sob demanda, com decodificação assíncrona. Novas fotos comprimidas em WebP. Avatar limitado a 512 px, capa a 1280 px e foto de publicação a 1920 px. Envios independentes de avatar e capa paralelizados.
- `/me` reaproveita uma consulta conjunta de membro e preferências. Feeds privados/filtrados incorporam curtida e favorito na consulta de projeção, reduzindo uma operação sequencial. O cache coletivo continua sem interações pessoais.

## Método e baseline

Antes das alterações de produção, foi executado `performance-v2.spec.ts` no código anterior com 12 posts sintéticos de texto, viewport de 390 × 844, latência simulada de 80 ms, download de 200.000 bytes/s, upload de 90.000 bytes/s e CPU limitada em 4×. Cada fase abre o app e faz três percursos Home → Perfil → Home. “Frio” e “quente” indicam o estado do feed do navegador, com sessão já criada. O cronômetro inclui Playwright e não representa INP.

O baseline teve 21 chamadas de API por fase. Primeira publicação em 703 ms no frio e 1.290 ms no quente. Retornos frios de 666, 576 e 547 ms, quentes de 1.121, 726 e 761 ms. Uma amostra por fase, sujeita a variação do computador e execução dos processos locais. Logs em `.local/performance-v2-baseline-mobile.log`, fora do Git.

## Comparativo móvel final

| Medida | Baseline | V2 |
| --- | --- | --- |
| Requisições por fase com três percursos | 21 | 10 |
| Primeira publicação, cache frio | 703 ms | 763 ms |
| Primeira publicação, cache quente | 1.290 ms | 1.090 ms |
| Mediana de retorno à Home, fase fria | 576 ms | 329 ms |
| Mediana de retorno à Home, fase quente | 761 ms | 377 ms |

Redução de 52,4% nas chamadas totais desse percurso. Retornos finais frios de 380, 329 e 274 ms, quentes de 638, 377 e 335 ms. A mediana quente caiu 50,5%. A primeira abertura fria variou +60 ms, sem amostra suficiente para distinguir ruído de uma regressão pequena. A meta de 500 ms em cache quente móvel e a meta de 200 ms de navegação ainda não foram atingidas nesta amostra. As duas consultas secundárias do perfil foram adiadas e os retornos rápidos eliminaram as novas chamadas de ciclo, atualização incremental e feed de perfil.

Na suíte funcional sem throttling, primeira publicação fria em 227,7 ms e quente em 120,9 ms, LCP de 256/132 ms e CLS de 0,0563. São fixtures e condições diferentes da medição móvel e não devem ser comparadas diretamente aos tempos da tabela. Nenhum desses números é percentil de usuários reais. Logs finais em `.local/performance-v2-final-mobile.log` e `.local/performance-v2-release-ui.log`.


## Consultas e índices

Contagem por inspeção do caminho executado, sem incluir chamadas internas de Better Auth, limitador, triggers ou agendamento. `/me` elimina a segunda consulta ao membro/preferências. Feeds filtrados passam de IDs + projeção + interações para IDs + projeção com interações. Estado/revisão do feed e autorização continuam sendo consultados. O cache HIT global continua consultando a personalização da conta.

O benchmark legado foi reexecutado com 100, 1.000, 10.000 e 50.000 publicações. Medianas da consulta antiga de 20 itens e da projeção indexada de 10 itens foram respectivamente 6,711/18,262 ms, 13,719/19,726 ms, 37,022/21,423 ms e 194,823/15,364 ms. Linhas lidas foram 654/190, 6.758/189, 67.806/189 e 339.127/183. O EXPLAIN confirma o índice cronológico existente. São tamanhos de página diferentes e o script conserva a projeção histórica, portanto esses resultados servem para reavaliar o custo fixo, sem comprovar ganho da V2. O gargalo em bancos pequenos continua documentado. Nenhum índice novo foi acrescentado sem uma consulta que justificasse seu custo de escrita.

## Mídia e bundles

JS inicial anterior de 406,73 kB, 127,93 kB gzip. Build V2 de 409,24 kB, 128,73 kB gzip. O aumento de 2,51 kB bruto corresponde ao cache, agendador e manutenção da Home. CSS de 92,30 kB, 18,15 kB gzip. Novo módulo de retrato estático carregado sob demanda. Fontes existentes preservadas.

O benchmark móvel usa texto e não permite alegar redução percentual de transferência de fotografias. As fotos existentes continuam com o formato e bytes já armazenados. A autorização e o ETag continuam obrigatórios a cada consulta de mídia. Não há transformação paga, duplicação automática de imagens antigas ou relaxamento do cache privado. Variantes separadas de miniatura/feed/ampliação de uma mesma fotografia ainda exigem uma implementação de armazenamento e quota específica. As dimensões por finalidade desta entrega são aplicadas aos novos uploads.

## Segurança e custo

Conferência no painel da conta em 02/12/2026 confirmou Workers Free como plano atual, D1 agregado com 1,1M/5M linhas lidas, 1,58k/100k escritas, 24,56 MB/5 GB e 10/10 bancos. A ocupação dos slots impede criar banco adicional. O consumo diário de leituras e escritas estava abaixo de 70%. O conector não tinha permissões de leitura de faturamento e a conferência foi feita no painel autenticado.

A entrega utiliza Worker, D1 dedicado e Static Assets existentes. Custo adicional de serviços de R$ 0. O processamento de fotos e retratos ocorre no navegador. A redução de requisições evita trabalho no Worker e D1, mas não é uma previsão do consumo agregado da conta. Sem migration. Dados, contas e configurações são preservados.

## Metas e limites

- A medição de abertura quente inferior a 500 ms só pode ser afirmada para o cenário desktop sem throttling descrito nos resultados. A meta em celular real permanece sem comprovação.
- Retorno em até 200 ms, LCP móvel até 2,5 s e INP até 200 ms exigem amostra específica. O tempo de clique do Playwright não equivale a INP.
- CLS observado na suíte funcional é uma medição de laboratório. Não representa percentis em aparelhos reais.
- A sincronização de feed/jogo do mês foi centralizada. Conquistas continuam vinculadas a fatos e eventos, notificações à consulta existente. Não foi acrescentado polling de conquistas.
- Catálogo já utiliza metadados locais, resumo da seleção, cache público de capas, cancelamento por AbortController e prefetch limitado. A suíte valida falha da IGDB e cache vencido. Esta entrega preserva esse caminho.
- A Home preservada resolve a remontagem dos cards. Virtualização de listas extensas permanece condicionada à medição do custo do DOM e às alturas variáveis de fotos/comentários, conforme o requisito de benefício comprovado. O limite do cache não é um limite de posts disponíveis no feed.
- Teste físico, sessão Google real, CPU/P95 em produção e redução de bytes de fotos reais ainda precisam de medição. Essas lacunas não são declaradas como metas atingidas.

## Arquivos afetados

`src/main.tsx`, `src/home-widgets.tsx`, `src/feed.tsx`, `src/feed-cache.ts`, `src/api.ts`, `src/context.ts`, `src/ui.tsx`, `src/current-game.tsx`, `src/foreground-refresh.ts`, `src/static-avatar.tsx`, `src/character.tsx`, `src/profile.tsx`, `src/images.ts`, `server/auth.ts`, `server/core.ts`, `server/index.ts`, `server/feed.ts`, fixtures locais em `scripts/e2e-server.mjs`, testes de navegação, fluxo funcional e medição móvel, `docs/ARCHITECTURE.md`, `docs/PERFORMANCE.md` e `docs/STATE.md`.

## Validação e publicação

`pnpm typecheck` aprovado. `pnpm test` aprovado com 38 testes durante a implementação e os 38 testes Node/D1 repetidos no build final. Build Vite/Wrangler dry-run aprovado. Suíte completa Playwright com 13/13, seguida de 3/3 testes afetados após o ajuste final de cache e 1/1 no WebKit/iPhone emulado. O fluxo completo cobre oito larguras, publicação, comentários, votação, progresso e catálogo. A fixture local promove apenas as contas administrativas dos testes, sem alteração de permissão em produção.

As primeiras rodadas localizaram seletores ambíguos ao preservar o DOM oculto e uma fixture que assumia que todo cadastro de teste era administrador. Ambos foram corrigidos. Uma rodada concorrente encontrou conflito na porta local e nos arquivos de trace. As verificações finais foram serializadas.

Commit `3dd66af` enviado à branch `codex/aplicativo-android` e publicado no Worker dedicado, versão `be7f15f7-b59d-4a5c-b2da-10fcc815d267`. O domínio oficial respondeu 200 para Home, manifesto e service worker. O bundle `/assets/index-DKxA_U4I.js` coincidiu byte a byte com o build local. `/api/me` e `/api/posts` responderam 401 sem sessão com `private, no-store`. O primeiro smoke recebeu HTML da versão anterior durante a propagação. A repetição confirmou o build novo em `/` e com query de release. Login Google real e sessão autenticada em produção não foram exercitados nesta validação.

