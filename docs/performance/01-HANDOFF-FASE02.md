# Clube dos Gamers — Fase 01 concluída localmente

13/12/2026. Base `0a9e958`; alterações locais identificadas por SHA-256 em [01-RESULTS.json](01-RESULTS.json). Sem deploy. Fase 02 não iniciada.

## Implementação

- **S01:** geração de sessão e AbortController compartilhado. Logout, troca de conta, 401 e 403 com `member_inactive`/`member_missing` limpam árvores privadas, consultas, overlays, navegação e URLs temporárias. Respostas antigas são rejeitadas antes de interpretar headers/body, inclusive quando o transporte ignora cancelamento. Hooks também verificam a geração para não reapresentar estado anterior. Uploads XHR são cancelados e a compressão não inicia envio se a sessão mudou.
- O servidor acrescenta códigos somente às negativas de filiação já existentes. 403 de operação/administração e 404 não encerram a sessão. Autorizações, SQL, periodicidades e guards de franquia foram preservados; nenhum polling de revogação foi criado.
- **N01:** Home conserva seu mecanismo `hidden`/`active`. Jogos, Clube e Meu perfil usam Activity, montados apenas após visita, com limite estrutural de três seções secundárias. Telas ocultas ficam `hidden`, `inert` e fora da árvore acessível; Activity suspende seus Effects. Outros perfis, fichas e encontros continuam com chaves de identidade e desmontagem normal.
- O feed reaproveita seu snapshot recente na reativação. Miniaturas preservam Object URLs durante suspensão e as liberam na desmontagem ativa ou na fronteira de sessão. Um Activity já oculto não executa novamente o cleanup ao ser descartado; a limpeza central cobre esse caso.
- **N02:** até 64 snapshots de navegação em RAM por sessão. Collection guarda filtro/páginas; usePaged guarda páginas adicionais por path/versão. Rolagem usa a identidade completa da rota. Links principais retomam a aba anterior sem reescrever histórico/deep links. Foco é encaminhado ao conteúdo visível. O catálogo reaproveita seu restaurador existente, salva posição na suspensão e evita reconstruir páginas já hidratadas; não há segundo restaurador concorrente.

## Comparação

Mesma fixture (hash conferido), máquina, Chromium mobile 390×844, CPU 4×, latência 80 ms, download 200.000 bytes/s e upload 90.000 bytes/s. Três observações por cenário essencial, aquecimento separado. Durações abaixo são **medianas**, sem inferência populacional.

| Indicador | Fase 00 | Fase 01 |
|---|---:|---:|
| Primeiro post frio | 2.155,9 ms | 2.190,7 ms |
| Primeira identidade no perfil | 411,0 ms | 405,2 ms |
| Primeiro progresso no perfil | 799,8 ms | 799,1 ms |
| Revisita útil/principal | 42,2 ms | 54,7 ms |
| Imagens visíveis prontas na revisita | 76,3 ms | 68,9 ms |
| Render React por revisita | 11,1 ms | 7,4 ms |
| Requests API por revisita | 0 | 0 |
| Frames com loading na revisita | 0 | 0 |
| DOM de perfil preservado | Não | Sim, identidade verificada em teste |

O trabalho mediano de render caiu aproximadamente 33%; a latência útil de revisita aumentou nesta execução, permanecendo em 44,7–62,6 ms. Imagens visíveis: 58,4–82,2 ms. Não declarar melhora global de velocidade: o ganho comprovado é preservação de DOM/estado com menor render observado. Feed frio variou +1,6% na mediana; três amostras não comprovam estabilidade ou regressão populacional. Primeiro perfil teve máximo/P75 de 824 ms, acima da referência de 800 ms.

Os eventos `mount:profile`/`mount:feed` continuam aparecendo três vezes porque medem ativação de Effects. **Não representam recriação física da árvore sob Activity.** O teste verifica o mesmo nó de credencial e a mesma URL de miniatura após alternar seções. A sessão A–D observou 17 requests contra 16 no baseline, nove cancelamentos e zero duplicatas concorrentes; isso não comprova economia global. As revisitas recentes mantiveram zero requests.

## Validação executada

- `pnpm typecheck` e `pnpm benchmark:fluid:build`.
- `node --test tests/private-session.test.mjs`: um teste aprovado.
- Oito cenários Chromium distintos em `tests/browser/persistent-navigation.spec.ts`, aprovados ao longo das execuções: DOM/URL/limite/suspensão/descarte; Collection; usePaged/abas/perfis externos; 403; 404; resposta antiga 200; resposta antiga 401; código de filiação no servidor local. Repetidos somente casos falhos ou afetados. A validação encontrou e corrigiu a liberação de URLs de Activities já ocultos; seletores de logout foram ajustados ao botão existente.
- Uma execução: `pnpm benchmark:fluid --samples=3 --matrix=historical --essential=1 --soak-minutes=0 --output=.local/performance/phase01-results.json`.

Não foram executados suíte completa, matriz de browsers, Lighthouse, sessão longa ou nova auditoria de contraste. Os resultados completos e as amostras sanitizadas estão no JSON.

## Arquivos alterados nesta fase

Novos: `src/private-session.ts`, `src/navigation-state.ts`, `src/persistent-navigation.tsx`, `tests/private-session.test.mjs`, `tests/browser/persistent-navigation.spec.ts`.

Integração: `src/main.tsx`, `src/api.ts`, `src/feed.tsx`, `src/feed-cache.ts`, `src/catalog-cache.ts`, `src/catalog.tsx`, `src/collection.tsx`, `src/paged.ts`, `src/images.ts`, `src/meeting-sync.ts`; códigos de erro em `server/index.ts`. Documentação: este handoff, JSON e atualização breve de `docs/STATE.md`. Trabalho anterior da Fase 00 preservado.

## Limites e continuidade

A Fase 02 pode evoluir invalidação destrutiva, frescor/retenção, sincronização de entidades entre listas e descartes por versão, mantendo a geração de sessão como fronteira obrigatória. Activity recria Effects: revalidações vencidas ou decorrentes de mutações continuam legítimas. Não usar contagens de Effects como substituto de identidade DOM.

Rolagem depende de conteúdo disponível e snapshots ainda retidos; não há persistência após recarga para o novo estado em RAM. O catálogo mantém sua persistência preexistente. Não houve comprovação de memória prolongada, WebKit/aparelho físico, mídia real do provedor, INP de campo ou capacidade Cloudflare. As sete falhas de contraste anteriores permanecem fora do escopo.

Impacto operacional deliberado adicional: **R$ 0**; nenhuma dependência nova, serviço, Worker, banco, cron, prefetch ou periodicidade adicional. Verificações e benchmark foram locais. Consumo agregado atual da conta segue não verificado; opcionais continuam sujeitos aos guards existentes. QR, credenciais, números, XP, conquistas, sorteios, Player Lobby, Final Score, encontros, histórico e temas não foram alterados. Pronto para planejar a Fase 02 com essas limitações; sem autorização implícita de publicação.
