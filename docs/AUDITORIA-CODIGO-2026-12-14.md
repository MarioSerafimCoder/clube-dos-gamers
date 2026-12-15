# Auditoria de código do Clube dos Gamers

**14/12/2026 · revisão local `db51762` · branch `codex/ux-motion`**

## Decisão recomendada

Dos **42 pontos**, 8 são P1, 22 são P2 e 12 são P3. Priorizar as oito correções P1 antes de ampliar integrações ou fazer uma nova publicação. A primeira trata da leitura de imagens privadas. Em seguida, tratar as pausas administrativas, a integridade do sorteio e do XP, a saída da conta e a identidade administrativa. A maior economia de escritas que consegui demonstrar está na edição de perfil.

A auditoria não alterou o aplicativo, o banco compartilhado, a interface ou a infraestrutura. As constatações dizem respeito ao código local. Não houve acesso a contas de integrantes, verificação do ambiente de produção ou tentativa de explorar o serviço. Os achados não demonstram que houve vazamento, cobrança ou alteração de resultados reais.

### Nota técnica por área

Estas notas são uma avaliação de engenharia de 0 a 10, com peso igual por área. Consideram aderência aos contratos, impacto de falhas, controles existentes e evidência de teste. A média de **7,0/10** não mede cobertura ou probabilidade de incidente. As prioridades prevalecem sobre a média.

| Área | Nota | Principal fator |
| --- | ---: | --- |
| Autorização e privacidade | 6,5 | Filiação centralizada, mas falta vincular a versão da foto à leitura e alinhar papéis |
| Integridade dos dados e regras V4 | 7,0 | Bons lotes e restrições, com perdas de metadados e inconsistências em XP e retrospectiva |
| Custo zero e controles operacionais | 6,0 | Existem reservas e bloqueios, mas as pausas e a prova de consumo não cobrem todos os fluxos |
| Desempenho e escalabilidade | 6,5 | Boa revisita, abertura fria e amplificação de escritas ainda caras |
| Interface, sessão e acessibilidade | 7,0 | Navegação persistente e testes móveis, com falha de diálogo e saída entre abas a validar |
| Manutenção e documentação | 6,0 | Contratos compartilhados, arquivos extensos e instruções conflitantes |
| Testes e integração contínua | 8,0 | Boa cobertura de cenários reais locais, execução instrumentada mal separada |
| Distribuição, dependências e Android | 9,0 | Build reprodutível nesta máquina, auditoria de pacotes limpa e APK compatível com a associação local |

### Escopo e método

Inventário de 406 arquivos rastreados antes deste relatório. Revisei os fluxos do Worker, os contratos, a evolução do banco, React, CSS, armazenamento do navegador, PWA, integração Android, scripts, configuração, dependências, testes e CI. Localizei 170 declarações de rotas em 142 caminhos literais, 23 declarações sob `/admin/`. Uma declaração pode aceitar mais de um verbo. A análise manual concentrou-se nos fluxos de maior impacto. A contagem não representa cobertura individual de cada rota ou linha.

Li os contratos de privacidade, acesso, API, provedores, regras V4 e custo zero em conjunto com o estado atual. Apliquei as 43 migrations, em ordem, em SQLite em memória com identidades fictícias. O esquema final tem 86 tabelas, 113 gatilhos, 11 views e 66 índices explícitos, sem contar objetos internos. A verificação de integridade retornou `ok` e a de chaves estrangeiras não encontrou violações. O resultado descreve essa base de teste.

**Como interpretar as prioridades**

- **P1** indica impacto relevante em privacidade, governança, dados oficiais ou integridade de recompensas. Recomendo corrigir antes da próxima publicação.
- **P2** indica erro funcional, risco operacional ou custo que pode crescer com o uso. Recomendo incluir na próxima rodada.
- **P3** indica manutenção, prevenção ou otimização dependente de medição. Não justifica uma reescrita.
- **Reproduzido** significa que observei o comportamento em teste local. **Código** aponta um caminho demonstrável por leitura. **Risco** indica uma condição possível com impacto ainda sem medição. Os números de linha pertencem ao commit acima.

## P1 · Prioridade alta

### 01 · A leitura de uma foto pode perder a autorização entre duas consultas

**Risco de concorrência, com reutilização de ID reproduzida.** Em `server/images.ts:97–125`, a primeira consulta verifica o acesso e monta o ETag. A segunda busca o conteúdo apenas pelo ID. O esquema de `migrations/0001_clube.sql:35` permite reutilizar identificadores. No teste, a remoção de um post eliminou sua foto e o próximo rascunho de outro titular recebeu o mesmo ID. Uma requisição em andamento poderia receber o conteúdo substituído. Reproduzi a reutilização do ID. A entrega indevida de bytes continua sendo uma hipótese de concorrência.

**Correção e aceite.** Vincular a consulta dos bytes às mesmas regras de visibilidade e à mesma versão da imagem, inclusive para fotos antigas. Outra opção é retornar os bytes condicionalmente na consulta autorizada, sem transferir o BLOB no caso 304. Testar mudança de compartilhamento, exclusão e nova imagem com o mesmo número, original e miniatura. Esperar ausência ou os bytes autorizados da mesma versão. Não depender apenas da sequência numérica. [Comportamento de IDs no SQLite](https://www.sqlite.org/autoinc.html).

### 02 · A pausa de Web Push não abrange o cron

**Código e fila reproduzida.** A entrega após requisições consulta a pausa em `server/index.ts:120–125`. A rotina agendada em `server/index.ts:167–175` chama `deliverScheduledPush` diretamente. Em `server/push.ts:62–81`, a configuração criptográfica basta para iniciar o trabalho. O gatilho em `migrations/0017_web_push.sql:26–33` enfileirou uma entrega mesmo com `webPush` desativado no ensaio. Não enviei notificações.

**Correção e aceite.** Centralizar a decisão de entrega para os dois caminhos e impedir novos enfileiramentos durante a pausa. Definir como ficam itens anteriores, evitando disparos antigos na reativação. Testar cron e requisição com provedor simulado, configuração ausente ou corrompida, pausa e retomada. Zero envios durante a pausa. Manter a opção de cancelar a inscrição.

### 03 · Pausar o compartilhamento social ainda permite publicação automática

**Reproduzido.** `shared/features.ts:10–22` não seleciona a chave `social`. A tela oculta as preferências em `src/main.tsx:1025`. Com a preferência individual de listas ligada e a função global pausada, compartilhar uma lista ainda criou um post. Os gatilhos de `migrations/0023_social_gamefeel.sql:84–145` e `0032_manual_game_preferences.sql:23–36` consultam a preferência individual. `server/social.ts:28–30,77–91` também possui caminhos de publicação.

**Correção e aceite.** Aplicar uma regra comum aos gatilhos e às ações explícitas. Permitir retirar consentimento mesmo durante uma pausa. Testar as categorias de eventos com consentimento ligado e desligado, incluindo nível, lista, jogo e presença. Definir separadamente a política dos comunicados oficiais.

### 04 · Editar uma ficha importada pode mudar quem participa do sorteio

**Reproduzido.** `src/admin.tsx:335–353` e `shared/contracts.ts:8–20` enviam os campos editáveis. `server/games.ts:48–60` substitui todo o JSON, inclusive propriedades de importação usadas em `migrations/0039_player_manual_v4.sql:195–219`. Em uma ficha sintética com PC como primeira plataforma e um console elegível entre os IDs, a edição alterou a chave IGDB de 101 para 123, apagou o alias e mudou a elegibilidade de 1 para 0.

**Correção e aceite.** Separar dados editoriais dos metadados do provedor ou atualizar somente os campos permitidos no servidor. Definir remoção intencional de capa. Testar edição de sinopse de um porte com múltiplas plataformas, preservando equivalência, plataformas, aliases, lançamento e histórico. Investigar registros antigos com autorização antes de qualquer reparo. Não disparar reimportação em lote.

### 05 · A mesma operação de comentário pode render XP duas vezes

**Reproduzido.** Em `server/feed.ts:315–333`, o identificador de operação deduplica o comentário, mas a concessão usa o texto recebido na tentativa atual. A repetição da operação com texto diferente deixou **1 comentário, 2 eventos e 10 XP** na base de teste. A cota diária continuou funcionando. O teste em `tests/club.test.mjs:1105–1108` repete conteúdo idêntico.

**Correção e aceite.** Condicionar o prêmio à inserção efetiva e ao conteúdo persistido. A instrução de menções altera o valor de `changes()`, portanto reorganizar o lote ou usar uma condição explícita. Repetir com e sem menções, corpo igual e divergente e requisições concorrentes. Aceitar uma única concessão, mantendo a proteção contra texto repetido.

### 06 · A saída da conta pode deixar outra aba com a sessão antiga

**Risco de concorrência.** `src/main.tsx:386–408` dispara a limpeza local antes de cancelar o push e confirmar a saída no servidor. `src/feed-cache.ts:248–268` avisa outras abas após limpar o IndexedDB e suprime o aviso em caso de falha. Ao receber o aviso, `src/main.tsx:252–254` consulta a sessão, que ainda pode estar válida. Após a confirmação, a mensagem ao service worker trata caches, sem confirmar a saída às demais abas.

**Correção e aceite.** Separar o evento de fim da sessão do evento de limpeza do feed. Bloquear imediatamente o conteúdo nas abas da mesma conta, comunicar confirmação ou falha e não restaurar uma geração anterior. Testar duas abas com saída lenta, IndexedDB indisponível, troca de conta e rede interrompida. Evitar que a remoção do push impeça o encerramento.

### 07 · Cadastro inicial e autoridade administrativa têm regras diferentes

**Reproduzido no cadastro e confirmado no código.** Em uma base recém-migrada, as duas primeiras contas fictícias ficaram pendentes. `scripts/setup.mjs:23–25` promete um administrador. A migration 0035 cria toda conta pendente. `server/auth.ts:144,160` calcula o papel pelo endereço verificado e status. `server/members.ts:99–134` lista o papel persistido e restringe a mudança do titular. `server/scores.ts:39–45` exige também o papel persistido. O servidor de testes usa gatilhos próprios em `scripts/e2e-server.mjs:51–60`, mascarando a diferença.

**Correção e aceite.** Preservar a política do proprietário e distinguir fundador, administrador e titular. Usar uma única decisão de autoridade no servidor, com identidade estável e verificada. Criar inicialização explícita, exclusivamente local, com conta fictícia. Testar base vazia, titular pendente, administrador divergente, bloqueio, reativação e exportação. Não promover automaticamente o primeiro visitante em produção.

### 08 · Identidade pessoal em arquivos públicos e exportações fora da proteção do Git

**Código e inventário local.** Há endereço pessoal fixo em nove arquivos rastreados, distribuídos entre servidor, migrations, documentação, script e testes. O projeto é público. A pasta preexistente `output/` contém três PDFs e três SVGs não rastreados e não está em `.gitignore`. Não examinei o conteúdo desses arquivos nem os incluí na auditoria. A extensão não comprova que sejam credenciais.

**Correção e aceite.** Substituir dados reais em testes e documentação por exemplos fictícios. Tirar a identidade operacional das comparações literais em código. Planejar a transição das migrations já aplicadas sem reexecutá-las nem reescrever o histórico por conta própria. Ignorar as saídas privadas e verificar os arquivos preparados para commit. Não registrar QR, endereço real, segredo ou conteúdo de exportação nos testes.

## P2 · Correção funcional e eficiência

| Nº | Evidência e impacto | Ação recomendada e critério de aceite |
| --- | --- | --- |
| 09 | **Reproduzido.** `server/retrospective.ts:34–49` usa a intenção de ir a um encontro passado. Um evento cancelado com RSVP positivo entrou como 1 encontro. Quem chegou sem RSVP pode ficar de fora. O escopo do clube conta respostas, podendo somar várias por encontro. A interface exibe “encontros” em `src/retrospective.tsx:18`. | Usar presença verificada e encontro concluído. Contar encontros distintos no escopo coletivo ou rotular a métrica como presenças. Testar cancelamento, correção, ouvinte e duas pessoas no mesmo encontro. Definir se “jogando” integra o total de jogos, hoje limitado a experimentados e finalizados no ramo de ciclos. |
| 10 | **Código.** `server/meetings.ts:148–174` restringe a inclusão de disponibilidade por fase, mas a remoção não tem a mesma trava. Contribuições podem ser criadas em encontros já encerrados ou cancelados, quando a validação não está mais disponível. | Definir janelas de escrita com o responsável pelas regras. Aplicar predicados na própria mutação, devolver conflito em fase inválida e testar atualização simultânea com o encerramento. |
| 11 | **Código.** Em `server/members.ts:16–26`, o diretório entrega todo o JSON do perfil, incluindo ano de nascimento e listas de preferências. `src/profile.tsx:95–100` usa só dia e mês. A opção do calendário se restringe ao calendário. | Separar o resumo do diretório, o perfil compartilhado e a edição pelo titular. Omitir campos desnecessários, em especial o ano, e testar o formato do JSON de cada resposta. O acesso observado exige filiação ativa. |
| 12 | **Código.** `src/feed-composer.tsx:23–24,70,83,161` salva o texto de rascunho no armazenamento local por conta, sem expiração. Sair limpa outros dados em `src/main.tsx:134–142`, mas deixa esse texto no dispositivo. | Informar a retenção, adotar prazo e oferecer descarte no logout. Preservar a recuperação acidental autorizada. Testar dispositivo compartilhado, troca de conta, sessão expirada e recarga. Não apagar rascunhos existentes sem combinar a política. |
| 13 | **Reproduzido.** Depois de uma lista compartilhada voltar a ser privada, o nome anterior permaneceu em um post automático. `migrations/0023_social_gamefeel.sql:118–127`, `server/game-lists.ts:54–67` e `src/feed.tsx:315–317`. A leitura dos itens continua protegida. | Definir a expectativa de privacidade ao recolher uma lista. Remover ou anonimizar a referência automática, ou avisar explicitamente que o anúncio permanece. Testar renomeação, exclusão e novo compartilhamento, preservando interações conforme a regra acordada. |
| 14 | **Código.** Uma pausa de Jornada não cobre todas as concessões. `server/onboarding.ts:49–52` chama `reconcileBadges` diretamente. `server/progression.ts:83–103` grava conquistas sem consultar a pausa. `shared/features.ts:10–22` também não mapeia resumos de progresso de membros ou mutações pessoais do catálogo. | Criar uma matriz entre função, rota, ação indireta e comportamento durante a pausa. Garantir a pausa na operação de domínio e manter o acesso essencial à credencial. Testar novo integrante e conclusão do onboarding com Jornada suspensa. |
| 15 | **Risco.** `server/auth.ts:7,19–33,72–81` habilita o envio de recuperação com chave e remetente. Existe limite por IP em `server/index.ts:43–68`, mas não há prova de franquia ou reserva agregada de e-mails no código examinado. Não confirmei se o provedor está habilitado ou faturável. | Preservar a recuperação de conta. Documentar a franquia e a contingência autorizada, impedir envio externo sem capacidade verificada e manter a mesma resposta pública. Testar cota, falha de contador e erro do provedor com simulador. |
| 16 | **Risco.** Em `server/lobby-quota.ts:28–99` a prova vale até 18 minutos e testa margem. Não contabiliza cada início de sincronização contra a reserva. A leitura da prova não associa o registro à conta verificada. `server/catalog.ts:266` e `server/catalog-youtube.ts:6–12` aceitam prazo futuro sem duração máxima. | Vincular a prova à configuração, recusar atestações longas e definir um limite conservador para consumo entre medições. Tratar atraso e indisponibilidade do medidor. Não criar uma escrita remota por consulta sem demonstrar redução líquida. Manter indisponíveis as operações opcionais sem prova. |
| 17 | **Reproduzido.** `server/members.ts:41–58` altera perfil e nome. Os dois gatilhos de `migrations/0024_feed_performance.sql:89–100` geraram **2.000 revisões para 1.000 posts** em uma edição. Até uma mudança em biografia dispara o gatilho, embora a projeção em `server/feed.ts:37–45` use nome, apelido e avatar. | Invalidar apenas campos projetados. Avaliar uma revisão por autor, com resolução limitada aos cards carregados e compatibilidade com clientes antigos. Exigir zero revisão por bio sem mudança visual e medir a edição de nome e avatar antes e depois. |
| 18 | **Plano SQL reproduzido.** A consulta de `server/feed.ts:82–112` usa o índice cronológico no feed geral. Por autor, jogo, encontro e jogo externo, o SQLite escolheu índice de filtro seguido de árvore temporária para ordenar. Em salvos, percorreu a ordem global e consultou associação por post. | Medir primeiro o filtro mais usado. No ensaio, o índice temporário em `(author, created DESC, id DESC)` eliminou a ordenação extra. Comparar com substituição do índice curto. Testar poucos salvos entre milhares de posts. Medir leituras, escritas e tamanho antes de migrar. |
| 19 | **Código.** `server/feed.ts:143–168` pode retornar 200 posts completos por página de atualizações. `src/feed.tsx:704–717` solicita páginas enquanto houver mais, sem teto por rodada. Uma edição de autor pode gerar muitas respostas para uma tela com dez cards. | Limitar trabalho por rodada, separar exclusões e alterações de autor e retomar do cursor confirmado. Comparar bytes e requisições após 1.000 mudanças. Garantir que exclusões cheguem também aos caches de filtros. |
| 20 | **Código.** O contrato em `docs/API.md:25` e o servidor usam ordem cronológica. `src/feed-cache.ts:52,224` e `src/feed.tsx:538–540,633–647` promovem fixados já carregados. O primeiro elemento pode ser antigo e a posição 100 pode deixar de ser o limite cronológico real. | Separar ordenação visual e cursor. Usar o registro mais recente por data e ID para detectar novidades. Testar fixado antigo, mais de 100 itens, mesma data, paginação, retomada e ausência de duplicação. |
| 21 | **Reproduzido.** Em `server/catalog.ts:589–609` e `server/collection.ts:18–24,50–57`, uma preferência IGDB sem estado, favorito ou desejo entrou em “Todos”. Em acervo vazio, as somas retornaram `null`, embora `shared/collection.ts:5` declare números. A tela trata o nulo. | Filtrar sinais vazios mantendo jogos com listas, notas ou resenhas. Usar zero nas somas vazias. Testar retirada do último favorito e preservar registros históricos. Medir o custo da consulta de totais que repete a projeção da página. |
| 22 | **Código.** `src/social.tsx:18–49` invalida celebrações a cada 30 s. `src/feed.tsx:719–780` programa o feed a cada 45 s. `src/meeting-sync.ts:24–42` usa 5 s mais variação no modo ao vivo. Em `server/social.ts:13–40` uma leitura de celebrações pode ainda escrever eventos e posts. | Usar atividade e visibilidade como sinais. Coordenar abas, aplicar espera crescente em falhas e limitar consultas sem mudanças. Testar janela em segundo plano, perda de rede e volta à tela. Preservar o prazo do Final Score e a confirmação de celebrações. |
| 23 | **Código.** `src/catalog-cache.ts:83–117` lê todos os registros e ordena a cada gravação, até o teto aproximado de 450 entradas ou 8 MB. `src/feed-cache.ts:89–98,233–245` carrega as vistas da conta e pode regravar registros sem mudança. | Evitar clonar fichas completas para decidir descarte. Avaliar índice de recência, leitura de chaves e manutenção incremental. Gravar somente vistas afetadas. Comparar duração, memória e travamentos em cache cheio e armazenamento negado. |
| 24 | **Código.** Em `server/images.ts:119–125` a miniatura reduz os bytes enviados ao navegador, mas a leitura do banco traz o pacote inteiro. `shared/image-variants.ts:4–19` também copia a imagem principal ao separar as variantes. | Medir memória e CPU do Worker, preservando a autorização do item 01. Avaliar leitura de um segmento quando houver metadado de posição validado. Conservar fallback histórico, uma única cota combinada e a resposta 304. Não criar armazenamento externo. |
| 25 | **Risco.** `server/catalog.ts:281–316,318–370` usa uma reserva de 30 s. A conclusão atualiza a linha pelo ID do jogo, sem token da execução. Consultas em série, autenticação e repetição podem ultrapassar a janela. O cache regional é atualizado mesmo se a escrita condicional não prevalecer. | Identificar a execução que detém a reserva, condicionar conclusão e liberação ao mesmo identificador e publicar só o valor vencedor. Testar resolução lenta antiga terminando depois de uma mais nova, com provedores simulados. |
| 26 | **Código.** Em `server/appearance.ts:27–39` a preferência é lida, combinada e regravada sem revisão. Em `src/main.tsx:311–330` uma preferência offline pode reaparecer depois da edição em outro dispositivo. | Proteger a gravação por revisão ou aplicar mudança parcial atômica. Testar duas abas alterando propriedades distintas e reconexão de uma fila antiga. |
| 27 | **Código.** Em `server/feed.ts:180–231` a operação de publicação nasce no servidor a cada tentativa. Uma resposta perdida seguida de reenvio de texto pode gerar dois posts. A proteção de XP tem finalidade distinta. | Reutilizar uma chave por envio lógico e titular, validar equivalência de conteúdo e retornar o resultado original. Testar resposta perdida, repetição simultânea e publicação intencional posterior do mesmo texto. |
| 28 | **Código.** `server/games.ts:6–11` entrega 30 jogos. `src/main.tsx:188–200`, `src/admin.tsx:71,155,506` e `src/feed-composer.tsx:131–134` usam uma página. `src/collection.tsx:23,38–40` não usa o próximo cursor de listas recebido de `server/game-lists.ts:17–25`. | Incluir busca ou paginação sob demanda nos seletores. Testar pelo menos 31 jogos e 31 listas de outro integrante, inclusive seleção do mais antigo. Evitar baixar todo o catálogo no carregamento inicial. |
| 29 | **Reproduzido duas vezes no Chromium.** `tests/browser/frontend.spec.ts:874` expirou ao clicar em Configurações do perfil. O diálogo já aberto interceptava o clique. `src/profile.tsx:58,114` conserva a abertura, `src/persistent-navigation.tsx:13–29` retém a seção e `src/motion.ts:42–57` zera o estado na desmontagem apenas se o fechamento estava em andamento. O próprio teste sai do perfil com a janela aberta em `frontend.spec.ts:896–901`. | Definir o comportamento esperado ao retornar ao perfil. Recomendo fechar diálogos transitórios ao trocar de seção, preservando a tela e os filtros. Isolar o cenário com retorno, foco, teclado e movimento reduzido. Caso a permanência seja intencional, ajustar a expectativa do teste de forma explícita. |
| 30 | **Reproduzido.** `src/performance.ts:3–4` exclui as métricas do build normal. `tests/browser/image-optimization.spec.ts:25` espera zero e recebeu `undefined`. `tests/browser/smart-prefetch.spec.ts:6–23` também lê esses eventos. A repetição dos dois arquivos com o build de diagnóstico passou em **7/7**. | Distinguir os testes funcionais dos instrumentados na configuração do Playwright, no comando local e no CI. Executar estes com o modo `performance`, verificar se a instrumentação existe e testar separadamente que ela está ausente no build público. Não habilitar telemetria em produção. |

## P3 · Manutenção e otimizações a medir

| Nº | Evidência | Melhoria proposta |
| --- | --- | --- |
| 31 | `server/progression.ts:25–70,147–171` executa a consulta completa de métricas e busca as conquistas para montar um resumo que usa a contagem de jogos, o total de conquistas e até cinco códigos. | Avaliar uma projeção menor para o resumo e manter os detalhes sob demanda. Comparar planos e leituras com longo histórico, validando a mesma ordem de destaques. Verificar o que o otimizador já elimina. |
| 32 | `server/progression.ts:193–196`, `server/index.ts:118–125` e `server/progression-queue.ts:6–19` permitem conciliação direta e nova conciliação pela fila na mesma sincronização com trabalho pendente. | Compartilhar uma reserva por revisão e eliminar recomputação quando a revisão não mudou. Testar chegada simultânea de nova conquista e retomada após falha. |
| 33 | `server/retrospective.ts:18–68` reutiliza a expressão de histórico em cinco instruções. `server/calendar.ts:26–43` limita os resultados a 140 eventos e 100 aniversários ou lançamentos sem indicar truncamento. | Comparar agregação única e consultas separadas em dados sintéticos. Informar truncamento ou paginar meses cheios sem perder aniversários por excesso de lançamentos. |
| 34 | `server/members.ts:18–20,99–103`, `server/scores.ts:36–48` e `src/admin-credential-export.tsx:14–46` carregam todos os integrantes nos respectivos fluxos. A exportação desenha todos os QRs no DOM e grava uma auditoria por integrante. | Medir com 100 e 500 contas fictícias. Reduzir os dados do diretório e renderizar cartões por lotes se necessário, preservando o conjunto exportado, a autorização e o vínculo auditado de cada QR original. |
| 35 | `src/main.tsx:48–62` importa 15 folhas de estilo diretamente. A entrada CSS foi de 134,29 kB e o JS principal de 420,51 kB sem compressão. `src/style.css` tem 2.025 linhas. | Medir cobertura por tela. Adiar estilos de áreas raras e manter os tokens críticos no início, evitando flashes. Comparar a primeira publicação, mudanças de layout, temas e contraste com o Sol antes de mudar a apresentação. |
| 36 | `src/main.tsx` tem 1.046 linhas, `src/feed.tsx` 901, `server/catalog.ts` 703 e `tests/club.test.mjs` 1.715. Há responsabilidades de sessão, atualização, apresentação e persistência nos mesmos arquivos. | Extrair gradualmente as decisões de sessão, ordenação, integração e projeção para funções testáveis. Dividir os cenários grandes por domínio sem recriar a infraestrutura D1 a cada asserção. |
| 37 | A verificação opcional de símbolos sem uso acusou 14 ocorrências em nove arquivos. `tsconfig.json` inclui servidor, contratos e cliente, deixando os testes e scripts fora da checagem principal. | Remover os símbolos sem uso e ativar gradualmente as duas opções do TypeScript. Criar configuração de testes adequada para Node e navegador. Evitar incluir segredos ou artefatos gerados na checagem. |
| 38 | `public/sw.js:11–39,50–64,85–103` regrava a imagem pública ao atualizar recência. O cache de recursos com hash é removido por mudança da versão estática. `src/viewport-image.tsx:13–33` cria observador por imagem e, sem suporte, mede ancestrais em rolagem. | Medir regravações e crescimento entre versões. Testar falha de gravação após leitura e limite de cache. Avaliar observador compartilhado e agrupar medições por quadro, sem antecipar downloads privados. |
| 39 | `scripts/benchmark-feed.mjs:10–32,115–131` usa tabelas e projeções próprias, inclusive reações de posts já retiradas da API. `.github/workflows/verify.yml:33–58` deixa a suíte completa de navegadores para disparo manual. | Executar o benchmark também sobre as migrations atuais e a projeção real. Rodar regressões críticas localmente e adequar a seleção do CI dentro da franquia comprovada. Manter separadas as métricas simuladas e as do serviço. |
| 40 | `docs/ARCHITECTURE.md` descreve aprovação aberta, cache coletivo do feed e cron vazio. `docs/SECURITY_MATRIX.md` cita módulos aposentados. `docs/API.md:219` delimita a revogação antes da publicação, mas `tests/club.test.mjs:1639–1640` verifica correção posterior auditada. | Atualizar os contratos atuais e apontar para o histórico sem apagá-lo. Incluir uma tabela de decisões por estado, revisar a documentação do setup e manter evidências de produção identificadas pelo commit correspondente. |
| 41 | `scripts/build-android.ps1:11–25` gera nova chave quando a chave e a senha faltam. `android/app/build.gradle:9–18` mantém versão inicial. O APK rastreado passa na verificação e corresponde ao certificado público do site. | Separar criação inicial e atualização. Antes de distribuir, verificar certificado contra a associação publicada, versão crescente, hash do APK e disponibilidade do backup protegido. Evitar expor material de assinatura no CI público. |
| 42 | `package.json` e `pnpm-workspace.yaml` fixam versões específicas de ferramentas, uma versão beta de Miniflare, substituição de dependência e exceções à idade mínima. Não houve alerta do registro nesta execução. | Associar cada exceção ao motivo, teste de compatibilidade e critério de remoção. Rever versões em mudança isolada, com build e testes locais. Evitar atualização automática sem avaliação. |

## Resultado das verificações

| Verificação | Resultado observado |
| --- | --- |
| `pnpm typecheck` | Passou com a configuração oficial |
| `pnpm test` | **81/81**. Inclui verificação dos temas, Vite, empacotamento local do Worker em modo dry-run, unidades e integração |
| `node scripts/simulate-progression.mjs` | Passou, incluindo a comparação da curva de níveis com o banco efêmero |
| `pnpm audit --prod` e `pnpm audit` | Zero alertas retornados pelo registro para 31 dependências de produção e 212 no conjunto informado. Resultado pontual, sem garantia sobre falhas desconhecidas |
| `pnpm exec tsc --noEmit --noUnusedLocals --noUnusedParameters` | 14 diagnósticos TS6133 em nove arquivos. Esta checagem adicional é mais estrita que a padrão |
| Chromium sobre o build padrão | **104/110** em 9,6 minutos. Seis falhas. Perfil em `frontend.spec.ts:874`, mídia em `image-optimization.spec.ts:25` e quatro cenários em `smart-prefetch.spec.ts:25,60,90,108` |
| Repetição isolada do perfil | Voltou a falhar na linha 874, no mesmo diálogo. O restante desse cenário longo, após o ponto da falha, ficou sem validação |
| Chromium com modo `performance` e React de profiling | **7/7** nos dois arquivos de mídia e pré-carregamento, incluindo os cinco casos que dependem da instrumentação. Isso não altera o resultado do comando padrão |
| WebKit móvel emulado | **13/13** nos arquivos `mobile-nav`, `persistent-navigation` e `startup-motion`. A suíte WebKit completa não foi executada |
| Android | `apksigner verify` aprovou o APK existente e o SHA-256 do certificado coincidiu com `public/.well-known/assetlinks.json`. Sem recompilação, instalação ou validação da associação no domínio ao vivo |
| Git | `git diff --check` passou. A pasta não rastreada `output/` já estava presente. Não houve commit ou publicação |

As verificações locais adicionais usaram SQLite em memória, as consultas do código e dados sintéticos. Os planos de execução dependem da distribuição dos dados e da versão do otimizador. As leituras e escritas indicadas são observações ou projeções locais, sem equivalência automática com o consumo faturado. A auditoria não certifica produção, entrega de e-mails, OAuth real, push real, integrações externas ao vivo, acessibilidade integral ou dispositivos físicos.

## Medições que orientam as otimizações

### Carregamento do cliente

Uma execução de `tests/browser/performance-v2.spec.ts` em Chromium com viewport 390 × 844, CPU limitada em 4×, latência de 80 ms, download de 200 kB/s, upload de 90 kB/s e service worker bloqueado. A base foi local e outros testes rodaram na máquina. Há uma amostra por condição, insuficiente para calcular percentis ou declarar regressão em produção.

| Marco desde a navegação | Primeira abertura | Revisita |
| --- | ---: | ---: |
| Início de `/me` | 1.663 ms | 451 ms |
| Início de `/posts` | 1.986 ms | 677 ms |
| Primeiro post verificado pelo teste | 3.540 ms | 1.645 ms |
| Card mensal visível | 3.622 ms | 1.726 ms |
| Primeira foto decodificada | 3.926 ms | 2.030 ms |

O primeiro GET de posts durou 93 ms no ensaio frio. O intervalo até a verificação do primeiro post também inclui renderização, abertura da marca, agendamento e espera do teste. Instrumentar esses períodos separadamente antes de atribuir o atraso ao banco ou alterar a experiência visual. A referência histórica de 2,5 s aparece em `docs/AUDITORIA-ESTABILIZACAO-V4.md`. Repetir com o mesmo roteiro, sem trabalhos concorrentes, em rede limitada e aparelho real.

- A entrada principal gerou **132,10 kB de JS e 26,44 kB de CSS em gzip**. São os dois arquivos de entrada, sem incluir fontes ou módulos sob demanda. O pacote do Worker ficou em 485,95 KiB gzip no ensaio de publicação local.
- No maior arquivo do corpus sintético da grade, a imagem principal ocupou 443.486 B e a miniatura, 13.008 B. A economia de transferência da variante foi de 97,07%. O pacote combinado ainda ocupa 456.502 B.
- O cenário QR, Player Lobby e veredito em dois dispositivos passou. A entrada no lobby foi medida em 19.855 ms, perto do intervalo de espera de 20 s. A revelação levou 475 ms. Não encurtar o intervalo por padrão. Avaliar atualização pontual após uma ação confirmada e reaproveitar o resultado da própria ação.

### Impacto nas franquias compartilhadas

**Orçamento adicional autorizado de R$ 0,00.** Nenhum serviço, recurso, agendamento, dependência ou operação de produção foi adicionado. Os números abaixo são projeções da cadência do código, sem acesso ao painel da conta. A disponibilidade atual de franquia não foi comprovada. Manter a política de bloqueio de operações opcionais e o prefetch remoto desligado em `src/prefetch.ts:26–28`.

| Fluxo | Ordem de grandeza | Prioridade de medição |
| --- | --- | --- |
| Feed e celebrações visíveis | Até cerca de 80 + 120 disparos periódicos por hora por aba, fora abertura, mutações, paginação e retornos à tela | Contar respostas sem mudança, leituras de sessão, pedidos adicionais e abas concorrentes |
| Lobby em modo ao vivo | Até cerca de 720 consultas por hora por cliente a 5 s, desconsiderando variação e duração das respostas. Com 20 clientes seriam 14.400 consultas em uma hora, antes das recargas completas | Medir clientes simultâneos, pedidos por revisão e margem da conta antes de alterar a frequência |
| Edição de perfil | Duas alterações relevantes produziram 2 × N linhas de mudança, além de outras escritas. Com 1.000 posts foram 2.000 revisões | Suprimir invalidações sem efeito e comparar a contagem final de linhas escritas |
| Índices de feed | A ordenação temporária desapareceu no ensaio por autor. Índices também têm custo de escrita e armazenamento | Medir o conjunto completo com distribuição realista, incluindo inserção, exclusão e consultas sem filtro |

A [documentação de custos do D1](https://developers.cloudflare.com/d1/platform/pricing/) explica o efeito dos índices nas leituras e escritas. Os [lotes do D1](https://developers.cloudflare.com/d1/worker-api/d1-database/) mantêm as instruções em uma transação. Reduzir viagens ao banco pode ajudar, mas o trabalho das instruções e dos gatilhos continua existindo. Aplicar os patamares internos de alerta, redução e suspensão de 70%, 85% e 95% de `ZERO_COST_POLICY.md`. Verificar consumo agregado, plano e capacidade antes de implementar qualquer aumento.

## O que vale preservar

- Autorização central por sessão e filiação ativa, recusa de origem divergente, validação com Zod e uso de parâmetros vinculados. Revisar as exceções sem deslocar decisões de permissão para o navegador.
- Sorteio com rejeição de viés na escolha aleatória, nova conferência da lista antes de gravar e preservação do resultado anterior em `server/monthly-cycle.ts`. Manter revisão administrativa de equivalências.
- Preservação de números e QRs, emissão na ativação e proteção de identidade em `migrations/0043_permanent_credentials.sql`. A exportação auditada usa lote e o QR não cria sessão.
- Revisão concorrente, sigilo das notas antes da revelação, publicação definitiva e trilha de correções nos módulos de encontro. Separar intenção e presença também nos relatórios.
- Cache privado separado por conta, cancelamento por geração, ausência de cache da API no service worker e separação dos dados pessoais dos metadados públicos do catálogo.
- Processamento de imagens no dispositivo, miniaturas no mesmo orçamento, módulos sob demanda, preferência de movimento e testes locais com provedores simulados.

## Sequência de trabalho sugerida

1. **Privacidade e administração.** Tratar 01, 06, 07 e 08. Cobrir duas contas sintéticas, duas abas e inicialização limpa. Revisar os campos compartilhados em 11–13.
2. **Controle de operações opcionais.** Corrigir 02, 03 e 14–16. Verificar os caminhos HTTP, cron, fila e gatilhos com provedores falsos, inclusive quando a configuração não puder ser lida.
3. **Dados e experiência.** Proteger 04 e 05, acertar 09, 10 e 21, corrigir o fluxo 29 com o Sol e separar os testes do item 30. Preservar os registros e resultados existentes.
4. **Desempenho.** Começar por 17 e 18. Medir a abertura fria, o custo das atualizações e o uso de memória antes de mexer nas frequências. Incorporar os demais itens conforme a evidência.
5. **Verificação.** Reexecutar tipos, testes, simulação, Chromium normal, cenários instrumentados e WebKit. Comparar custo por operação e validar o contrato afetado. Uma eventual publicação depende da confirmação de recursos dedicados e franquias.
