# Clube dos Gamers · Publicação V4

## Diagnóstico de 11/12/2026

Painel autenticado confirmou Workers Free e um cron `*/15 * * * *` no Worker `clube-dos-gamers`. A conta registrava 1.318/100.000 requisições e 112/200.000 eventos de observabilidade. O D1 agregado estava em 700,94 mil/5 milhões de leituras, 1,92 mil/100 mil escritas, 27,82 MB/5 GB e 10/10 bancos. O banco dedicado tinha 2.560.000 bytes no inventário Wrangler. O reset dos medidores diários é em UTC. [Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [D1](https://developers.cloudflare.com/d1/platform/pricing/)

Antes da estabilização, o D1 tinha 41 migrations aplicadas e a versão ativa era `1f6d7c66-e97b-43e3-8369-b0aaa76b9013`. A publicação de 11/12 aplicou a 0042 e promoveu a versão `be3283a4-cf4e-4c75-a2ed-33ebd7eda521`. Confira o plano, uso agregado, binding, domínio, cron e lista de migrations em futuras janelas autorizadas. Use os limiares de 70%, 85% e 95% da política do repositório. O cron atende sorteio e expiração. [Auditoria da estabilização](AUDITORIA-ESTABILIZACAO-V4.md)

## Publicação da estabilização

1. Registre o commit candidato e a versão atualmente ativa. Confirme que a lista de migrations contém somente a 0042 e escolha uma janela sem Final Score aberto.
2. Registre um bookmark e exporte o D1 dedicado para uma pasta privada ignorada. Confira `PRAGMA quick_check`, chaves estrangeiras e totais históricos em ambiente isolado antes de publicar.
3. Com autorização de publicação, aplique a 0042 e publique o Worker e os assets do mesmo commit. Confirme a versão ativa, a lista vazia, as rotas privadas com `private, no-store` e o cron já configurado.
4. Para ativar a sincronização, confirme Workers Free e a margem de conta projetada para o evento, incluindo os demais projetos. Configure `LOBBY_SYNC_VERIFIED_UNTIL` com uma data ISO UTC que expire em até 24 horas e dentro da janela verificada. Comece com dois clientes em ambiente isolado. Acompanhe métricas agregadas durante a janela e deixe a permissão expirar.
5. Caso precise suspender a consulta, retire a variável em uma versão do Worker ou deixe expirar. Para reverter o código, use a versão V4 anterior com a 0042 presente. Se houver correção de dados, reconcilie as novas escritas antes de considerar a restauração integral do banco.

## Procedimento original para ambientes anteriores à 0039

1. Escolha uma janela sem encontro, votação mensal em transição ou sessão de veredito aberta. Registre o commit, a versão ativa do Worker, o horário UTC e um bookmark do D1 Time Travel. Suspenda escritas e o processamento agendado do Worker alvo durante a transição, preservando os demais projetos. A migration 0039 muda o contrato de votações mensais, portanto o Worker anterior deve deixar de escrever antes da aplicação.
2. Exporte o banco dedicado para uma pasta local privada e ignorada, com `pnpm exec wrangler d1 export DB --config wrangler.production.json --remote --output .local/clube-pre-v4.sql`. Confira tamanho e hash. Ensaie a restauração num D1 local isolado com `wrangler d1 execute DB --local --persist-to <diretório-local> --file <export>`. Verifique chaves estrangeiras, membros, credenciais, jogos, ciclo Chrono Trigger, publicações, votos, XP e conquistas. Restrinja acesso ao export.
3. Confirme que typecheck, build e testes passaram no commit candidato. Aplique a fila em ordem com `pnpm exec wrangler d1 migrations apply DB --config wrangler.production.json --remote`. Confirme a lista vazia. Verifique totais históricos e a integridade antes de reabrir gravações.
4. Publique o Worker e o bundle desse commit no ambiente dedicado com `pnpm deploy`. Confirme a versão ativa, o redirecionamento do domínio e que a configuração dedicada voltou a expor somente o cron atual de 15 minutos. Confira execução e erros da próxima rodada sem criar outro trigger.
5. Em sessão autorizada confira Início claro/escuro, perfil, catálogo e o histórico. Em encontro de teste autorizado valide QR/manual, Lobby em dois aparelhos, notas, revelação única e Hall. Sem sessão confira 401 nas APIs privadas e ausência de cache compartilhado. Repita os medidores da conta e os limites do cron. Se houver regressão, siga o procedimento abaixo.

## Restauração de ensaio

O Wrangler 4.169.0 exportou o gatilho `xp_award_write` antes da declaração da view `xp_award`. Nesse formato, a importação direta devolve `no such table: main.xp_award`. Mantenha o export original com seu hash. Em uma cópia, mova a declaração completa `CREATE VIEW xp_award AS …;` para imediatamente antes de `CREATE TRIGGER xp_award_write INSTEAD OF INSERT ON xp_award`. Importe num destino local vazio. A cópia corrigida foi restaurada pelo Wrangler com 41 migrations, 19 regras de XP e zero violações em `PRAGMA foreign_key_check`. Também foi conferida a cópia SQLite local pelo mecanismo de backup.

## Recuperação

Antes de novas gravações, suspenda o tráfego mutável, reverta o D1 ao bookmark anterior à 0039 e só então reative a versão original do Worker. Verifique a integridade antes de reabrir. Time Travel restaura todo o banco do Clube e exige autorização para descartar escritas posteriores ao bookmark. Em caso de indisponibilidade, valide o export em um destino local isolado e coordene a recuperação do recurso dedicado.

Após reabrir gravações, prefira correção compatível com o schema atual e preserve os registros novos. A 0039 modifica o contrato do sorteio, então reverter apenas o Worker para a versão anterior pode corromper a rodada. Documente as escritas posteriores e reconcilie-as antes de qualquer volta de banco. [Time Travel do D1](https://developers.cloudflare.com/d1/reference/time-travel/) · [Rollback do Worker](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)

## Verificação automática do Player Lobby

O [álbum](COLLECTIBLES.md#custo) reutiliza o cron e as métricas. Quando Workers Free é implícito, a prova do álbum depende de `COLLECTIBLES_FREE_BASELINE`, configurada no Worker dedicado após conferir o plano e a lista completa de assinaturas. Preserve esse segredo entre publicações. Confira `album_usage_verified` e a validade de `albumUntil` na chave privada `lobby_quota_proof`. Uma alteração nas assinaturas exige validar novamente o plano e o uso antes de substituir a referência.

Para permitir o Lobby com Workers Free implícito, confira no painel a margem e a carga projetada do encontro. Configure o segredo `LOBBY_FREE_BASELINE` com o mesmo digest SHA-256 da referência recém-conferida do álbum, `LOBBY_FREE_VERIFIED_AT` com o instante da conferência e `LOBBY_FREE_VERIFIED_UNTIL` com vencimento de até 24 horas. Só haverá `baseline_verified` quando a lista inteira permanecer idêntica, as assinaturas estiverem ativas a preço zero e as métricas estiverem na margem. O primeiro vencimento entre prova do cron, janela do painel e dia UTC interrompe o Lobby.

O cron existente de 15 minutos consulta as assinaturas e o uso agregado da conta com `LOBBY_QUOTA_API_TOKEN` (segredo dedicado com Billing Read e Account Analytics Read) e `LOBBY_QUOTA_ACCOUNT_ID`. O token deve ficar restrito à conta do Clube dos Gamers e permanece como segredo do Worker. O identificador não secreto da conta está declarado em `wrangler.production.json`, para continuar disponível nas publicações via Wrangler. São até 192 chamadas diárias à API de administração e 96 atualizações de uma chave no D1. Cada consulta autenticada de revisão acrescenta uma leitura indexada. Não há cron, banco ou produto adicional.

O verificador exige a assinatura do produto Workers identificada em `rate_plan.sets` (ou pelo nome explícito Workers Free), o ID genérico `free`, preço zero e estado válido, além de métricas completas do dia UTC e margem abaixo de 70% após reservar 35 mil requisições, 650 mil leituras e 3.500 escritas. A evidência expira em 18 minutos ou na virada UTC. Erros, plano desconhecido, 403, 429, falhas de rede e timeouts invalidam a prova e gravam somente um código técnico não sensível para diagnóstico. Os medidores podem ter atraso e a margem considera esse atraso e o uso compartilhado. Se o endpoint de assinaturas omitir o conjunto do produto ou o plano gratuito, a automação fica fechada até existir uma fonte oficial que o confirme. O instante da assinatura não deve ser inferido pela ausência de cobrança.

Para ativar, confirme o painel e os agregados, configure o segredo e aguarde o cron. Confira o diagnóstico e o retorno da consulta de revisão em sessão ativa autorizada. A variável `LOBBY_SYNC_VERIFIED_UNTIL` fica restrita à fixture local sem conta ou token Cloudflare configurado. Se a janela estiver fechada ao entrar no encontro, reabra a tela ou use a atualização manual após a recuperação da verificação. A validação manual do check-in continua disponível.

## Homologação do Encontro 001

- [ ] Confirmar data, hora, local, jogo e ciclo com o proprietário. Conferir roster, credenciais e integrantes ativos; usar dados fictícios na homologação local.
- [ ] Antes de 0052, conferir versão, migrations, plano Free e métricas agregadas. Registrar backup e bookmark do D1 dedicado. Restaurar export recente em ambiente local isolado e conferir contagens, integridade, histórico, credenciais e cartas. O ensaio sintético está em `tests/meeting-announcements.test.mjs`.
- [ ] Conferir acesso administrativo e alternativa Google já vinculada, quando disponível, em aparelho reserva. Verificar a chave Android original e seu backup privado.
- [ ] Conferir Resend, catálogo e YouTube nos painéis dedicados. Informar atestações e orçamentos residuais documentados em DEPENDENCIES.md e GAME_PROVIDERS.md após comprovar as franquias.
- [ ] Validar dois aparelhos físicos, câmera permitida e recusada, QR impresso e na tela, rede móvel e reconexão. Testar atualização automática ou manual, contribuição, jogador/ouvinte, turnos, interrupção, comentário, exceção de 24h, resultado, Hall e fechamento.
- [ ] Conferir comunicado único, reagendamento, adiamento e cancelamento em uma segunda tela, próximo sorteio e elegibilidade.
- [ ] Ensaiar resgate fictício de vinte contas e repetição. Preservar o QR real da edição 001. Conferir a reserva do álbum e diagnóstico. Testar notificações físicas quando houver inscrições.
- [ ] Homologar teclado, zoom, VoiceOver/TalkBack, iPhone/Android e seis temas. Registrar os resultados reais antes de declarar a operação pronta.

- [Workers Free](https://developers.cloudflare.com/workers/platform/pricing/)
- [D1](https://developers.cloudflare.com/d1/platform/pricing/)
- [Permissões de token](https://developers.cloudflare.com/fundamentals/api/reference/permissions/)

## Acompanhamento da publicação · 11/12/2026

O commit `27db890` está na `main`; o Worker foi publicado na versão `ad6cbd54-f8fd-4977-8782-608026f92e0d` às 19:43 UTC. A migration 0042 está aplicada e não há migrations pendentes. O domínio respondeu 200, `/api/me` sem sessão respondeu 401 `private, no-store`, e o cron `*/15 * * * *` permaneceu inalterado. Typecheck, build, 63 testes e a execução GitHub Actions do push passaram.

A execução do cron às 19:45 UTC registrou `subscriptions_request_failed` e invalidou a prova de franquia. A sincronização automática está fechada com segurança enquanto não houver confirmação atual de plano gratuito e margem de uso. O cron existente tentará novamente; não é necessário inserir token manualmente a cada dia. Causa da falha de rede ainda não identificada. Não houve alteração de custo, recurso ou plano.
