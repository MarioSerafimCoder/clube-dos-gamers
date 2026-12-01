# Evolução 08 — O ciclo do Clube

## Experiência

A home passa a mostrar, em uma faixa de largura completa, o jogo atual, as indicações do próximo sorteio e o planejamento do próximo encontro. O endpoint agregado `GET /api/club/month` exige sessão de integrante ativo e retorna somente os dados do ciclo e enquete do clube, os dados pessoais de progresso/avaliação do integrante autenticado e as opções de disponibilidade do encontro.

As indicações aceitam até três jogos por integrante. A pessoa pode trocar ou retirar uma indicação; jogos repetidos e o limite são tratados no servidor. O catálogo permite importar um jogo e evita duplicar um cadastro local existente. A votação mensal divulga finalistas e o resultado persistido do sorteio.

Para os encontros, a administração pode propor de uma a doze opções futuras para o mês seguinte. Integrantes ativos indicam disponibilidade; a administração confirma uma opção e informa horário e local. As datas e os locais permanecem em branco até essa decisão administrativa.

## Sorteio e agendamento

Um único Cron Trigger do Worker do clube executa `*/15 * * * *`. Cada execução também entrega Web Push agendado e remove fotos expiradas, convites vencidos e registros antigos de limite. O sorteio só é considerado no dia 02 de `America/Fortaleza`, depois do fechamento da enquete; a cada execução fora dessa condição, essa parte retorna sem alterar o ciclo.

O resultado grava vencedor, finalistas e instante do sorteio de forma idempotente. Com votos, são elegíveis os três mais votados, incluindo todos os empatados na última posição; sem votos, todos os indicados participam. Sem candidatos, o ciclo aguarda intervenção de um administrador e não cria um jogo mensal fictício. Se um ciclo já existe, ele é preservado.

Em dezembro de 2026, o ciclo existente de Chrono Trigger permanece intacto. A rotina abre as indicações para janeiro de 2027 e o próximo sorteio ocorre em 2 de janeiro, à meia-noite de Fortaleza, se a enquete tiver sido encerrada. Nenhuma data ou local de encontro foi predefinido.

## Dados e custo

A migration aditiva `0027_monthly_club.sql` registra mês, finalistas, estado e instante das enquetes, e opções de planejamento dos encontros. Índices parciais garantem um único sorteio por mês e um único planejamento mensal. Gatilhos publicam as atividades oficiais e notificam a administração quando não houver candidatos. A aplicação usa o Worker e o D1 dedicado já existentes; não cria banco, serviço, dependência ou plano pago. Verificação do painel da conta em 01/12/2026: plano Workers Free; 1.280/100.000 requisições Worker no dia; D1 agregado em 1,96M/5M linhas lidas, 4,44k/100k linhas escritas e 24,42 MB/5 GB; limite de bancos D1 em 10/10. O projeto usa seu D1 dedicado existente, e nenhum banco novo será criado. A conta está abaixo do marco de alerta de 70% da política de custo zero.

A agenda do clube substitui o Cron Trigger `lastro-api` de `*/5 * * * *`, conforme autorizado, e mantém os outros horários de Lastro intactos. O novo trigger do clube é `*/15 * * * *`, até 96 invocações programadas por dia (0,096% da franquia diária de 100.000 requisições Worker), sem aumentar os cinco slots Cron já ocupados. Cada execução agenda no máximo quatro entregas Web Push; a fila tenta cada entrega até cinco vezes com espera exponencial. A cota gratuita é confirmada como Workers Free e, tanto para Workers quanto para D1, o excedente gratuito é bloqueado pelo fornecedor em vez de cobrado. O estado observado e as consultas do projeto ficam abaixo da franquia; os limites D1 são agregados por conta.

Referências oficiais: [limites do Workers](https://developers.cloudflare.com/workers/platform/limits/), [preços/limites do D1](https://developers.cloudflare.com/d1/platform/pricing/) e [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/).

## Validação local

- `pnpm typecheck` aprovado.
- `pnpm test` aprovado: 37 testes, incluindo a migration, o sorteio, indicações, planejamento e disponibilidade.
- `pnpm test:ui` aprovado: 11 testes de navegador, incluindo home, navegação móvel, catálogo e recuperação de capas.
- `pnpm benchmark:feed` executado com D1 sintético em memória, até 50 mil publicações e cinco repetições. Em 50 mil registros, a consulta antiga (página de 20) mediu mediana de 225,057 ms, 339.127 linhas lidas e 10.310 bytes; a otimizada (página de 10) mediu 17,729 ms, 183 linhas lidas e 6.229 bytes. Como os tamanhos de página diferem, esses valores não são uma comparação direta. São medições locais sintéticas, não latência ou custo de produção.
- Build do Worker verificado com Wrangler dry-run. Bundle: 2.728,46 KiB (483,07 KiB gzip).

## Publicação

O commit `3aebc8f` está na `main`. A migration `0027_monthly_club.sql` foi aplicada ao D1 dedicado; Wrangler confirmou zero migrations pendentes. O backup pré-migration está em `.local/performance-backups/pre-0027-monthly-club.sql` (1.100.912 bytes, ignorado pelo Git).

O Worker dedicado `clube-dos-gamers` foi publicado no domínio oficial em 01/12/2026, versão `5b1c9b04-3bfe-4d29-9278-046fb2de1fd5`, startup reportado de 126 ms. Home, manifesto e service worker responderam HTTP 200. `/api/posts` e `/api/club/month` sem sessão responderam HTTP 401 com `Cache-Control: no-store, private`.

O D1 continua com um único ciclo ativo: `2026-11`, Chrono Trigger; nenhum ciclo de dezembro foi criado. A enquete `2027-01` está aberta e fecha em 02/01/2027 às 03:00 UTC (00:00 em Fortaleza). Nenhuma data ou local de encontro foi inventado. O Worker do Clube executa `*/15 * * * *`; o cron autorizado `lastro-api */5 * * * *` foi removido e seus outros dois horários foram preservados. A conta continua com cinco triggers.

Após a migration e o smoke test, o banco do Clube reportou 1.282.048 bytes, 256.190 linhas lidas e 75 escritas nas últimas 24 h. A leitura agregada pré-publicação do painel da conta foi 1,96M/5M linhas lidas, 4,44k/100k escritas e 24,42 MB/5 GB; Workers Free estava em 1.280/100.000 requisições do dia. O deploy não criou D1, plano, serviço ou dependência pagos.
