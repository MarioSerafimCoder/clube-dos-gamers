# Clube dos Gamers - Final Fix

13/12/2026. Correções sobre `4105d9ddda229548de9b0f3516bf63fa27090d36`, sem refatoração da arquitetura 00-04. Não há migration nova, novo recurso remoto ou dependência.

| ID | Problema confirmado | Solução | Teste direcionado | Resultado | Status |
|---|---|---|---|---|---|
| FIX-01 | Visibilidade inicial verificava somente o eixo vertical. O limite zero do observer também podia registrar contato sem área e não avisar a entrada posterior. | Observer na caixa reservada do carrossel/grade, recorte nos dois eixos e threshold positivo; fallback por eventos de scroll/resize com recorte dos ancestrais. Observadores/listeners são liberados ao admitir a imagem ou suspender. | Carrossel com três fotos: só a primeira inicia; navegação admite a segunda; retorno reutiliza a primeira. Repetido sem IntersectionObserver. | Dois cenários aprovados; nenhuma foto completamente oculta antecipada. | Resolvido |
| FIX-02 | Activity oculto não recebia o evento de publicação; cada Feed visível podia executar seu próprio GET. | Confirmação central com um GET compartilhado, seguida de atualização das vistas RAM/IndexedDB compatíveis. O compositor aguarda a confirmação; a revelação do perfil usa o cache atualizado. Filtros, IDs, pins, exclusões e geração são preservados. | Publicar foto com perfil oculto, retornar imediatamente e abrir o novo post; Home atualizada, outro autor intacto e um único GET de entidade. | Aprovado; sem atualização manual. | Resolvido |
| FIX-03 | Cleanup podia remover o controlador e deixar busy/loadingMore ativo; finally antigo podia atingir trabalho novo. | Normalização na reativação/cleanup e checagem de identidade do controlador/escopo. Páginas válidas permanecem. Ocorrências equivalentes corrigidas em usePaged, feed e catálogo. | Cancelar paginação ao sair e retomar arquivo, feed e catálogo. | Dois cenários aprovados, cobrindo os três fluxos. | Resolvido |
| FIX-04 | Alterações locais e persistência renovavam syncedAt sem validação da lista. | Renovação explícita somente em resposta pertinente de lista/sync. Separados syncedAt, localChangedAt, accessedAt e persistedAt. Registros legados sem validationVersion confiável são stale. Cerca de mutação e patches confirmados impedem GET antigo de sobrescrever confirmação; tombstones impedem ressurreição. | Curtida em lista vencida não muda syncedAt; retorno revalida; GET anterior não desfaz nova confirmação. Regressões de exclusão, propagação e IndexedDB. | Aprovado; conteúdo útil permanece durante revalidação. | Resolvido |
| FIX-05 | Grade ainda recebia o original inteiro. | Novos uploads de publicações geram principal e miniatura no dispositivo, com um bitmap de origem. Miniatura em chunk RIFF CDGT do mesmo WebP/payload, com orçamento combinado. GET seleciona a miniatura; legado usa original. Avatar novo usa 192 px; capa mantém até 1280 px. | Corpus local; decode do WebP completo por leitor sem conhecimento do chunk; autorização, propriedade, MIME, ETag/304, fallback, cota atômica, fingerprint e exclusão no workerd/D1. | Miniaturas 13.008-17.982 bytes; até 97,07% menos bytes que a principal. | Resolvido |

## Mídia: bytes e armazenamento

Corpus determinístico já existente, sintético; não são fotografias de integrantes. JPEG de entrada; valores em bytes, sem incluir cabeçalhos HTTP.

| Dimensão de origem | Entrada anterior | Principal nova | Miniatura | Total armazenado | Redução na grade vs principal |
|---|---:|---:|---:|---:|---:|
| 512 px | 72.573 | 45.366 | 17.982 | 63.356 | 60,36% |
| 1280 px | 470.552 | 330.808 | 15.764 | 346.580 | 95,23% |
| 1920 px | 515.563 | 443.486 | 13.008 | 456.502 | 97,07% |

Na maior amostra, a grade passa de 515.563 bytes da imagem anterior para 13.008 bytes da miniatura nova: redução de 97,48%. Principal + miniatura + cabeçalho usam 456.502 bytes, 11,46% menos armazenamento que a entrada anterior nessa amostra. Isso não estima a distribuição de arquivos reais.

O pacote inteiro fica dentro de 512 KiB; principal reserva espaço para miniatura e cabeçalho. Mantidos 8 MiB/integrante, 64 MiB/clube e até quatro fotografias por publicação. A fotografia JPEG principal mira até 1280 px; capturas PNG/WebP preservam possibilidade de até 1920 px e qualidade mais alta. A miniatura mira 192 px e até 32 KiB. Não há quatro versões automáticas nem processamento remoto. Se o encoder não produzir a miniatura elegível, há fallback para principal única.

As duas representações ficam no mesmo image_payloads.data já existente. Seu tamanho combinado é contabilizado pelo image_usage e pelos triggers de cota existentes; upload e associação continuam em batch, e a exclusão/cascade remove o payload inteiro. O upload não acrescenta linha ou instrução D1; cada leitura mantém as consultas de autorização/metadados e payload existentes. A grade pede somente a miniatura. URLs de variantes distintas não compartilham automaticamente a mesma resposta HTTP: abrir principal e grade pode exigir dois requests, inclusive quando o fallback histórico entrega os mesmos bytes. Não se comprovou redução global de requests. O fingerprint continua derivado apenas da principal, evitando que a variante mude a identidade do mesmo payload principal.

## Segurança, capacidade e custo

As variantes usam a mesma autorização de integrante ativo, propriedade e visibilidade. Mantidos `private, max-age=0, must-revalidate`, `Vary: Cookie` e `nosniff`; ETags de principal e miniatura são distintos. A API privada permanece fora do Service Worker. IDs, publicações e imagens históricas não foram alterados; sem backfill. Geração de sessão, tombstones, navegação persistente, LRU, IndexedDB e Smart Prefetch foram preservados. Prefetch remoto continua desativado.

Plano Workers Free e margem conferidos no painel autorizado: 855/100.000 requests diários, 132/200.000 eventos; D1 cerca de 908,04 mil/5 milhões de leituras, 2,26 mil/100 mil escritas e 28,62 MB/5 GB; 10/10 bancos. São observações com possível atraso, não habilitação permanente de capacidade. Sem instruções D1 adicionais por upload/leitura, serviços, banco, Worker, bucket, cron ou plano novo. O total de leituras ainda depende das superfícies efetivamente abertas; a margem foi verificada para essa entrega, sem permitir antecipação remota. Orçamento adicional autorizado: R$ 0. Nenhum guard financeiro foi alterado.

## Validação executada e limites

- Typecheck e build convencional com dry-run aprovados.
- `tests/image-variants.test.mjs`: dois testes aprovados, com validação de formato e integração workerd/D1 de mídia, incluindo rollback do insert diante de cota insuficiente.
- Chromium: 11 cenários distintos aprovados. Sete em `final-fix.spec.ts`; três regressões afetadas de cache/imagem/logout e um de Service Worker. Somente falhas ou casos afetados por mudança foram repetidos.
- Parte dos cenários com API inteiramente simulada usou preview local do mesmo build para evitar inicializar D1 desnecessariamente. Autorização/cotas reais do servidor foram verificadas no workerd/D1 local; Service Worker, no servidor local existente.
- Sem benchmark 00-04, Lighthouse, sessão prolongada, matriz completa ou investigação de contraste. A suíte geral é executada pelo CI existente; não foi repetida manualmente para esta entrega.

Limitações: imagens históricas sem chunk continuam transferindo o original na grade. A avaliação de bytes e compatibilidade foi em Chromium local e corpus sintético; qualidade de fotografias, texto e pixel art reais requer homologação do proprietário. Não se comprovou ganho populacional de latência, memória prolongada ou CPU do Worker em produção. Uma falha na única leitura de confirmação não apaga a publicação do servidor; a recuperação depende da revalidação/sync existente, sem retry especulativo por vista. As sete falhas de contraste preexistentes continuam fora do escopo.

## Arquivos alterados

`shared/image-variants.ts`; `server/images.ts`; `src/viewport-image.tsx`, `src/paged.ts`, `src/catalog.tsx`, `src/feed-cache.ts`, `src/feed-events.ts`, `src/feed-composer.tsx`, `src/feed.tsx`, `src/api.ts`, `src/images.ts`, `src/profile.tsx`; `public/sw.js` (static-v7). Testes: `tests/image-variants.test.mjs`, `tests/browser/final-fix.spec.ts`, ajustes pertinentes em `image-optimization.spec.ts` e `service-worker.spec.ts`. Documentação: somente este relatório e atualização breve de `docs/STATE.md`.

## Publicação e rollback

- Commit de implementação: `9641ccfb1c28df6630d58212d0182da543b3081e`, enviado à main.
- CI do código: [execução 49135921118 aprovada](https://github.com/MarioSerafimCoder/clube-dos-gamers/actions/runs/49135921118) antes do deploy; inclui typecheck, suíte existente, simulação de progressão, navegação móvel e Player Lobby.
- Deploy: concluído em 13/12/2026 às 13:48 (America/Sao_Paulo), no Worker/D1 dedicados existentes, mantendo o cron `*/15 * * * *`.
- Versão ativa a 100%: `5a8aa66d-2637-4016-822c-909b445e42d6`, tag `fix-9641ccfb1c28`, mensagem Git com o commit de implementação acima.
- Verificação essencial às 13:49: Home HTTP 200; hashes dos bundles principal/perfil e de `/sw.js` iguais ao build convencional aprovado. `/api/me`, `/api/posts`, `/api/images/0` e sua variante retornam 401 sem sessão, com `private, no-store`.
- Cache estático atualizado para v7. Documentos usam rede e a API privada não é cacheada; páginas que já estavam abertas recebem o código novo na reabertura/navegação real, sem recarga forçada de formulários.
- Migrations: nenhuma nova; Wrangler confirmou zero pendentes no D1 dedicado.

Rollback de código para `24364dab-e3b9-40be-b89e-7eb40c7a0799`, sem reverter o banco ou descartar gravações. O WebP completo com chunk desconhecido permanece decodificável como principal pelo leitor Chromium testado; a versão anterior pode exibir essa principal sem extrair a miniatura. Não restaurar indiscriminadamente o D1. Homologação: https://clubedosgamers.marioserafim.com.br.

Este registro documental é consolidado após a publicação; não modifica o código ou os assets do commit aprovado e publicado acima.
