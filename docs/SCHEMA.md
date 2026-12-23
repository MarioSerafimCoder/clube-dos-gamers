# Banco do Clube dos Gamers

A migration 0052 acrescenta a view `meeting_announcement`, substitui gatilhos de comunicados e reutiliza a revisão existente para alterações de detalhes. Atualiza publicações existentes preservando seus IDs e interações, cria as confirmações agendadas ausentes e explicita a descrição do prêmio diário de uso. A autoridade efetiva determina a autoria de novos comunicados.

A migration `0037` cria `member_credentials`. O servidor atribui um número permanente na primeira ativação, e reativações preservam o número e a data. Números atribuídos nunca são reutilizados. Para contas já ativas antes da migration, a data usa o cadastro original, pois a aprovação histórica não tem carimbo de tempo. A migration `0038` normaliza as datas históricas armazenadas em formato ISO.

As migrations em migrations/ são a definição executável. A primeira cria o domínio e os gatilhos. A segunda adiciona a chave de operação de publicação e os vínculos privados de avatar e capa.

- **Acesso** — user, session, account e verification seguem Better Auth. members separa papel e estado da conta. limits armazena contadores por janela de minuto e origem pseudonimizada. A tabela antiga `invites` é mantida como legado, sem participar de cadastros ou permissões.
- **Feed** — posts referencia autor, jogo e encontro. images referencia proprietário e publicação. likes e mentions usam chave composta. comments referencia o post. Apagar o post remove fotos, curtidas, menções e comentários.
- **Jogo do mês** — games guarda campos de filtro e ficha complementar JSON. cycles exige mês único. progress e ratings admitem um registro por ciclo e membro.
- **Votação** — polls delimita o período. nominations preserva histórico de indicação. votes tem chave primária por votação/membro e chave estrangeira composta para impedir voto em opção de outra votação.
- **Encontros** — meetings, slots, availability, attendance e contributions guardam local, horários candidatos, disponibilidade, confirmação e itens. Fotos do álbum são publicações filtradas pelo encontro.
- **Clube** — notices indexa destinatário e ID. settings armazena a mensagem de boas-vindas. achievements e badges reservam o catálogo e a atribuição única por integrante.

Índices atendem ordenação do feed, consulta por autor, jogo, encontro, comentários e destinatário. O teto pequeno de fotos permite validar a soma de bytes no gatilho de inserção. IDs de usuário são texto. IDs de domínio são inteiros. Datas de domínio em segundos Unix. O mês é YYYY-MM.

As migrations 0003–0006 são aditivas. `cycle_participation` reúne progresso e avaliações sem progresso. `image_payloads` guarda novos bytes maiores ou WebP e usa o vínculo existente em `images`. `image_usage` mantém a leitura unificada para o cálculo de cotas. `game_sources` define a identidade externa única por provedor e ID. `provider_limits` limita chamadas externas por janela. A migration 0006 associa posts a fichas externas da IGDB e cria `personal_games`, `game_experiences`, `game_ratings` e `game_reviews`. Chaves compostas isolam o acervo, as notas e a resenha única por integrante e ficha; chaves estrangeiras removem o conteúdo do membro apagado e a resenha quando seu post é apagado. Histórico, estado e notas são privados por integrante, com agregados visíveis somente a membros ativos.

As migrations 0007 e 0008 acrescentam `member_activity` e a coluna opcional `members.character`. Atividades identificam catálogo, resenha, ciclo, voto ou primeiro personagem. `subject` guarda o ID da IGDB, do ciclo ou da votação conforme o tipo. A criação do primeiro personagem usa o valor fixo 1. O índice de período começa no membro e no instante. O JSON do personagem fica limitado a 512 caracteres e é validado pelo contrato do manifesto. Perfis anteriores passam a ter personagem nulo.

As migrations 0009 e 0010 ampliam a atribuição existente em `badges` com XP, registram até três destaques em `featured_badges`, adicionam `special_missions` e guardam recompensas idempotentes em `mission_rewards`. Índices por integrante atendem a projeção dos fatos históricos. O índice de período atende a leitura das missões coletivas. Conquistas e recompensas geram notificações internas quando são inseridas.

As migrations 0011–0014 acrescentam `member_onboarding`, `journal_sessions`, `journal_images`, `game_lists`, `game_list_items` e `recommendation_feedback`. São aditivas. A introdução só é iniciada automaticamente para novos cadastros após 0011. O diário tem um temporizador aberto por integrante. A associação de captura verifica o autor e impede o reaproveitamento de uma imagem já usada no feed, perfil ou diário. A atualização verifica a revisão antes de substituir associações. Listas têm índice por autor e deduplicação por fonte e jogo. O feedback pertence ao integrante e não é compartilhado.

As migrations 0015–0017 acrescentam consentimento de afinidade, convites e registros de desafios, um identificador único de recompensa semanal por integrante e preferências, inscrições e fila de Push. Convites e relatórios se vinculam ao desafio. Prêmios exigem confirmação de outro integrante. A fila referencia a notificação interna e a inscrição de destino, com exclusão em cascata.

As migrations 0018–0021 adicionam coleções de fotos por referência, eventos de calendário, adesão ao aniversário, preferências de aparência e trilha de auditoria dos módulos pausados. O estado dos módulos usa a tabela de configurações existente.

A migration 0025 cria um gatilho que salva o tema Game Boy em novos integrantes com preferência de luminosidade automática. O gatilho só roda em novos `INSERT` de `members`; não reescreve integrantes, preferências ou dados existentes.

A migration 0027 adiciona às votações o mês do ciclo, finalistas persistidos, horário e estado do sorteio, com índice único parcial por mês. O índice de indicações por integrante apoia o limite de três. `meetings.planning` e `planning_month` permitem abrir disponibilidade sem data confirmada, com mês único para cada enquete. Gatilhos criam publicações oficiais sem duplicação para abertura, vencedor e planejamento/confirmação de encontro; sorteio sem candidatos cria aviso privado para a administração. A migration é aditiva e sem backfill dos registros de ciclos anteriores.

A migration 0024 adiciona o índice cronológico `posts(created DESC,id DESC)` e remove o índice não utilizado `feed_order`. `images.cache_token` fornece versão para ETag sem alterar bytes existentes. `feed_state` e `feed_changes` guardam a revisão e um histórico limitado para sincronização incremental; gatilhos registram criação, edição, exclusão e mudanças públicas de contagens/autor dentro da mesma transação. A limpeza conserva no máximo 5.000 eventos recentes e elimina eventos com mais de 30 dias. Os posts, imagens e interações existentes são preservados.

A migration 0029 remove o bloqueio de cadastro por convite e ativa integrantes novos e anteriormente pendentes. Se o banco ainda não tiver administrador, a primeira conta criada recebe esse papel.


## Fase 01 do Manual do Jogador V4

A migration `0039_player_manual_v4.sql` preserva `nominations` e `votes` das rodadas anteriores. As rodadas oficiais usam `monthly_entries` e `polls.draw_entries`. Entradas de rodadas ainda sem resultado são copiadas para o formato novo. O sorteio revalida a lista antes de gravar o resultado, com unicidade por mês e gravação atômica do ciclo.

`draw_platforms` reúne IDs verificados, `draw_platform_aliases` guarda nomes equivalentes do catálogo manual e `draw_game_reviews` guarda exceções verificadas. `draw_games` resolve a elegibilidade e a identidade reaproveitada na validação. As fichas públicas de catálogo e os registros pessoais conservam seus identificadores.

`meetings.cycle` liga encontro e ciclo por chave estrangeira. A lista em `meeting_roster` é formada na abertura de um encontro administrado e consolida presença/ausência no encerramento. `club_admin_audit` guarda ator, ação, referência, motivo e transições. `verified_attendance.mode` guarda o papel quando conhecido. `official_cycle_participation` exige progresso e `official_verdict_eligibility` cruza esse progresso com a presença validada de jogador no encontro vinculado. As tabelas de intenção e avaliações individuais permanecem disponíveis.

### Experiência presencial · 0040

`member_credentials.qr` é opaco, único e permanente desde a migration `0043`. `contributions.validator` identifica quem validou o item. `attendance_adjustments` registra estornos e restituições vinculados ao evento original de XP. A visão `xp_totals` inclui o saldo desses ajustes.

`score_sessions` guarda a ordem, o turno, a revisão, a publicação e a cópia definitiva das notas válidas por encontro. `score_entries` usa a chave encontro e integrante. A visão `score_players` reutiliza a elegibilidade oficial. A operação condicional de publicação aciona o comunicado, o XP e a transição de ciclo na mesma transação. Uma falha reverte o conjunto. O vínculo com jogo e mês é feito por `meetings.cycle`.

### Identidade permanente · 0043

A tabela `member_credentials` conserva `number` autoincremental, `member` exclusivo e `joined` em segundos Unix. O QR é um UUIDv4 exclusivo. A emissão grava `issued` em segundos Unix. O valor nulo indica data histórica desconhecida ou emissão pendente de uma conta inativa legada. Somente essas contas podem continuar com QR nulo até a ativação.

O identificador interno fica reservado mesmo após exclusão física da conta. A tabela histórica independe da cascata de `members`. Os gatilhos bloqueiam exclusão, substituição, transferência e reutilização do ID por outra conta. A aprovação consome o UUID de `credential_seed` dentro do mesmo lote D1. A visão `credential_uuid` atende também a ativações feitas por SQL e à migração. Consultas usam o QR armazenado na tabela histórica.

## Cartas colecionáveis · 0047–0049

A migration 0049 adiciona `collectible_claims` com chave (edition,member), posse permanente e contador atualizado por gatilho. Novas cartas usam um único código; códigos e posses anteriores são preservados. `collectible_copies` é armazenamento legado do QR, não estoque disponível.

- `collectible_editions` associa edição, tiragem e artes; a migration 0048 remove a dependência de encontro sem alterar QRs ou titulares. A emissão é selada em `issued_at` após verificar todas as séries; `released_at` é gravado uma vez. Podem ser corrigidos título, jogo e caminhos de arte.
- `collectible_copies` usa a chave `(edition,serial)` e índice único de token UUIDv4. Gatilhos impedem ampliação, remoção, troca de identidade, `REPLACE` e transferência. Inserções só são permitidas durante a emissão. O resgate preserva `claimed_by` e `claimed_at` após a exclusão física. O FK de `reserved_by` é apagado na exclusão e a reserva é liberada no resgate.
- O índice parcial por titular e edição reduz as leituras do álbum e da autorização de arte. Os contadores `collectible_catalog_total` e `collectible_progress` são atualizados por gatilhos no lançamento e no primeiro resgate por edição, respectivamente. O contador pessoal segue a conta e é removido em cascata na exclusão.
- `collectible_quota` guarda um contador ponderado com renovação atômica na virada do dia UTC. Os limites por tentativa usam a tabela `limits` existente. O lote da operação mantém emissão, lançamento, correção, distribuição e exportação consistentes com os registros de `club_admin_audit`.
