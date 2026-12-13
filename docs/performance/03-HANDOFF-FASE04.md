# Clube dos Gamers — Fase 03

13/12/2026 · implementação local de Smart Prefetch, preservando as fases 01 e 02. Sem deploy. Fase 04 não iniciada.

## Implementação e limites

- P01: coordenador central com **uma tarefa especulativa em execução e até oito inícios por sessão**. A fila guarda somente metadados; consultas, feed e catálogo conservam seus caches e chaves completas. Falhas especulativas não recebem retry automático.
- P0: requisições reais, ações explícitas e carregamento solicitado de módulos têm precedência. Trabalho antecipado reivindicado pela navegação é compartilhado; o restante em execução recebe cancelamento lógico. A fila reavalia prioridade e disponibilidade antes de cada início.
- P1: foco visível por teclado ou hover de mouse mantido por 160 ms prepara destinos principais. Saída do foco/hover cancela o interesse correspondente; touch e passagem breve do cursor não disparam preparação. Não se montam telas antecipadamente.
- P2: primeiro post útil efetivamente apresentado libera Perfil, Jogos e Clube, sequencialmente em ociosidade, substituindo os imports simultâneos após 2,5 s. Feed vazio/erro não libera essa preparação oportunista. Uma próxima página do catálogo pode ser lida apenas do cache local quando o sentinela existente se aproxima.
- Perfil próprio: reutiliza pessoa já recebida em `/me`, resumo existente no cache geral e snapshot do feed por autor no IndexedDB/RAM existentes. Hidratação do disco não concede novo frescor. Não antecipa histórico, acervo, conquistas completas, QR ou administração.
- C04: consultas de metadados do catálogo contabilizam consumidores reais. A saída do último consumidor agenda aborto após **150 ms**; reassinatura nesse intervalo preserva a mesma chamada. Sessão encerrada aborta imediatamente; geração, identidade do trabalho e sinal são conferidos antes de aceitar a resposta. Persistência de metadados públicos mantém o contrato existente, sem overlays privados.
- Oculto, offline, saveData, conexão identificada como lenta ou input pendente impedem inícios. Eventos de visibilidade/conexão acionam suspensão/retomada; sem polling. Ausência de Network Information é tolerada e ausência de requestIdleCallback usa agendamento único de 100 ms. Respostas 429/503 suspendem a especulação pelo restante da sessão.

## Orçamento e instrumentação

**Prefetch remoto permanece desativado e fechado por padrão.** Não existe comprovação atual de franquia agregada nem reserva apropriada para especulação geral. O caminho de consulta antecipada só verifica cache/pedido real existente; ausência ou vencimento não gera GET. Catálogo tampouco busca a próxima página no Worker antes da ação real. Nenhuma chamada especulativa a IGDB/YouTube, alteração de guard, Worker, D1, cron, dependência ou periodicidade nova.

Impacto adicional deliberado: **R$ 0**, compatível com ZERO_COST_POLICY.md. Preparação utiliza apenas RAM/IndexedDB e Static Assets existentes autorizados pelo escopo. Assets podem transferir bytes; isso não autoriza ampliar consumo de Worker, bancos ou provedores. A sessão Cloudflare disponibilizada pelo proprietário não precisou ser utilizada. Ativação futura requer comprovação agregada válida e reserva específica antes de cada operação; mudar somente uma flag não atende à política.

Instrumentação local existente registra `prefetch:started`, `completed`, `used`, `cancelled`, `skipped-fresh` e `blocked-budget`, com sufixo `module`, `query`, `feed` ou `catalog`, sem payload privado/telemetria remota. Uma tarefa só conta como aproveitada após preparação bem-sucedida e reivindicação real; itens cancelados antes de iniciar e hits frescos não entram no denominador. Para cada tipo, usar `used / started`, sem misturar módulos com dados. Zero inícios de consultas remotas não constitui uma taxa de aproveitamento mensurável.

Resource Timing da Fase 00 permanece disponível. Não se atribuiu o total de bytes/dependências de um import ao prefetch: cache do navegador e trabalho real simultâneo impedem atribuição inequívoca nesta validação. Os mocks confirmam zero consultas remotas especulativas nos caminhos testados; não há medição financeira ou ganho de latência alegado.

## Validação direcionada

- `pnpm typecheck`: aprovado.
- `node --test tests/prefetch-queue.test.mjs`: cinco testes aprovados, cobrindo prioridades, concorrência, deduplicação, reivindicação, descarte de conclusão antiga, limite, ausência de retry e suspensão/reset.
- Chromium, viewport 390×844, fixtures existentes: cinco cenários distintos em `tests/browser/smart-prefetch.spec.ts`. Cobrem primeiro post/P0 antes de importação, módulo compartilhado pela navegação, revisita fresca sem novas consultas, orçamento fechado, logout durante import, conexão/visibilidade/fallback, próxima página somente após clique e cancelamento/reassinatura do catálogo.
- Build diagnóstico existente usado apenas para servir o cliente aos testes; nenhum benchmark, suíte completa, Lighthouse, matriz de navegadores ou sessão prolongada. Repetidos somente casos afetados por ajustes de código/fixtures.

## Arquivos desta fase

Novos: `src/prefetch-queue.ts`, `src/prefetch.ts`, `src/screen-modules.ts`, `tests/prefetch-queue.test.mjs`, `tests/browser/smart-prefetch.spec.ts` e este handoff. Integrações: `src/api.ts`, `src/main.tsx`, `src/feed.tsx`, `src/feed-cache.ts`, `src/catalog.tsx`, `src/catalog-cache.ts`; atualização breve de `docs/STATE.md`. Demais alterações no checkout pertencem às fases anteriores e foram preservadas.

## Limitações e orientação para a Fase 04

Import nativo não oferece aborto físico: uma transferência de código já iniciada pode terminar depois de perder relevância. O cancelamento impede continuidade/contagem na sessão encerrada e a fila não sobrepõe outro import especulativo enquanto ele termina; navegação real nunca aguarda essa fila. Storage já iniciado também pode terminar, mas hidratação privada confere geração e sinal antes de gravar RAM. Pressão/indisponibilidade pode descartar oportunidades; não existe garantia de preparar toda tela, especialmente sem um post útil. Testes simulados não homologam dispositivo físico, produção, franquias, latência populacional ou memória prolongada.

Próximo gargalo conhecido: I01, miniaturas da grade ainda baixam/decodificam o original antes do canvas de 192 px. Reutilizar baseline e contratos existentes; medir bytes/dimensões de imagens relevantes e custo de renderização antes de escolher variantes ou virtualização. Variantes exigem estimativa de armazenamento/leituras e validação de custo; virtualização depende de evidência de pressão de DOM. Preservar mídia histórica, autorização, temas e interface definitiva do Sol. Não ampliar prefetch ou polling como substituto dessa análise. Nenhuma implementação de imagens/renderização foi iniciada nesta fase.
