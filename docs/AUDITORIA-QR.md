# Clube dos Gamers · Auditoria das carteirinhas permanentes

12/12/2026 · implementação e validação locais a partir de `c30ff2f`

## Situação da impressão

O conteúdo continua sendo o UUIDv4 original, com a mesma caixa e os mesmos hífens. O leitor compara o texto exato. A carteirinha e o SVG usam preto sobre branco, quatro módulos livres ao redor do código e correção de erros M. O arquivo vetorial tem área quadrada de 512 unidades. Nome, e-mail, número, nível e data ficam fora do conteúdo codificado.

Em **Meu perfil → Apresentar QR da carteirinha**, o código aparece acima dos dados do integrante, ocupa quase toda a largura do celular em retrato e se adapta à altura da tela. A ampliação é feita no navegador com os recursos existentes e tem impacto zero nas franquias compartilhadas, conforme a política de custo zero.

A compatibilidade foi verificada com dados sintéticos e SVGs baixados no Chromium. A versão em produção e as impressões físicas ainda precisam de conferência. Antes da tiragem, comparar em ambiente privado os códigos decodificados dos exemplares existentes com o vínculo de cada integrante no D1. Suspender a impressão dos casos divergentes até recuperar evidência histórica confiável.

## Caminhos auditados

| Origem | Problema encontrado e correção |
| --- | --- |
| Cadastro e aprovação, migrations 0001 e 0029 a 0038 | O cadastro atual cria conta pendente. A aprovação antes atribuía apenas o número. Agora o Worker fornece um UUIDv4 por Web Crypto e o gatilho de ativação grava a credencial no mesmo lote da auditoria e mudança de estado. |
| Perfil e exportação, migration 0040 | A primeira consulta e a exportação podiam preencher o QR. O titular podia trocá-lo. As duas leituras passam a consultar a emissão original. A exportação administrativa grava somente a auditoria e descarta a lista anterior ao recarregar. |
| Exclusão e reativação | A cascata apagava a credencial. A reserva histórica agora sobrevive à exclusão. O administrador reativa a mesma conta interna após bloqueio. Após exclusão física, a recuperação da identidade original exige restauração verificada de dados confiáveis. Um novo cadastro, inclusive com o mesmo e-mail, não herda a reserva. |
| Encontros, migrations 0034, 0039, 0040 e 0042 | A leitura prévia só conferia o estado da conta. Agora confere também o encontro em andamento, ingresso, lista e ausência de confirmação prévia. O administrador confere nome e número antes de confirmar. A gravação repete as verificações de elegibilidade. A chave composta e a operação idempotente mantêm uma presença por encontro e integrante. |
| Exportação pessoal | O download podia ser acionado antes da renderização do SVG durante os testes. O botão aparece junto com o QR. A tela de leitura descarta respostas antigas após o fechamento ou a troca de encontro. |

## Banco e preservação

A migration `0043_permanent_credentials.sql` valida a cópia antes da troca atômica de tabela. Confere o vínculo e o número de exportações registradas, formato do QR, campos essenciais e unicidade. Conserva o maior número já atribuído, os ingressos, os textos emitidos e as datas disponíveis. Recria o gatilho de abertura da lista de presença com as regras existentes.

- `member_credentials` contém número autoincremental, ID interno único, ingresso, QR exclusivo e emissão. O vínculo histórico independe da exclusão da conta. Os gatilhos bloqueiam UPDATE, DELETE, REPLACE, alterações de ID e reinserção de uma identidade reservada.
- A única transição de QR admitida é de nulo para o primeiro UUID de um integrante ativo. Na migração, contas inativas sem código aguardam ativação. Nos registros anteriores a 0043 a data real de emissão era desconhecida e permanece nula. Novas emissões exigem data.
- `credential_seed` transporta o UUID da aprovação e é consumida na mesma transação. A visão `credential_uuid` usa a função aleatória do SQLite para a migração e ativações diretas no banco. Colisões abortam a gravação.
- A migração lê e copia a tabela uma vez por aplicação. A primeira aprovação acrescenta a escrita e a remoção transitórias da semente no D1. Cada exportação administrativa elimina a atualização anterior de QR por integrante. O SVG é produzido no dispositivo. O trabalho local usa os recursos existentes. A implantação depende da validação agregada de franquias definida na política de custo zero.

## Contrato da API

| Rota | Efeito |
| --- | --- |
| PUT /api/credential/qr | Removida. O servidor devolve 404 para sessões ativas. |
| GET /api/credential/qr | Consulta exclusiva do titular ativo. |
| PUT /api/admin/members/:id | Aceita apenas o estado. Emissão automática na primeira aprovação. |
| POST /api/admin/credentials/export | Leitura das credenciais de integrantes ativos com papel de membro e auditoria no mesmo lote. |
| POST /api/admin/credential | Exige QR e ID do encontro. Retorna nome e número para conferência administrativa. |
| PUT /api/meetings/:id/attended | Confirmação por administrador com QR ou seleção manual. O QR por si só não concede sessão nem permissões. |

## Validação

- `pnpm typecheck` passou. `pnpm test` passou 67/67 com build, simulação de publicação, SQLite, workerd e D1 local.
- Testes cobrem aprovação concorrente, unicidade, reativação, alterações de perfil, e-mail, senha e nível, tentativa administrativa de substituição, SQL direto, exclusão e recadastro, acesso privado, bloqueio entre leitura e confirmação e check-in simultâneo.
- Ensaio separado em D1 local com banco em 0042 confirmou reversão do lote diante de código inválido, preservação do QR prévio, execução repetida de 0043, bloqueio de exclusão direta e reserva após exclusão da conta.
- Playwright passou 77/77 no Chromium em 7,1 minutos, incluindo leitura por câmera simulada, confirmação manual e sincronização do Player Lobby em dois dispositivos. O Chromium baixou dois SVGs em carregamentos distintos. O jsQR decodificou ambos para o mesmo texto da API.

## Limites históricos e operação

O sistema antigo sobrescrevia o código anterior e a auditoria de exportação guardava apenas o número. Um QR substituído ou apagado antes de 0043 só pode ser identificado por cópia histórica ou exemplar físico. A migração interrompe o lote ao encontrar evidências incompatíveis. Quando a base só contém o último valor, a comparação externa é indispensável.

A durabilidade depende da preservação da tabela, dos gatilhos, das cópias de segurança e da resolução exata do UUID em futuras migrações. Quem detém privilégios para alterar o esquema pode remover proteções do banco. A publicação exige aplicar 0043 e atualizar Worker e cliente de forma coordenada, pois a leitura administrativa passou a exigir o encontro.

## Arquivos da entrega

- Banco e servidor em `migrations/0043_permanent_credentials.sql`, `server/members.ts` e `server/scores.ts`.
- Aplicativo em `src/credential-qr.tsx`, `src/download-qr.ts`, `src/admin-credential-export.tsx` e `src/meetings.tsx`.
- Testes em `tests/member-credentials.test.mjs`, `tests/club.test.mjs` e `tests/browser/credential.spec.ts`.
- Documentação em `docs/API.md`, `docs/DIRETRIZES-V4.md`, `docs/PRIVACY.md`, `docs/SCHEMA.md`, `docs/STATE.md` e neste relatório.
