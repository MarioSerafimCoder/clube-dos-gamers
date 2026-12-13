# Clube dos Gamers — Fase 02 concluída localmente

13/12/2026. Continuidade da Fase 01, preservando geração de sessão, Activity e navegação. Sem deploy. Fase 03 não iniciada.

## Alterações

- A única camada geral de consultas existente agora distingue `fresh`, `stale`, `revalidating`, `unavailable` e `removed`. `invalidateQueries` conserva dados; `removeQueries` remove conteúdo e mantém uma marca negativa; `clearRequests`/fronteira de sessão descartam tudo. Retry atua na chave completa, sem invalidar filtros irmãos.
- Revalidação mantém conteúdo elegível e informa erros transitórios sem substituí-lo por loading. Consumidores de perfil, progresso, jogo do mês e ficha local foram ajustados para não esconder dados válidos por um erro de atualização. Valores JSON `null` continuam sendo respostas válidas.
- O cache geral mantém teto de 100 entradas com LRU por acesso e limpeza oportunista limitada. Entradas com consumidores são protegidas; se todas estiverem ocupadas, uma nova resposta pode permanecer apenas no hook, sem ultrapassar o teto. Não há timer por entrada. Uma janela de 150 ms, gerida por um único timer, permite reaproveitar trabalho em alternâncias rápidas; consultas sem consumidores são canceladas depois dela.
- Cada resposta precisa pertencer à geração vigente **e** à consulta ainda vigente da chave. Invalidação por mutação ou atualização confirmada substitui trabalho anterior sem apagar o dado seguro. Respostas antigas, mesmo ignorando AbortSignal, não sobrescrevem confirmação recente nem outra sessão. `private-session.ts` foi preservado.
- Curtidas, salvos, comentários, edição de publicação e exclusão propagam pelos mecanismos existentes de feed e BroadcastChannel. Perfil confirmado atualiza pessoa, diretório existente, sessão visual e identificação do autor, incluindo nome/avatar/capa. Estado confirmado de jogo atualiza overlays pessoais, acervo e listas que contêm a entidade; revalida o acervo para corrigir contagens/pertencimento. Metadados públicos não recebem dados pessoais.
- Exclusões confirmadas e IDs excluídos recebidos pela sincronização incremental retiram posts das vistas, dos snapshots persistentes e das telas retidas. Uma marca limitada de exclusões da sessão impede que respostas anteriores ressuscitem posts conhecidos como removidos. A revelação de Activity filtra esses IDs antes da pintura.
- IndexedDB continua sendo `clube-feed-v1`, schema 1. Registros ganham recência opcional compatível com os anteriores; descarte usa acesso, não ordem lexical da chave. Leituras atualizam acesso sem renovar os sete dias de validade. Escritas removem oportunisticamente até oito expirados; continuam 100 posts/vista e oito vistas por integrante. Aberturas têm limite local de 1,5 s, tratam bloqueio e fecham em versionchange; sucesso tardio é fechado. Escritas são serializadas e protegidas pela geração. Falha de storage não bloqueia a consulta pela rede.

## Política final de memória

| Conteúdo | Frescor | Retenção sem consumidores |
|---|---:|---:|
| Perfil básico / conquistas | 5 min | 30 min |
| Resumo de progresso | 1 min | 10 min |
| Publicações por autor em useQuery | 1 min | 10 min |
| Acervo pessoal | 2 min | 10 min |
| Diretório / jogos básicos | 2 min | 10 min |
| Jogo do mês / central | 1 min | 5 min |
| Aparência / configuração / provedores | 5 min | 30 min |
| Notificações | 20 s | 2 min |
| Administração / encontro / ciclo, fora exceções sensíveis | 30 s | 30 s |
| Lobby, QR, Hall, vereditos e resultados oficiais | 0 | 0 |
| Demais consultas | 30 s | 10 min |

A retenção de dados em uso permite manter a tela enquanto revalida; não dispensa autorização. TTL é conferido na ativação/retry/invalidação, sem criar polling. Feed principal, sincronização do Player Lobby e cache público de catálogo conservam suas políticas. A marca negativa de entidade dura até dez minutos no cache geral, respeitando o teto/LRU, e só é reaberta deliberadamente por retry. Marcas de posts excluídos são limitadas a 1.000 IDs na sessão, sem persistência adicional de credenciais.

## Validação executada

- `pnpm typecheck`: aprovado na versão final.
- `node --test tests/query-cache.test.mjs tests/private-session.test.mjs`: cinco testes distintos aprovados; os quatro de política/cache foram repetidos após a verificação de `null`.
- Chromium direcionado: **11 cenários distintos aprovados**, seis em `smart-cache.spec.ts` e cinco regressões pertinentes de `persistent-navigation.spec.ts`. Só os casos afetados foram repetidos após ajustes.
- Testes comprovaram: stale visível durante espera e 503; retry sem refazer perfil básico; revisita fresca sem requests adicionais; confirmação de perfil vencendo GET antigo; acervo atualizado durante revalidação seletiva; 404 sem ressurreição; propagação de curtida/salvo/comentário; remoção no DOM e IndexedDB; recência/expiração das vistas; rede funcionando com IndexedDB travado; descarte e isolamento entre sessões, incluindo respostas antigas 200/401 e negativas 403/404.
- O build diagnóstico existente foi usado somente para servir o cliente atualizado aos testes. Não foram executados benchmark, suíte completa, Lighthouse, matriz de navegadores, sessão longa ou nova investigação de contraste. Não há novas métricas de desempenho nem relatório adicional.

## Arquivos desta fase

Cache geral: `src/api.ts`, `src/query-cache.ts`. Feed/persistência: `src/feed-cache.ts`, `src/feed.tsx`. Integração de dados/erros: `src/profile.tsx`, `src/main.tsx`, `src/current-game.tsx`, `src/games.tsx`, `src/game-quick-actions.tsx`, `src/external-game.tsx`.

Testes: `tests/query-cache.test.mjs`, `tests/browser/smart-cache.spec.ts`; fixture anterior compartilhada em `tests/fixtures/navigation.ts` e reaproveitada pelo teste de navegação. Documentação: este handoff e atualização breve de `docs/STATE.md`. Nenhuma alteração de backend, migration ou da arquitetura de navegação nesta fase.

## Limitações e Smart Prefetch

Retenção limitada admite descarte e nova consulta quando necessário. Uma exclusão remota ainda desconhecida não pode ser inferida de uma página parcial: depende da sincronização existente ou revalidação autorizada. Atualizações e rollback visual foram preservados nos componentes; o teste de perfil valida identidade com servidor simulado, sem homologar upload de fotos reais/aparelho físico. Não houve comprovação estatística de latência, pressão prolongada de memória, comportamento físico de browsers ou quotas atuais da conta. As sete falhas de contraste anteriores permanecem fora do escopo.

Na Fase 03, usar a mesma chave completa, o deduplicador e a geração de sessão; compartilhar trabalho com consumidores reais e cancelar especulação sem consumidores. Não invalidar/remover dados somente para preparar prefetch. Priorizar interação e conteúdo visível, definir orçamento explícito por sessão e bloquear operações opcionais remotas sem franquia comprovada. Medir aproveitamento antes de ampliar antecipações; não introduzir polling ou duplicar o cache público.

Impacto operacional adicional deliberado: **R$ 0**. Nenhuma dependência, integração, serviço, Worker, banco, cron, prefetch ou periodicidade nova. Escritas acrescentadas são apenas no IndexedDB já existente. Guards de franquia e autorizações permanecem; não se verificou nem presumiu capacidade agregada de produção. Regras, QR, credenciais, números, XP, conquistas, sorteios, encontros, Player Lobby, Final Score, histórico e temas foram preservados.
