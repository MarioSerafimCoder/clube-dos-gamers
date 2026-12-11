# Clube dos Gamers · Relatório da Fase 02

11/12/2026 · Entrega local · [Contratos da API](API.md) · [Handoff da Fase 03](HANDOFF-FASE03.md)

## Fluxo implementado

A administração inicia o encontro na aba Clube. Apresentar a carteirinha gera um QR opaco permanente na primeira consulta. A reemissão invalida o anterior sem mudar o número. A câmera lê o código no dispositivo, a administração confere o nome e confirma. A seleção manual usa a mesma validação de integrante ativo e lista de ingresso, inclusive sem intenção prévia.

O Lobby exige presença ou permissão administrativa. O progresso oficial do ciclo define jogadores e ouvintes. A administração ordena os jogadores, abre o Final Score e avança após conclusão ou renúncia explícita. Chegadas tardias entram na fila enquanto o encontro e a votação estiverem abertos. Cada jogador grava apenas suas notas. O rascunho salvo volta após reconexão. Revisões desatualizadas recebem 409. Uma mudança para “não joguei” não permite pular o turno.

A administração revela assim que todos terminam. Se encerrar a parte presencial com pendências, os jogadores podem concluir individualmente até 24 h depois. O servidor bloqueia novas notas no limite. O cron existente ou a próxima abertura da sala efetiva a publicação vencida. O fechamento do ciclo exige revelação e encerramento presencial. Cancelamentos impedem o veredito e a contagem de ausências.

A média de todos os inteiros válidos equivale à média das notas individuais porque cada avaliação tem cinco categorias de peso igual. As notas originais ficam no registro oficial. A apresentação usa uma casa decimal. A publicação registra o resultado, o post e o XP na mesma transação. Sem avaliações válidas, o encontro recebe “Sem veredito” e fica fora do Hall. O Hall usa classificação por média integral com posição compartilhada nos empates.

## Alterações e decisões

- `migrations/0040_final_score.sql` acrescenta QR, validação de itens, sessão, notas e ajustes. Substitui os gatilhos de contribuição e recompõe a visão de totais sem apagar eventos. A Fase 01 usava 50/20 XP e premiava o cadastro de item. Agora a base é 150/50/75 para presença, contribuição validada e Final Score publicado. Valem as cotas, a redução e a pausa da Jornada. Correções motivadas geram estorno ou restituição pelo valor efetivamente concedido.
- `server/{scores,meetings,lifecycle,games,members,index,progression,retrospective}.ts` e `shared/progression.ts` implementam autorizações, transições, histórico, recompensas e expiração. A consulta de encontros do perfil inclui check-ins sem intenção prévia.
- `src/{credential-qr,lobby,verdict,meetings,profile,games,external-game,feed,journey,xp-guide}.tsx`, `src/{api,progression-feedback}.ts` e `src/club.css` conectam os fluxos existentes. `package.json` e o lockfile incluem os dois módulos de QR carregados sob demanda.
- `tests/club.test.mjs`, `tests/browser/monthly-experience.spec.ts` e `scripts/e2e-server.mjs` cobrem a API e a experiência de dois dispositivos. Diretrizes, API, schema, dependências, estado e guia de progressão foram atualizados.

## Custo e limites

O Worker, o D1 e o cron existentes bastam. Cada ação usa uma requisição, exceto a leitura por câmera seguida da confirmação. A sala consulta acesso e um lote com cabeçalho e participantes. Cada salvamento atualiza revisão e avaliação. A publicação grava um resultado, um post e até uma concessão por avaliação válida. A verificação de vencimentos usa o índice de sessões abertas. Ficha, Hall e detalhe consultam a API privada, sem nova API externa.

O intervalo de 12 s opera apenas em localhost com a página visível e ativa. Fora do ambiente local, a sala atualiza por ação, retorno ao primeiro plano, reconexão ou botão. A franquia compartilhada de produção não foi verificada. Nenhum recurso remoto, upgrade, deploy ou push. A câmera real e o uso simultâneo em rede móvel precisam de homologação. A efetivação automática do resultado pode aguardar a próxima execução do cron, sem prolongar o prazo para votar.

## Validação local

- `pnpm typecheck` e `pnpm test` passaram. Foram 58/58 testes, incluindo build Vite, verificação de temas e dry-run do Worker. A suíte D1 verificou as chaves estrangeiras, o isolamento dos ciclos, o sigilo, o conflito de revisão, a reversão de uma falha forçada no feed, o prazo, o cancelamento, a nota zero e os empates. Uma execução intermediária teve falha no teste do limitador de leitura. As reexecuções passaram sem alterar o limite.
- `pnpm test:ui` passou nos 75 cenários originais. O novo fluxo com dois dispositivos passou separadamente no Chromium. Após os ajustes finais, os dois cenários de `monthly-experience.spec.ts` passaram tanto no Chromium móvel quanto no WebKit móvel, 4/4. Chromium usou o SVG real da carteirinha como vídeo simulado. O WebKit do ambiente não disponibilizou a câmera e exercitou a alternativa manual.
- `node scripts/simulate-progression.mjs` confirmou o nível 100 em 36.636 XP. `pnpm benchmark:feed` concluiu com dados sintéticos. Na amostra de 50 mil posts, a página de dez itens leu 183 linhas e teve mediana de 17,803 ms. Essa medição não estima consumo do Lobby em produção.
- `git diff --cached --check` passou. A pasta preexistente `output/` permaneceu fora do commit.
