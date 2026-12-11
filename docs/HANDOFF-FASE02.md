# Handoff da Fase 02

O Worker e o D1 dedicado do Clube dos Gamers continuam como base. A migration `0039_player_manual_v4.sql` adiciona `monthly_entries`, `polls.draw_entries`, estados de `cycles` e `meetings`, `meetings.cycle`, `verified_attendance.mode`, `meeting_roster` e `club_admin_audit`. A raiz de identidade está na ficha local do catálogo e suas associações IGDB. O cron do Worker e as notificações oficiais usam o mecanismo já existente.

## Entrada para o Astra

| Contrato | Uso atual |
| --- | --- |
| `GET /club/month`, `GET /cycles/open` | Destaque atual e ciclos independentes. A lista inclui o ID do encontro quando vinculado. |
| `GET /cycles/:id`, `GET /cycles/:id/participants` | Estado do ciclo, jogo e participantes com progresso. O detalhe separa `myProgress` de `myRating`. |
| `GET /meetings/:id` | Encontro, ciclo, disponibilidade, intenção e presença validada, inclusive quem compareceu sem responder. |
| `PUT /meetings/:id/attended` | Validação manual administrativa em `{member,mode}`, com `mode` igual a `player` ou `listener`. A chave única é encontro e integrante. |
| `PUT /admin/meetings/:id/phase` | Iniciar, encerrar, adiar ou cancelar com motivo. Encerrar registra as ausências e move o ciclo vinculado para veredito. |
| `PUT /admin/cycles/:id/phase` | Confirmação da administração para aguardar encontro, atestar o fim do veredito presencial e fechar o ciclo. |
| `GET /admin/meetings/:id/absences`, `PUT /admin/meetings/:id/absences/:member` | Registro privado por encontro encerrado e correção com motivo. `GET /admin/absences` agrega e sinaliza a terceira ausência. |
| `GET /polls/monthly`, `POST/PUT/DELETE /polls/:id/nominations[/:nomination]` | Janela aberta, até três entradas, e ações do titular. O resultado de sorteio está no detalhe da rodada. |

O ciclo aguarda sorteio em `polls`. A persistência do jogo cria `playing`, seguido de `awaiting_meeting`, `meeting`, `verdict`, `awaiting_close` e `closed`. O encontro passa por `planning`, `scheduled`, `in_progress` e `completed`; `postponed` pode voltar a `scheduled` com nova data e `cancelled` permite um encontro substituto. `historical` identifica registros legados sem evidência de encerramento. O mês civil da data proposta pode diferir de `cycles.month`.

## Check-in e Player Lobby

Reutilize `verified_attendance(meeting,member,verified_at,mode)` para QR Code e validação manual. A chave única mantém a idempotência e o gatilho existente decide o XP. O servidor precisa validar vínculo, janela do encontro, elegibilidade da lista e sessão ativa no momento de aceitar o check-in. O QR Code deve ser específico ao encontro, expirar e ter controles contra reutilização indevida. Intenção em `attendance` e disponibilidade em `availability` permanecem independentes. A ficha pública do encontro é de acesso restrito a integrantes ativos; contagens disciplinares ficam nas rotas administrativas.

O Player Lobby deve recuperar a sessão persistida pelo ID do encontro após reconectar. A autorização resulta da presença validada nesse encontro. Papéis de jogador e ouvinte vêm de `verified_attendance.mode`. Permissões administrativas continuam verificadas no Worker. A estratégia de sincronização depende da verificação da franquia compartilhada. Toda operação opcional deve permanecer suspensa enquanto a franquia aplicável estiver sem comprovação.

## Final Score e Hall dos Clássicos

A visão `official_verdict_eligibility` cruza integrante ativo, presença como jogador e `official_cycle_participation` no mesmo ciclo e encontro. Use a mesma condição no momento de admitir o jogador ao veredito. O critério usa apenas `progress.status` em `playing`, `tried` ou `finished`; as notas pessoais do catálogo e a avaliação antiga de 1 a 5 não compõem o Final Score.

A Fase 02 deve persistir somente seus dados próprios de turno, notas, conclusão/renúncia e publicação final, referenciando os IDs existentes. Use o encerramento presencial registrado em `meetings.closed_at` para a exceção de até 24 horas. Faça a validação da rodada e a publicação em lote atômico, com revisão ou precondição para impedir dupla revelação. A biblioteca pode consultar o resultado publicado para exibir o Hall dos Clássicos. Minha trajetória deve reutilizar essa mesma referência. A sequência das cinco categorias, média e regras de divulgação estão nas [Diretrizes V4](DIRETRIZES-V4.md).

## Pendências de continuidade

Validar a procedência dos vínculos e a função de jogador nos casos administrativos antes de abrir o veredito. Definir a estratégia de QR Code, retomada e sincronização dentro das franquias verificadas. Substituir a confirmação administrativa do veredito presencial da Fase 01 pelo contrato do Final Score. Validar recuperação, expiração, isolamento entre encontros simultâneos, autorização de ouvinte, renúncias, prazo excepcional e revelação definitiva. Homologar em ambiente autorizado antes de produção.
