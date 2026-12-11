# Relatório da Fase 01

Clube dos Gamers · 11/12/2026

## Entrega local

A rodada mensal aceita até três indicações por integrante ativo. O backend valida a janela, o titular, a plataforma, a equivalência do jogo e o histórico na mesma operação de escrita. Famicom, Super Famicom e similares usam os IDs conhecidos ou aliases do catálogo manual. Portes vinculados pela IGDB e equivalências verificadas pela administração participam sob a mesma identidade. Compatibilidade MAME e PortMaster exige evidência individual. Jogos distintos mantêm elegibilidade separada quando o catálogo dispõe de IDs distintos e de metadados suficientes.

A rotina agendada processa a rodada vencida mais antiga. Valida a elegibilidade final, seleciona com aleatoriedade criptográfica por rejeição e confirma em lote somente se o conjunto consultado continuar igual. O resultado vazio é permanente e gera um aviso administrativo. A próxima rodada é aberta de forma idempotente. O gatilho existente gera o comunicado de vencedor e a notificação aos membros. Cédulas, indicações e resultados antigos permanecem no banco. Chrono Trigger conserva o primeiro ciclo oficial.

A central exibe os ciclos abertos com os respectivos encontros. A administração vincula o encontro pelo ID do ciclo, encerra o encontro e confirma as etapas finais. Progresso e avaliações de ciclos encerrados ficam protegidos contra alterações. A admissão continua privada, com avaliação presencial. A primeira liberação emite a credencial. Bloqueios revogam sessões e reativações preservam número e data. O início do encontro registra a lista de integrantes elegíveis. O encerramento consolida as ausências, com correções motivadas e revisão administrativa a partir da terceira.

A curva, os 100 níveis, os valores, as cotas, as molduras e os registros de XP foram preservados. O XP de votação se aplica a decisões válidas. Trocar uma indicação mantém a recompensa já atribuída à entrada. A reconciliação distingue progresso, avaliações e presença. “Identidade desbloqueada” usa foto e biografia e preserva o código `character-1`, a arte e as concessões antigas.

## Arquivos modificados e rastreabilidade

| Regra | Arquivos responsáveis | Verificação |
| --- | --- | --- |
| IDs de plataforma, aliases, equivalências e indicação atômica | `server/nominations.ts`, `server/catalog.ts`, `server/games.ts`, `migrations/0039_player_manual_v4.sql`, `src/nomination.tsx`, `src/external-game.tsx`, `src/game-detail.css` | `tests/club.test.mjs` e cenários Playwright de catálogo e ficha |
| Sorteio, recuperação e histórico | `server/monthly-cycle.ts`, `server/games.ts`, `migrations/0039_player_manual_v4.sql`, `src/poll-card.tsx`, `src/club.tsx` | `tests/club.test.mjs`, `tests/monthly-migration.test.mjs` e `tests/browser/monthly-experience.spec.ts` |
| Ciclos independentes e presença | `server/games.ts`, `server/meetings.ts`, `server/lifecycle.ts`, `server/calendar.ts`, `src/games.tsx`, `src/meetings.tsx`, `src/api.ts`, `src/club.css` | `tests/club.test.mjs` e cenários Playwright da central e encontros |
| Admissão privada e credenciais | `server/index.ts`, `server/members.ts`, `src/main.tsx`, `src/admin.tsx` | `tests/club.test.mjs`, `tests/member-credentials.test.mjs` e fluxo mobile da conta pendente |
| Ausências, correção e revisão | `server/lifecycle.ts`, `server/meetings.ts`, `migrations/0039_player_manual_v4.sql`, `src/meetings.tsx`, `src/admin.tsx` | `tests/club.test.mjs` e fluxo mobile de presença e encerramento |
| XP, cotas e Identidade desbloqueada | `server/progression.ts`, `shared/progression.ts`, `migrations/0039_player_manual_v4.sql`, `src/xp-guide.tsx` | `tests/club.test.mjs`, `tests/progression.test.mjs` e `scripts/simulate-progression.mjs` |
| Contrato, continuidade e estado | `DIRETRIZES-V4.md`, `HANDOFF-FASE02.md`, `API.md`, `SCHEMA.md`, `CHARACTER_DECOMMISSION.md`, `STATE.md`, `PROGRESSION_V3.md` | Conferência com as regras do briefing e os contratos usados no Worker |

## Correções e decisões

- As cédulas antigas impediam a remoção de indicações referenciadas. A migration 0039 copiou somente as entradas das rodadas ainda sem resultado para a estrutura do sorteio. Votos históricos continuam ligados aos registros que receberam os votos.
- A classificação por votos deixava candidatos elegíveis fora do sorteio. O novo conjunto usa apenas indicações elegíveis e o resultado persiste a lista usada.
- Nota isolada inflava o total de participantes do ciclo. O acervo mantém a nota pessoal e o veredito usa um contrato oficial de participação por progresso.
- Números da credencial, concessões de conquista, XP histórico e referências de catálogo foram mantidos. A auditoria registra a primeira aprovação, bloqueios e reativações.
- A Fase 01 permite à administração atestar um veredito presencial já concluído. A Fase 02 introduzirá notas, turnos, sincronização e divulgação oficial.

## Consumo e desempenho

A implementação usa o Worker, o D1 dedicado e os Static Assets já existentes. Acrescenta uma leitura agrupada dos ciclos abertos à central, uma consulta de elegibilidade à ficha local e uma requisição autenticada da ficha IGDB para reusar metadados já carregados no navegador. A prévia da IGDB opera apenas no banco. A busca e a importação continuam usando os serviços e limitadores existentes. A ampliação da consulta direta e da busca permite achar portes fora do recorte retro, sem chamada adicional por operação.

Cada indicação ou substituição é uma escrita condicionada; sua validação usa índices por rodada e integrante. O cron reutiliza a frequência existente e faz uma consulta de candidatos e um lote de confirmação nas rodadas vencidas, sem novo agendamento. Início e encerramento de encontro custam até uma linha por integrante elegível, além do evento de auditoria. Listagens administrativas concentram as leituras no encontro selecionado ou na tela de membros. Consultas de contingência e recuperação são locais nessa entrega. O impacto agregado em produção ainda precisa da medição de baseline e dos limites da [Política de custo zero](../ZERO_COST_POLICY.md).

A documentação oficial indica bloqueio das operações excedentes em D1 Free, com 5 milhões de linhas lidas e 100 mil gravadas por dia na conta. Workers Free publica 100 mil requisições diárias. Antes de disponibilizar o Worker, conferir plano Free e consumo agregado no painel. Respeitar 70% para alerta, 85% para redução de operações secundárias e 95% para suspender operações opcionais. Os dados locais não constituem confirmação de franquia de produção. [Franquias do D1](https://developers.cloudflare.com/d1/platform/pricing/) · [Franquias de Workers](https://developers.cloudflare.com/workers/platform/pricing/)

## Backup, transição e recuperação

1. Identificar o Worker e o D1 dedicado pelos bindings de produção e validar plano, métricas e recursos. Anotar a versão do Worker, o horário UTC, o checkpoint do Time Travel e o estado das rodadas.
2. Gerar um export privado do D1 dedicado com o Wrangler e guardá-lo na área local ignorada pelo Git. Testar restauração em banco local isolado. Comparar contagens e vínculos de credenciais, ciclos, fotos, votos, candidaturas, progresso e XP, e executar `PRAGMA foreign_key_check`.
3. Planejar uma janela que evite mudança de rodada no dia 2 e suspender gravações delicadas e o processamento agendado durante a troca. Aplicar a migration antes do novo Worker. O Worker anterior não conhece `monthly_entries` e o gatilho novo bloqueia voto mensal. A janela evita gravar um sorteio antigo sobre a rodada em transição.
4. Publicar o bundle e o Worker compatíveis apenas após autorização posterior. Verificar a leitura da rodada, Chrono Trigger, conta pendente, vínculo do encontro e histórico em sessão de teste autorizada. Reativar a execução agendada. Se houver falha antes de aceitar gravações, recuperar com a versão e o ponto de banco registrados. Após novas gravações, preservar o banco e preferir correção avançando o schema; avaliar perda potencial antes de qualquer restauração.
5. Se o cron falhar, corrigir sua execução e deixar a próxima chamada retomar a rodada vencida. Conservar resultados já registrados. A rodada vazia mantém seu aviso mesmo após um ciclo de contingência.

Após conferir o painel e obter autorização de publicação, o comando de exportação previsto é `pnpm exec wrangler d1 export clube-dos-gamers-prod --config wrangler.production.json --remote --output .local/pre-0039.sql`. Usar um destino local protegido, conferir o arquivo e tratar esse export como dado privado.

## Verificações executadas

| Verificação | Resultado |
| --- | --- |
| `pnpm typecheck` | Aprovado. |
| `pnpm test` | 52 testes aprovados, com build Vite, dry-run do Worker, workerd/D1 e SQLite para migrações. O backend final também passou na reexecução direta dos 52 testes. |
| `pnpm test:ui` | 74 cenários passaram na rodada completa. O cenário restante ainda esperava o botão de voto mensal. Atualizei a expectativa para o fluxo de indicações e os sete cenários do arquivo de regressão passaram na reexecução. |
| Navegadores móveis | Quatro cenários direcionados aprovados, dois em Chromium móvel e dois em WebKit móvel. A central, os diálogos, a aprovação e a administração do encontro foram exercitados a 320 px. A ficha passou em 320, 390, 768 e 1.440 px nos cinco temas, claro e escuro. |
| Simulação de progressão | `node scripts/simulate-progression.mjs` reproduziu a curva e o limiar de 36.636 XP no nível 100. |
| `pnpm benchmark:feed` | Concluído no D1 local com dados sintéticos. Na maior amostra, de 50 mil publicações e 500 integrantes, a consulta paginada de 10 itens teve mediana de 22,86 ms e leu 183 linhas. O cenário de referência do script usa 20 itens. |
| `git diff --check` | Aprovado. O repositório não tem script de lint. |

O build local empacotou 119 arquivos estáticos. O JavaScript inicial ficou em 398,14 kB (124,31 kB gzip) e o dry-run final do Worker em 2.715,34 KiB (480,10 KiB gzip).

## Conferência com o Manual no Figma

A versão V4 pôde ser consultada diretamente no navegador. A página 07 confirma o sorteio no dia 2, as indicações por integrante e Chrono Trigger como primeiro jogo do clube. A página 15 confirma foto e biografia para “Identidade desbloqueada”. A página 16 exclui o sorteio das conquistas por votos.

Duas passagens divergem das regras aprovadas para esta implementação. Na página 11, o bloco do ciclo mensal ainda menciona votar. A Fase 01 usa sorteio igualitário e conserva as votações de decisões do clube. Na página 19, o texto diz que três ausências resultam em desligamento. O briefing aprovado determina revisão administrativa a partir da terceira ausência. As duas regras implementadas seguem as [Diretrizes V4](DIRETRIZES-V4.md). [Manual do Jogador V4 no Figma](https://www.figma.com/design/IjuN0ibg3kfWU54yMY2wTg/?node-id=22-13)

## Limitações e riscos remanescentes

- A implementação foi orientada pelo briefing aprovado. A conferência posterior no navegador cobriu os trechos do Manual relacionados às divergências acima. A aparência definitiva e a homologação em aparelhos físicos permanecem pendentes.
- Catálogos podem omitir relações entre portes e nomes regionais. Quando os IDs e aliases verificados não determinarem a equivalência, a administração precisa conferir a ficha de origem e associá-la com evidência. A confirmação é por título, nunca por compatibilidade presumida de todo o catálogo.
- Encontros históricos sem fechamento verificável ficam fora das ausências. A contagem vale para encontros administrados com a lista elegível registrada. O fluxo de admissão presencial e as etapas físicas continuam fora do aplicativo.
- A Fase 02 tem contratos preparados no [Handoff](HANDOFF-FASE02.md). A migration e o código desta fase foram usados em ambientes locais e a implantação remota permanece pendente.
