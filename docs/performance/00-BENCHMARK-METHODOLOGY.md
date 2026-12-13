# Clube dos Gamers — método reproduzível da Fase 00

## Escopo final autorizado

O proprietário reduziu a fase: **3–5 amostras essenciais, prioridade Chromium mobile, sem sessão de20 minutos e sem repetir auditorias/testes concluídos**. Esta consolidação usa3 amostras para feed frio, primeira visita ao perfil e revisita, mais3 ciclos de abas. Comando final: `pnpm benchmark:fluid --samples=3 --matrix=historical --essential=1 --soak-minutes=0`. As descrições da matriz ampliada abaixo preservam o procedimento disponível para uso futuro, mas não são pendências de aceite da fase reduzida. E–I aproveitam código e testes já concluídos, sem nova investigação.

Exportação: `node scripts/performance/report.mjs .local/performance/results.json .local/performance/validation-summary.json`. O manifesto de validação deve conter resultados efetivamente executados e `auditedCommit`; o exportador não presume que benchmark significa testes aprovados. Saídas finais:00-BASELINE.md e00-RESULTS.json. Ensaios preliminares ficam separados por fixture/janela.

## Preparação e custo

Usar este checkout/lockfile, Node 24.18.0 e dependências existentes. Não atualizar bibliotecas, executar deploy, migrations remotas nem copiar banco/estado privado. O servidor reutiliza `scripts/e2e-server.mjs` com configuração D1 efêmera e segredo aleatório em `.local/e2e-*`, ignorado pelo Git. Todos os cenários usam localhost; o browser bloqueia origens externas. Não abrir o benchmark contra produção.

```powershell
pnpm typecheck
pnpm test
pnpm exec playwright test
pnpm benchmark:fluid:build
pnpm benchmark:fluid --samples=3 --matrix=historical --essential=1 --soak-minutes=0
```

Não rodar os comandos de benchmark simultaneamente nem enquanto builds/testes/outros benchmarks usam CPU. O runner é sequencial, uma instância de navegador por vez, headless, sem retry estatístico. Para ensaio curto: `pnpm benchmark:fluid --samples=2 --matrix=desktop --output=.local/performance/smoke.json`. Para histórico móvel isolado: `--matrix=historical`. O runner não constrói automaticamente; recompilar diagnóstico após mudar src ou scripts de build.

`--matrix` seleciona trecho do nome do ambiente; `all` seleciona toda matriz. `--soak-minutes` padrão é **0** para evitar uma sessão longa involuntária; o procedimento completo exige **20**. `--samples` padrão é **30**. Resultados completos em `.local/performance/results.json`, log do Worker em `.local/performance/server.log`. Não versionar estado D1, cookies, storageState, capturas ou traces: podem conter dados locais de teste. Exportar apenas o JSON sanitizado de métricas para `docs/performance/00-RESULTS.json`/relatórios auxiliares.

## Ambiente registrado

| Ambiente | Viewport | Rede | CPU | SW |
|---|---|---|---|---|
| Chromium desktop | 1440×900 | localhost sem limitação | 1× | bloqueado |
| Chromium mobile emulado | 390×844, Pixel 7 UA/touch | latência CDP 80 ms; download **200.000 bytes/s**, upload 90.000 bytes/s | **4×** via CDP | bloqueado |
| Chromium estreito | 320×844 | localhost sem limitação | 1× | bloqueado |
| WebKit mobile emulado | 390×844, iPhone 13 UA/touch | localhost, sem CDP | sem throttling CDP | bloqueado |
| Chromium com SW | 390×844 | localhost sem limitação | 1× | permitido |

Não confundir 200 kB/s decimais com 200 KiB/s. Emulação WebKit não valida iPhone físico, Safari instalado ou Trusted Web Activity. SW ativo em localhost testa a infraestrutura PWA, não instalação/display-mode standalone nem Push real. Versões de navegador/SO/CPU/Node ficam no JSON. Um ambiente sem executável é registrado como limitação, sem download automático nem aprovação inventada.

## Base local e independência

Migrations do HEAD aplicadas em D1 local novo. Fixture explícita:3 integrantes ativos,37 publicações,5 JPEGs (3 nas publicações, avatar e capa separados), texturas determinísticas de512/1280/1920 px de largura, aspecto3:2;3 jogos locais,1 ciclo e1 encontro. Avatar usa512, capa1280 e primeira foto1920; dimensões, bytes e SHA-256 no JSON. A foto antiga de8×8 px fica restrita aos testes históricos e ao ensaio preliminar, excluído do baseline principal. Endpoints reais criam registros; sessão/autorizações são reais no Worker local. O administrador de teste é provisionado pelo trigger de e2e já existente. Não exportar identidades, e-mails, códigos de membro, QR, cookies nem bodies. O volume é pequeno e controlado: resultados não representam tamanho/distribuição do banco real nem cobertura de mídia IGDB.

Cold usa contexto novo para HTTP, IndexedDB e storage, com cookie de sessão local já emitido. `/me` valida a sessão dentro da navegação medida; cadastro/login e fixture ficam fora da janela. Uma execução de aquecimento por ambiente é excluída e documentada. O cenário crítico C faz um ciclo extra de aquecimento antes das amostras; não descarta valores atípicos.

## Definições das janelas

- **A:** `performance.timeOrigin` até primeira `.post` visível, card real `.month-card.compact`, primeira foto pronta/decode. Waterfall de `/me`, `/posts`, `/cycles/current` e TTFB/FCP/LCP/CLS. Não contar month-loading, shell, skeleton ou spinner como conteúdo.
- **B:** após feed útil, hash para perfil próprio, até identidade real/credencial, progresso e primeiro tile da grade. Frio em novo contexto nas amostras cold; sem reinstalar a aplicação. Biblioteca de conquistas completa só carrega na aba; destaques pertencem ao resumo da credencial.
- **C:** Feed → Perfil → Feed → Perfil, 30 revisitas por ambiente. `requestAnimationFrame` observa primeiro DOM útil e progresso. Contagens de React/query montagens e bytes são registradas por transição. Conta frames com indicadores, não número de skeletons como se fossem uma duração independente.
- **D:** três ciclos Início → Jogos → Clube → Perfil → Início; amostra pequena declarada, cada transição com rota sanitizada. Com IGDB desabilitada localmente, “Jogos” mede shell útil da seção, não conteúdo real de provedor.
- **E:** destinos de outro perfil, publicação, ficha local, encontro/lobby, acervo e conquistas. Casos que só comprovam shell são identificados, sem inferir prontidão de dados posteriores. Preservação de filtros/paginação também tem testes Playwright existentes de catálogo e acervo. Não afirmar cobertura de navegação profunda de catálogo real com provedor desligado.
- **F:** cliques Playwright em curtir/descurtir/salvar/remover separam primeiro feedback de `aria-pressed`/botão pendente (rAF desde pointerdown) e resposta do servidor. Comentar/editar perfil/estado de jogo têm confirmação API separada, sem chamar isso de feedback visual. Esses números são amostras de laboratório, não P95 de interações reais.
- **G:** 20 minutos reais com relógio monotônico, alternando Home/perfil a cada ~5 s, amostrando heap/CDP ScriptDuration/DOM/listeners a cada seis transições. Sem relógio acelerado, GC forçado ou descartes silenciosos de outliers. `Date.now` normal nesse cenário. A sessão não demonstra uso real de todos os formulários/players.
- **H:** HTTP 401/403/404/429/503 injetados localmente depois de aquecer resumo; `Date.now` avançado só nesse contexto para vencer TTL de membros. Não acelera soak. 401 inclui `/me` negado para simular sessão expirada coerente. Offline/reconexão e retenção de feed até timeout são casos separados. O atraso artificial nunca é medição de produção.
- **I:** logout/negação de feed, reload sem sessão, UI logout com limpeza IndexedDB, troca de cookies para outra conta, bloqueio administrativo/reload, exclusão e autorização administrativa. Suite de integração complementa permissões/CSRF/expiração/credencial. Bloqueio não tem notificação instantânea a RAM; medir isso separadamente de acesso ao servidor.

## Instrumentação e interpretação

`src/performance.ts` habilita somente `import.meta.env.DEV` ou mode `performance`. Build diagnóstico usa `react-dom/profiling` por alias e saída `.local/performance-dist`. Build habitual mantém react-dom/client e não contém os marcadores/API de diagnóstico; teste de regressão verifica o código gerado. Não é uma dependência de runtime adicional. APIs de rede, storage, regras e markup funcional não foram alterados.

Buffer máximo de 20.000 eventos, com descarte contado; reset por transição. Só nomes fixos, caminhos normalizados por allowlist, status/contagens/durações; remove query strings e IDs. Não há beacon, fetch de telemetria, escrita D1, exportação automática ou dados pessoais. PerformanceObserver captura longtask, paint, LCP, CLS sem recent input, Event Timing e Resource Timing quando suportados. Profiler fornece duração de **render**, não custo total de commit/layout/paint. Eventos mount/unmount usam Effects; o primeiro commit React marca início de montagem disponível, sem colocar side effects no corpo do render.

Os tempos rAF indicam DOM pronto para próxima pintura, não fotodiodo/tempo físico de display. `firstFrameWithMainElementMs` é apenas uma oportunidade de frame com main, **não** a primeira resposta visual comprovada à interação. Navegações programáticas por hash reduzem ruído de automação, mas não são clique/INP. Para feedback real, usar os cliques de F e o teste histórico performance-v2; nunca comparar seus relógios/janelas diretamente com C.

`request:end` mede chegada dos headers; Resource Timing e requestfinished abrangem transferência. Consultas e tarefas paralelas se sobrepõem: não somar rede+React+imagem e declarar que o total explica a latência. `image.decode()` mede espera restante até decodificar uma imagem selecionada; não isola CPU de decoder nem download passado. Estimativa RGBA é largura×altura×4, não heap/GPU real. TransferSize=0 pode ser cache/SW ou falta de exposição; encodedBodySize nesse conjunto é indício de reaproveitamento, não bytes economizados comprovados na origem.

LCP/FCP/CLS em cold são snapshots até a janela coletada, não sessão inteira. Event Timing é registrado quando houver; **INP de campo não foi medido**. TBT permanece indisponível sem Lighthouse local; não é substituto de INP. Gaps de frame não são contagem exata de frames perdidos. Heap sem GC inclui lixo coletável; DOM/listeners CDP incluem documentos retidos pelo browser, comparar também DOM vivo.

## Estatística e comparação futura

`scripts/performance/statistics.mjs` usa percentis nearest-rank, mediana aritmética para n par, ignora apenas valores ausentes/não finitos e retorna null para métrica sem amostras. Publicar n, min, mediana, P75, P95 e máximo. Valores atípicos continuam no JSON. Cold/B têm 30 amostras no histórico móvel e até 3 nos ambientes auxiliares; C tem 30 em todos os ambientes disponíveis. Outros cenários não têm inferência populacional.

Comparar fases com mesma máquina, configuração, fixture, versões, aquecimento, seletores e build profiling. Identificar commit original e hash dos arquivos de instrumentação/runner usados. Não confundir melhoria do harness com melhoria do aplicativo. Repetir build normal/testes antes da medição final e conferir ausência de telemetria no bundle normal.

O benchmark legado `pnpm benchmark:feed` é uma comparação SQL sintética histórica: usa tabelas simplificadas, 5 amostras e páginas antigas de 20 versus 10. Não mede a rota completa atual e não substitui A–I. `scripts/benchmark-catalog.mjs` usa APIs simuladas e 10 trials; não comprova mídia real. `benchmark-progression.mjs` mede SQLite/filas, não navegação. Preservados como referências, com limites explícitos.

Fontes: [INP](https://web.dev/articles/inp), [Web Vitals](https://web.dev/articles/vitals), [React Profiler](https://react.dev/reference/react/Profiler). Context7 de React, Vite e Playwright consultado antes da instrumentação. A referência de background prefetch do Instagram retornou indisponível em Medium e no domínio alternativo; não se atribuem conclusões ao conteúdo inacessível.
