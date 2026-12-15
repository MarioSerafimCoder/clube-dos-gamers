# Relatório de cartas colecionáveis do Clube dos Gamers

## Atualização 0049 — QR único por carta

Esta atualização substitui as regras de tiragem, exemplares e distribuição descritas no histórico abaixo. Cada carta recebe um único QR imutável, que pode desbloquear a mesma carta para qualquer número de integrantes ativos. O vínculo de posse é único por conta e carta, não por exemplar. Não há limite de titulares, reserva, encontro ou presença. A proteção geral de infraestrutura e a atestação gratuita são preservadas. Crono 001 foi lançado em produção com seu QR original, sem criar posses artificiais. Consulte o contrato atualizado em [COLLECTIBLES.md](COLLECTIBLES.md).

## Atualização 0048 — resgate independente de encontros

A regra anterior de presença abaixo é histórica. Novas tiragens são confirmadas, emitidas e publicadas no mesmo lote. Qualquer membro ativo com QR ainda disponível pode resgatar, respeitando eventual reserva explícita; não é exigida presença. A importação administrativa preserva QR Codes pré-impressos, na ordem das séries, e rejeita duplicidades. Artes privadas permanecem fora do Git público. Nenhum QR ou titular já emitido é modificado pela migration.

## Diagnóstico e correções

O protótipo já gerava UUIDv4 com prefixo próprio e gravava a posse por atualização condicional. A revisão manteve essas bases. A emissão original entrava imediatamente no álbum, faltavam vínculo e auditoria, o endpoint distinguia código inexistente de código resgatado, e o bloqueio de atualização impedia até a correção de arte. O painel usava o ID digitado do encontro e exportava apenas um SVG por vez. A câmera e o álbum precisavam de recuperação de estados, e a revelação se limitava à rotação.

A tiragem agora é selada em lote após a validação de todas as séries. A administração pode corrigir metadados, conferir e exportar o material original, vincular cada exemplar e lançar a edição separadamente. O resgate verifica filiação, presença, lançamento e reserva na mesma escrita que fixa o titular. A leitura resolve a repetição para o titular e devolve erro uniforme aos demais. Os gatilhos protegem o histórico também contra alterações diretas e `REPLACE`.

A experiência do jogador usa a proporção física, duas ou três colunas, foco no exemplar recém-adicionado e uma revelação de 4 s após o preparo das artes. A cena inicia pelo verso, ilumina as bordas, gira em 3D e apresenta personagem, edição e exemplar. Redução de movimento, pulo, som, volume e vibração usam os controles da conta e do dispositivo. Ao guardar a carta, o próprio resultado confirmado atualiza o cache da sessão e a grade.

## Arquitetura e arquivos afetados

| Área | Arquivos |
| --- | --- |
| Dados e contrato | `migrations/0047_collectible_cards.sql`, `shared/collectibles.ts`, `shared/features.ts` |
| Worker | `server/collectibles.ts`, `server/core.ts`, `server/index.ts`, três configurações `wrangler*.json` |
| Interface | `src/collection.tsx`, `src/collectible-album.tsx`, `src/collectible-camera.tsx`, `src/collectibles.css`, `src/admin.tsx`, `src/admin-collectibles.tsx`, `src/collectible-print.ts`, `src/feedback.ts` |
| Testes e documentação | `tests/collectibles.test.mjs`, `tests/browser/collectibles.spec.ts`, duas artes em `tests/fixtures/`, `scripts/e2e-server.mjs`, este relatório e os contratos e evidências em `docs/` |

Os dados de posse, distribuição e auditoria usam o D1 dedicado. As imagens WebP registradas são entregues via consulta autorizada no Worker e binding de Static Assets. O navegador mantém dados do álbum em RAM, com descarte na troca de sessão. A lista de exemplares não contém o QR. O navegador monta arquivos de impressão localmente após uma exportação administrativa auditada. Câmera, decodificação, animação e som rodam no dispositivo.

A exclusão de uma conta segue as regras existentes de governança. O ensaio de D1 removeu primeiro vínculos legados de presença, ajustes e avisos para executar a exclusão física. A migration de cartas preservou os resgates, liberou a reserva ainda aberta e removeu o progresso pessoal. Um recadastro com o mesmo e-mail não abriu os exemplares históricos.

## Jornada e conquistas

O catálogo de conquistas vive em `shared/progression.ts`. A fila de conciliação revalida conta ativa e pausa da Jornada. A visão `xp_award` aplica regras e deduplica por integrante, tipo e referência. O perfil atual filtra conquistas por XP positivo, portanto uma coleção de distintivos sem XP precisaria de um ajuste explícito nesse contrato de apresentação.

| Conquista proposta | Origem do critério |
| --- | --- |
| Primeiro Loot | Primeiro resgate válido em qualquer edição |
| Colecionador | Primeiro alcance de um limiar de edições distintas |
| Caçador de Relíquias | Primeiro alcance de um limiar de edições marcadas como relíquias |
| Veterano da Coleção | Participação em edições distintas de encontros distribuídos em um período aprovado |
| Colecionável Inaugural | Primeiro resgate da edição oficial 001 |

Os limiares, a classificação de relíquias, o período, o alcance retroativo, o XP e a política para resgates durante uma pausa aguardam aprovação. Caso haja concessão, o evento deve nascer do primeiro resgate confirmado, com chave de efeito única por conta e conquista. A gravação e a conciliação devem respeitar a pausa e o padrão de ícones existente, com silhueta legível, moldura e níveis de destaque da Jornada. Esta entrega grava posse e progresso do álbum, sem alterar o balanceamento.

## Performance e franquias

O álbum e o painel são carregados sob demanda. O jsQR existente só é importado ao abrir a câmera. A leitura usa recorte quadrado de até 480 × 480 px, com intervalo de 180 ms e encerramento imediato ao ler, fechar, navegar ou ocultar. A página do álbum consulta até 13 edições para devolver 12 e calcular a próxima página. O progresso usa dois contadores materializados, evitando varredura do histórico. As artes da grade carregam de forma preguiçosa. As duas artes da revelação entram no DOM e são decodificadas antes da animação, com espera limitada para manter o pulo acessível.

| Caminho admitido | Consumo incremental esperado além da autenticação e do limite geral |
| --- | --- |
| Álbum | Uma invocação Worker, uma reserva D1 e um lote de duas consultas. Até 12 edições por página. Cada arte visível tem sua própria invocação protegida. |
| Arte | Uma reserva, uma busca por edição e titularidade e uma leitura do binding. Até 350 KiB por arquivo. |
| Resgate | Uma reserva, um limite D1 por membro e um lote de duas instruções. Somente a primeira posse escreve o exemplar e pode atualizar o contador pessoal. O cenário no navegador verificou um POST e zero novas consultas do álbum após a confirmação. |
| Emissão | 64 unidades reservadas, duas validações de arquivo via binding e um lote de quatro instruções, inclusive até 50 inserções, selo e uma auditoria. |
| Distribuição e exportação | Leitura de até 50 exemplares por consulta. Um lote por vínculo confirmado ou exportação. Os downloads locais de um CSV, ZIP ou SVG não voltam ao Worker. |

O teto por dia UTC é de 768 unidades admitidas. O teto equivale a 768 operações leves ou a 12 emissões máximas, se todo o orçamento fosse dedicado a apenas um desses caminhos. Requisições recusadas ainda podem chegar ao Worker, à autenticação, ao limitador e à própria verificação do contador. Os índices D1 também entram nas linhas gravadas. A política de custo deve usar métricas agregadas do painel. Não há cron adicional, chamadas externas, storage novo ou imagens da câmera enviadas ao servidor.

A documentação vigente do plano Free registra 100.000 invocações Worker/dia, 5 milhões de linhas D1 lidas/dia, 100.000 escritas/dia, 5 GB e dez bancos por conta. As chamadas que passam pelo Worker contam como invocações, inclusive quando entregam um ativo. O binding reutiliza os Static Assets sem cobrança adicional de armazenamento. O uso agregado atual da conta não foi aferido nesta entrega local. [Limites de Workers](https://developers.cloudflare.com/workers/platform/limits/) · [Preços do D1](https://developers.cloudflare.com/d1/platform/pricing/) · [Cobrança dos Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)

## Checklist para homologação e impressão

- [ ] Aprovar personagem, jogo, encontro, número da edição, tiragem e as duas artes oficiais.
- [ ] Conferir a área útil física de 57,11 × 80,47 mm e os requisitos de sangria e corte da gráfica.
- [ ] Validar contraste e quatro módulos de área de silêncio após redimensionamento, corte e acabamento. Manter a identificação do exemplar fora do código.
- [ ] Conferir todos os SVGs contra o CSV e comparar uma reexportação com o primeiro arquivo. Usar os SVGs como fonte gráfica e manter a frente/verso digitais sem QR secreto.
- [ ] Ler uma prova impressa em Android e iPhone, em navegador e PWA instalados, com luz normal e reflexo. Conferir foco traseiro, cancelamento, perda de sessão, ausência de conexão e fim da captura ao ocultar.
- [ ] Confirmar vínculo do destinatário quando conhecido e controle de acesso aos arquivos da gráfica. Conferir edição e série com a pessoa no momento da entrega.
- [ ] Homologar a interface definitiva com o Sol, revisar movimento, som e legibilidade no aparelho e então aprovar a emissão oficial.

## Publicação e rollback

1. Confirmar no painel o plano Workers Free, reservas agregadas do dia e uso compartilhado de Worker, D1 e Static Assets. Usar os limites da política em 70%, 85% e 95% para alerta, redução de operações secundárias e suspensão de colecionáveis. Com dados ausentes, antigos ou acima do limite, manter a operação fechada. Atestar por até 24 horas apenas enquanto houver margem. O contador da aplicação limita a carga admitida, e a atestação documenta uma checagem humana da conta.
2. Após autorização, identificar Worker e banco dedicados, salvar o bookmark e as evidências atuais fora do Git, listar migrations pendentes e aplicar somente o passo esperado. Se houver um banco local antigo com a 0047 do protótipo já registrada, validar com uma persistência local nova. A numeração 0047 foi mantida por ainda estar em desenvolvimento.
3. Publicar a versão homologada com as regras `run_worker_first` e verificar que a arte bruta e suas variações de URL não são servidas diretamente. Conferir 401 sem sessão, negação da arte frontal sem posse e a indisponibilidade com atestação ausente. Somente depois da validação de franquia e da autorização do proprietário, instalar a prova com validade de até 24 h.
4. Em incidente, retirar a atestação para fechar os colecionáveis preservando dados. Para voltar o Worker, usar uma versão que continue bloqueando o acesso bruto às artes da versão ativa. Uma versão anterior ao bloqueio só é apropriada com o conjunto correspondente de Static Assets sem a pasta de artes. Preservar a migration, a auditoria e os códigos emitidos. Se já houver tiragem impressa, qualquer correção de dados deve comparar o inventário físico e o log de resgates. Time Travel exige autorização e reconciliação dos resgates realizados depois do ponto escolhido.

## Evidências de homologação

A seção de evidências registra resultados locais. Câmera simulada valida o fluxo e a decodificação do jsQR sobre pixels; leitura óptica, Android e iOS físicos permanecem pendentes.

### Prova local da edição 001

Crono, de Chrono Trigger, foi cadastrado com as artes fornecidas e uma tiragem de **um exemplar** em uma persistência D1 de homologação local separada. As artes de 1080 × 1521 px ficaram em 149.332 bytes na frente e 33.396 bytes no verso. O encontro local tem a presença do integrante de homologação confirmada. O exemplar 001/001 foi vinculado à conta desse integrante e continua disponível para o primeiro resgate manual.

O painel exportou o SVG e o PNG da prova foi decodificado com jsQR. O valor coincide com duas exportações administrativas registradas no D1. O código e os arquivos da prova ficaram fora do Git. A edição e o QR desta prova são exclusivos da instalação local. A tiragem oficial segue condicionada à confirmação do encontro, da quantidade definitiva, da franquia e da publicação.

### Resultados automatizados

| Verificação | Resultado local |
| --- | --- |
| `pnpm typecheck` | Aprovado para aplicação e testes TypeScript. |
| `pnpm test` | 94 passaram, incluindo Worker/workerd e D1 com as migrations completas, emissão de 50 cópias, falha e rollback, chave inválida, carteirinha, bloqueio, limites, exclusão, exportação repetida e resgates simultâneos. |
| `pnpm build` e dry-run do Worker com configuração de produção | Aprovados. O build local também executou o dry-run da configuração local. |
| D1 local separado | Wrangler aplicou a cadeia 0001–0047 na persistência da prova. O painel de homologação emitiu, vinculou, exportou e lançou a edição. |
| Playwright Chromium | Nove cenários cobertos, incluindo duas regressões da carteirinha e uma do service worker. O fechamento ao navegar e a volta ao álbum foram reexecutados isoladamente após a correção. |
| Playwright WebKit com perfil iPhone 13 | Seis cenários cobertos, com a mesma reexecução do teste de navegação. A execução simulou câmera e dispositivo. |

O build Vite mediu 4,14 kB gzip para o álbum, 4,65 kB para a administração, 2,76 kB para o CSS comum e 47,48 kB para o jsQR existente baixado ao abrir a câmera. O ZIP de três SVGs foi conferido no navegador e o SVG individual foi rasterizado e decodificado com o mesmo valor do CSV. A amostra não mede a leitura óptica ou a latência em rede móvel de produção.

Para repetir o cenário administrativo em D1 local, configure `CLUB_TEST_COLLECTIBLES=1` e execute `pnpm exec playwright test tests/browser/collectibles.spec.ts` após o build. Para WebKit, acrescente `CLUB_MOBILE=webkit`. O servidor de teste instala as artes fictícias em uma cópia local dos ativos.

### Capturas do aplicativo

Capturas Chromium usando a edição fictícia Luma. A câmera está simulada. As imagens não contêm chaves ou dados de membros reais.

| Álbum após resgate | Revelação | Prévia administrativa |
| --- | --- | --- |
| ![Álbum com uma edição coletada](images/collectibles/04-album-preenchido.png) | ![Revelação do exemplar](images/collectibles/03-revelacao.png) | ![Prévia da tiragem](images/collectibles/06-previa-administrativa.png) |

[Álbum vazio](images/collectibles/01-album-vazio.png) · [Visor da câmera](images/collectibles/02-camera-simulada.png) · [Visualização da carta](images/collectibles/05-detalhe.png) · [Distribuição administrativa](images/collectibles/07-distribuicao.png)
