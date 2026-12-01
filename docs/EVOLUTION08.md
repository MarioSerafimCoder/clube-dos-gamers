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

A migration aditiva `0027_monthly_club.sql` registra mês, finalistas, estado e instante das enquetes, e opções de planejamento dos encontros. Índices parciais garantem um único sorteio por mês e um único planejamento mensal. Gatilhos publicam as atividades oficiais e notificam a administração quando não houver candidatos. A aplicação usa o Worker e o D1 dedicado já existentes; não cria banco, serviço, dependência ou plano pago.

A agenda do clube substitui o Cron Trigger `lastro-api` de `*/5 * * * *`, conforme autorizado, e mantém os outros horários de Lastro intactos. O novo trigger do clube é `*/15 * * * *`.

## Validação local

- `pnpm typecheck` aprovado.
- `pnpm test` aprovado: 37 testes, incluindo a migration, o sorteio, indicações, planejamento e disponibilidade.
- `pnpm test:ui` aprovado: 11 testes de navegador, incluindo home, navegação móvel, catálogo e recuperação de capas.
- `pnpm benchmark:feed` executado com D1 sintético em memória, até 50 mil publicações e cinco repetições. Em 50 mil registros, a consulta antiga (página de 20) mediu mediana de 225,057 ms, 339.127 linhas lidas e 10.310 bytes; a otimizada (página de 10) mediu 17,729 ms, 183 linhas lidas e 6.229 bytes. Como os tamanhos de página diferem, esses valores não são uma comparação direta. São medições locais sintéticas, não latência ou custo de produção.
- Build do Worker verificado com Wrangler dry-run. Bundle: 2.728,46 KiB (483,07 KiB gzip).

## Publicação

Os detalhes do commit, da migration remota, do Worker e das verificações no domínio oficial serão registrados após a publicação.
