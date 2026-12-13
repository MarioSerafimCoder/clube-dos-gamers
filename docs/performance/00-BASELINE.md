# Clube dos Gamers — baseline da Fase 00

Commit auditado: `0a9e958c064d908075a2938782d459e21b0f2f6a`. Execução 2026-12-13T11:03:30.971Z até 2026-12-13T11:05:02.057Z; horários ISO em UTC. Resultado local instrumentado, sem deploy. Máquina Intel(R) Core(TM) i5-9400F CPU @ 2.90GHz, 6 CPUs lógicas, win32 10.0.26300, Node v24.18.0.

Dados sintéticos locais declarados; não são métricas de produção. Corpus de imagem e hashes, configurações, amostras brutas e falhas estão em [00-RESULTS.json](00-RESULTS.json). Método em [00-BENCHMARK-METHODOLOGY.md](00-BENCHMARK-METHODOLOGY.md). O ensaio preliminar com foto8×8 foi excluído.

**Escopo final reduzido por solicitação do proprietário:**3 amostras essenciais em Chromium mobile; sessão de20 minutos dispensada. Ensaios anteriores foram preservados como evidência suplementar, sem misturar fixtures/janelas. Percentis de3 observações são apenas descritivos; não homologam metas P75/P95 populacionais.

## Resultado executivo

O Início conserva sua árvore. O perfil remonta por chave da seção, mesmo quando consultas e feed de autor encontram cache fresco. Remontagem, imagem/canvas, frescor de dados e autorização são problemas distintos; não há evidência de que toda revisita precise de nova consulta de conteúdo. Retenção seletiva deve preservar estado e respeitar orçamento de memória/sessão. Não foi implementada nesta fase.

## chromium-mobile-historical

Navegador 159.0.8154.6; viewport 390×844; CPU 4×; latência 80 ms; download 200000 bytes/s; SW block.

| Métrica (ms, exceto CLS/contagens/bytes) | n | Min | Mediana | P75 | P95 | Máx |
|---|---:|---:|---:|---:|---:|---:|
| Primeiro post frio | 3 | 2103.00 | 2155.90 | 2479.30 | 2479.30 | 2479.30 |
| Jogo do mês frio | 3 | 2183.80 | 2210.70 | 2485.70 | 2485.70 | 2485.70 |
| Primeira imagem pronta | 3 | 8070.70 | 8117.30 | 8170.40 | 8170.40 | 8170.40 |
| Perfil primeira visita útil | 3 | 409.20 | 411.00 | 416.80 | 416.80 | 416.80 |
| Perfil primeira visita principal | 3 | 749.40 | 799.80 | 803.10 | 803.10 | 803.10 |
| Revisita conteúdo útil | 3 | 37.00 | 42.20 | 43.20 | 43.20 | 43.20 |
| Revisita principal | 3 | 37.00 | 42.20 | 43.20 | 43.20 | 43.20 |
| Revisita imagens visíveis prontas | 3 | 70.90 | 76.30 | 82.50 | 82.50 | 82.50 |
| Espera decode na revisita | 3 | 0.80 | 0.80 | 2.00 | 2.00 | 2.00 |
| Render React por revisita | 3 | 9.90 | 11.10 | 11.60 | 11.60 | 11.60 |
| Queries/requisições API na janela C | 3 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| Frames com loading C | 3 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| Transferência C (bytes) | 3 | 0.00 | 300.00 | 300.00 | 300.00 | 300.00 |
| TTFB documento | 3 | 80.00 | 80.00 | 80.10 | 80.10 | 80.10 |
| FCP | 3 | 828.00 | 840.00 | 856.00 | 856.00 | 856.00 |
| LCP parcial da janela | 3 | 828.00 | 840.00 | 856.00 | 856.00 | 856.00 |
| CLS parcial da janela | 3 | 0.04 | 0.04 | 0.04 | 0.04 | 0.04 |
| Feedback dos 4 cliques F | 0 | — | — | — | — | — |

C: 3 montagens de perfil, 0 de Home, 3 de Feed nas janelas de revisita; 0 long tasks observadas. Cache de hooks: 6 fresh, 0 stale, 0 miss, 0 Promise reutilizada, de 6 observações. Taxa fresh desse denominador: 100.00%. Não é taxa global do aplicativo.

Sessão medida: 16 requests API, 9 cancelados, 0 duplicatas concorrentes por método+URL. Não chamar queries periódicas/revalidação legítima de duplicata. Consultas por transição e estados HTTP estão no JSON.

Abas (ms até shell/container observado; não comprova todos os dados):

| Destino | n | Min | Mediana | P75 | P95 | Máx |
|---|---:|---:|---:|---:|---:|---:|
| games | 3 | 24.40 | 30.30 | 329.40 | 329.40 | 329.40 |
| club | 3 | 37.20 | 42.90 | 147.00 | 147.00 | 147.00 |
| profile | 3 | 43.70 | 44.60 | 47.00 | 47.00 | 47.00 |
| homeReturn | 3 | 19.30 | 20.00 | 20.20 | 20.20 | 20.20 |

Os registros brutos de D incluem Início no começo e no fim de cada ciclo; dois inícios consecutivos são operações sem mudança de rota. Permanecem no JSON, mas a linha homeReturn usa somente Perfil→Início real. Jogos mede as tabs e Clube o container do diretório, sem garantir metadados remotos/lista completa.

F–I: aproveitados os testes e a auditoria existentes; sem novas séries estatísticas no escopo reduzido.

## Validação e limitações

Typecheck, build/dry-run e69 testes de unidade/integração passaram. Playwright:71 passaram,7 falharam por contraste; controle no HEAD original repetiu as mesmas7 falhas em9 testes selecionados, com os mesmos valores. Nenhuma regra de negócio, credencial permanente, QR, tema, número, XP ou dado histórico foi alterado. Alterações de estado feitas pelos cenários existem somente no D1 efêmero de teste.

## Interpretação para continuidade

As três revisitas reconstruíram perfil/Feed, mas encontraram seis hits frescos de hooks e nenhuma consulta API na janela; a necessidade de retenção nesse caso é preservar estado e poupar reconstrução, sem prometer economia de chamadas que já não ocorreram. React consumiu9,9–11,6ms de render por revisita; imagens visíveis ficaram prontas até82,5ms. A imagem fria do corpus,1920×1280 e515.563bytes, ficou pronta em8,07–8,17s desde navegação: inclui transferência e espera, não8s isolados de CPU de decode. A fixture deliberadamente próxima do teto de512KiB não representa distribuição de fotos reais.

No pequeno conjunto, feed frio supera a referência de1.500ms e perfil principal chega a803,1ms contra800ms; não ajustar metas para declarar aprovação. Revisita fica abaixo de100ms na amostra, sem comprovação populacional. Apenas Home é retida; demais seções/estados são reconstruídos conforme auditoria. Invalidação destrutiva, canvas após download e limites de sessão orientam as próximas fases. Custos atuais não medidos; projeções3/10/25/55/100 membros estão separadas no documento de custo.

Instrumentação usa build profiling e tem overhead; não extrapolar tempos para produção/aparelho físico. INP de campo e TBT não medidos, não substituídos por TBT/latência de navegação. Sem Lighthouse local, instalação PWA real ou iPhone físico; WebKit é emulação. Provedor IGDB desligado no laboratório; testes de catálogo existentes usam simulações explícitas. Painel/plano/uso agregado Cloudflare inacessível; custos projetados estão separados de medições.

As metas originais permanecem referências de engenharia. Comparar C≤100ms P95, B≤800ms P75 e A≤1500ms P75 com a mesma janela e ambiente; a tabela pode atender uma meta de conteúdo e falhar a de imagem. Não tratar seletor de shell, primeiros frames ou tempo de API como conteúdo principal/feedback visual. Fases seguintes e produção não estão automaticamente aprovadas.

Sessão prolongada, matriz adicional de browsers, INP de campo, TBT e mensuração remota não foram executados nesta consolidação. A redução foi autorizada; não são requisitos pendentes para encerrar esta Fase00 reduzida. Permanecem limitações para decisões de produção.

Fontes/contratos, evidências e hipóteses: [arquitetura](00-ARCHITECTURE-AUDIT.md), [gargalos](00-BOTTLENECKS.md), [custo zero](00-CLOUDFLARE-COST.md), [handoff da Fase01](00-HANDOFF-FASE01.md).
