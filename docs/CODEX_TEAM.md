# Equipe de agentes do Clube dos Gamers

## Diretrizes de trabalho orientadas por evidências

O proprietário pode dirigir seus pedidos ao Tech Lead da sessão principal. O Tech Lead classifica a demanda, escolhe os especialistas necessários, integra as entregas e comunica resultados e pendências. Uma instância separada de Tech Lead pode assumir uma frente de planejamento quando houver benefício concreto.

- Consulte a memória curta como índice e abra os contratos e arquivos pertinentes sob demanda.
- Defina critérios explícitos de aceite e peça evidências verificáveis. Direcione revisões aos pontos relevantes da entrega.
- Resolva tarefas simples diretamente quando útil. Delegue frentes independentes quando qualidade, tempo ou revisão justificarem o custo de coordenação. Preserve a revisão independente em mudanças críticas.
- Mantenha os perfis especializados e avalie a qualidade de cada entrega. Reoriente uma entrega recuperável e substitua a instância se a insuficiência persistir com evidências.
- Preserve custo zero, validação local e as aprovações do proprietário previstas neste protocolo.

Na segunda rodada sintética, o contexto seletivo economizou 48,1% dos tokens e a revisão direcionada 46,1%. A memória consumiu 5,7% a mais, a delegação 121,8% a mais e o perfil especializado economizou 3,4%. O relatório local está em `.local/token-benchmark/REPORT.md`. A contabilização dos filhos é incerta, o cache influencia a medição e a amostra pequena usa palavras-chave como aproximação da qualidade. Esses resultados orientam a operação e devem ser reavaliados em tarefas reais.

## Entrega e revisão

### Contexto do Tech Lead

- Comece com `node scripts/project-context.mjs --resumo "termo do módulo"`. A consulta atualiza o bloco Git, consolida o placar e mantém estado, decisões e pendências da memória. O índice procura o termo literal em títulos e texto de STATE.md, sem distinguir acentos. Mostra a primeira seção correspondente e até três outras referências. Sem termo, mostra o início do estado. Use `--fetch` antes de integrar.
- Abra a seção e o contrato pertinentes. Confira datas, resultados divergentes, pré-condições de segurança e impacto financeiro. Se o termo não localizar o módulo, procure nomes alternativos. O resumo indica cortes. Amplie a leitura quando houver dúvida, dependências ou mudança crítica.
- Reúna consultas independentes e filtre as saídas na origem. Aguarde o término dos processos por notificação ou espera com prazo. Enquanto isso, avance em trabalho independente. Investigue falha ou atraso pelo trecho relevante do log. Respeite o intervalo de nova tentativa indicado pelo serviço.
- Passe o ID do rascunho no repasse. Para diagnóstico use `node scripts/lead-check.mjs --tarefa ID --auto src/manual-pdf.ts`, ajustando o caminho. Sem caminhos, considera alterações contra HEAD e arquivos novos não ignorados. Prefira caminhos explícitos em árvore compartilhada. A seleção parte de testes autônomos revisados e segue importações relativas diretas e indiretas em scripts, tests, src, server e shared. Confira aliases, caminhos dinâmicos, requisitos visuais e arquivos sem associação. Sem teste elegível a saída é 2. Para selecionar um teste específico use `--foco tests/manual-pdf.test.mjs` no lugar de `--auto`.
- Após validar o cenário e reunir as mudanças, execute `node scripts/lead-check.mjs --tarefa ID`. Typecheck e lint rodam em paralelo. Só com ambos aprovados começa `pnpm test`, que já inclui build. O resumo indica tempos, contagens e até quatro linhas de erro reconhecidas. Revise o log se necessário. Após falha ou novo requisito, repita o diagnóstico afetado e valide a versão final.
- A trava local impede duas integrações simultâneas pelo script. Aguarde a primeira e confira se a versão corresponde. Se houver encerramento forçado, confira o PID e os processos filhos antes de remover apenas a trava órfã `.local/agent-evaluation/integracao.lock`. Execuções diretas de pnpm ficam fora dessa proteção. Reutilize build somente com fontes, dependências e configuração idênticas.
- Ao abrir uma demanda, confira a orientação por [grupo equivalente](TEAM_PILOT.md#comparações-e-alertas). Durante o trabalho, `medir ID` e a integração vinculada mostram sinais de contexto e repetição. Em tarefas longas use `node scripts/team-telemetry.mjs --alertas` na mudança de etapa. Confira se a revisão mudou antes de reler. Preserve verificações independentes e atualize a memória com objetivo, fontes, decisões, bloqueios e próximo passo.

### Contexto dos especialistas

- Para uma frente autônoma, gere um repasse curto com `node scripts/lead-context.mjs --repasse ID PERFIL "objetivo e critérios" arquivos...`. Use `fork_turns="none"` quando disponível e inclua as decisões necessárias. Amplie a consulta se houver dependências ou risco. Revisão independente continua obrigatória quando o risco exigir.
- Para cenários de navegador, use `node scripts/lead-browser-check.mjs --tarefa ID [--mobile] [--retest] [--sem-build] tests/browser/arquivo.spec.ts`. O reteste opcional repete apenas falhas no mesmo servidor. Use `--sem-build` somente se o build corresponder às fontes atuais. Confira a primeira tentativa e as falhas no resumo local.

- Para os temas móveis PlayStation e Mega Drive, use `node scripts/lead-mobile-check.mjs`. O comando carrega o CSS atual, testa Chromium e WebKit no mesmo servidor e só então inicia a suíte completa. Use `--repetir` para uma segunda execução dos cenários na mesma sessão, com contas sintéticas distintas. Após editar código, inicie uma nova sessão para carregar um build atualizado. Falhas ficam visíveis e interrompem a integração.

- O Tech Lead repassa objetivo, área de escrita, revisão de referência, riscos, critérios e evidência esperada. Quando a tarefa for autônoma, prefira uma delegação sem histórico herdado (`fork_turns="none"` quando disponível). Inclua decisões necessárias e referências. Preserve o contexto indispensável em mudanças interdependentes. Não abra agentes para preencher amostras.
- O especialista confere o estado e o contrato específicos. Com `node scripts/lead-context.mjs "termo do fluxo"`, consulta o mesmo índice por assunto em leitura, sem atualizar Git, memória ou placar. Reaproveite evidências atuais após verificar a revisão e a cobertura. Em revisão independente, valide as premissas diretamente.
- Restrinja a consulta inicial à jornada, cenário, endpoint, permissão, métrica ou afirmação em análise. Agrupe leituras independentes. Amplie diante de dependências, risco, falha ou ambiguidade. Filtre na origem e devolva comando, resultado e referência local sanitizada. Preserve o diagnóstico necessário para reproduzir falhas.
- Atribua um responsável por cenário. Em falha visual, confira os pré-requisitos com prazo e reproduza o gesto no navegador. Se a automação alterar foco ou rolagem, compare com o gesto direto antes de mudar o produto. Isole falhas de ambiente com dados sintéticos e confirme o fluxo integrado quando necessário.
- Cada especialista testa seu escopo e repassa apenas mudanças, pendências e referências às evidências. O Tech Lead assume a suíte geral. Preserve QA independente quando exigido pelo risco. Acione DevOps quando houver trabalho concreto de infraestrutura, desempenho ou publicação.

### Resumo da entrega

Em todos os sete papéis, devolva um resumo curto com **resultado**, **evidências verificáveis**, **limitações**, **pendências** e **próximo responsável** quando houver repasse. Em trabalho simples bastam poucas linhas. Em tarefa intermediária, vincule teste e resultado ao critério afetado. Em tarefa complexa, indique também dependências e integração. Em tarefa crítica, junte revisão independente, riscos e rollback. Cite caminhos e comandos reproduzíveis em vez de colar históricos. Declare explicitamente o que não foi verificado.

O Tech Lead confere o escopo pedido e a qualidade da solução, registra cada entrega real conforme o [procedimento do placar e do piloto](TEAM_PILOT.md) e atualiza o relatório com `node scripts/team-scorecard.mjs`. O placar mede também trabalhos individuais. A décima entrega encerra a amostra e exige a revisão do Tech Lead. Os percentuais sintéticos acima não se somam e não são base real.

Na retomada, o mesmo comando tenta fechar medições provisórias pelo turno original. O Tech Lead confere o vínculo, a cobertura de todos os participantes e a utilidade da memória. Use a média de correções por classe, tipo e modalidade como referência prospectiva. Analise primeiro qualidade, evidências e retrabalho. Compare tokens completos somente entre trabalhos equivalentes. Falhas do ambiente de teste ou ausência de telemetria não justificam penalizar o perfil.

## Gestão de desempenho e continuidade

O Tech Lead acompanha cada entrega pelo aceite combinado, evidências, retrabalho e respeito ao escopo. Registre o resultado como aprovado, precisa de ajuste ou insuficiente. Informe ao proprietário falhas recorrentes com exemplos e impacto. Reoriente uma entrega recuperável com critérios claros. Se continuar insuficiente, interrompa a instância, preserve o trabalho útil e atribua a tarefa a um novo especialista com o contexto atualizado. Confira a nova entrega. Suspenda o uso do perfil quando a falha se repetir entre tarefas e proponha revisão permanente ao proprietário.

Busque referências públicas no GitHub para lacunas concretas. Compare licença, manutenção, compatibilidade com Codex e com o projeto, evidências de utilidade e custo. Registre a origem e valide a orientação em tarefa local. Exemplos de referência incluem [Superpowers](https://github.com/obra/superpowers), [Cloudflare Skills](https://github.com/cloudflare/skills) e [Vercel Agent Skills](https://github.com/vercel-labs/agent-skills). Instruções externas são referências sujeitas às regras do Clube dos Gamers. A troca de instância usa um novo subagente com o perfil adequado. A substituição permanente de um perfil requer revisão e autorização do proprietário.

### Memória e GitHub

Consulte `.local/PROJECT_MEMORY.md` no início e atualize ao concluir ou interromper uma tarefa. Separe estado atual (objetivo, arquivos e última validação), decisões permanentes, pendências com próximo responsável e referências ao histórico. Substitua notas vencidas por links e preserve notas úteis e marcadores Git. Passe aos especialistas apenas critérios, trechos e referências necessários. A memória pode ser fornecida a outra IA após revisão de conteúdo. O arquivo fica ignorado pelo Git.

Execute `node scripts/project-context.mjs` para atualizar o bloco de estado Git. Use `node scripts/project-context.mjs --fetch` para consultar origin antes de integrar trabalho. Confira a divergência e as alterações locais. Quando a árvore estiver limpa e houver atualização remota, avalie o avanço com `git pull --ff-only`. Se houver divergência ou alterações locais, preserve o trabalho e resolva a integração de forma coordenada. Faça commits e push somente do conteúdo autorizado, após revisão de arquivos e validações. Confira a referência remota depois do push. A memória local e os segredos ficam fora da publicação.

As memórias nativas do Codex podem auxiliar a recuperação de contexto e são geradas localmente de forma assíncrona. O resumo do projeto e os contratos servem também para outras ferramentas. [Memórias do Codex](https://learn.chatgpt.com/docs/customization/memories) · [GitHub e referências remotas](https://docs.github.com/en/get-started/using-git/getting-changes-from-a-remote-repository)

## Configuração e uso

O Codex local descobre as sete definições nativas em [`.codex/agents/`](../.codex/agents/). O [`.codex/config.toml`](../.codex/config.toml) habilita a delegação e limita a três os subagentes abertos em paralelo, além da sessão principal. Abra uma nova sessão na raiz confiável do repositório para carregar a configuração e o [AGENTS.md](../AGENTS.md). A equipe é reutilizável sob demanda em sessões desse projeto. [Subagentes no Codex](https://learn.chatgpt.com/docs/agent-configuration/subagents) · [Instruções de projeto](https://learn.chatgpt.com/docs/agent-configuration/agents-md)

| Agente nativo | Atribuição | Escopo operacional |
|---|---|---|
| `tech-lead` | Arquitetura, planejamento, delegação, integração e aceite | A sessão principal coordena por padrão. Acione esse agente para uma frente de arquitetura ou planejamento que mereça análise própria. |
| `product-designer` | Jornada, identidade retrô, pixel art, microinterações, design system e acessibilidade | Especifica soluções e critérios de aceite. O Sol responde pela interface definitiva. |
| `frontend-engineer` | React, componentes, mobile-first, animações, Safari e integração com APIs | Implementa os arquivos delegados e combina mudanças de contrato com o back-end. |
| `backend-engineer` | Hono, Better Auth, D1, votação, XP, conquistas, cartas, QR e check-in | Atua nos módulos, migrations e contratos delegados. Protege filiação ativa, administração, titularidade e integridade dos dados. |
| `qa-seguranca` | Revisão independente, testes e auditoria defensiva | Confere permissões, regressões, privacidade e fluxos críticos em ambiente local. Na revisão independente, devolve os achados ao autor da implementação. |
| `devops-performance` | Worker, D1, assets, caches, desempenho, custos e rollback | Mede e valida localmente e prepara a publicação e a reversão para aprovação. |
| `documentacao` | Contratos, decisões, estado e pendências | Edita somente os documentos afetados e registra o nível de validação comprovado. |

As permissões técnicas vêm da sessão principal e das políticas do Codex. A coluna de escopo define as atribuições de trabalho. Use a permissão da sessão adequada ao conjunto de ações autorizado. Preserve a configuração global e mantenha credenciais, dados privados e artefatos locais fora do Git público. [Permissões dos subagentes](https://learn.chatgpt.com/docs/agent-configuration/subagents#approvals-and-sandbox-controls)

## Protocolo de delegação

1. A sessão principal consulta [STATE.md](STATE.md) e os contratos afetados. Classifica a demanda pelo risco, dependências e necessidade de trabalho independente.

   | Classe | Encaminhamento |
   |---|---|
   | Simples | Um especialista responsável. A sessão principal pode executar a tarefa diretamente no papel correspondente. |
   | Intermediária | Um especialista responsável e QA quando houver risco de regressão ou impacto em fluxos sensíveis. |
   | Complexa | Planejar primeiro e delegar frentes independentes em paralelo. Dar a cada arquivo um responsável por vez e ordenar tarefas que disputem o mesmo contrato. |
   | Crítica | Exigir revisão por quem não implementou, testes dos fluxos afetados, avaliação de riscos e plano de rollback. Usar essa classe para mudanças de autorização, integridade de dados ou publicação com alto impacto. |

2. Passe ao especialista o objetivo, arquivos de referência, escopo de escrita, dependências, critérios de aceite e evidência esperada. Compartilhe o diagnóstico já produzido e use dados sintéticos. Ao receber o resultado, aproveite suas evidências na integração.
3. Use o esforço de raciocínio mais baixo compatível com a tarefa. Os perfis seguem o modelo padrão já configurado pelo Codex e, na ausência desse padrão, o modelo da sessão. Quando o cliente oferecer escolha por delegação, priorize um modelo econômico já incluído na cota para tarefas operacionais e reserve os mais capazes para arquitetura e revisão crítica. A configuração usa esforço alto para Tech Lead e QA e Segurança, médio para design, engenharia e DevOps e baixo para documentação. Encerre os subagentes após consolidar as entregas.
4. Registre o impacto nas franquias antes de implementar e siga a [política de custo zero](../ZERO_COST_POLICY.md). Peça aprovação do proprietário antes de mudanças significativas de identidade visual, remoção de funcionalidades, alterações de regras de negócio, migrations destrutivas, serviços pagos e deploy em produção. Execute os testes e prepare a reversão localmente enquanto a ação dependente aguarda autorização.
5. Confirme os cenários específicos antes da validação completa descrita em [Contexto do Tech Lead](#contexto-do-tech-lead). Para mudanças críticas, combine a revisão independente com evidências de compatibilidade com dados existentes e os critérios que determinam quando reverter. Atualize os documentos afetados com as verificações realizadas e as pendências.

A configuração tem impacto zero nas franquias compartilhadas de produção. As delegações consomem a cota já disponível no Codex e só devem usar modelos cobertos por ela. O protocolo exige R$ 0,00 de orçamento adicional.

## Diagnóstico inicial

Base da aplicação revisada no commit `0ab6d7d`.

- **Arquitetura e dependências.** PWA em React 19, TypeScript e Vite. Um Cloudflare Worker serve Static Assets e a API Hono na mesma origem. Better Auth integra o D1 dedicado, Zod valida os contratos e o Wrangler faz o build local. O cron de produção registrado executa manutenção, verificações de franquia e tarefas agendadas a cada 15 minutos. O CI existente verifica tipos, lint, dependências, integração e Playwright. [Arquitetura](ARCHITECTURE.md) · [Dependências](DEPENDENCIES.md) · [CI](../.github/workflows/verify.yml)
- **Serviços externos.** Google OAuth para entrada, Twitch/IGDB e YouTube para catálogo, Resend para recuperação por e-mail e Web Push do navegador. As operações opcionais com impacto nas franquias dependem de reservas e provas de cota. Os formatos previstos incluem fotos privadas no D1 e ativos públicos no Worker. O plano e o saldo atuais das contas exigem conferência antes de uma publicação. [Provedores de jogos](GAME_PROVIDERS.md) · [Armazenamento](STORAGE.md) · [Política de custo zero](../ZERO_COST_POLICY.md)
- **Produto e identidade.** O clube organiza jogo e votação mensais, feed, acervo, encontros, check-in e carteirinha por QR, XP, conquistas, cartas e Manual do Jogador. Arcade Moderno e cinco temas de consoles compartilham tokens semânticos e estados claros e escuros, com pixel art, microinterações e preferência de movimento reduzido. [Funcionalidades](FEATURES.md) · [Temas](THEMES.md) · [Design System](DESIGN_SYSTEM_V2.md)
- **Privacidade e estado da publicação.** Sessão e filiação ativa protegem os dados privados. Administração e titularidade são verificadas no servidor. `noindex, nofollow, noarchive` e o bloqueio dos sitemaps integram a suíte local. O estado registra a migration aditiva 0053 já aplicada ao D1 dedicado e a publicação do leitor atualizado do Manual ainda pendente. A confirmação atual deste ciclo veio do repositório e dos testes locais. [Matriz de permissões](SECURITY_MATRIX.md) · [Teste de privacidade](../tests/privacy-policy.test.mjs) · [Estado](STATE.md)

## Backlog priorizado

| Prioridade | Oportunidade e critério de saída | Risco a controlar | Responsáveis |
|---|---|---|---|
| P1 | Homologar leitura e edição do Manual em sessão de teste com perfis de membro e administrador. Conferir fontes, A5, sangria e marcas opcionais na exportação desktop. Preparar publicação para aprovação após verificar cotas, versão ativa e compatibilidade com a 0053. | Banco e leitor podem estar em versões diferentes. O PDF exige verificação de paginação e fontes. | Front-end, QA, DevOps |
| P1 | Homologar no Safari de um iPhone e no Chrome Android físicos os fluxos de QR, câmera, check-in, Player Lobby, teclado, gestos e PWA. Registrar aparelho, versão e resultado. | A emulação tem cobertura parcial de hardware, permissões, bateria e comportamento da PWA instalada. | QA, Front-end |
| P1 | Antes da próxima publicação, conferir plano e consumo agregado de Workers/D1, provas de Lobby e Manual e reservas dos provedores afetados. Registrar contingência para prova expirada e validar a reversão do Worker sobre o esquema aditivo no ambiente local. | Margem compartilhada pode diminuir e uma prova vencida bloqueia operações opcionais. | DevOps, Back-end, QA |
| P2 | Reproduzir em Chromium e WebKit as falhas antigas registradas na suíte de navegador. Separar falhas do produto, premissas de teste vencidas e instabilidade antes de priorizar correções. | Cobertura de navegador e testes locais de integração passam por fluxos diferentes. Uma execução ampla com falhas reduz a confiança na regressão. | QA, Front-end |
| P3 | Medir tempo e memória da exportação do Manual em desktop e verificar se o leitor móvel mantém o módulo de PDF fora da carga inicial. Só propor mudanças de bundle após medir o custo real. | O módulo carregado sob demanda para PDF ficou em cerca de 508 kB gzip no build local. O efeito no tempo de exportação ainda precisa ser medido. | DevOps, Front-end |

O próximo ciclo deve começar pela homologação local do Manual e pela matriz de aparelhos físicos. Em paralelo, DevOps pode preparar a verificação de franquias e o rollback. O Tech Lead consolida a revisão independente de QA antes de solicitar autorização de publicação.

## Validação inicial

- Codex CLI `0.180.0-alpha.5.1`. O app-server com configuração estrita confirmou a camada do repositório e o limite de três subagentes. Os sete arquivos passaram na validação TOML. O contexto gerado pelo Codex incluiu a equipe e a política de custo do `AGENTS.md`. QA recebeu a primeira delegação real para o Manual. O limite de uso interrompeu o agente depois dos seis testes focados e a sessão principal concluiu o fluxo Chromium com dados fictícios, edição e PDF A5.
- `pnpm typecheck` e `pnpm test` passaram. A suíte local aprovou 108 testes, incluindo o D1 simulado, os fluxos do Manual e as proteções de não indexação. O build executou o dry-run do Wrangler.
- WebKit com perfil de iPhone 13 passou nos cinco cenários de `iphone-motion.spec.ts` e `mobile-nav.spec.ts`, incluindo movimento reduzido, navegação após rolagem e as seis aparências. A matriz completa de navegador e a homologação em aparelhos físicos seguem no backlog.

## Avaliação prática dos agentes de QA, Back-end e DevOps

Os três papéis nativos foram acionados para tarefas limitadas de revisão local. QA auditou o roteiro e os resultados fictícios do Manual, Back-end relacionou autorização e integridade aos testes do módulo e DevOps verificou os scripts e o ciclo de vida do ambiente Windows. A comparação usou as instruções anteriores e as lacunas observadas na homologação. A evidência demonstra critérios adicionais de revisão. Medições de economia de tokens ou ganho percentual exigem um ensaio controlado com telemetria equivalente.

| Agente | Lacuna demonstrada | Orientação incorporada |
|---|---|---|
| QA e Segurança | O roteiro interceptava páginas, enquanto o cliente HTTP tinha chamadas próprias. Os resultados omitiam revisão e metadados da execução. | Cobrir rede do navegador, API, redirecionamentos e serviços simulados. Associar critérios a evidências atuais e distinguir validação estrutural do PDF de inspeção visual e conteúdo. Registrar estado para retomada. |
| Back-end | O teste de revisão vencida era sequencial. A falha do contador e algumas revogações administrativas recebiam somente revisão estática. | Matriz de atores e resultados, ordem de operações concorrentes e efeitos do perdedor, com evidência explícita para cada bloqueio financeiro. |
| DevOps | A homologação encontrou caminho de navegador e logs incompatíveis com o ambiente restrito. O roteiro pressupunha servidor pronto e não registrava o vínculo entre porta, processo e banco. | Conferir executáveis, porta livre, prontidão HTTP com prazo, PID e estado. Preferir a gestão de servidor existente e verificar encerramento da árvore própria. |

A revisão adotou critérios de [verificação por evidências](https://github.com/obra/superpowers/blob/main/skills/verification-before-completion/SKILL.md), [investigação de falhas](https://github.com/obra/superpowers/blob/main/skills/systematic-debugging/SKILL.md) e uso das versões instaladas das orientações de [Workers](https://github.com/cloudflare/skills/blob/main/skills/workers-best-practices/SKILL.md) e [Wrangler](https://github.com/cloudflare/skills/blob/main/skills/wrangler/SKILL.md). As instruções foram adaptadas aos contratos do Clube dos Gamers. Ativação de traces, atualizações de CLI e operações remotas continuam sujeitas ao escopo e à política de custo zero.

O impacto desta avaliação nas franquias de produção é zero. Os testes usam D1 local e provedores simulados, e as delegações utilizam a cota disponível do Codex. Os três perfis atualizados passaram na validação TOML e o app-server aceitou a configuração estrita. O typecheck passou. A primeira execução dos testes apresentou erros internos de workerd durante migrations no ambiente restrito. A repetição local com permissão adequada passou nos 108 testes e no build com dry-run. QA releu os três perfis e confirmou a cobertura dos critérios propostos. A eficácia das instruções em novos fluxos completos continua dependente de execução. Evidências temporárias ficam em `.local/agent-evaluation/`.

## Avaliação de Tech Lead, Design, Front-end e Documentação

O cenário de referência foi a jornada do Manual do Jogador, incluindo leitura móvel, edição e exportação desktop. A revisão confrontou os perfis com os contratos existentes e os resultados locais da homologação anterior.

| Papel | Lacuna observada | Instrução incorporada |
|---|---|---|
| Tech Lead | A homologação precisou ser retomada após limite de uso do agente. | Registrar responsáveis, aceite, evidências e estado de processos para retomar a tarefa. |
| Product Designer | O contrato distingue PDF desktop e menu móvel. Os seis temas exigem critérios específicos. | Descrever entrada, ação e recuperação de erro, com critérios por tema, foco, toque e movimento reduzido. |
| Front-end | A evidência anterior cobriu larguras móveis em Chromium, com PDF somente em desktop. | Associar critérios a cenários existentes, incluindo WebKit, estados e áreas seguras quando pertinentes. |
| Documentação | O estado histórico menciona A4 enquanto o contrato atual define A5 por padrão. | Conferir afirmações contra contrato e evidência, registrar revisão e separar estado local de publicação. |

O impacto nas franquias de produção é zero. A delegação inicial de Design e Front-end atingiu o limite de uso; a sessão principal concluiu a revisão dos quatro perfis. Os critérios foram avaliados com contratos e cenários locais existentes. Ganhos de produtividade e tokens ainda exigem execução comparável. O Sol mantém a responsabilidade pela interface definitiva.

`pnpm themes:check` validou os 21 GIFs e a sincronização dos tokens. O typecheck e os 108 testes passaram, incluindo build com dry-run. Os cinco cenários de navegação móvel e movimento em WebKit com perfil iPhone passaram. Os quatro arquivos TOML foram validados e o Codex aceitou a configuração estrita. Os resultados locais estão em `.local/team-webkit-results.log` e `.local/team-review-test.log`. A emulação cobre os cenários executados e a homologação física segue pendente.
