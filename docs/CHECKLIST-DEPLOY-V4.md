# Clube dos Gamers · Publicação V4

## Diagnóstico de 11/12/2026

Painel autenticado confirmou Workers Free e um cron `*/15 * * * *` no Worker `clube-dos-gamers`. A conta registrava 1.318/100.000 requisições e 112/200.000 eventos de observabilidade. O D1 agregado estava em 700,94 mil/5 milhões de leituras, 1,92 mil/100 mil escritas, 27,82 MB/5 GB e 10/10 bancos. O banco dedicado tinha 2.560.000 bytes no inventário Wrangler. O reset dos medidores diários é em UTC. [Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [D1](https://developers.cloudflare.com/d1/platform/pricing/)

Wrangler listou 0039, 0040 e 0041 como pendentes. O domínio oficial e o D1 dedicado constam da configuração local de produção. Confira novamente o plano, uso agregado, binding, domínio, versão ativa e a lista das migrations na janela autorizada. Use os limiares de 70%, 85% e 95% da política do repositório. A publicação reutiliza o cron existente para sorteio e expiração de vereditos. A sala já tem atualização por botão, ação e retorno à tela. A consulta periódica permanece restrita a localhost, pois o instantâneo do painel não estabelece um orçamento permanente para polling em produção.

## Janela de publicação autorizada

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
