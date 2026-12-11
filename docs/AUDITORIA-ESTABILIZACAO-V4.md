# Clube dos Gamers · Auditoria de estabilização V4

11/12/2026 · Base auditada `9f0153897e845931688871d55268d0915bb4f120` · Estabilização publicada

## Lobby, presença e Final Score

- **Sincronização.** A tela de encontro consulta `GET /api/meetings/:id/sync` com a sessão de um integrante ativo. A consulta lê a fase do encontro e do ciclo, a revisão de presença e a do Final Score. A rota mantém `private, no-store`, usa a chave de leitura do limitador Workers separada por finalidade e consulta chaves primárias. A sessão é verificada sem renovação nem limpeza pelo polling.
- **Frequência.** Uma consulta por vez, com 5–6 s durante o Final Score presencial, 20–21 s enquanto aguarda início, check-in e outras etapas presenciais, e 60–61 s após o encerramento presencial. O relógio começa a partir de 30 minutos antes do horário agendado. Fora da janela o navegador aguarda localmente. Ocultar a página, sair da tela ou ficar offline suspende as consultas. A volta ao primeiro plano ou à rede revalida o estado. Falhas transitórias elevam o intervalo até cerca de 2 minutos. Cancelamento, perda de acesso e fechamento definitivo param o polling. Na contingência, a consulta continua até a publicação ou até 30 minutos após o prazo, margem para o cron de 15 minutos.
- **Presença.** A trava de publicação saiu do check-in administrativo manual e por QR. O momento limite continua sendo o encerramento presencial. Repetir a validação mantém uma concessão de presença. A chegada posterior à revelação abre o Lobby, preserva a classificação pela participação registrada, gera XP e entra no cômputo de presença. O resultado oficial permanece congelado.
- **Correção.** Uma revogação durante a etapa presencial ou uma correção no relatório de ausências exige motivo. O evento de auditoria informa se a correção envolve integrante com uma nota no resultado publicado. A correção reconcilia XP de presença e contribuição pelo livro de ajustes existente. A concessão de Final Score já publicada integra o registro histórico.
- **Final Score.** Uma mudança de status de integrante presente atualiza as revisões relevantes. Se o jogador do turno ficar inelegível, a administração pode avançar para um jogador pendente. Antes da revelação apenas o autor recebe o próprio rascunho. Mudanças externas de notas preservam a edição local e pedem que o jogador escolha entre o rascunho salvo e a edição corrente. O servidor rejeita revisões vencidas e exige cinco inteiros de 0 a 10 na conclusão. A renúncia exige confirmação. O cron existente publica uma vez após o prazo, mesmo quando nenhum navegador está aberto. A publicação agrega as avaliações concluídas em um snapshot, registra uma única publicação no feed e concede o XP correspondente uma vez.
- **Dados.** A migration incremental `0042_meeting_sync.sql` inclui uma revisão em `meetings` e gatilhos de presença, modo e elegibilidade. A publicação muda a classificação já registrada para o estado histórico. A migration preserva notas oficiais e pessoais, registros históricos, membros, fotos, credenciais, XP, conquistas e Chrono Trigger.

## Consumo e ativação

A sincronização reutiliza Worker, limitador, cron e D1 dedicados. A documentação oficial informa 100 mil requisições Workers por dia, 5 milhões de linhas D1 lidas por dia, 100 mil linhas escritas por dia e 5 GB compartilhados no Workers Free. O painel de 11/12 registrou Workers Free. A leitura posterior via GraphQL mostrou 1.654 requisições, 1.058.442 linhas lidas e 3.679 escritas no dia UTC, somando os recursos da conta. A margem precisa ser reconferida no dia da ativação. [Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [D1](https://developers.cloudflare.com/d1/platform/pricing/) · [Métricas D1](https://developers.cloudflare.com/d1/observability/metrics-analytics/)

Estimativa conservadora para duas horas por participante em primeiro plano. O cenário misto tem 90 minutos a 20 s e 30 minutos a 5 s. O teto considera as duas horas inteiras a 5 s, antes de jitter e backoff. A hipótese de oito linhas por consulta inclui busca indexada da sessão e usuário, a autorização de membro ativo e as chaves de encontro, ciclo e Final Score. A revisão leve tem zero escritas. Alterações de presença, modo ou status gravam a revisão no evento de domínio correspondente.

| Participantes | Requisições mistas | Leituras mistas | Teto de requisições | Leituras no teto | Escritas do polling |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 5 | 3.150 | 25.200 | 7.200 | 57.600 | 0 |
| 10 | 6.300 | 50.400 | 14.400 | 115.200 | 0 |
| 20 | 12.600 | 100.800 | 28.800 | 230.400 | 0 |

A janela pré-encontro de 30 minutos pode adicionar até 90 consultas por participante. Reservando 40 leituras completas por participante, cada uma com margem de `32 + 6 × participantes` linhas, o cenário de 20 pessoas admite 800 requisições e 121.600 linhas adicionais em leituras completas. Com a janela pré-encontro e o teto de duas horas, mais o instantâneo agregado, a projeção chega a 33.054 requisições e 1.424.842 leituras, antes do restante da atividade do dia. O verificador automático usa o cron já existente a cada 15 minutos, consulta o plano e os medidores agregados e só libera o polling com Workers Free comprovado e margem abaixo de 70%. Cada prova dura até 18 minutos ou a virada UTC. O custo operacional máximo é 192 chamadas diárias à API da Cloudflare e 96 escritas diárias na chave de prova do D1 já existente, além das leituras de revisão descritas na tabela. Não há novo cron, banco, serviço pago ou dependência. A prova mais recente, às 19:45 UTC, falhou com `subscriptions_request_failed` e `until=0`; por isso a sincronização está fechada até uma nova verificação bem-sucedida. Check-in administrativo e validação manual continuam disponíveis.

A 60 s, 20 clientes que mantivessem a página da contingência visível por 24 horas acrescentariam até 28.800 consultas e 230.400 leituras estimadas. Mesmo somando integralmente esse cenário ao teto acima, a projeção fica abaixo dos limiares de 70% com o instantâneo observado. A duração efetiva da ativação é limitada ao período comprovado.

## Progressão

`node scripts/simulate-progression.mjs` aplica as migrations em SQLite em memória, lê valores, escopos, cotas e reduções de `xp_rules`, e confere a curva SQL com a do aplicativo. O guia “Como ganhar XP?” usa `/progression/xp` para bases, XP efetivo e cotas. A simulação usa dias corridos e calendário mensal, uma presença por encontro, um Final Score por ciclo, indicações limitadas por ciclo e um evento pessoal por jogo e tipo. Quando o mesmo jogo já rendeu XP pessoal, o ciclo considera apenas a diferença. Votos representam decisões ocasionais do clube. O sorteio mensal não é tratado como votação. As conquistas usam o catálogo compartilhado e cada código só é concedido uma vez.

Os cinco perfis modelam 2, 5, 7, 2 e 7 dias de acesso por semana, respectivamente. Casual vai a um encontro a cada três meses, Regular vai em meses alternados, e os perfis Muito ativo e Encontros participam mensalmente. Os dois últimos perfis de calendário intenso incluem contribuição validada. Os resultados são cenários, dependentes das frequências declaradas, das metas de jogos distintos e da variedade simulada de plataformas e gêneros.

| Perfil | Conquistas | Nível 10 · 455 XP | Nível 25 · 2.221 XP | Nível 50 · 8.455 XP | Nível 75 · 19.614 XP | Nível 100 · 36.636 XP |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Casual | Sem | 81 | 342 | 1.345 | 3.333 | 6.566 |
| Casual | Com | 39 | 159 | 951 | 2.736 | 5.942 |
| Regular | Sem | 17 | 78 | 324 | 809 | 1.611 |
| Regular | Com | 8 | 49 | 231 | 656 | 1.391 |
| Muito ativo | Sem | 8 | 35 | 141 | 351 | 696 |
| Muito ativo | Com | 7 | 22 | 92 | 281 | 594 |
| Encontros e jogo do mês | Sem | 22 | 112 | 478 | 1.149 | 2.214 |
| Encontros e jogo do mês | Com | 17 | 81 | 326 | 873 | 1.908 |
| Só interações cotidianas | Sem | 15 | 75 | 311 | 820 | 1.674 |
| Só interações cotidianas | Com | 14 | 74 | 310 | 820 | 1.673 |

## Desempenho e privacidade

A busca do jogo do mês começa depois do disparo da busca do feed, em paralelo com a primeira resposta. O HTML continua a mostrar a abertura aprovada enquanto a aplicação carrega. A abertura sai assim que o conteúdo da aplicação assume a tela. O cache local do feed é separado por conta. O feed deixou de gravar uma cópia das publicações na Cache API compartilhada do Worker. A primeira página faz seleção e revisão no mesmo lote D1, personaliza os itens em uma consulta e deduplica requisições simultâneas do próprio integrante. Em tráfego que antes acertava o cache compartilhado, a projeção D1 precisa ser observada na janela de publicação. A mídia privada continua autenticada. O service worker deixa as rotas de API fora do cache estático. O catálogo e a ficha mantêm o carregamento diferido de recursos e o cache público já usado para capas.

A linha de referência de 3,46 s do relatório anterior foi registrada com limitação de CPU e rede. O ensaio desta auditoria usa o código e o bundle do commit auditado e os do candidato, Worker e D1 locais, Chromium com 390 × 844, CPU ×4, 80 ms de latência e 200 kB/s de download. O cache frio começa com contexto novo, com as credenciais recebidas pela API. O quente revisita a página. A fotografia de teste percorre a API privada de mídia. O campo de memória é uma amostra do heap JS do Chromium, sem série de longa duração.

| Medida | Auditado · frio | Candidato · frio | Auditado · quente | Candidato · quente |
| --- | ---: | ---: | ---: | ---: |
| Primeira publicação | 4.145 ms | 2.980 ms | 1.671 ms | 1.619 ms |
| Card compacto | 4.819 ms | 3.287 ms | 2.146 ms | 2.042 ms |
| Primeira foto decodificada | 4.703 ms | 3.520 ms | 2.261 ms | 2.122 ms |
| CLS | 0,0231 | 0,0415 | 0,0231 | 0,0415 |
| Heap JS reportado pelo Chromium | 10 MB | 10 MB | 10 MB | 10 MB |

O par de execuções ocorreu na mesma máquina enquanto a suíte de navegador também estava em andamento. No candidato frio, o feed iniciou a 2.221 ms e o card a 2.390 ms, antes de a publicação aparecer. O card do build auditado só começou a 3.852 ms. A primeira publicação melhorou 1.165 ms na comparação fria. A meta de 2,5 s passou na revisita e ficou pendente no carregamento frio. As três aberturas medidas do perfil ficaram entre 362 e 760 ms no candidato. No ensaio da home em loopback, sem limitação, o feedback da curtida foi de 8,2 ms no Chromium e 75 ms no WebKit. Esses números descrevem o ambiente de ensaio.

O benchmark de catálogo usou dez amostras por versão, respostas simuladas com atraso fixo e o mesmo viewport de 390 px. As medianas de catálogo frio e reaberto foram 962 e 234 ms no auditado e 415 e 149 ms no candidato. As medianas de ficha fria e reaberta foram 144 e 195 ms no auditado e 136 e 150 ms no candidato. Contagens de requisições, metadados e bytes foram iguais em cada cenário. A diferença de tempo inclui variação de carga entre as rodadas.

O JavaScript inicial ficou em aproximadamente 125,2 kB gzip e o CSS inicial em 24,8 kB gzip nas duas versões. O módulo carregado pela rota de encontros passou de 7,86 kB para cerca de 8,6 kB gzip.

## Homologação visual

Inventário de 25 pranchetas extraído do arquivo oficial. As capturas locais usam sessões e registros gerados pelas APIs do próprio aplicativo em banco isolado, sem exportar dados de integrantes. O Figma traz personagens, capas e textos ilustrativos. A avaliação cobre a composição e os estados e mantém as preferências individuais e o conteúdo real do aplicativo. [Pranchetas](https://www.figma.com/design/IjuN0ibg3kfWU54yMY2wTg/?node-id=45-14)

| Prancheta | Comparação ou limitação |
| --- | --- |
| 01 · Início claro | Card compacto e feed mantêm a posição esperada, com marca colorida e indicador vermelho. A fotografia de teste e a capa vazia limitam a comparação de enquadramento. |
| 02 · Início escuro | Fundo, cartões e lettering claro conferidos. A notificação, a conta e a ação de atualizar o feed usam o cabeçalho funcional vigente. |
| 03 · Biblioteca | O acervo usa abas e inclui o Hall. Filtros e busca aparecem nos fluxos correspondentes do catálogo. A captura inicial inclui o skeleton do Hall. |
| 04 · Detalhe | Título, ficha técnica, capa, navegação e ação de progresso conferidos no jogo do clube. A captura de fixture sem capa ou trailer limita o comparativo do herói. |
| 05 · Clube | A rota abre o cabeçalho Clube com mês, navegação e integrantes. O primeiro registro de captura pegou o bloco do ciclo carregando. |
| 06 · Indicações | O aplicativo usa um diálogo acionado no card do próximo sorteio. O Figma dispõe o gerenciamento em página própria. |
| 07 · Admissão pendente | Estado permissões pendentes, verificação e saída exercitados. O nome e o texto refletem a conta criada no ensaio. |
| 08 · Credencial | QR real e reemitível, número do membro e marca conferidos. A credencial abre como folha modal a partir do perfil. |
| 09 · Administração e check-in | Captura evidencia os botões QR e manual junto à lista administrativa. A imagem da câmera de aparelho físico permanece pendente. |
| 10 · Lobby após check-in | A adesão libera a lista e o estado de espera. O candidato destaca a presença e o papel em faixa de estado com a paleta do tema. |
| 11 · Lobby ouvinte | O ouvinte aparece separado dos jogadores e recebe o veredito. A captura de chegada tardia é pós-revelação, portanto a vista de ouvinte durante a fala permanece sem comparação no mesmo instante. |
| 12 · Condução | Barra de progresso, jogadores e ação de avançar conferidos. A hierarquia é integrada ao mesmo cartão do Lobby. |
| 13 · Meu turno | Cinco escalas operáveis, rótulos e estado inicial sem notas conferidos. O formulário fica no Lobby e rola em tela de 320 px. |
| 14 · Aguardando | Confirmação destacada e controle de atualizar notas conferidos. A prancheta apresenta um painel separado. |
| 15 · Revelação | Média amarela, cinco barras e número de avaliações conferidos. O teste valida o resultado dado pelas notas do encontro. |
| 16 · Hall | O Hall aparece na aba Acervo, com a classificação e link para registros. O cartão carregado também aparece na captura 15. |
| 17 · Perfil | Nome, credencial, acessos de perfil e abas conferidos. A captura inicial pegou carregamento do XP e da coleção. |
| 18 · Minha trajetória | Progresso, presença e média individual aparecem na mesma rota. A captura demonstrativa em modo escuro difere da prancheta em modo claro. |
| 19 · Administração de membros | Os controles de admissão e a lista aparecem na aba Membros. Totais de ausência dependem dos registros da conta. |
| 20 · Lobby encerrado | O estado de arquivo e o resultado da partida aparecem na sala. Trajetória e memórias ficam nas respectivas rotas. |
| 21 · Publicação | Texto, foto, jogo e spoiler conferidos. Publicar fica no topo do diálogo, e a folha ocupa a tela móvel. |
| 22 · Jogo elegível | O estado de indicação e a cota foram exercitados. O card usa a capa e os dados efetivamente cadastrados. |
| 23 · Iniciar veredito | A ordem e a ação principal aparecem no Lobby de administração. A sequência é editável até iniciar. |
| 24 · Notas individuais | A implementação expande detalhes por integrante dentro da revelação. O exemplo da prancheta tem duas avaliações. O encontro de teste tem uma avaliação e uma renúncia. |
| 25 · Aparência | Identidade oficial clara e escura, acessos aos cinco consoles e preferências conferidos. A grade de prévias dos temas é posterior às pranchetas. |

## Verificação

- `pnpm typecheck` e `pnpm test` concluíram. O segundo inclui tokens, build, empacotamento Worker em dry-run e 63 testes em workerd e D1. Os testes aplicaram a sequência das 42 migrations localmente, com conferência de chaves estrangeiras no cenário integrado. A inclusão da exportação de credenciais administrativas acrescentou um teste de autorização e auditoria; a execução integral mais recente passou 63/63.
- Chromium passou os 76 cenários da rodada completa. WebKit passou 74 na rodada completa. O benchmark com CDP ficou fora do WebKit. O cenário restante chegou até o Hall e encontrou um seletor ambíguo entre o título e o texto alternativo da capa. O cenário passou na reexecução com o seletor restrito ao título.
- O fluxo de encontro passou a 320 px no Chromium e a 430 px no WebKit. No hostname alternativo `lvh.me`, em HTTPS local e a 390 px, o fluxo passou com QR, revisão, rascunho aberto em outra aba, conflito de edição, avanço, renúncia, publicação após reconectar, chegada tardia e encerramento. O contexto do ouvinte usou 360 px. A espera do primeiro turno incluiu o polling de espera de até 21 s. A revelação após reconexão levou 627 ms no ensaio com hostname alternativo e 1.765 ms no WebKit dirigido. O servidor local apresentou avisos de certificado durante a preparação do HTTPS de teste. As sessões completaram o fluxo.
- A revisão visual individual e suas limitações estão na tabela. Os ensaios usaram emulação e dados de teste. Câmera física, teclado de sistema e PWA instalada em aparelhos fazem parte do roteiro de implantação.

## Produção antes da estabilização

O Worker `1f6d7c66-e97b-43e3-8369-b0aaa76b9013` responde por 100% da implantação consultada. O HTML servido aponta para o mesmo JS, CSS e runtime com hash do build de `9f015389`. A implantação veio sem hash Git nas anotações. O D1 dedicado informa 41 migrations aplicadas. A 0042 é a única pendente. `PRAGMA quick_check` retornou `ok` e `PRAGMA foreign_key_check` retornou zero violações. O cron remoto é `*/15 * * * *` e o Worker apresentou zero erros agregados em 709 invocações nas últimas 24 horas consultadas pela API. `/api/me`, `/api/posts`, `/api/club/month` e o Lobby consultado sem sessão responderam 401 com `private, no-store`. O cache interno compartilhado do feed pertence ao build auditado, e a sua remoção entra no candidato. A passagem do sorteio e a expiração foram exercitadas no D1 e cron locais. A consulta remota foi somente leitura, sem simular eventos no clube real.

A CI usa somente Ubuntu padrão em repositório público. Cache do pnpm, lockfile congelado, um build por execução dos testes, cancelamento de rodadas obsoletas e navegadores direcionados em push a `main` e pull request. A suíte completa de Chromium e WebKit é uma opção manual. O workflow não recebe segredos de produção, não publica artefatos privados e não faz deploy. [GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions)

## Arquivos alterados

- `server/auth.ts`, `server/core.ts`, `server/index.ts`, `server/meetings.ts`, `shared/meeting-sync.ts` e `migrations/0042_meeting_sync.sql` tratam autorização, cota, contrato de revisões e presença.
- `server/scores.ts` e `server/lifecycle.ts` tratam publicação, prazo e auditoria das correções.
- `src/api.ts`, `src/meeting-sync.ts`, `src/lobby.tsx` e `src/meetings.tsx` tratam a atualização, a exibição da presença, o rascunho e os controles.
- `server/feed.ts` e `src/home-widgets.tsx` tratam o caminho crítico e o cache do Início.
- `scripts/simulate-progression.mjs` e `src/xp-guide.tsx` tratam a simulação e as cotas exibidas.
- `.github/workflows/verify.yml`, `playwright.config.ts`, `scripts/e2e-server.mjs`, `tests/club.test.mjs`, `tests/privacy-policy.test.mjs` e os cenários de navegador tratam CI, isolamento, medições e regressões.
- `docs/STATE.md` e `docs/CHECKLIST-DEPLOY-V4.md` registram o estado e a publicação da versão.

## Implantação e rollback

A ativação de produção depende de uma prova fresca produzida pelo verificador do cron existente. A última consulta registrada às 19:45 UTC falhou ao requisitar as assinaturas, portanto o endpoint autenticado de sincronização responde 503 até a próxima prova válida. Não considerar o plano ou a franquia verificados enquanto isso. O cron reconsulta automaticamente; o check-in administrativo e o QR/manual seguem disponíveis. Para publicação futura, confira plano e uso agregado da conta, versão ativa, recursos dedicados, cron e integridade do banco. Registre um bookmark e faça backup privado antes de migrations. Para suspender o polling, deixe a prova expirar ou remova o binding do segredo. Para regressão de código, volte ao Worker V4 anterior mantendo a 0042 presente. Preserve escritas novas. Use restauração integral do D1 somente após autorização e reconciliação. [Checklist de deploy](CHECKLIST-DEPLOY-V4.md)

Em dois aparelhos físicos, abrir o encontro antes da hora, iniciar como administrador, ler o QR em iluminação normal e com permissão negada, validar pela alternativa manual, trocar turnos e revelar. Alternar rede móvel e Wi-Fi durante uma edição. Em um segundo encontro isolado, encerrar com pendência e simular o prazo no ambiente de ensaio. Confirmar em iOS e Android a PWA instalada, controles com o teclado aberto, área segura do rodapé, rolagem e movimento reduzido.

## Publicação em 11/12/2026

- A `main` recebeu `e647dd8215a4a3ac4630ae72de91bb571754791f`. A execução hospedada aprovou instalação com lockfile, typecheck, tokens, build, testes, simulador e a rodada Chromium direcionada, incluindo o hostname de teste. [GitHub Actions](https://github.com/MarioSerafimCoder/clube-dos-gamers/actions/runs/48846667482)
- O Worker dedicado foi promovido a `be3283a4-cf4e-4c75-a2ed-33ebd7eda521` às 15:26 de Brasília, com 100% do tráfego. A anotação da versão identifica o commit publicado. O domínio e o cron de 15 minutos foram mantidos. [Clube dos Gamers](https://clubedosgamers.marioserafim.com.br/)
- O painel confirmou o Workers Free antes da implantação. A conta estava em 1.716 requisições, 1.116.316 linhas lidas e 3.794 escritas no dia UTC. Com esse instantâneo e os limites da projeção, a sincronização foi habilitada até **12/12/2026 às 14:26:43 de Brasília**. Uma nova ativação requer verificação atual da franquia compartilhada.
- O backup privado foi restaurado em SQLite isolado. A 0042 foi aplicada ao D1 dedicado, que passou a 42 migrations e zero pendências. A checagem de integridade retornou `ok`, sem violações de chaves estrangeiras, com os mesmos totais de membros, posts, imagens, credenciais, XP e conquistas. Chrono Trigger continua o primeiro jogo oficial.
- A home respondeu 200 com o JS, o CSS e o runtime esperados. Os assets verificados coincidiram byte a byte com o build. Sem sessão, as APIs de perfil, feed, Lobby e revisão responderam 401 com `private, no-store`. O fluxo completo de encontro foi exercitado no ambiente isolado.

## Publicação de continuidade · 11/12/2026 · `27db890`

O exportador administrativo de QR foi enviado à `main` no commit `27db890` e publicado no Worker `ad6cbd54-f8fd-4977-8782-608026f92e0d` às 19:43 UTC. A versão mantém o domínio, bindings e cron existentes; não aplicou migration. Home 200, `/api/me` sem sessão 401 `private, no-store`, 0042 aplicada e nenhuma migration pendente. Typecheck, build, `pnpm test` (63/63) passaram localmente; GitHub Actions para o commit completou com sucesso. O status dos fundadores no painel administrativo foi confirmado como ativo.

O cron das 19:45 UTC não conseguiu completar a chamada de assinaturas (`subscriptions_request_failed`), então a prova no D1 está inválida (`until=0`) e a sincronização automática falha fechada até a próxima execução bem-sucedida. O erro de rede ainda não tem causa identificada; nenhum plano ou franquia é declarado como verificado nesta publicação. Nenhum segredo foi lido ou versionado.
