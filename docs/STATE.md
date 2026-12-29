# Estado do Clube dos Gamers

## Fotos do feed sem clique · publicado

As fotos do feed deixaram de abrir a ampliação e de reagir ao toque duplo. O carrossel horizontal e o botão Curtir permanecem disponíveis em todos os temas. A alteração usa os ativos existentes e reduz a possibilidade de carregamentos adicionais. Commit b3bfaec publicado no Worker de versão de8941ab-f560-4f98-88eb-e84a1ad3c084. Página e ativos principais conferidos no domínio. Lint, typecheck, 156 testes e dois cenários móveis passaram.


## Versão móvel · fases 1 a 4 · publicada

As quatro fases da UX móvel usam componentes compartilhados pelos temas. Os testes móveis foram executados no Arcade Moderno em Chromium e WebKit. A suíte local passou 156/156, com typecheck e lint aprovados. Não houve homologação física.

O commit de implementação bc9b472 foi enviado à main e publicado no Worker dedicado, versão b41530d7-12ba-42f8-8cb9-50591cc7a89b. A página oficial respondeu 200 e os três ativos principais conferiram com o build local. O proprietário confirmou a checagem de consumo para esta publicação. O escopo mantém o Worker, o D1 e os ativos existentes, sem novos serviços, migrations ou upgrades. A consulta contextual de comentários pode ler o comentário e seu contexto junto da página existente. Os controles de consumo permanecem ativos.


## Fase 4 da UX móvel · alteração local

As transições compartilhadas preservam a posição dos controles no celular. O feedback de toque, o movimento reduzido e a restauração de foco ao fechar comentários foram refinados para todos os temas. Os testes móveis ficaram restritos ao Arcade Moderno.

Lint, typecheck e 156 testes locais passaram. Os 12 cenários móveis em Chromium e WebKit passaram, um deles após reteste. O ensaio no iPhone foi interrompido a pedido do proprietário e não constitui homologação física. Sem publicação ou novos serviços. O escopo reutiliza os recursos existentes e não acrescenta consumo remoto.


## Descoberta de funções e alvos de toque · alteração local

A terceira fase da auditoria móvel simplifica as opções do perfil, distingue o acervo do clube dos jogos pessoais e oferece ações nos estados vazios. Os controles frequentes de publicações, comentários, reações e filtros de notificações têm alvos de toque ampliados. As alterações são compartilhadas pelos temas e reutilizam os fluxos e serviços existentes.

## Fluxos móveis de criação, retorno e encontro · alteração local

A segunda fase da auditoria móvel oferece escrita sem foto, validação de campos antes do envio de imagens e retorno entre as etapas do editor pelo histórico. As fichas do catálogo recuperam a origem de navegação interna. O Player Lobby apresenta check-in e início de turno antes das mesas. As retentativas de acervo e indicação recuperam a consulta afetada, e as votações abertas precedem o histórico carregado. As mudanças são compartilhadas pelas aparências e reaproveitam as APIs existentes.

## Recorte por gesto · alteração local

Na edição da publicação, a foto ocupa uma moldura fixa e pode ser arrastada diretamente. Dois dedos ajustam o zoom. Há controles de zoom, proporção e teclado para alternativas acessíveis. Avançar gera o recorte mostrado e Voltar preserva o enquadramento de cada foto. A mudança reutiliza o processamento local existente e não acrescenta serviços ou dependências.

A pesquisa considerou [react-easy-crop](https://github.com/ValentinH/react-easy-crop), com licença MIT e opção de ocultar a grade, e [image-cropper](https://github.com/origin-space/image-cropper), com suporte a gestos. A implementação mantém a integração existente e evita adicionar uma biblioteca para este fluxo. Homologação em aparelho físico permanece pendente.

## Editor de publicações em etapas

Publicado no Worker `4cbb69e9-fee2-4f1b-9fae-d2b574df6d2d` com o código `1a16fea`. Typecheck, lint, 149 testes locais e oito cenários em Chromium e WebKit móveis aprovados.

O botão Criar abre diretamente o seletor de imagens do dispositivo. Ao escolher fotos, a edição abre com recorte livre ou em proporções quadrada, paisagem e retrato, ajuste de posição e zoom, rotação e restauração local. Cancelar o seletor mantém a galeria do compositor disponível, inclusive para publicar apenas texto. Voltar da finalização preserva a edição e os campos preenchidos. Avançar permanece em destaque nas etapas iniciais e Compartilhar ocupa o botão maior na finalização. O envio continua usando a API de mídia existente somente ao compartilhar, sem novos serviços ou dependências. O navegador e o dispositivo determinam a aparência do seletor nativo.

O compositor aceita até quatro fotos. A finalização reúne legenda, jogo, link, menções e spoiler. Publicações sem foto seguem diretamente para a finalização. A homologação em aparelho físico permanece pendente.

## Identidade móvel do Mega Drive e PlayStation · publicado

O Mega Drive reserva espaço para a arte 16-BIT acima das cinco teclas da navegação móvel. A barra mantém 84 px e alvos de pelo menos 44 × 44 px. O Clube usa o ícone temático, a ficha do mês tem friso grafite e a grade foi atenuada atrás do conteúdo. O PlayStation ganha um aro de tampa mais visível, anel de foco em duas camadas e acabamento de visor em Jogos. A alteração usa CSS e ativos existentes. Worker `6fce2e90-5d7f-4df8-97c1-d91c5083b26b` ativo no domínio oficial. A verificação pública confirmou os arquivos do build, a diretiva de não indexação e API de sessão protegida. [Contrato dos temas](THEMES.md)

## Manual do Jogador digital · 23/12/2026

Correção de 28/12/2026 do diálogo de exportação. A reserva da largura de rolagem e do espaço do aviso de resultado estabiliza o leitor durante a geração. O foco retorna ao controle de exportação. As regras de impressão ficam restritas ao manual. O PDF direto mantém A5 e 3 mm de sangria por padrão, formatos configuráveis, marcas de corte opcionais e fontes incorporadas. Por solicitação do proprietário, o arquivo inclui capa e capítulos sem sumário. A leitura online conserva o sumário. Typecheck, lint, build e 138 testes aprovados localmente.

A Edição 001 V3 de 16 páginas do Figma foi adaptada para leitura web em `/manual`, com texto selecionável, 17 ilustrações privadas, sumário, pesquisa, links por capítulo e modos claro/escuro. O PDF é gerado no dispositivo, com capa e todos os capítulos da revisão vigente. A administração usa `/manual/editar` para importar, editar, visualizar, salvar rascunhos e publicar revisões auditadas. O contrato está em [Manual do Jogador](MANUAL.md).

A migration aditiva 0053 foi aplicada ao D1 dedicado após confirmação de prova de franquia vigente e registro de bookmark. A edição privada foi importada sem passar pelo repositório público. Conferidos em produção 16 capítulos, 17 imagens vinculadas, 2.996.662 bytes de mídia e ponteiro publicado. O importador executou 157 comandos, 804 leituras e 210 escritas, com banco de 6.615.040 bytes e nenhuma tabela intermediária restante. O Worker existente ainda precisa receber a atualização do leitor.

Sem novo recurso, dependência, serviço, cobrança, cron ou processamento remoto de PDF. O guard reutiliza a prova de plano Free e margens agregadas renovadas pelo cron, com até 1.024 reservas próprias por dia UTC e bloqueio preventivo. A interface é carregada sob demanda. Validação local de referência: `pnpm typecheck`, `pnpm test` (103/103), Chromium com autenticação fictícia, 16 capítulos e 17 imagens, geração de PDF de 17 páginas e verificação de larguras 320, 390 e 430 px. A homologação autenticada de produção e em aparelho físico depende do acesso do integrante.

## Perfil compacto · produção

A abertura mantém a carteirinha e o QR em um toque, agrupa edição e configurações em Opções do perfil e usa uma linha com Publicações, Acervo e Histórico. Conquistas permanece na carteirinha, inclusive nas seções internas. Salvas fica junto à grade própria e as cartas são acessadas pelo Acervo. O acabamento da carteirinha, os controles de QR e a navegação principal preservam as seis aparências. As rotas, permissões e consultas existentes são reutilizadas. A abertura do perfil não adiciona chamadas. O acesso ao álbum passa pelas consultas já existentes do Acervo quando o cache está frio. Nenhum serviço ou dependência nova, custo adicional autorizado de R$ 0,00.

Validados `pnpm typecheck`, os 102 testes de `pnpm test` e 23 cenários Chromium de perfil, QR, temas e navegação. O preview usa um D1 local isolado e publicações de demonstração. O botão Mostrar QR ocupa a largura disponível ao lado de Opções, com área de toque de pelo menos 44 px e acabamento do tema. O proprietário confirmou a verificação das franquias gratuitas e autorizou a publicação na main e no Worker dedicado.

Publicado o commit `fcdb8bf` no Worker `clube-dos-gamers`, versão `5aa72949-dc01-4e77-a305-5a8b13ce06dd`. O domínio oficial respondeu 200 e o JavaScript, CSS, módulo do perfil e service worker coincidiram por SHA-256 com o build isolado. API de sessão e arte autenticada responderam 401 sem sessão; a rota estática de arte privada respondeu 404. A publicação preservou os ativos privados existentes, D1 dedicado e cron de 15 minutos.

## Correções das auditorias de 23/12/2026 · produção

A migration aditiva 0052 cria o comunicado na criação direta de encontro agendado. Edições, adiamento e cancelamento atualizam o mesmo post, com horário em Fortaleza. O planejamento informa encerramento da enquete ou cancelamento. A autoria de novos comunicados usa a autoridade efetiva. A revisão da recepção inclui detalhes editados e alterações sem efeito conservam a revisão. A Central distingue intenção de comparecimento de check-in e informa quantos integrantes ativos indicaram jogos.

O Lobby aceita a prova automática explícita de Workers Free ou atestação específica vinculada ao painel e à lista completa de assinaturas, por até 24 horas. O limite de 2.048 reservas por prova, cron, margem, expiração de 18 minutos/virada UTC, intervalos e atualização manual continuam válidos. O diagnóstico administrativo expõe disponibilidade, prazos da prova, administradores efetivos, cartas, push, recuperação e mídia. O álbum informa a reserva compartilhada restante, mantendo o teto de 768 unidades/dia UTC.

Cards e fichas exibem até dois gêneros. Semelhantes encaminham à ficha para verificar elegibilidade. A regra de XP diária explicita o intervalo verificável pelo servidor. O cache privado do feed passa a valer 24 horas, e a troca de titular elimina rascunhos anteriores. O build gera uma versão dos ativos públicos de caminho fixo para o service worker. A verificação inclui sintaxe JavaScript e auditoria de dependências.

Impacto nas franquias compartilhadas: uma escrita de revisão por edição real, atualização de até dois comunicados e gatilhos de feed associados, e releitura da ficha na mudança. A Central agrega indicações, intenções e check-ins nas consultas existentes. O diagnóstico administrativo sob demanda inclui contadores e uma leitura da prova. Álbum e catálogo reutilizam respostas das consultas existentes. Nenhum cron, banco, serviço ou dependência nova. A liberação do lobby depende da margem existente de 35 mil requisições, 650 mil leituras e 3.500 escritas e da conferência de consumo agregado antes de publicar. A auditoria de dependências utiliza o registro npm público e o CI existente.

Validação local: `pnpm typecheck`, `pnpm lint`, build e 102/102 testes de `pnpm test` aprovados. A auditoria de dependências não encontrou achados moderados, altos ou críticos. A suíte ampla de navegador ainda apresentou falhas em cenários antigos; os fluxos de comunicado, Lobby em dois clientes e scanner tiveram reexecuções aprovadas. O export privado do D1 remoto foi restaurado em SQLite isolado, com integridade e chaves estrangeiras verificadas antes e depois da 0052. O painel confirmou Workers Free; foi registrado bookmark privado do D1 dedicado.

Publicados o commit `eb0ef35` e a versão `c5960d93-b285-45be-8904-7c63e5802e7a` do Worker dedicado. Migration 0052 aplicada, fila vazia. O domínio respondeu 200, JavaScript, CSS e service worker coincidiram com o build local, e `/api/me` respondeu 401 `no-store, private` sem sessão. O cron de 15 minutos foi preservado. A confirmação atual do plano Free foi vinculada à prova de assinaturas e terá validade máxima de 24 horas. O cron das 13:30:21 UTC registrou `baseline_verified`, com prova de Lobby válida até 13:48:21 UTC e renovação condicionada ao guard. A execução GitHub Actions 51342105913 terminou com sucesso, incluindo os cenários Chromium do Player Lobby e reagendamento.

O relatório remoto de 23/12 informa a aplicação de 0051 em 21/12 e a publicação posterior do Worker. Essa informação sucede a pendência histórica na seção da experiência do encontro. A lista remota foi reconferida antes da 0052. Data, local, roster, acesso em aparelhos físicos, franquias Resend/Google e testes em dispositivos físicos dependem da homologação operacional. Ver [checklist do Encontro 001](CHECKLIST-DEPLOY-V4.md#homologação-do-encontro-001).

## Nomes na galeria de temas · 22/12/2026

A área das ilustrações da galeria passa a ter 52 px, com 5 px de espaçamento até o nome. Os cartões crescem quando o texto precisa de duas linhas ou do selo “Em uso”. A correção é compartilhada pelas seis aparências e usa apenas CSS, sem novas chamadas, dependências, recursos ou custo adicional.

Validados `pnpm typecheck`, os 98 testes de `pnpm test` e o cenário Chromium da galeria nos seis temas, em claro e escuro, a 320, 390 e 1440 px. O commit `db070cf` foi publicado na main e no Worker dedicado, versão `cab8c3da-5a1d-4008-afd5-dbd8a04fbb78`, após confirmação do proprietário de que verificou as franquias. O domínio oficial respondeu 200, o JavaScript e CSS principais e da galeria coincidiram com o build local e a API de sessão retornou 401 sem autenticação.

## Atalho de publicações no perfil

A foto da carteirinha retorna às publicações do integrante em qualquer seção que exiba a carteirinha, inclusive com iniciais quando não há foto. Reutiliza a rota do perfil e o cache existente, sem novas consultas, recursos ou dependências. Validados `pnpm typecheck`, os 98 testes de `pnpm test` e quatro cenários Chromium de navegação pelo avatar.

O commit `2f6bbf9` foi publicado na main e no Worker dedicado, versão `329edcca-45a2-481b-b0df-78f3f5c68bef`, com prova de franquia vigente. O domínio oficial e os bundles do perfil responderam 200 e coincidiram com o build local. A API de sessão retornou 401 sem autenticação.

## Experiência do encontro e votação por turnos

A migration 0051 inclui o início explícito do turno, bloqueio e interrupção administrativa auditada, comentário opcional na cédula e atualização in-place dos comunicados de confirmação em horário de Fortaleza. O servidor usa a revisão e a elegibilidade existentes para garantir um único turno presencial. A exceção de 24 horas, publicação, XP e encerramento do ciclo mantêm as regras do Final Score. O rascunho local é separado por integrante e encontro na sessão do navegador, com resolução de conflito e confirmação do servidor.

A mesa virtual usa nove sprites PNG próprios, assentos vazios e avatares de perfil após check-in, até seis lugares por mesa complementar, animações locais e controles de recepção e encerramento. O QR contínuo retorna à câmera após validar, com contribuição opcional e contingência manual. A Central prioriza o encontro em andamento. O Lobby utiliza 12/20/60 s por fase, backoff e 2.048 reservas por prova, com o mesmo guard agregado, limites por IP e falha fechada. Sem dependência nova, integração paga, cron extra ou recurso Cloudflare adicional. A consulta administrativa de resumo só é aberta na confirmação de encerramento e as mutações de intenção/contribuição atualizam a revisão existente. Validação local aprovada: pnpm typecheck, pnpm test (98/98), cinco cenários Chromium de encontro, central, navegação e mesa, quatro cenários WebKit mais a reexecução aprovada do fluxo de dois dispositivos, e scanner Chromium com duas credenciais consecutivas. A matriz usa seis temas e larguras de 320, 390 e 430 px, com vinte lugares simulados. A prova de cota testada cobre noventa grupos concorrentes de vinte consultas. Os nove sprites somam 4.676 bytes. Publicação do código na main; deploy e migration remota permanecem pendentes de comprovação das franquias compartilhadas e a homologação em aparelho físico permanece pendente.

## Fotos dos participantes na ficha mensal

“Quem está jogando” exibe a foto de perfil cadastrada de cada participante, com iniciais quando a foto estiver ausente ou indisponível. Reutiliza o diretório de membros e a rota privada de imagens, com carregamento sob demanda e revalidação pelo cache HTTP existente. Cada imagem carregada ou revalidada pode consumir uma requisição Worker e a leitura D1 já prevista pela rota, sem novos recursos, serviços ou dependências. Validados localmente `pnpm typecheck`, os 98 testes de `pnpm test` e o cenário Chromium nos seis temas e dois modos, com foto real de outro integrante e alternativa sem foto. Publicado no Worker dedicado na versão `1731e5e0-aec8-4f0f-ad00-4febe4ccf4e8`, commit `5c1566b`, com prova de franquia válida até 23:03 UTC. Domínio e módulo de jogos responderam 200 e o módulo coincidiu com o build local; a API privada retornou 401 sem sessão.

## Ficha mensal com arte do jogo

A ficha apresenta a capa cadastrada em destaque, um pequeno ícone da mídia e um cenário horizontal quando os metadados existentes contêm banner, arte ou captura. A galeria usa até três imagens já cadastradas, com carregamento direto e preguiçoso. A administração permite cadastrar o banner e as capturas por URL HTTPS, usando a operação de edição existente. Superfícies de ação continuam sólidas e legíveis. Sem novas consultas, integrações, dependências ou custo adicional.

Publicação do commit `583bf84` no Worker dedicado, versão `3e991fc2-61a3-4158-9239-0bab0c171299`. Typecheck, 98 testes e cenário Chromium dos seis temas nos dois modos aprovados. Domínio e bundles responderam 200; API privada retornou 401 sem sessão.

## Cartão compacto do Início

Por decisão do proprietário, o Início e sua prévia de temas voltam ao cartão compacto com capa, título, plataforma, ano e “Ver detalhes”. O lembrete de indicação fica na central Clube. As mídias físicas permanecem na ficha, central e estante. Sem novas consultas, dependências ou custo adicional.

Publicação do commit `2211534` no Worker dedicado, versão `bdf9816d-4bbc-4511-9f2d-500e7d2eb907`. Typecheck, 98 testes e 24 cenários Chromium aprovados. Domínio e bundles responderam 200 e a API privada do jogo atual retornou 401 sem sessão.

## Revisão UX/UI e estante de mídias · 19/12/2026

A Home, a ficha do jogo do mês, a central e o acervo do clube usam as mídias físicas em pixel art fornecidas pelo proprietário. A ficha prioriza o progresso e a nota, inclui ampliação da mídia, mostra participantes com avatares e etapas numeradas. A estante usa cartuchos e discos conforme a plataforma identificada. A área de perfil recebeu abas em duas colunas, indicação de XP restante, rótulo de conquistas e atalho para o álbum de cartas. A central destaca a decisão pendente e mostra os três espaços de indicação. O catálogo pode apresentar jogos anteriores já carregados quando a busca externa falha. Os seis temas receberam ajustes compartilhados de tipografia, alvos de toque, contraste visual e espaçamento. As confirmações e os controles administrativos continuam protegidos no servidor.

Os cinco arquivos PNG recortados somam 783.484 bytes e são servidos sob demanda pelos Static Assets dedicados. Dados de participantes, encontro e acervo usados como contexto no Início ou no catálogo vêm do cache privado da sessão, quando disponíveis. Novas miniaturas de integrantes usam iniciais locais. As capas adicionais da indicação, do acervo em cache e da ampliação usam carregamento direto, sem fallback de proxy. Nenhuma chamada adicional de API ou operação D1, migration, serviço, dependência ou custo financeiro adicional. Validados `pnpm typecheck`, build, 98 testes automatizados e 31 cenários Chromium entre a suíte de revisão e as reexecuções direcionadas. O proprietário confirmou Workers Free e autorizou a publicação. [Experiência](UX.md) · [Design system](DESIGN_SYSTEM.md) · [Temas](THEMES.md)

O commit `1adb51f` está na main. Worker dedicado publicado na versão `4ec11be7-3814-48b1-a3b2-7d0916d1c7cd`, com domínio e cron existentes. O domínio oficial respondeu 200 e os bundles JS, CSS e cinco PNGs corresponderam byte a byte ao build local. Sessão, jogo atual e feed devolveram 401 com cache no-store, private sem autenticação. Teste em aparelho físico permanece pendente.

## Identidade visual dos seis temas · 18/12/2026

Início, Jogos, Clube, Criar e a navegação reutilizam os acabamentos de cada perfil nos modos claro e escuro. O cabeçalho do Mega Drive separa as marcas e os controles, e as seis barras inferiores preservam espaço entre as áreas de toque. O novo cenário Chromium compara as rotas a 320 e 390 px. Somente estilos, testes e documentação, sem mudança de API, dependências, dados ou custos. [Contrato dos temas](THEMES.md)


## Preservação das artes das cartas · 18/12/2026 · publicado

O álbum conserva a grade e sua rolagem ao abrir, ampliar e fechar a inspeção. As imagens privadas já solicitadas compartilham um cache em memória por álbum, limitado a 48 artes de até 350 KiB. Ao fechar ou perder a sessão, as URLs são revogadas. O teste Chromium manteve a mesma miniatura e confirmou que a primeira inspeção solicitou apenas o verso ainda indisponível e as inspeções seguintes não fizeram novos downloads. Passaram `pnpm typecheck`, `pnpm test` (98/98) e os 13 cenários Chromium dos colecionáveis, inclusive cadastro real no D1 local e os seis temas. Sem alteração de API, migrations, serviços ou dependências, com redução potencial do consumo das franquias atuais. [Contrato dos colecionáveis](COLLECTIBLES.md)

Publicação do commit 3637ec7 no Worker dedicado, versão 6ee08f96-9367-4fbb-a002-e73cd30b2fe0. Arquivos conferidos após propagação e APIs privadas retornaram 401 sem sessão.

## Revisão de desempenho e preservação · 18/12/2026 · publicado

A revisão reduz a introspecção repetida do Better Auth, recupera o feed global pelo histórico incremental, preserva páginas e posição de navegação, corrige gravações entre abas, fornece uma projeção leve da carteirinha e amplia o cache privado autorizado. O catálogo reaproveita metadados em memória e evita a varredura de ocupação a cada gravação. A interface e a cascata dos temas foram preservadas. O primeiro post em Chromium móvel limitado passou de 3.510 para 2.345 ms com cache frio e de 1.324 para 905 ms com cache quente. Todas as métricas são locais. A comparação e as limitações estão em [Performance](PERFORMANCE.md).

A revisão usa somente o Worker, D1, Static Assets e navegador já existentes, sem dependências, serviços ou migrations adicionais. Validados `pnpm typecheck`, `pnpm test` (98/98), 32 cenários Chromium e a regressão adicional de sessão expirada. O commit 45de2fb foi publicado na main e no Worker dedicado clube-dos-gamers, versão 7c9b6d29-5594-40a4-bcb7-4e6b18291511. Franquias gratuitas validadas pelo proprietário. Home respondeu 200, JavaScript, CSS e service worker coincidiram com o build local. Sessão, feed, acervo e ciclo atual responderam 401 sem autenticação com no-store, private. Sem migrations ou recursos novos.

## Marca nos temas Mega Drive e PlayStation · 18/12/2026 · publicado

A marca do Clube dos Gamers ocupa menos espaço nos cabeçalhos móveis dos dois temas. O Mega Drive mantém a arte do cabeçalho e o PlayStation ajusta a largura da marca conforme a tela. Passaram `pnpm typecheck`, `pnpm test` com 97 testes e os cenários Chromium dos dois temas. Sem novos serviços, consultas ou dependências.

O commit `381735d` foi publicado na `main` e no Worker dedicado, versão `45e22283-be45-4672-b5a3-845aa29014a8`. O domínio oficial respondeu 200 e os arquivos CSS e JavaScript coincidiram com o build local.

## UX do perfil Mega Drive · 18/12/2026 · publicado

A carteirinha móvel conserva a moldura de console e usa nome, identificação, nível e progresso com maior legibilidade. O XP ocupa uma linha própria com controle de ajuda de 44 px. As conquistas têm um rótulo visível, as teclas A/B e QR foram simplificadas, e as quatro seções do perfil formam uma grade de duas por duas. A carteirinha interna fica compacta e a barra inferior usa 84 px, liberando espaço para publicações e acervo. A superfície do conteúdo acompanha o modo claro ou escuro. Passaram `pnpm typecheck`, build, 97 testes e o cenário Chromium do Mega Drive, incluindo 320 e 390 px, QR, alternância de modo e acervo. Reutilizados os recursos estáticos existentes, sem chamadas adicionais, dependências, migrations ou consumo adicional de franquias. [Temas](THEMES.md)

O commit `1cca4f5` foi publicado na `main` e no Worker dedicado, versão `f951d7d7-b335-4c3b-ba21-9ecb84f6ea95`, com 100% do tráfego. CSS, perfil, carteirinha, JavaScript principal e service worker coincidiram com o build local, todos com resposta 200. As rotas de sessão, QR e colecionáveis responderam 401 sem autenticação. A prova de franquia estava válida até 12:18 UTC antes da publicação. Custo adicional de R$ 0,00.

## Jogo do mês na prévia dos temas · 18/12/2026 · publicado

A prévia do Início reutiliza a ficha de `/cycles/current` com a capa real, em qualquer tema e na ampliação. Removida a ilustração fixa do Super Nintendo da ficha. Se o jogo ou a capa estiverem indisponíveis, o estado correspondente é exibido. A rota autenticada reaproveita o cache de 60 segundos. Uma abertura sem cache recente pode gerar uma requisição ao Worker e a consulta D1 existente, sem polling ao alternar ou ampliar o tema. Sem novos serviços, dependências, migrations ou custo financeiro adicional. Passaram `pnpm typecheck`, build, 97 testes e os dois cenários Chromium de seleção de temas e jogo do mês. [Temas](THEMES.md)

O commit `b319761` está na `main` e no Worker dedicado, versão `ff9a91ec-7661-4ee0-9420-9f709613fb7f`, com 100% do tráfego. Os arquivos do seletor, CSS, JavaScript principal e service worker responderam 200 e coincidiram com o build local. `/api/cycles/current` retornou 401 sem sessão. A prova de franquia foi confirmada antes e depois da publicação, com validade renovada pelo cron existente até 12:18 UTC. Custo adicional de R$ 0,00.

## Identidade dos temas na coleção de cartas · 18/12/2026 · publicado

O álbum e a inspeção usam as superfícies, tipografia e cores da aparência ativa. Cabeçalho, rodapé e controles compartilham as texturas e acabamentos dos seis temas, nos modos claro e escuro. Mantidas as miniaturas verticais com 90% da largura de cada coluna. `pnpm typecheck`, build, 97 testes automatizados e os cenários Chromium de layout, busca e 12 combinações de tema passaram. Capturas em `.local/collectibles-screenshots/`. Sem novas dependências, integrações, consultas de API ou migrations. [Contrato dos colecionáveis](COLLECTIBLES.md) · [Temas](THEMES.md)

Publicada a revisão `4628294` na `main` e no Worker dedicado `clube-dos-gamers`, versão `416b6aaa-341f-4461-a16d-a64aa42a9813`, com 100% do tráfego. A prova de franquia estava válida até 12:03 UTC, com cron de renovação preservado. JavaScript, CSS e service worker do domínio oficial coincidiram com o build local. O álbum e as duas rotas de arte retornaram 401 sem sessão. Custo adicional de R$ 0,00.

## Nova interface da coleção de cartas · 18/12/2026 · publicado

O álbum e o detalhe seguem a referência visual do clube, em modos claro e escuro. A grade móvel tem duas colunas com miniaturas centradas a 90% da largura de cada coluna, preservando a proporção original das artes. A busca, o agrupamento por jogo e a ordenação são locais à página carregada. O rodapé mantém o scanner e a entrada manual à mão. O detalhe oferece frente, verso, ampliação e inspeção 3D existentes. Checagem de tipos, 97 testes automatizados e 12 cenários Chromium de colecionáveis passaram, incluindo resgate, administração local e alternância de tema. A redução final das miniaturas foi conferida no Chromium a 320, 390 e 430 px. Sem migrations, novas dependências, serviços ou chamadas adicionais à API. [Contrato dos colecionáveis](COLLECTIBLES.md)

O commit `35cc298` foi publicado na `main` e no Worker dedicado `clube-dos-gamers`, versão `41b1068b-1743-48eb-84fc-45d86260c696`, com 100% do tráfego. A prova de franquia do álbum estava válida antes e depois da publicação, com expiração às 11:18 UTC e cron de renovação preservado. O domínio oficial respondeu 200 com as referências corretas do build; o módulo da coleção, seu CSS e o service worker coincidiram com os arquivos locais. Álbum e duas rotas privadas de arte responderam 401 sem sessão. Custo adicional de R$ 0,00.

## Conferência do jogo do mês após os novos temas · 18/12/2026

Preservadas as alterações recentes de Super Nintendo, PlayStation e Mega Drive. A revisão da ficha mensal mede bordas e sombras nos seis temas claros e escuros, verifica a largura de 320 px e renderiza exemplos das mídias com capa local. Ajustado apenas o miniDVD GameCube para manter a proporção menor no celular. Os símbolos próprios dos temas permanecem. Validação local: `pnpm typecheck`, build, 97 testes e o cenário Chromium móvel das 12 combinações passaram. A conferência óptica em aparelhos físicos não fez parte desta revisão. A revisão não altera APIs, migrations, dependências ou serviços e não adiciona consumo às franquias compartilhadas. [Conferência e cobertura](THEMES.md#conferência-da-ficha-mensal--18122026)

## Identidade PlayStation nas telas móveis

A base física ilustrada, o LED de seleção, a textura metálica e os controles chanfrados são compartilhados pelo Início, Jogos, Clube, Perfil e prévia da galeria. O modo escuro usa acabamento grafite. O visor CRT e as ações da carteirinha mantêm suas funções. Sem novos arquivos estáticos, migrations, dependências ou consultas de API.

## Controles e identidade dos temas no celular

O Super Nintendo usa carcaça cinza-lilás, visor azul e paisagem original em PNG transparente. Os controles em relevo e a navegação prateada aparecem também fora do perfil. PlayStation e Mega Drive recuperam os símbolos próprios, e a moldura ampliada de cada perfil fica restrita à sua tela. O Mega Drive compartilha o cabeçalho e os cinco ícones de navegação entre as telas. Sem novas dependências, integrações, migrations ou chamadas às APIs do clube. [Contrato dos temas](THEMES.md)

## Galeria de temas para celular · 17/12/2026

A galeria abre com exemplos do Início e da carteirinha, prévia ampliável e seis opções de tema. O rodapé móvel mantém “Aplicar tema” visível e permite desfazer a última aplicação. A navegação distingue a prévia do tema em uso e retorna à origem. A prévia usa dados de exemplo e recursos locais. A gravação e o desfazer explícito usam a rota de aparência existente. Sem novas dependências, migrations ou serviços. [Contrato dos temas](THEMES.md)

## Jogo do mês e ícones monocromáticos · 17/12/2026 · validação local

A ficha do jogo do mês segue a composição aprovada, com bordas e sombras leves e cores adaptadas aos seis temas nos modos claro e escuro. Mídias locais correspondem à plataforma do título; plataformas desconhecidas ou múltiplas mantêm capa neutra. Os 35 ícones minimalistas aprovados compartilham grade de 32 × 32 e uma única cor em navegação, perfil, ações e reações. Foram retiradas as substituições que ocultavam ou recortavam os desenhos nos temas de console. Participação, nota, confirmação administrativa e autorização do servidor preservam seus contratos.

`pnpm typecheck`, build e 97 testes passaram. O cenário Chromium autenticado local cobre as 12 combinações de tema/modo, participação, compartilhamento, ícones do perfil e largura de 320 px. Capturas e estado de teste permanecem em `.local/`, fora do Git. A revisão utiliza apenas o bundle e os Static Assets existentes, sem migrations, novas chamadas externas, consultas D1 adicionais ou dependências. Publicação na main e no domínio oficial autorizada pelo proprietário; nenhuma verificação de plano solicitada nesta entrega. [Design system](DESIGN_SYSTEM.md) · [Experiência](UX.md) · [Temas](THEMES.md)


## Game Boy Color, navegação flutuante e cartas 3D · 15/12/2026 · publicado

O tema Game Boy Color usa carcaça violeta, carteirinha em LCD verde, comandos A/B e QR em verde-lima. A navegação móvel e o menu Criar flutuam com folga nas bordas em todos os temas. A revelação e a inspeção 3D das cartas incluem frente e verso, controle de movimento opcional e alternativa com movimento reduzido. [Temas](THEMES.md) · [Experiência](UX.md) · [Colecionáveis](COLLECTIBLES.md)

Os commits `7eedb69` e `1bbae7e` estão na `main`. O Worker dedicado `clube-dos-gamers` recebeu a versão `06ffcba2-2075-46d0-b6bd-e9a0cbffb397`, com 100% do tráfego. O domínio oficial serviu a home e os arquivos JavaScript, CSS e service worker do build local. Cinco APIs privadas devolveram 401 com cache privado, e as duas rotas diretas das artes retornaram 404. O teste visual e os fluxos autenticados foram executados localmente em Chromium e WebKit móveis emulados. Passaram também `pnpm typecheck` e os 94 testes de `pnpm test`.

O painel confirmou Workers Free, com 1.413 requisições e 166 eventos de observabilidade no dia UTC. A conta somava cerca de 1,55 milhão de leituras, 4.968 escritas, 29,7 MB e dez bancos D1. A publicação usou apenas os recursos dedicados existentes, sem migrations pendentes, novas chamadas de API ou custo adicional.


## QR permanente compartilhado por carta · 15/12/2026 · publicado

A regra anterior de tiragem digital, QR por exemplar e reserva de titular foi substituída. Uma carta tem um QR único e imutável, compartilhável em todas as impressões; cada conta ativa pode resgatá-la uma única vez, sem limite de titulares, sem encontro, presença ou reserva. A migration 0049 adiciona `collectible_claims`, preserva posses legadas e seus códigos, e impõe um código por nova edição. A emissão, lançamento e exportação permanecem auditados. O painel não pede tiragem ou destinatário. O limite específico de seis tentativas por minuto foi retirado, mantendo a proteção geral e o teto agregado de custo zero.

O Worker `bc0d75ad-b882-4dde-abea-61541e9f7263` foi publicado a 100% do tráfego. A carta Crono, número 001, foi cadastrada em produção com exatamente o QR original da prova local, sem regeneração, com ambas as artes privadas instaladas. Cadastro e lançamento auditados; nenhuma posse atribuída manualmente. A verificação D1 confirmou um QR, ativo e preservado. Typecheck, build e 94 testes automatizados passaram, incluindo sete contas com o mesmo QR, idempotência, imutabilidade e concorrência. Teste autenticado em aparelho físico permanece pendente. A atestação de franquia continua sujeita à renovação.


## Cartas independentes de encontros · 15/12/2026 · publicado

Por decisão do proprietário, o resgate não exige encontro, data ou presença. A migration 0048 remove a coluna de encontro e atualiza os gatilhos sem alterar códigos, séries ou titularidade. Novas tiragens são emitidas e lançadas na mesma transação, com importação opcional de QR Codes existentes em ordem de série. Qualquer integrante ativo pode resgatar uma cópia disponível sem vínculo; reservas explícitas e propriedade imutável permanecem. As duas artes do Crono foram instaladas no deploy privado, fora do Git público. Não foi emitida a tiragem oficial 001: a quantidade definitiva ainda não foi definida e a prova local não foi consumida.

Typecheck, build, 94 testes automatizados e o cenário administrativo Chromium móvel passaram. D1 local validou emissão e resgate sem nenhum encontro, importação exata, rejeição de códigos duplicados, concorrência, idempotência e rollback. Aparelho físico e resgate autenticado em produção ainda não homologados nesta atualização. O bookmark pré-0048 foi registrado fora do Git; 0048 foi aplicada e o Worker `4b6c2c6b-a707-42b3-8f2b-3214b70843d4` está em 100% do tráfego. Nenhum novo serviço, recurso ou plano contratado. A atestação de franquia e os tetos permanecem.


## Scanner de cartas · 15/12/2026 · ativação de franquia

A ausência de `COLLECTIBLES_FREE_VERIFIED_AT` e `COLLECTIBLES_FREE_VERIFIED_UNTIL` em produção impedia o álbum e o scanner. O proprietário confirmou o plano gratuito; a API de faturamento retornou 403 por falta de Billing Read. Às 15h23 de Fortaleza, as métricas agregadas do dia UTC retornaram 1.186 invocações Workers, 1.308.105 leituras e 4.133 escritas D1, abaixo dos limites de 70% da política. O inventário D1 mostrou dez bancos e aproximadamente 29,7 MB. A prova foi instalada no Worker dedicado, com validade até 16/12/2026 às 15h23 (Fortaleza), versão `c48735fd-c3a3-41c6-a55b-562180f06e4c`. A renovação requer nova verificação real. O teto atômico de 768 unidades/dia e seis tentativas de resgate/minuto foram preservados. Nenhum plano, recurso, QR, tiragem ou dado de posse foi alterado.

O leitor jsQR passa a tentar ambas as polaridades, incluindo QR branco sobre fundo escuro. As recusas de cota têm mensagens amigáveis e diagnóstico estruturado nos logs existentes. Typecheck e 94 testes automatizados passaram após o ajuste; sete cenários Chromium móvel e sete cenários WebKit iPhone simulados passaram, incluindo leitura de ambas as polaridades, permissão negada, entrada manual, idempotência, revelação e administração com D1 local isolado. O código foi publicado no Worker na versão `cb605a23-3886-482f-92a4-bf55f16c3dfa`, com 100% do tráfego e as duas variáveis de ativação preservadas. Testes ópticos em dispositivos reais e homologação física continuam pendentes; nenhuma edição oficial foi lançada por esta correção.


## QR da carteirinha e cartas colecionáveis · 15/12/2026 · publicado

O QR da carteirinha ocupa quase toda a largura do celular em retrato. O álbum conecta exemplares físicos a uma posse permanente que exige conta ativa e presença verificada. A administração emite e sela a tiragem, pode reservar exemplares antes da entrega, exporta os QRs originais e lança a edição em uma etapa separada. O módulo permanece fechado em produção até receber atestação de franquia e autorização de ativação. A emissão oficial depende da homologação das artes, dos aparelhos e da impressão. [Contrato](COLLECTIBLES.md) · [Relatório de entrega](RELATORIO-CARTAS-COLECIONAVEIS.md)

O commit `f9c6830` foi publicado na `main` e no Worker dedicado `clube-dos-gamers`, versão `cd5431a9-d8c6-4c12-94e0-83cde781d610`. A migration 0047 foi aplicada ao D1 dedicado e o Wrangler confirmou zero pendências. O bookmark anterior foi salvo em `.local/`, fora do Git. Home, JavaScript, CSS e service worker responderam 200, com os arquivos da aplicação idênticos ao build. Cinco rotas privadas responderam 401 com `private, no-store`. A rota direta de arte respondeu 404.

Antes da publicação, o painel confirmou Workers Free, 1.030 de 100.000 requisições e 138 de 200.000 eventos de observabilidade no dia. O D1 agregado mostrava 1,15 milhão de 5 milhões de leituras, 3,33 mil de 100 mil escritas e 29,53 MB de 5 GB. O deploy reutilizou os recursos dedicados com custo adicional de R$ 0,00. Passaram `pnpm typecheck`, `pnpm test` com 94 testes e seis cenários Chromium de colecionáveis. A carteirinha passou nos testes Chromium e WebKit móvel, incluindo leitura por câmera simulada no Chromium.

## Revisão de interface de 15/12/2026

Conquistas reúne a progressão da conta, Salvas fica em Publicações e Jogos e encontros apresenta a participação. A revisão corrige os controles dos seis temas, abrevia Configurações e preserva os links legados. O Worker e o D1 dedicados permanecem os mesmos, com custo adicional de R$ 0,00 e sem migrations neste pacote. [Relatório da revisão](AUDITORIA-UI-UX-CORRECOES-2026-12-15.md)

Publicado em 15/12/2026 às 09:54, horário de Brasília. O código está na `main` em [1e2c7c7](https://github.com/MarioSerafimCoder/clube-dos-gamers/commit/1e2c7c7948ba441ab6c3e4503601933842b06979). O Worker `clube-dos-gamers`, versão `40bd0305-7d2c-45ee-a03e-aae5d731298c`, está ativo em `https://clubedosgamers.marioserafim.com.br`. A home, JavaScript, CSS e service worker responderam 200 e coincidiram com o build local. Cinco rotas privadas responderam 401 com `private, no-store` sem sessão. GitHub Actions passou; `pnpm deploy` concluiu sem migrations.

## Correções P3 da auditoria de 14/12/2026

Publicado em 15/12/2026 às 08:33, horário de Brasília. Código na main em [9ca003b](https://github.com/MarioSerafimCoder/clube-dos-gamers/commit/9ca003baf0d25c4e8dec23e81ed0d0ea69217f18). Worker c59c77f0-680e-45d7-96f7-1f33f61e9c49 no domínio oficial. Migration 0046 aplicada ao D1 dedicado, com zero pendências. O bookmark anterior está em .local/pre-0046-bookmark.json, fora do Git. Home, JavaScript, CSS e service worker responderam 200. Os três arquivos coincidiram com o build. Cinco rotas privadas devolveram 401 com private, no-store. A validação em produção foi feita sem sessão.

O painel confirmou Workers Free, com 549 de 100.000 requisições e 92 de 200.000 eventos de observabilidade no dia. O D1 agregado mostrava 617,42 mil de 5 milhões de leituras, 1,49 mil de 100 mil escritas e 29,24 MB de 5 GB. Os dez bancos da conta foram preservados.

A checagem de tipos, 89 testes do projeto, 20 cenários Chromium direcionados, 15 WebKit móveis, sete de diagnóstico e a simulação de progressão passaram. A auditoria de dependências de produção retornou zero alertas conhecidos. O cenário longo do frontend apontou uma falha de largura no seletor de temas. A conferência isolada a 320 px mediu scrollWidth de 320 px tanto na P2 quanto na P3. O cenário longo completo segue sem aprovação.

| Item | Revisão |
| --- | --- |
| 31 | Perfil consulta jogos distintos e até cinco conquistas conhecidas, preservando contagem e ordem dos destaques. |
| 32 | Sincronização explícita, onboarding e processamento em segundo plano usam uma reserva por revisão. A migration 0046 registra mudanças de elegibilidade e inicializa trabalho pendente dos ativos. |
| 33 | Retrospectiva reduz leituras repetidas. Calendário informa limites independentes para horários, aniversários e lançamentos. |
| 34 | Diretório usa a projeção reduzida da P2. A exportação mantém os QRs originais e a auditoria por integrante, com 24 SVGs por página. |
| 35 | Estilos de administração, planejamento e veredito carregam com as telas. Cobertura e tamanhos medidos em Chromium estão no relatório de desempenho. |
| 36 | Projeção do catálogo, fatos da Jornada, tratamento de erros OAuth e ordem do feed saíram dos arquivos de entrada. Cenários de manutenção compartilham o D1 de integração. |
| 37 | A checagem principal detecta símbolos sem uso. Uma configuração separada verifica o Playwright e a infraestrutura Node de migrations local. |
| 38 | Cache público guarda entradas com limites definidos e sem regravação por acesso. Fotos privadas usam um observador compartilhado e medições por quadro no fallback. |
| 39 | Benchmark cobre migrations e projeções atuais. Credencial e service worker entram na seleção fixa do CI público. |
| 40 | Arquitetura, setup e matriz de permissões descrevem o contrato atual. A API registra as decisões de presença por fase. |
| 41 | Atualização Android exige chave original, cópia protegida compatível e versão superior. O APK publicado passou na verificação de assinatura, associação e hash. |
| 42 | Motivos, verificações e critérios de remoção dos pins e exceções documentados em Dependências. |

A P3 reutiliza Worker, D1 e Static Assets dedicados, com orçamento adicional de R$ 0,00. A migration inclui o enfileiramento inicial de integrantes ativos que ainda não têm trabalho pendente. A consulta agregada reduz leituras de retrospectiva, e o calendário mantém uma requisição e um lote por mês. O APK nativo mantém a versão 1.0.0. [Medições locais](PERFORMANCE.md) · [Contratos](API.md) · [Dependências](DEPENDENCIES.md)

## Correções P2 da auditoria de 14/12/2026

Publicado em 15/12/2026 às 08:04 (horário de Brasília). O código está na main no commit 200390f. A versão ativa do Worker é e7d89b7e-9e2f-4a51-a0c7-67e25ee5afa0. A migration 0045 foi aplicada e o Wrangler confirmou zero pendências. O bookmark anterior está registrado em .local/pre-0045-bookmark.txt, fora do Git. A home respondeu 200 com o bundle idêntico ao build local, sem diagnóstico, e cinco rotas privadas responderam 401 com private, no-store.

O painel confirmou Workers Free. Na amostra antes da publicação, às 07:57 (horário de Brasília), a conta somava 519 requisições Worker, 587.655 linhas D1 lidas, 1.275 escritas, 29.192.192 bytes armazenados e 10 bancos. O envio por e-mail ficou indisponível por falta de atestação atual da Resend. Passaram pnpm typecheck, pnpm test com 87 testes, a simulação de progressão, 14 cenários Chromium no build público e sete no build de diagnóstico.

| Item | Comportamento |
| --- | --- |
| 09 | Retrospectiva conta presenças confirmadas em encontros concluídos. Cada encontro aparece uma vez no coletivo. Jogos em andamento entram no total. |
| 10 | Disponibilidade pode ser alterada durante planejamento, agendamento ou encontro em andamento. Contribuições não validadas podem ser adicionadas ou removidas nas duas últimas fases. O D1 valida a fase junto da escrita. |
| 11 | Diretório reduzido aos dados de identificação. O ano de nascimento só aparece ao titular. |
| 12 | Rascunho de texto tem prazo de sete dias e sai do dispositivo ao encerrar a conta explicitamente. |
| 13 | Recolher ou excluir uma lista anonimiza o anúncio automático e mantém as interações. Renomear lista compartilhada atualiza o anúncio. |
| 14 | Pausa de Jornada bloqueia conciliação, concessão e novas celebrações, com credencial acessível. Pausa de Acervo cobre também as ações pessoais do catálogo. |
| 15 | Envio de recuperação depende de franquia atestada e reserva atômica. Redefinir com token válido continua disponível com o provedor configurado. |
| 16 | Prova do Lobby vinculada à conta e ao dia UTC. Cada prova reserva até 256 sincronizações em lotes de oito por instância. Catálogo e YouTube exigem atestação de até 24 horas. |
| 17 | Bio não invalida o feed. Mudança de nome, apelido ou avatar registra revisão por autor. |
| 18 | Índices dos filtros do feed acompanham a ordem cronológica. Salvos começa pela associação do titular. |
| 19 | Até 40 revisões por resposta e duas páginas por rodada. Mudanças de autor e exclusões propagam aos caches. |
| 20 | Cursor e divisão de páginas usam ordem cronológica. Fixação só muda a apresentação. |
| 21 | Acervo descarta preferências vazias, mantém listas e conteúdo registrado e retorna totais numéricos. |
| 22 | Atualizações de feed e celebrações usam visibilidade, conectividade, atividade, espera após falha e exclusão de chamadas concorrentes entre abas quando disponível. O Lobby mantém os prazos existentes. |
| 23 | A poda do catálogo lê o índice de tamanhos e recência em vez de clonar fichas. O feed grava só vistas afetadas. |
| 24 | Miniaturas novas são extraídas no D1 na consulta autorizada. Pacotes legados continuam legíveis e o 304 evita a transferência. |
| 25 | Uma tentativa de resolução antiga não pode gravar resultado nem liberar a reserva de uma tentativa nova. |
| 26 | Preferências visuais são atualizadas por campo. Mudanças offline usam a base de cada campo e conflitos conservam o valor já confirmado. |
| 27 | O compositor reutiliza o UUID da tentativa. O servidor deduplica por titular e valida a equivalência, inclusive com envio simultâneo. |
| 28 | Seletores de jogos e listas no perfil têm paginação sob demanda. |
| 29 | Diálogos transitórios do perfil fecham ao sair da seção. A tela e os filtros permanecem. |
| 30 | Testes públicos e instrumentados usam builds separados. |

O deploy reutiliza Worker Free, D1, cron e Static Assets dedicados. A migration 0045 troca quatro índices, adiciona a chave de publicação e guarda a posição das miniaturas novas. A reserva do Lobby usa uma escrita para até oito sincronizações. Sem atestação atual no provedor, recuperação por e-mail e resolução opcional de mídia permanecem fechadas. O acesso por Google já vinculado e o contato com a administração são as opções de contingência. Verificação de conta e franquia precede qualquer ativação desses envios.

## Correções de prioridade alta da auditoria de 14/12/2026

A leitura de fotos privadas autoriza e entrega a mesma versão em uma consulta D1. Web Push respeita a pausa no cron, na fila e nas entregas após ações. A pausa social interrompe novas publicações opcionais e permite retirar consentimento. A edição de jogos preserva metadados IGDB. Uma nova linha de comentário concede XP uma vez no mesmo lote. O logout descarta a sessão nas outras abas abertas independentemente do cache. O Git ignora `output/` e os exemplos usam contas fictícias.

A migration `0044_private_governance.sql` foi aplicada no D1 dedicado após confirmar um único administrador ativo e verificado. O backup anterior está em `.local/migration-backups/pre-0044-private-governance.sql` (ignorado pelo Git); o Wrangler confirmou zero migrations pendentes, um proprietário e um administrador efetivo. Novas contas começam pendentes. O papel efetivo exige verificação e filiação ativa. Migrations anteriores preservam o histórico e permanecem no repositório.

Impacto nas franquias. Reutiliza Worker, D1, cron e Static Assets existentes. Reduz consultas de mídia e elimina enfileiramentos durante a pausa. As verificações de Web Push usam o D1 atual e reaproveitam o lote. A migration acrescenta os controles de propriedade e governança, sem regravar comentários antigos. Nenhum recurso, serviço ou plano adicional. Antes da publicação, o painel confirmou Workers Free; em 14/12 às 19:55 UTC, o agregado reportava 1.201/100.000 requisições Worker, 1.283.451/5.000.000 linhas D1 lidas, 4.044/100.000 escritas, 29.020.160 bytes armazenados e 10/10 bancos D1. Validação local com `pnpm typecheck`, `pnpm test` (83/83), 11/11 cenários Chromium direcionados e build/dry-run aprovados.

Publicado em 14/12/2026 na `main` (`71a2378`) e no domínio oficial. A versão ativa do Worker é `b57fe6c7-0781-4c31-aba6-1a5adabcb51f`. Home respondeu 200; o SHA-256 do bundle principal servido coincide com o build local. `/api/me`, `/api/posts` e `/api/club/month` responderam 401 com `private, no-store` sem sessão. O D1 dedicado segue sem migrations pendentes.

## CDG Fluid Architecture · Final Fix · 13/12/2026 · publicado

Código `9641ccf` na main, CI aprovado antes do deploy; versão ativa `5a8aa66d-2637-4016-822c-909b445e42d6`, às 13:48 (America/Sao_Paulo). Corrigidos recorte horizontal do carrossel, publicação no perfil oculto, paginação suspensa e frescor indevido. Novos uploads embutem miniatura no mesmo WebP/payload, com cota combinada; grade entrega a variante privada e mantém fallback histórico. Maior amostra: principal 443.486 B, miniatura 13.008 B (−97,07%), pacote 456.502 B. Typecheck/build, dois testes de mídia e 11 cenários Chromium direcionados aprovados; suíte geral aprovada pelo CI. Sem migration ou recurso novo, cotas mantidas, prefetch remoto desligado. Static-v7 e assets conferidos em produção; APIs privadas com 401 sem sessão; rollback apenas de código disponível. [Relatório final das correções](performance/FINAL-FIX-REPORT.md).

## CDG Fluid Architecture · Fase 04 e consolidação 00–04 · 13/12/2026

Imagens visíveis com prioridade e carregamento fora da tela controlado; grade reutiliza mídia privada sem canvas ou Object URLs derivados. Activity/cache/sessão preservados, sem variantes persistentes, migration, dependência ou recurso novo. Prefetch remoto continua desativado. Static-v6 remove caches anteriores e mantém HTML pela rede/API privada fora do cache. Typecheck, build/dry-run, 79 testes e quatro cenários Chromium afetados passaram. Benchmark de três amostras: imagem fria 8.117→7.584 ms; render React 11,1→3,7 ms; revisita 47,2 ms, zero queries/loading. Feed frio 2.307 ms e outlier de primeiro perfil 1.239 ms ainda superam referências. Franquia Free/margem e zero migrations pendentes verificados; publicação autorizada, com rollback apenas de código. [Relatório final](performance/04-FINAL-REPORT.md) · [Resultados](performance/04-RESULTS.json).

## CDG Fluid Architecture · Fase 03 · 13/12/2026 · local

Smart Prefetch centralizado: prioridade real preservada, uma tarefa especulativa por vez, teto de oito inícios por sessão, módulos após primeiro post útil e preparação por intenção. Perfil reutiliza caches locais; catálogo cancela pedidos sem consumidores após 150 ms. Prefetch remoto permanece desativado por falta de prova de franquia, sem novo recurso, dependência, periodicidade, custo autorizado ou deploy. Typecheck, cinco testes do coordenador e cinco cenários Chromium direcionados aprovados. Limitações e orientação de imagens/renderização no [handoff da Fase 04](performance/03-HANDOFF-FASE04.md). Fase 04 não iniciada.

## CDG Fluid Architecture · Fase 02 · 13/12/2026 · local

Cache geral com invalidação não destrutiva, revalidação silenciosa, LRU de até 100 entradas e retenção separada do frescor; remoção explícita e proteção contra respostas substituídas. Atualizações confirmadas propagam entre vistas; IndexedDB do feed usa recência, limpeza limitada e tratamento de bloqueio/versionchange. Fronteira de sessão e navegação da Fase 01 preservadas. Typecheck, cinco testes de cache/sessão e 11 cenários Chromium direcionados aprovados. Sem benchmark ou suíte completa, deploy, dependência ou custo adicional. [Handoff da Fase 03](performance/02-HANDOFF-FASE03.md). Fase 03 não iniciada.

## CDG Fluid Architecture · Fase 01 · 13/12/2026 · local

Fronteira de sessão com geração/cancelamento e códigos específicos de perda de filiação; Activity retém até três seções (Jogos, Clube e Meu perfil), preservando a Home existente. Filtros, paginação, rolagem e abas usam estado limitado por sessão; catálogo reaproveita sua restauração. Typecheck, build diagnóstico, um teste puro e oito cenários Chromium direcionados aprovados. Uma execução mobile de três amostras manteve zero requests/loading nas revisitas: mediana 54,7 ms (baseline 42,2); imagens 68,9 ms (76,3); render React 7,4 ms (11,1). DOM/estado preservados; não há comprovação populacional de ganho de latência. Sem deploy, dependência nova ou custo adicional. [Resultados](performance/01-RESULTS.json) · [Handoff da Fase 02](performance/01-HANDOFF-FASE02.md). Fase 02 não iniciada.

## CDG Fluid Architecture · Fase 00 reduzida · 13/12/2026 · local

Auditoria do HEAD `0a9e958`, confirmado na main remota. Instrumentação restrita a desenvolvimento/build diagnóstico e benchmark reutilizável local, sem dependência de runtime, migration, recurso remoto ou deploy. Por solicitação do proprietário, o fechamento usa três amostras essenciais em Chromium mobile (390×844, CPU 4×, latência 80 ms, download 200 kB/s), dispensando 30 amostras e sessão contínua de 20 minutos. Revisita ao perfil: 37–43 ms, sem consultas na janela medida; feed frio: 2,10–2,48 s; progresso do primeiro perfil: 749–803 ms. O perfil remonta mesmo com cache fresco; a grade produz miniaturas após baixar o original.

Typecheck, build/dry-run e 69 testes de unidade/integração passaram. Playwright: 71 passaram e sete falharam por contraste; as mesmas sete falhas foram reproduzidas no HEAD sem instrumentação. Nenhuma alteração da interface oficial, regras, credenciais ou dados históricos. Política de custo zero mantida; consumo agregado Cloudflare atual não verificado porque o conector exige reautenticação. Baseline pequeno não homologa metas populacionais, memória prolongada ou produção. [Baseline e resultados](performance/00-BASELINE.md) · [Auditoria](performance/00-ARCHITECTURE-AUDIT.md) · [Handoff da Fase 01](performance/00-HANDOFF-FASE01.md). Fase 01 não iniciada.

## Carteirinhas permanentes · 12/12/2026 · local

A migration 0043 preserva os códigos existentes, reserva o vínculo após exclusão e emite o QR na primeira aprovação. A versão local inclui exportação SVG pelo titular e conferência administrativa por encontro. Passaram a checagem de tipos, 67 testes de unidade e integração e 77 testes no Chromium. A liberação para impressão depende da migração em produção e da comparação com os exemplares antigos. [Auditoria de credenciais](AUDITORIA-QR.md)

## Estabilização V4 · 11/12/2026 · publicada; prova de franquia aguardando nova tentativa

A sincronização privada por revisão, check-in até o encerramento presencial, correções auditadas e simulador baseado nas regras do D1 estão publicados. A migration 0042 está aplicada; a listagem remota confirmou zero migrations pendentes. O HEAD da `main` é `27db890` e o Worker está na versão `ad6cbd54-f8fd-4977-8782-608026f92e0d` (19:43 UTC), com o cron existente `*/15 * * * *`. A página inicial respondeu 200 e `/api/me`, sem sessão, respondeu 401 com `private, no-store`. Os três integrantes fundadores aparecem ativos no painel administrativo. [Auditoria e evidências](AUDITORIA-ESTABILIZACAO-V4.md) · [Publicação](CHECKLIST-DEPLOY-V4.md)

`pnpm typecheck` passou; `pnpm test` passou 63/63 incluindo build e dry-run. A execução GitHub Actions da `main` para `27db890` também concluiu com sucesso. O verificador da cota está instalado no cron e o segredo é mantido somente no Worker. A última verificação observada (19:45 UTC) registrou `subscriptions_request_failed` e `until=0`; sem prova fresca, a rota autenticada de sincronização permanece fechada (503) até uma execução do cron confirmar Workers Free e margem agregada suficiente. O cron tentará novamente sem renovação manual. Não foi adicionado cron, banco, serviço pago ou recurso novo. A entrega dos arquivos QR foi deixada para quando o proprietário voltar a solicitá-la.

## Manual do Jogador V4 · Fase 03 · 11/12/2026 · local

Arcade Moderno, Minha trajetória e rebalanceamento incremental de XP pela migration 0041. [Relatório](RELATORIO-FASE03.md) · [Relatório final](RELATORIO-FINAL-V4.md) · [Publicação](CHECKLIST-DEPLOY-V4.md)

## Manual do Jogador V4 · Fase 02 · 11/12/2026 · local

QR da credencial, presença, Player Lobby, Final Score, XP e Hall dos Clássicos usam a migration incremental 0040. Sem publicação remota. [Relatório](RELATORIO-FASE02.md) · [Handoff](HANDOFF-FASE03.md)

## Manual do Jogador V4 · Fase 01 · 11/12/2026 · local

Sorteio igualitário, indicações elegíveis, ciclos independentes, admissão auditada, ausências administrativas e atualização de Identidade desbloqueada. A migration 0039 preserva os dados históricos e foi validada localmente. A implementação usa os recursos existentes e aguarda validação de franquia e implantação futura. [Diretrizes](DIRETRIZES-V4.md) · [Relatório](RELATORIO-FASE01.md) · [Handoff](HANDOFF-FASE02.md)

## Credencial de perfil · 10/12/2026 · publicada

O perfil exibe número permanente, mês/ano de ingresso, progresso de XP dentro do nível e até cinco conquistas desbloqueadas. O resumo autenticado existente carrega a credencial e as conquistas no mesmo lote D1, priorizando destaques e depois os desbloqueios recentes. A migração tem uma atribuição por integrante ativo e uma única escrita extra na primeira aprovação. A atualização pontual de três fotos usa os registros privados de mídia do D1 dedicado. Nenhum novo recurso Cloudflare, serviço pago ou API externa foi introduzido. O cartão mantém as preferências de movimento, o editor de perfil e as seções existentes.

A credencial estreou no Worker `f5a5b1e9-4a81-4533-8c91-c0d8dbf20d1c`. As miniaturas de conquistas usam fundo transparente. O brasão fornecido pelo proprietário é um WebP transparente servido pelos Static Assets existentes, com o nível renderizado por cima a partir da progressão. O lote de fotos confirmou três vínculos privados conferidos por propriedade e conteúdo. As migrations `0037` e `0038` atribuem números e normalizam datas ISO de cadastros históricos. O painel confirmou Workers Free e consumo abaixo de 70% nos medidores de requisições, leituras, escritas e armazenamento do D1 antes da publicação.

## Experiência V2 · 10/12/2026 · local

A branch `codex/experience-v2` aplica a marca oficial, refina as telas mobile e descontinua o editor de personagens preservando registros históricos. O build local elimina o pacote de sprites e mantém os fluxos privados, os cinco temas e a progressão. A aba Votações, o perfil compacto e os filtros com rodapé fixo estão disponíveis no build local. Nenhum serviço ou recurso remoto foi criado. Medições e escopo de validação em [Experiência V2](EXPERIENCE_V2_REPORT.md).

## Correção geral das mídias do catálogo · 07/12/2026 · local, pendente de publicação

As causas dos jogos informados são tratadas no resolvedor comum: a busca agora usa uma plataforma de console reconhecida mesmo quando a IGDB lista PC/Linux antes (caso Golden Axe), reconhece C64 e normaliza apóstrofos (caso Flimbo’s Quest), sem exceções manuais por título. O acervo já solicita em lote os metadados IGDB de jogos sem capa; Tobal 2 (IGDB 1662) tem capa oficial `co2u6p`, e a fixture do navegador confirma a exibição dessa URL.

A revisão 5 invalida metadados negativos antigos em L1/IndexedDB, L2/Cache API e L3/D1. O service worker passa de cache estático v3 para v4 e elimina bundles antigos na ativação. O IndexedDB fecha conexões em `versionchange`; uma leitura local que não responde em até dois segundos cede lugar à consulta autenticada, sem prender a ficha em “Carregando”. Nenhum serviço, dependência, banco, migration, limite, segredo ou cota foi acrescentado. A atualização revalida dados sob demanda e continua sujeita aos guards existentes de IGDB, YouTube e D1.

`pnpm typecheck` aprovado; `pnpm test` passou 48/48, incluindo build. Os testes Chromium direcionados de cache, capas, vídeo e service worker passaram 28/28. Publicação e verificação real dos três jogos aguardam a checagem atual da franquia agregada e a reconexão do Wrangler. Nenhum segredo foi adicionado ao repositório.

## YouTube automático · 07/12/2026 · publicado e testado com vídeos reais

YouTube Data API v3 ativada pelo proprietário no projeto dedicado `clube-dos-gamers`. Chave dedicada restrita à API e armazenada como segredo do Worker. Os quatro bindings de verificação/orçamento estão configurados: até 20 buscas e 100 unidades/dia, com verificação válida até **08/12/2026, 15:29:37 (America/Sao_Paulo)**. Renovar somente após nova conferência oficial e dos painéis; nenhuma renovação automática, cobrança, upgrade ou crédito promocional usado como prova de franquia. A ficha informa quando configuração/orçamento suspende a busca.

Publicado no Worker dedicado, versão `9833f1fb-443d-44b2-85c2-46c09ab18278`. Revisão 4 de IndexedDB/L2/L3 invalida fichas negativas anteriores. A busca examina 25 resultados na mesma chamada, mantém título/ano/plataforma obrigatórios e rejeita subtítulos adicionais; regressão cobre Battletoads & Double Dragon. `videos.list` reconfere o título e gameplay. Apenas PLAYING confirma reprodução; carregar iframe não cancela mais o timeout.

Validação autenticada real em viewport 390×844: Battletoads Mega Drive (262942), Super Mario World (1070), Super Mario 64 (1074) e God of War/PS2 (549) carregaram banner IGDB, capa original, miniatura YouTube e reproduziram vídeo com tempo avançando, `paused=false` e `readyState=4`. Battletoads recebeu gameplay pela busca automática; os demais, pela associação IGDB validada no YouTube. IDs e tempos em CATALOG_MEDIA_AUDIT.md. Sem iframe antes do clique; player 16:9 sem overflow. Emulação não substitui aparelho físico.

Typecheck, build, 48 testes e 22 cenários Chromium de vídeo/cache aprovados. Módulo publicado da ficha idêntico ao build. Home 200; três APIs privadas com 401/private/no-store sem sessão. Antes de publicar: Workers Free, 1.166/100.000 requisições e 148/200.000 eventos; D1 agregado 1,04M/5M leituras, 1,3k/100k escritas, 25,06 MB/5 GB. Google confirmou 100 buscas e 10.000 consultas/dia, inicialmente sem consumo. Após os testes, D1 registrou reservas de 4 buscas/7 unidades, incluindo duas buscas diretas de auditoria reservadas antes da rede. Nenhuma migration, dependência ou recurso novo.

## Correção urgente das mídias · 07/12/2026 · publicada

Corrigido `game_type.name` para `game_type.type`: o campo inexistente causava HTTP 400 na IGDB e acionava a ficha básica sem banner/vídeo. Também removida a ficha vazia fabricada quando somente dados pessoais chegavam antes dos metadados. Publicado no Worker dedicado, versão `1a128667-5e7d-44bd-a8bd-1a4a0eeb301c`. Sem migration, integração nova ou aumento de chamadas; reaproveita a consulta existente.

Typecheck, build, 48 testes de projeto e três cenários Chromium direcionados passaram. Teste de regressão rejeita o campo inválido. Validação autenticada real confirmou Super Mario World com banner carregado 1280×720, capa, thumbnail e botão Gameplay; a tentativa de reprodução do iframe terminou em timeout neste ambiente, portanto reprodução efetiva não foi homologada. Battletoads Mega Drive (IGDB 262942) retornou banner oficial ar44o5 e capa, mas nenhum vídeo na IGDB. Não se inventou vídeo nem se restaurou exceção manual. Busca complementar YouTube continua pendente de ativação/chave.

Painel pré-publicação confirmou Workers Free, 1.063/100.000 requisições, 142/200.000 eventos e D1 agregado com 953,32 mil/5 milhões de leituras, 1,24 mil/100 mil escritas, 25,06 MB/5 GB. Nenhum recurso ou serviço pago acrescentado. A validação anterior apenas com fixtures não detectou o campo inválido; agora há regressão e conferência com resposta real.

## Publicação das fichas e mídias · 07/12/2026 · online para teste

Código `a7024ae` enviado à branch `codex/aplicativo-android` do repositório oficial e publicado no Worker dedicado `clube-dos-gamers`, versão `3551e2d7-55c7-4a8b-a80a-9925354d9e89`, no domínio oficial. Migration aditiva `0036_catalog_media_cache.sql` aplicada no D1 existente; Wrangler confirmou zero pendências. Backup prévio privado em `.local/performance-backups/pre-0036-catalog-media.sql`, fora do Git. Nenhum recurso ou plano novo.

Plano Workers Free confirmado no painel antes da publicação: 966/100.000 requisições e 140/200.000 eventos no dia; D1 agregado com 877,37 mil/5 milhões de linhas lidas, 1,19 mil/100 mil escritas e 25,04 MB/5 GB, com 10/10 bancos existentes. A API de assinaturas recebeu 403 por falta de billing:read, resolvido pela leitura do painel. As novas operações opcionais permanecem bloqueadas pelos guards de configuração não habilitados nesta publicação; a resolução complementar, persistência L3 e busca YouTube não foram ativadas. Os metadados e vídeos recebidos pela consulta IGDB existente, a interface e o cache local/edge estão publicados. A chave YouTube permanece ausente.

Typecheck, build e 48 testes passaram nesta rodada. A home, o manifesto, o service worker e os módulos JS/CSS da ficha e catálogo responderam 200; os oito arquivos verificados coincidiram byte a byte com o build local, e a home referenciou o bundle novo. CSP confirmou youtube-nocookie.com. `/api/me`, `/api/posts` e a ficha IGDB responderam 401 com private/no-store sem sessão. As rodadas locais anteriores de navegador estão registradas abaixo; teste autenticado no celular físico aguarda o integrante. O PDF local de capturas em output/ não foi versionado.

## Gameplay prioritário do YouTube · 07/12/2026 · aguardando ativação da API

O resolvedor local prioriza gameplay e pesquisa no YouTube mesmo quando a IGDB fornece apenas trailer. Trailer válido permanece como alternativa. O cache público passa à revisão 3 para invalidar seleções antigas. Teste novo confirma descoberta e validação de gameplay com trailer IGDB presente. Typecheck, build, 48 testes de projeto e 17 cenários Chromium passaram. O impacto continua limitado por reservas atômicas e pelos gates da política de custo zero.

O navegador autenticado confirmou o projeto Google Cloud dedicado Clube dos Gamers (`clube-dos-gamers`), com YouTube Data API v3 ainda desativada. A página exige aceite dos termos do produto; ativação e criação da chave aguardam ação do proprietário. Nenhuma mudança remota foi realizada; não há gameplay novo publicado nesta etapa. Não se usaram créditos promocionais como franquia gratuita comprovada.

## Resolvedor e cache de mídia IGDB · 07/12/2026 · local

Implementados resolvedor genérico de banner e vídeos, remoção de capa/blur no banner e da exceção Battletoads, miniatura YouTube, iframe após clique com alternativa validada, IndexedDB schema 2, L2 versionado e persistência pública L3 em D1 com lease, LRU e backoff. Migration aditiva 0036 validada somente em banco efêmero de teste. Nenhum deploy, alteração de segredo ou recurso remoto.

Novas operações opcionais bloqueadas sem comprovação de franquias e reserva de orçamento, conforme ZERO_COST_POLICY.md. A configuração de produção foi lida apenas pelos nomes dos segredos: `YOUTUBE_API_KEY` ausente; credenciais IGDB existem em produção, mas não no ambiente local. A IGDB preexistente permanece independente do fallback YouTube. Impacto e parâmetros em docs/GAME_PROVIDERS.md.

Typecheck, build local e 47 testes passaram; Chromium direcionado 31/31 e WebKit 17/17. O conjunto de 20 identidades utiliza provedores simulados, não mídia real: os testes confirmaram seleção, validação simulada, cache compartilhado e 42 pedidos externos simulados evitados em 20 releituras. Metas de autenticidade e cobertura real ainda não homologadas. Medições, método, limites e pendências em docs/CATALOG_MEDIA_AUDIT.md. Esta seção substitui, para a versão local, os fallbacks de capa/vídeo descritos nas publicações anteriores abaixo.

## Recuperação de mídia da ficha · 07/12/2026 · publicada

A ficha tenta arte promocional, captura e capa disponíveis, inclusive quando falha uma imagem de fundo. Se a capa falhar, usa arte do próprio jogo quando houver. As fichas antigas permitem Atualizar mídia por solicitação individual, reaproveitando o cache e o limitador existentes. A IGDB tem prioridade para vídeos. Battletoads (Mega Drive, 1993) tem um gameplay do YouTube conferido como alternativa. Outras fichas sem vídeo conferido oferecem uma busca manual. O player só abre após toque. A solução não adiciona API de busca, provisionamento ou serviço pago.

Worker `clube-dos-gamers` publicado na versão `9d089f3f-ffde-48fb-a894-b62918ad4e37`. Workers Free com 463/100.000 requisições e 98/200.000 eventos no dia. D1 agregado com 533,03 mil/5 milhões de linhas lidas, 762/100 mil escritas e 25,04 MB/5 GB. Typecheck, build, 36 testes de projeto, 15 cenários Chromium e 7 WebKit passaram. O YouTube confirmou a incorporação do vídeo de Battletoads por metadados. O domínio serviu o módulo novo e manteve a ficha privada sem autenticação. Reprodução em aparelho físico pendente.

## Ficha IGDB e vídeo sob demanda · 07/12/2026 · publicada

A ficha IGDB usa uma arte de fundo, hierarquia compacta para capa e título, etiquetas de plataforma e gênero, ações em duas colunas e blocos separados para progresso e nota pessoal. A prévia de trailer ou gameplay ocupa toda a largura em 16:9 e usa a captura ou arte da própria ficha. O YouTube recebe o pedido do iframe somente após a interação. A seção fica ausente quando a IGDB não fornece um vídeo identificável. Sair da ficha, trocar de jogo ou perder a conexão desmonta o player.

A consulta detalhada existente passou a incluir os campos de vídeo, com a mesma deduplicação, cache e reserva de franquia da IGDB. Fichas em cache recebem o campo na renovação habitual. Explorar não solicita os campos nem carrega os recursos da ficha. O vídeo é entregue pelo YouTube diretamente ao navegador, sem API faturável, chamadas adicionais ao Worker, operações extras no D1 ou recurso provisionado. Compatível com ZERO_COST_POLICY.md.

Os testes locais simulam IGDB, imagens e YouTube. A matriz visual cobre 320, 390, 768 e 1440 px nos cinco temas em claro e escuro. As capturas de teste ficam em `.local/screenshots/chromium/game-detail/` e `.local/screenshots/mobile-webkit/game-detail/`. A reprodução com vídeos reais e a homologação em aparelho físico permanecem pendentes.

Publicado com os cards do catálogo no Worker dedicado `clube-dos-gamers`, versão `eb8ed42b-39ca-4b4f-a3c9-a6cc80b14bae`. O painel confirmou Workers Free com 438/100.000 requisições e 96/200.000 eventos no dia. D1 agregado: 513,39 mil/5 milhões de linhas lidas, 756/100 mil escritas e 25,04 MB/5 GB. O banco atual foi reaproveitado sem migração. O domínio oficial entregou os módulos da ficha e do catálogo idênticos ao build local e a política de conteúdo já permite o iframe do YouTube em modo de privacidade aprimorada. Sessão e catálogo responderam 401 com `private, no-store` sem autenticação.

## Cards do catálogo IGDB · 07/12/2026 · publicada com a ficha

Explorar usa cards com capa 3:4 até as bordas, nota dos usuários da IGDB convertida para 0–10 quando fornecida, Favoritar/Salvar sobrepostos em controles de 44 px e título Inter semibold em até duas linhas. Plataforma e gênero reaproveitam os metadados recebidos. Progresso e vínculo ao clube ficam no corpo, sem disputar espaço com os controles. A indicação conserva o componente existente, com ícone e o texto “Indicar para votação”, remoção, substituição das três indicações e identificação de jogos já indicados. Skeletons seguem a geometria; o CSS fica restrito à grade e aos cards do catálogo. Ficha, similares, acervo e demais superfícies mantêm seu visual.

Impacto nas franquias: nenhuma nova consulta de API, chamada individual por card, integração ou operação de D1. Capas, cache e endpoints existentes são reaproveitados. O acréscimo de recurso estático é o CSS assíncrono do catálogo, 6,23 kB (1,68 kB gzip) no build local. Não há dependência, backend, migration, recurso de infraestrutura ou serviço novo. Compatível com ZERO_COST_POLICY.md.

Typecheck, build local com dry-run e os 36 testes de projeto passaram. Os 13 cenários novos e 13 regressões de cache, ficha, Clube e acervo passaram em Chromium e WebKit. Na rodada ampla do WebKit, duas verificações de favorito fora do catálogo falharam e passaram na repetição isolada dos cinco cenários de ficha/acervo, sem alterar essas telas ou seus testes. A matriz cobre 320, 375, 390, 430, 768 e 1440 px nos cinco temas em claro e escuro; contraste de título, metadados, etiquetas e indicação é de pelo menos 4,5:1. Também foram verificados erro, carregamento, capas ausentes, notas ausentes e zero, títulos longos, estados de indicação, foco, movimento reduzido, filtros, ordenação, páginas, retorno à rolagem e navegação offline. Os cards não fizeram consultas individuais de ficha. Capturas comparativas com dados simulados e capas ilustrativas em `.local/screenshots/catalog-before-*`, `catalog-after-*` e `catalog-cards-{before,after}-*.png`; WebKit em `.local/screenshots/mobile-webkit/`. Emulação não substitui teste em aparelho físico.

## Capas do Clube e cards do acervo · 04/12/2026 · publicada

A central Clube mostra capa, título, plataforma e ano do jogo do mês com os dados do ciclo existente. No Acervo do perfil, título e progresso ficam sobre a capa, Favoritar e Salvar ocupam controles de 44 px no canto e a nota pessoal abre um diálogo com estrelas de 44 px. O foco retorna ao botão de origem também no WebKit. Os cards não oferecem mais adicionar a lista nem compartilhar. O acesso às listas permanece no cabeçalho.

Quero jogar e os demais filtros reaproveitam capas da primeira página de Todos e do cache público local quando a resposta não traz metadados. O cenário com metadados ausentes confirmou zero novas consultas ao catálogo pelo navegador. A miniatura mensal pode carregar a imagem na CDN existente, com cache e fallback autenticado já implementados. Não há novo serviço, dependência, integração, migration ou recurso, em conformidade com ZERO_COST_POLICY.md.

Typecheck, build e os 36 testes de projeto passaram. Seis cenários direcionados passaram no Chromium e oito no WebKit, cobrindo 320, 390 e 1280 px, capas entre filtros, paginação, persistência, falhas de gravação, foco e a ficha existente. O contraste do rodapé foi medido em pelo menos 4,5:1 nos cinco temas em claro e escuro; a sobreposição preserva texto branco. Capturas com dados fictícios em `.local/screenshots/collection-covers-*.png` e `club-cover-*.png`. Homologação em celular físico pendente.

Antes da publicação, o painel autenticado confirmou Workers Free, 1.134/100.000 requisições e 160/200.000 eventos no dia. D1 agregado: 1,1 milhão/5 milhões de linhas lidas, 1,27 mil/100 mil escritas e 25,02 MB/5 GB; 10/10 bancos existentes. Somente o Worker e o D1 dedicados atuais foram reutilizados. A consulta de assinaturas pelo conector recebeu 403 por falta de `billing:read`; o painel resolveu a verificação de plano.

O código `f07f079` foi publicado no Worker `clube-dos-gamers`, versão `9e7ce593-0cf9-493c-986c-7b4385f1273d`. Home, manifesto e service worker responderam 200; JavaScript inicial, CSS e módulos de Clube, Acervo e ações dos jogos coincidiram byte a byte com o build local. As APIs de sessão, publicações, acervo e central do clube responderam 401 sem autenticação com `private, no-store`. Os três cenários de capas e cards passaram também no domínio oficial em WebKit com iPhone emulado e dados fictícios, sem gravar dados reais. Teste do integrante no celular físico pendente.

## Tarefas recorrentes · 04/12/2026 · validado localmente com pendências

A partir de `f356547`, a interface apresenta atualização incremental no Início, seleção direta de fotos em Criar, filtros sob demanda em Memórias e ações do mês na central Clube. Perfil e Jogos ganharam destinos com rótulos visíveis. A introdução aceita três blocos e mantém o progresso anterior. Os comportamentos e os contratos estão em `docs/UX.md` e `docs/API.md`.

O contraste medido sobre o bloco renderizado ficou entre 4,87:1 e 11,53:1 nas dez combinações de tema e modo. No Game Boy claro, chegou a 9,86:1.

Typecheck e 36 testes de projeto passaram. Os sete cenários direcionados passaram em Chromium e WebKit, incluindo gesto, Memórias, falha da IGDB, seletor de fotos e recuperação de Configurações. A suíte ampla passou em Chromium desktop e Android. No WebKit, a suíte ampla falhou na asserção do tema antes da sessão (esperado Game Boy, recebido vazio). Houve também timeouts em rodadas concorrentes. A publicação aguarda a conferência atual de plano e consumo agregado: a conexão Cloudflare recusou a leitura de assinaturas por falta de billing:read.

Com dados fictícios, um gesto completo sem paginação adicional fez uma consulta a `/posts/updates`. Gestos cancelados fizeram zero. Abrir o filtro de Memórias pela primeira vez fez uma consulta a `/members`. Ampliar a foto e reabrir o filtro dentro da validade do cache reutilizaram o diretório. Cada página extra de revisões requer uma leitura se o servidor sinalizar `hasMore`. A projeção mensal verifica voto e disponibilidade do integrante dentro do lote D1 existente. A introdução agrupa gravações no D1 por bloco. Estas medições locais não quantificam linhas D1 nem uso agregado da conta. Não houve migração, serviço novo ou publicação. O seletor nativo e o gesto do navegador aguardam homologação física em iPhone e Android.

## Grade fixa no perfil · 03/12/2026 · publicada

Publicações e salvos no perfil abrem sempre na grade de três colunas. Cada item abre a publicação ao toque. A remoção do seletor é local à interface e não altera o consumo das franquias.

O commit `afce2fb` está no Worker dedicado, versão `c25d9b48-8192-4319-a0e2-d7d296257b5f`. Typecheck e 36 testes passaram. O domínio oficial entregou o JavaScript idêntico ao build local.

## Correções da revisão de qualidade · 03/12/2026 · local

O sino usa o maior ID de notificação exibido na abertura para delimitar a leitura automática e preservar avisos recebidos depois. O seletor carrega as próximas listas pelo cursor, mantendo a seleção atual. O acervo busca os totais na primeira página de Todos e os reaproveita entre filtros e páginas. Nas recomendações, a exclusão de jogos já conhecidos é consultada somente quando a solicitação de similares retorna candidatos.

A atualização automática de notificações usa uma gravação com escopo menor. Cada página extra do seletor só é lida sob demanda. Páginas e filtros do acervo sem totais e recomendações comuns poupam uma instrução D1 por consulta. A versão usa o Worker e o D1 existentes, sem migração, dependência ou serviço adicional, conforme ZERO_COST_POLICY.md.

## Revisão dos fluxos de dados · 03/12/2026 · local

| Fluxo revisado | Reaproveitamento e resultado |
|---|---|
| Introdução, perfil e recomendações | Console, gêneros, títulos preferidos, avaliações e histórico alimentam as sugestões. Editar preferências passa a atualizar as sugestões em cache. Favoritos e Quero jogar agora incluem também as preferências de jogos manuais entre os candidatos do clube. |
| Catálogo, listas e acervo | O acervo reúne as listas próprias por identidade de jogo e usa seus títulos e capas quando faltam na ficha local. No acervo é possível adicionar um jogo a uma lista. Os filtros Favoritos e Quero jogar continuam dependendo de uma escolha explícita. Cada visitante de uma lista compartilhada vê suas próprias marcações. |
| Home, jogos do mês, votação e jornada | Home e Clube consultam o ciclo atual. Participação e notas alimentam o histórico e a retrospectiva. A edição da participação na ficha agora também atualiza acervo e recomendações em cache. O voto mensal tem significado próprio. |
| Feed, publicações salvas, encontros e memórias | O perfil filtra publicações por autor. Memórias e álbuns usam fotos das publicações com seus vínculos a jogos e encontros. O calendário deriva datas de encontros e votações. A confirmação do encontro atualiza seu calendário em cache. |
| Conta, aparência, notificações e administração | Preferências visuais são vinculadas à conta, notificações ao destinatário e operações administrativas ao papel autorizado. Esses dados mantêm seus usos específicos. |

A primeira página de listas próprias usa a mesma chave de cache no perfil, no seletor e na página de listas. O ganho se aplica dentro da validade do cache da sessão. As consultas do acervo passam a ler também os itens das listas do membro para montar página e totais. O detalhe de uma lista consulta as preferências do visitante no mesmo lote D1. Não há migração, gravação derivada, chamada externa ou serviço novo. O consumo de leitura depende do tamanho das listas e deve ser medido antes da publicação conforme ZERO_COST_POLICY.md.

## Leitura ao abrir notificações · 03/12/2026 · local

Ao carregar a página com notificações não lidas, a interface marca a leitura e atualiza o sino após confirmação. Uma falha mantém o indicador e permite marcação manual. O limite por ID aplicado à leitura automática está descrito na revisão de qualidade acima.

## Cards do catálogo e acervo · 03/12/2026 · local

Favoritar e Salvar ficam imediatamente abaixo das capas, em duas áreas de toque de pelo menos 44 px. Os cards têm espaçamento e borda discretos, títulos em até duas linhas e duas colunas em telas de até 600 px. Cores selecionadas e reversão após erro usam os controles existentes. A alteração não adiciona consultas, recursos ou consumo de franquias, em conformidade com ZERO_COST_POLICY.md. Typecheck, 35 testes e o cenário de navegador de persistência de favoritos e avaliações após recarga passaram.

## Posição das listas no perfil · 03/12/2026 · local

O acesso a Listas de jogos fica junto do título Meu acervo, dentro da aba Acervo do próprio perfil. Foi removido o atalho solto abaixo das abas e o acesso duplicado no rodapé do acervo. Usa o estilo discreto existente, sem novo destaque visual, chamadas, dependências ou impacto nas franquias. Validação: `pnpm typecheck`, `pnpm test` (35/35) e `git diff --check`.

## Destaque das ações dos jogos · 03/12/2026 · publicada

Salvar selecionado fica amarelo e Favoritar selecionado fica rosa, tanto nos ícones abaixo das capas quanto na ficha. As estrelas avaliadas ficam amarelas com contorno escuro. As cores independem do tema, preservando desmarcação e reversão após erro. Alteração somente na interface, sem chamadas adicionais, serviços, dependências ou aumento do consumo das franquias; compatível com ZERO_COST_POLICY.md. Validação local: `pnpm typecheck`, `pnpm test` (35/35) e cenários de navegador em 390 e 1280 px, incluindo seleção, recarga, desmarcação e falha ao salvar. O código `6efb6e9` foi enviado à branch `codex/aplicativo-android` e publicado no Worker dedicado, versão `5c8ca4ce-897a-40c9-9df3-ae926217eca3`. O domínio oficial respondeu 200 na home e no CSS, idêntico ao build local; `/api/me` e `/api/posts` responderam 401 sem sessão.

## Ficha de jogo: biblioteca pessoal e contexto do Clube · 03/12/2026 · publicada

A ficha tem cabeçalho compacto, ações com rótulos e estados selecionados, progresso em seletor e estrelas pessoais antes dos conteúdos secundários. O jogo do mês mostra progresso e nota separados com atalho para a participação, sem migrar ou sobrescrever dados. A consulta autenticada existente `/cycles/current` é reaproveitada pelo cache de 60 segundos: uma leitura adicional por janela de cache, sem integração, serviço, dependência ou cobrança nova. Backend e banco permanecem iguais. A lista completa de plataformas pode ser aberta pelo cabeçalho; não há datas por plataforma no contrato para determinar as originais.

Notas resumidas e sinopse com prévia precedem a indicação e as resenhas. Conteúdo da IGDB é identificado como idioma original; temas conhecidos são traduzidos localmente. O aviso de ficha parcial explica quais detalhes podem faltar. Contadores têm singular e plural e o feed de resenhas tem mensagem própria. O formulário sugere a nota pessoal para uma nova resenha, preserva a nota de uma resenha editada e explica a independência entre os registros, com o mesmo controle visual de estrelas. Não usa tradução externa.

Validação: `pnpm typecheck`, `pnpm test` (35/35) e dez cenários direcionados em WebKit passaram, cobrindo cache, falhas da IGDB/CDN, acesso à lista de plataformas, contexto mensal, reversão de progresso após erro e envio de nota na resenha em 390 e 1280 px. Capturas locais em `.local/game-ux-*.png`. Os seletores dos testes existentes foram atualizados. O código `87af50d` foi enviado à branch `codex/aplicativo-android` e publicado no Worker dedicado, versão `9812260f-313e-4942-8d0c-b99c5a3565f3`, mantendo recursos e plano Free já conferidos nesta sessão. JavaScript e CSS do domínio conferem byte a byte com o build local. Manifesto e service worker retornaram 200 e as APIs privadas retornaram 401 sem sessão. Os dois cenários da ficha em 390 e 1280 px passaram também no domínio oficial com API simulada, sem alterar dados reais. Validação em iPhone físico pendente.

## Abertura com pixels e giro em cascata · 03/12/2026 · publicada

O código `4526f83` foi enviado à branch `codex/aplicativo-android` e publicado no Worker dedicado, versão `b2e51bd7-2507-4075-84a5-8d4147ad4471`. O domínio oficial entrega JavaScript e CSS idênticos ao build local. Manifesto e service worker responderam HTTP 200; `/api/me` e `/api/posts` responderam HTTP 401 com `private, no-store`. Os três cenários de montagem, espiral após a montagem e movimento reduzido passaram também no domínio oficial em WebKit/iPhone emulado, com sessão simulada e sem alterar dados reais.

Validação da publicação: TypeScript e 35 testes locais passaram. Os 12 cenários direcionados WebKit passaram, incluindo montagem antes do giro, movimento reduzido do sistema e do Clube, retomada do personagem, pulsos em toques repetidos, cores e reversão de Curtir e Salvar após recusa da API. As suítes que simulam a sessão bloqueiam o service worker para manter a interceptação. O painel confirmou Workers Free, banco dedicado existente e leituras/escritas D1 agregadas abaixo de 70% das franquias. O dry-run de produção confirmou os bindings existentes. Nenhum recurso, migration ou serviço novo acompanha a publicação.

Sequência ajustada: os pixels primeiro montam o controle sem rotação. Só após a montagem, o giro abre os pixels em uma espiral circular, com atraso radial de até 260 ms, e recompõe o controle ao fim de cada volta. A prévia foi atualizada; a validação desta versão em iPhone físico continua pendente.

A abertura monta o controle a partir de pixels dispersos e anima cada pixel ao redor do centro durante o giro. O texto visível de carregamento foi removido; o status permanece nomeado para leitores de tela. A resposta da sessão encerra a abertura imediatamente, sem duração mínima. Movimento reduzido do iOS ou do Clube apresenta a silhueta completa e estática. A implementação usa HTML e CSS locais, sem biblioteca, API, serviço ou consumo adicional das franquias compartilhadas. As coordenadas são geradas em CSS externo para preservar a CSP existente.

Validação local: `pnpm typecheck`, `pnpm test` (35/35), gerador com `--check` e `git diff --check` passaram. Quatro cenários direcionados passaram em WebKit com iPhone emulado, medindo montagem, rotação e atraso entre colunas, movimento reduzido do sistema e do Clube e saída após sessão atrasada. Prévia em `.local/startup-preview/clube-dos-gamers-motion.webm`. Esta animação nova ainda não foi testada em iPhone físico. A confirmação anterior do proprietário no iOS 26, Safari e Tela de Início se refere à animação publicada: os três sintomas anteriores desapareceram ao desligar Reduzir Movimento do sistema.

## Microinterações do feed no iPhone · 03/12/2026

O código `855be47` foi publicado no Worker `576a63fe-49ca-4c42-92b5-007123c19bad`. Curtir fica rosa-escuro e Salvar fica verde quando ativos, com pulso no ícone ao tocar. O estado selecionado conserva as cores com movimento reduzido. Quatro cenários passaram no domínio oficial em WebKit com iPhone emulado e dados de teste, cobrindo a abertura, o avatar, os botões e a reversão de curtida recusada. Typecheck e 35 testes de backend passaram. A publicação não altera APIs, banco ou serviços.

## Tela de abertura e personagem no celular · 03/12/2026

O domínio oficial serve o código `a3860c8`, na versão do Worker `d854629c-ca61-4baf-9613-7a919d8b7b39`. O controle é desenhado no HTML e gira até a verificação de sessão. O personagem se anima no perfil e no cabeçalho após a primeira leitura do feed. As animações respeitam movimento reduzido. A publicação usa os recursos existentes e o consumo diário de Workers e D1 estava abaixo de 70%. Typecheck, 35 testes de backend e dois cenários de navegador passaram. Os dois cenários foram repetidos no domínio oficial em Pixel 7 emulado, com respostas de teste para a API.

## Ícone de ajuda do XP · 03/12/2026

O ícone tem uma área própria ao lado do texto de progresso, acima da barra de XP. O código `80298b4` foi publicado no Worker `e5672de1-9a89-4b92-bcef-f25aee4a125a`, com o Worker e banco dedicados existentes. Typecheck, 35 testes de backend e checagens do perfil de 320 a 1280 px passaram. O teste de posicionamento e abertura do guia passou também no domínio oficial com dados de teste.

## Revisão e publicação da Evolução 10 · 03/12/2026

O código `f4b4ca8` da branch `codex/aplicativo-android` foi publicado na versão do Worker `0326d70a-996d-4067-a420-4a532f13e017`. O D1 dedicado recebeu as migrations 0033 e 0034 e está sem pendências. O painel confirmou Workers Free, requisições e operações D1 abaixo de 70% das franquias, e foi registrado um ponto de recuperação antes da mudança.

O feed tem prioridade sobre o jogo do mês, recupera erros de primeira leitura e o perfil próprio reaproveita dados da sessão. O cartão traz cinco abas com ícones, engrenagem no topo e animação no avatar em destaque. Os temas preservam a escolha confirmada. A paginação cancela respostas de filtros antigos. Há 100 níveis e XP por ações confirmadas, com deduplicação por bytes para novas fotos sem legenda e respeito à pausa da Jornada no D1. Detalhes no [relatório de progressão](../PROGRESSION_V3.md) e em [Performance](PERFORMANCE.md).

Typecheck, build, 35 testes de backend e auditoria de dependências passaram. A suíte de navegador aprovou 16 cenários na rodada consolidada. O cenário de troca de filtro passou na repetição direcionada após corrigir um seletor ambíguo do teste. Os bundles publicados da aplicação e do cartão coincidiram com o build local. O domínio retornou HTTP 200 para o manifesto e o service worker, e HTTP 401 para as rotas privadas consultadas sem sessão. A interface publicada foi conferida em Pixel 7 emulado, com dados de teste no feed e no perfil. O teste com uma sessão real em aparelho físico permanece pendente.

## Evolução 10 · 03/12/2026

Evolução 10 online para homologação no domínio oficial. Código em `c77eb66` na branch `codex/aplicativo-android`. Worker dedicado na versão `09807313-f27b-496c-b1e5-4e1a17f98c09`. Migrations 0031 e 0032 aplicadas ao D1 dedicado e lista remota sem pendências. Favoritos e Quero jogar incluem jogos manuais, e a grade gera miniaturas em memória. Typecheck, build, 33 testes de backend e verificações direcionadas de navegador aprovados. O domínio entregou o JavaScript do build local e rejeitou consultas privadas sem sessão. O plano Workers Free e o consumo abaixo de 70% foram conferidos no painel antes da publicação. Detalhes no [relatório da evolução](../EVOLUCAO_10.md).

## Administração do proprietário · 02/12/2026

Somente uma sessão ativa com o e-mail verificado do proprietário cadastrado recebe acesso administrativo no servidor. A migration `0030_owner_admin.sql` ajusta os papéis persistidos e impede que o primeiro novo cadastro receba administração. O perfil do proprietário tem atalho para Administração. A lista permite remover e restaurar o acesso de outros integrantes; remover bloqueia a conta e revoga suas sessões. O convite abre o aplicativo de email do proprietário com o link oficial, sem serviço de envio adicional. O cadastro pelo Google permanece aberto. A alteração usa somente Worker e D1 existentes; não acrescenta integração, plano ou consumo faturável. Validação local: `pnpm typecheck` e `pnpm test`.

Publicado no domínio oficial após aplicar a migration 0030 ao D1 dedicado. Worker versão `2967583b-e8bc-46bf-9ca5-ddc28faf074e`; Wrangler confirmou zero migrations pendentes. A home, provedores e bundle administrativo responderam HTTP 200; `/api/me` e `/api/admin/members` responderam HTTP 401 sem sessão. O registro do proprietário permanece ativo, com email verificado e papel administrativo. Não foi realizado teste com sessão autenticada no domínio.

## Performance V2 · 02/12/2026

Home preservada entre abas, cache por categoria e filtro, perfil secundário sob demanda, retratos estáticos e consultas D1 consolidadas. O percurso móvel simulado passou de 21 para 10 chamadas e mediana de retorno quente de 761 para 377 ms. As metas de 200 ms de navegação e 500 ms de abertura quente móvel continuam sem atingir a referência nesta amostra. Relatório completo em [AUDITORIA_PERFORMANCE_V2.md](../AUDITORIA_PERFORMANCE_V2.md). Typecheck, build, 38 testes de backend, suíte completa de 13 testes de navegador, três verificações finais de cache/navegação e WebKit móvel passaram. Plano Workers Free e franquias D1 foram conferidos no painel, sem recurso novo ou migration. Commit `3dd66af` enviado à branch `codex/aplicativo-android`; Worker publicado na versão `be7f15f7-b59d-4a5c-b2da-10fcc815d267`. Home, manifesto e service worker responderam 200, bundle comparado byte a byte com o build local, APIs privadas responderam 401 sem sessão. A homologação em aparelho físico permanece pendente.

## Acesso aberto pelo Google · 02/12/2026

O cadastro com Google está aberto a qualquer conta Google, sem convite ou aprovação manual. Novos integrantes são ativados no primeiro cadastro; integrantes que estavam pendentes também foram ativados. O cadastro por senha continua desabilitado em produção, e o login por senha de contas existentes permanece. A administração ainda pode bloquear contas. O callback OAuth e o vínculo a uma conta local exigem e-mail verificado pelo Google.

A migration `0029_open_membership.sql` remove os gatilhos de convite, substitui o gatilho de cadastro e ativa membros pendentes. As rotas e telas de convite de acesso foram removidas; convites de desafios são independentes. A produção segue usando o Worker e D1 existentes, sem serviço, plano, dependência ou recurso pago adicional; novos integrantes compartilham as franquias existentes.

`pnpm typecheck` passou e `pnpm test` passou com 38/38 testes. A migration foi aplicada ao D1 de produção e Wrangler confirmou zero migrations pendentes. O commit `92feb51` foi enviado à branch `codex/aplicativo-android`. O Worker `clube-dos-gamers` está publicado no domínio oficial na versão `818c6f7a-0f9d-4e35-87f6-4d619e740bec`. Smoke tests confirmaram Google habilitado, `emailSignup: false`, `/api/register` rejeitando cadastro por senha (404) e `/api/google` iniciando o fluxo OAuth com o callback oficial. O login com uma conta real não foi concluído neste smoke test.

## Reações em publicações · 02/12/2026

Removidos das publicações o seletor, os endpoints e os campos de reações temáticas. Curtidas, comentários e reações em comentários continuam disponíveis. Nenhuma tabela, reação histórica ou migration foi removida; as leituras do feed deixaram de consultar a tabela de reações a posts. Testes de API e navegador atualizados.

O commit `ce73d29` foi enviado à `main` e publicado no Worker `clube-dos-gamers`, versão `2db64c8a-8330-4eb1-8241-1e11baed729a`, no domínio oficial. Home, bundle, manifest e service worker responderam HTTP 200; os bytes do bundle publicado conferem com o build local. O feed sem sessão continua HTTP 401 com `private, no-store`. Não houve migration nem recurso adicional.

## Evolução 09 · Experiência social · 02/12/2026

A Home mostra o jogo do mês compacto imediatamente antes do feed. Criar abre o compositor. A central reúne encontro do mês, indicação, votação, sorteio, integrantes, calendário, memórias e desafios. As fichas de jogos usam um estado de indicações compartilhado, seletor de progresso e menu de compartilhamento. Os cinco temas preservam a identidade pixel art.

Chrono Trigger foi associado a dezembro de 2026 pela migration `0028_social_experience.sql`, com o ciclo 1, jogo 1 e progresso preservados. O cron existente recupera sorteios vencidos com gravação idempotente. O D1 dedicado tem zero migrations pendentes. Continuam em uso Workers Free e os recursos existentes, com franquias agregadas conferidas antes da publicação.

Typecheck, build, 38 testes Node/D1 e 36 verificações Playwright passaram. A Home e a central foram conferidas no domínio oficial com sessão ativa. A versão publicada do Worker é `00e32bd5-cdeb-4ff2-9e9c-025b9fde1b6a`. Ver [Evolução 09](EVOLUTION09.md) para validação, performance e publicação.

## UI Cleanup — Simplificação e Refinamento · 01/12/2026

O perfil reúne identidade, indicadores, vitrine de até seis conquistas, acesso compacto aos temas e ações de edição. Criar oferece publicação, foto, avaliação e desafio. Diário Gamer e Retrospectiva saíram do frontend. As sessões compartilhadas já associadas a desafios continuam acessíveis no detalhe do desafio, pelos endpoints autorizados existentes. Nenhuma migration acompanha esta entrega.

Validação local: `pnpm typecheck`, `pnpm themes:check`, `pnpm test` (35/35), `pnpm test:ui` (11/11 em Chromium desktop e móvel Android emulado) e fluxo principal em WebKit/iPhone emulado. Capturas comparativas estão em `.local/ui-cleanup/`. Aparelhos físicos não foram homologados.

## Correção pontual do Jogo do Mês · 01/12/2026

A causa da regressão era o card dentro de `HomeHighlights`, abaixo das publicações e condicionado à interseção com o fim do feed. O `CurrentGame` agora carrega isoladamente antes das publicações, mostra progresso/nota do integrante, atualiza o ciclo em segundo plano e também aparece na seção Clube. `/cycles/current` mantém o ciclo mais recente cujo mês já começou em Brasília até a administração registrar o próximo; o card muda para esse novo ciclo sem fixar um título no frontend.

A leitura remota confirmou que o registro existente de Chrono Trigger (Super Nintendo, 1995) é o jogo do único ciclo registrado (`2026-11`), com um registro de participação e sem avaliações. O D1 não tinha ciclo de dezembro. A migration `0026_chrono_trigger_igdb_cover.sql` troca somente a capa em `games.details` desse registro, sem inserir jogo, ciclo, participante ou avaliação. A capa `co3plw` e o jogo IGDB ID `1802` correspondem ao cadastro de [Chrono Trigger na IGDB](https://www.igdb.com/games/chrono-trigger/); o arquivo da capa respondeu HTTP 200.

Validação da release: `pnpm typecheck`, `pnpm test` (35/35), `pnpm test:ui` (11/11 Chromium desktop, com fluxo principal também conferido em Android Chromium e WebKit/iPhone) e build Wrangler dry-run passaram. A migration foi aplicada ao D1 de produção; a conferência remota manteve 1 jogo, 1 ciclo, 1 participação e 0 avaliações. O Worker foi publicado como `fbac3d3f-ebc5-4fd9-b2df-d759bf7777cd`; domínio, JavaScript e CSS responderam HTTP 200. O endpoint autenticado `/api/cycles/current` respondeu 401 sem sessão.

## Evolução 08 · Feed First e cache · 30/11/2026

O feed agora carrega a primeira página cronológica com cursor, hidrata do IndexedDB isolado por conta e sincroniza mudanças incrementais. O Worker armazena somente a projeção pública da primeira página global por 30 segundos e acrescenta as interações depois da leitura compartilhada. Consultas salvas e outras listas pessoais não entram nesse cache. Widgets, composer, catálogo, notificações e módulos secundários são carregados sob demanda; imagens privadas validam ETag depois de autorizar o integrante. A interface mantém ações locais por publicação e restaura a rolagem da home depois que o feed hidrata.

A migration `0024_feed_performance.sql` foi aplicada ao D1 dedicado `clube-dos-gamers-prod` depois de exportar o banco para `.local/performance-backups/pre-0024.sql` (diretório ignorado pelo Git). O tamanho passou de 1.253.376 para 1.265.664 bytes; contagens antes/depois conferidas: 1 membro, 1 publicação, 1 imagem e 1 jogo. Não havia outras migrations pendentes. O plano de consulta antes varria `posts` e criava árvore temporária para ordenar; após a migration, usa `idx_feed_chronological` como índice de cobertura. O log de sincronização começou na revisão 0, sem reescrever publicações existentes.

Na leitura anterior à migration, esse banco registrava 59.453 consultas e 339.878 linhas lidas nas últimas 24 horas; o número de consultas de escrita era 58 e as linhas escritas 124. Contra as cotas publicadas do plano Free — 5 milhões de linhas lidas e 100 mil escritas por dia — os dados observados do banco são aproximadamente 6,8% e 0,12%, respectivamente. A franquia é compartilhada pela conta. Triggers e manutenção de índice adicionam trabalho de escrita; a medição após a migration não captura um dia completo desses efeitos. A Cache API não adiciona tarifa separada, mas chamadas continuam sujeitas às regras de Workers e o cache é local ao data center. Fontes: [preços e franquias de D1](https://developers.cloudflare.com/d1/platform/pricing/), [preço do Workers Cache](https://developers.cloudflare.com/workers/cache/) e [escopo local da Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/). Nenhum plano pago, novo Worker ou novo banco foi criado.

Validação local: `pnpm typecheck`, `pnpm test` (35/35), `pnpm test:ui` (11/11, incluindo sete larguras), `pnpm benchmark:feed`, build Wrangler dry-run e `git diff --check`. No conjunto sintético de 50 mil posts/500 integrantes, linhas lidas por página caíram de 339.127 para 183, JSON de 10.310 para 6.229 bytes e tempo local médio de 157,61 para 18,36 ms. Em Chromium local, primeiro post: 217 ms com cache local frio e 137 ms quente. Os limites de cada medição estão em [PERFORMANCE.md](PERFORMANCE.md); os resultados sintéticos não são previsão de produção.

O commit `05beb33` foi enviado para `main`. O Worker `clube-dos-gamers` foi publicado em 30/11/2026, versão `ee4e85f1-999d-4bf2-aa9f-49e89363b039`, no domínio `https://clubedosgamers.marioserafim.com.br`. Smoke test sem sessão: home e manifest HTTP 200; `/api/me` e `/api/posts` HTTP 401 com `private, no-store`; o HTML aponta para o bundle publicado. Não foi usada sessão real de integrante.

## Evolução 05 · 29/11/2026 · homologação local

Base sincronizada: `9670265` (a referência `3609674` antecede a correção adicional de capas). A migration `0022_progression_queue.sql` cria fila durável, sem alterar registros antigos, e enfileira integrantes ativos existentes. Eventos de atividade, avaliações, contribuições e aprovação de integrante marcam trabalho pendente. Uma trava por integrante, revisão e até cinco tentativas com espera crescente evitam processamento paralelo e XP duplicado. O app recupera trabalhos pendentes ao consultar `/me` ou após uma ação; sem agendador, não há processamento enquanto ninguém usa o aplicativo. A reconciliação de fatos continua calculada a partir do histórico do integrante, mas a fila agrupa eventos e evita execução sem trabalho pendente.

Notificações agora têm prazos por categoria de 2 a 7 dias, respeitam horário silencioso e aceitam até cinco tentativas. O toque abre o conteúdo relacionado quando há um caminho interno válido. A entrega continua dependente de atividade no app; o limite de agendamentos da conta impede afirmar envio autônomo. O service worker está na versão estática `v3`, recusa guardar HTML como JavaScript/CSS/imagem, exclui versões estáticas anteriores e não armazena a API privada. O painel de administração ganhou diagnóstico sob demanda e há matriz de permissões em `SECURITY_MATRIX.md`.

Validação local até aqui: TypeScript, build, dry-run, 31 testes de backend, 5 testes Chromium incluindo service worker ativo. O teste da fila provocou falha no INSERT de conquista, verificou retentativa, recuperação em duas requisições simultâneas e XP final inalterado. O Worker de `9670265` passou nos 30 testes existentes com a migration nova em uma cópia local. Homologação em aparelhos físicos, sessão autenticada em produção, testes de carga de 5 a 100 integrantes e auditoria manual exaustiva de todas as rotas permanecem pendentes; não há métricas de CPU ou P95 publicáveis para esses cenários.

As cotas Free atuais publicadas pela Cloudflare são 100 mil requisições Worker/dia, 5 milhões de linhas D1 lidas/dia, 100 mil escritas/dia e 5 GB D1 por conta. São limites compartilhados; excedê-los interrompe requisições, sem habilitar cobrança. Fontes: [Workers](https://developers.cloudflare.com/workers/platform/limits/) e [D1](https://developers.cloudflare.com/d1/platform/pricing/). Nenhum plano, serviço pago ou cron foi acrescentado.

Benchmark sintético local (`node scripts/benchmark-progression.mjs`, Node SQLite em memória, 10 eventos por integrante, 60 leituras do mesmo integrante, antes=sem migration 0022, depois=com migration 0022):

| Integrantes | Escritas SQLite antes/depois | Banco bytes antes/depois | Fatos mediana ms antes/depois | Fatos P95 ms antes/depois | Reserva da fila mediana ms |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 5 | 80 / 85 | 630784 / 638976 | 0,220 / 0,198 | 0,273 / 0,238 | 0,008 |
| 10 | 155 / 165 | 630784 / 638976 | 0,337 / 0,215 | 0,438 / 0,238 | 0,008 |
| 25 | 380 / 405 | 655360 / 663552 | 0,326 / 0,210 | 0,436 / 0,284 | 0,007 |
| 50 | 755 / 805 | 679936 / 688128 | 0,252 / 0,224 | 0,380 / 0,251 | 0,008 |
| 100 | 1505 / 1605 | 749568 / 757760 | 0,245 / 0,218 | 0,332 / 0,272 | 0,008 |

As escritas adicionais equivalem a uma linha de fila por integrante nesta simulação; `total_changes()` não é o contador de cobrança do D1. A consulta de fatos não foi modificada, portanto as diferenças de tempo não demonstram ganho de desempenho. `EXPLAIN QUERY PLAN` confirmou busca da fila pela chave primária de integrante. Requisições por interação, CPU Worker, chamadas externas IGDB e linhas lidas reais não são medidas por este benchmark; não foram estimadas. O bundle principal permaneceu aproximadamente 419 kB antes e depois, e o módulo administrativo cresceu de 14,91 kB para 16,06 kB sem compressão.

Homologação adicional da Evolução 05: `pnpm typecheck`, `pnpm test` (32/32), `pnpm test:ui` (9/9 Chromium desktop, sete larguras), Playwright mobile Chromium/Android emulado (9/9), Playwright WebKit/iPhone emulado (9/9), `pnpm audit --prod` sem vulnerabilidades altas conhecidas, `git diff --check` limpo e Wrangler dry-run aprovado. A referência IGDB para Chrono Trigger existe e indica o jogo 1802; o backend de catálogo tem teste real anterior. A amostra de capas renderizadas para títulos reais com sessão autenticada não foi coletada, pois não havia sessão autenticada disponível nesta homologação. Não atribuir a isso taxa de sucesso de imagem.

Antes da migration remota, produção estava no Worker `b86513a8-5d1a-4e96-8a41-495e8b7e6327`; D1 `clube-dos-gamers-prod` (`841a47a8-1bcb-456a-9cef-37736b2ea775`) tinha 651264 bytes, e contagens: usuários 1, integrantes 1, jogos 1, conquistas 2, avisos 3 e imagens 0. Time Travel estava disponível, bookmark observado `00000038-00000000-00005132-e726b1bb6fae9ac53ef5e39ffc4d0b17`. Último schema confirmado antes da atualização: migrations até `0021_social_audit.sql`. Migration 0022 é aditiva e o Worker anterior passou nos 30 testes sobre ela em D1 local. Rollback: reimplantar Worker `b86513a8-5d1a-4e96-8a41-495e8b7e6327`; conservar a migration e a fila, pois Worker anterior ignora essa tabela e segue operando. Time Travel serve para recuperação de dados apenas em incidente, com avaliação das escritas posteriores.

O backend e o frontend responsivo funcionam localmente em Workers/D1. A interface agora integra login/cadastro, feed, fotos e comentários, jogos, votos, encontros, perfis, notificações, configurações e administração. O design usa o kit e a home mobile fornecidos pelo usuário. A instalação cria dados fictícios e um convite administrativo temporário. As rotas estão em API.md e os corpos compartilhados em shared/contracts.ts. Apenas o código e a documentação são destinados ao GitHub público.

Verificação realizada em Windows com Node 24: build Vite, empacotamento Wrangler dry-run, TypeScript estrito, aplicação de migrations em D1 local, suíte de integração em workerd com banco efêmero e auditoria das dependências de produção. A suíte de backend exercita cadastro, negação de acesso, CSRF, aprovação, bloqueio, logout, mídia privada, moderação, votação, jogos, encontros, perfis e notificações. O comando pnpm test reconstrói o bundle usado nos testes.

Google OAuth e recuperação de senha por e-mail estão habilitados em produção; `GET /api/providers` confirma ambos. A suíte local não mede o orçamento de CPU de produção nem o uso total da conta Cloudflare.

O comando pnpm test:ui reconstrói a aplicação e executa Playwright sobre um Worker e um D1 exclusivos de teste, com sete larguras de tela. Capturas ficam em .local/screenshots/. O service worker guarda apenas assets públicos e uma página offline. A API e fotografias privadas ficam fora do cache. DESIGN_SYSTEM.md e UX.md registram componentes, fontes, navegação e lacunas verificadas dos contratos. O plano Free foi confirmado pelo painel Cloudflare antes da publicação.
Verificação final do frontend em 27/11/2026: seis verificações de backend aprovadas, um fluxo completo Playwright aprovado, typecheck sem erros e build com bundle separado para administração. Foram revisadas as capturas mobile e desktop e corrigidos o estado de comentários após recarregar os dados e o redirecionamento do HTML offline nos assets Cloudflare. A suíte UI percorreu as sete larguras e confirmou ausência de rolagem horizontal.


Publicação realizada em 27/11/2026 em https://clubedosgamers.marioserafim.com.br. Worker clube-dos-gamers e banco exclusivo clube-dos-gamers-prod. Versão Cloudflare e79cba90-01f7-4d14-88a8-4b29283bf9f8. Migrations remotas aplicadas. Página e manifest HTTP 200, feed público HTTP 401. Cadastro, login, sessão autenticada, publicação, exclusão e logout verificados online. Usuário e conteúdo temporários foram removidos, deixando zero usuários e zero publicações antes do cadastro do fundador. O convite inicial está somente nos arquivos locais ignorados de primeiro acesso.

A conta atingiu a cota gratuita de cinco crons. A configuração de produção usa crons vazios e a limpeza de fotos sem vínculo ocorre durante uploads. Outros Workers e bancos foram preservados. Nenhum plano pago foi ativado. O Google foi habilitado em produção. A leitura de produção em 27/11/2026 confirmou uma conta Google associada ao único administrador ativo.


## Evolução 02 · 27/11/2026

A branch de referência foi `69d9356`. As migrations 0003–0005 preservam as tabelas antigas e adicionam a visão de participação, payloads de imagem e identidade externa dos jogos. Antes da publicação, o banco dedicado reportou 327.680 bytes e 17.101 linhas lidas e 394 escritas nas últimas 24 horas. Esses contadores são de produção no momento da consulta. A capacidade de 64 MiB é uma cota de aplicação, e o consumo futuro depende de atividade e das franquias da conta.

Medição local em Chromium, chamadas à API sem downloads de imagens, no mesmo fluxo com um jogo, uma votação e um encontro:

| Ação | Antes | Depois |
| --- | ---: | ---: |
| Carregar a home com sessão | 10 | 10 |
| Curtir | 10 | 2 |
| Comentar com conversa já aberta | 11 | 3 |
| Votar com o cartão carregado | 7 | 2 |

A navegação quente para votação registrou zero chamadas na versão nova, dentro da validade local do cache. A navegação de referência foi registrada junto ao progresso e não serve como comparação isolada. Cada chamada de API continua usando o contador D1 compartilhado. Os totais de SQL e CPU por interação em produção não foram medidos.

A validação local cobre Chromium nas sete larguras solicitadas, upload de fotografia e screenshot na mesma publicação, ampliação, reload de curtida e voto, empate com dois integrantes, autorização, expiração e reutilização de token e revogação de sessão. IGDB real respondeu HTTP 200 a uma consulta de busca com cinco resultados. O teste integrado usou resposta simulada para a importação. A recuperação usa o provedor simulado e exige configuração de envio real. Esta versão não adiciona recursos pagos, dependências ou crons.

Para reverter, mantenha as migrations e restaure a versão anterior do Worker `6776c00d-55ca-4bfd-a112-cf8940322b95`. O Time Travel do D1 foi conferido antes da migração. Use-o somente para recuperar dados em incidente, após avaliar escritas posteriores. Veja [armazenamento](STORAGE.md) para a limitação de renderização de formatos estendidos durante rollback.

A Cloudflare publicou a versão `1c6f7c05-32e7-492b-ab99-1a85787a1e3a` e confirmou a aplicação das migrations 0003, 0004 e 0005. Após publicar, o banco reportou 356.352 bytes. As contagens de integrantes, publicações, jogos, imagens e convites coincidiram com o estado anterior. A sessão existente abriu a busca publicada e a ficha de Chrono Trigger pela IGDB. Nenhum jogo foi importado na homologação. Feed, catálogo, imagem e administração responderam 401 sem sessão. O endpoint público confirmou Google habilitado e recuperação por e-mail indisponível.

## Evolução 03.1 — exploração e experiência pessoal

A alteração adiciona exploração IGDB sem importação automática, filtros combináveis, ordenação e paginação, fichas com informações externas, acervo privado por integrante, histórico, notas pessoais e resenhas ligadas ao feed. A migration 0006, aditiva, foi aplicada ao banco de produção exclusivo em 27/11/2026 (14 comandos DDL). O Worker foi publicado como `70c2527e-d203-4ddb-9f68-f9433d172cb4`; commit `e1148d9` está em `main`. Não adiciona Worker, banco, fila, cron, dependência ou serviço pago. Os segredos IGDB já estão cadastrados no Worker de produção; os valores não foram lidos nem registrados.

Validação local: `pnpm typecheck`, `pnpm test` (11 testes), Playwright Chromium e Playwright WebKit móvel passaram. Os testes da nova exploração usam respostas IGDB fictícias, D1/Worker efêmeros e não alteram conteúdo de produção. As capturas permanecem em `.local/screenshots/`, ignorado pelo Git. A emulação WebKit não substitui teste em iPhone físico.

Validação HTTP após a publicação: a home e o manifest retornaram 200; `/api/providers` retornou `google=true` e `recovery=true`; o bundle ativo contém a exploração, a lista Quero jogar e o fluxo de resenhas. `/api/catalog` e `/api/catalog/explore` retornaram 401 sem sessão, conforme a regra de acesso privado. A consulta autenticada à IGDB e a navegação das telas publicadas permanecem sem confirmação ao vivo nesta execução.

Conferência de custo: `wrangler d1 info` confirmou que `clube-dos-gamers-prod` é o banco dedicado configurado pelo Worker. Antes da migration, no recorte de 24 horas, o banco registrou 356.352 bytes, 7.694 consultas, 38.601 linhas lidas e 482 linhas escritas. Após a migration, reportou 421.888 bytes, 36 tabelas, 39.100 linhas lidas e 482 linhas escritas. As cotas gratuitas documentadas são 5 milhões de linhas lidas e 100 mil escritas por dia, 500 MB por banco e 5 GB por conta; o uso agregado de outros bancos da conta precisa ser acompanhado no painel. A alteração não troca de plano nem cria recursos adicionais. Exceder cotas gratuitas pode interromper consultas até a renovação diária, sem gerar cobrança automática por upgrade.

## Fechamento da Evolução 02 · 27/11/2026

Versão Cloudflare `aa6bf0dc-1a70-4636-b850-5e0f7f4f7b0b`. Rollback de código para `c5db9f57-8a50-4fd1-9aaa-b1e623e92c22`. Nenhuma nova migration. O D1 registrou 356.352 bytes e as contagens de integrantes, publicações, jogos e imagens coincidiram antes e depois.

O binding READ_LIMITER limita leituras a 240 por minuto por IP pseudonimizado e localização. O teste local registrou 240 leituras aceitas, uma leitura rejeitada com HTTP 429 e zero incrementos na tabela limits. O teste de solicitação de recuperação ainda acrescentou um incremento no D1. Leituras da API que consultam recursos de domínio continuam sujeitas à autorização. Fora de ambientes com o binding, o contador existente do D1 atende as leituras.

A recuperação está ativa em produção pela Resend Free com domínio exclusivo e chave de envio restrita. A API da Resend aceitou a mensagem de teste com HTTP 200 e o dashboard marcou o evento simulado como entregue. A solicitação publicada com endereço inexistente retornou a confirmação genérica, e origem externa recebeu HTTP 403. A redefinição completa passou em teste local. A primeira entrega a um integrante real fica para quando houver uma conta ativa por senha. Não houve upgrade, ativação de excedente ou envio a destinatários reais durante a validação.

Typecheck, build, dez verificações de backend e o fluxo de interface passaram. Chromium desktop, Chromium em perfil Pixel 7 e WebKit em perfil iPhone 13 passaram nas sete larguras. Os perfis são emulados no Playwright para Windows. A validação em aparelhos físicos segue pendente. Os botões sem texto visível no mobile agora preservam nomes acessíveis.

## Evolução 04 — Performance e Cache Inteligente

Na revisão de d1770bf, a memória do navegador retinha GETs por 15 segundos e a memória do Worker retinha consultas IGDB por 5 minutos. Reabrir o aplicativo descartava a primeira camada. O ranking global consultava 25 jogos antes de aplicar filtros, o que deixava trechos vazios mesmo quando havia candidatos adiante. A paginação comum devolvia o 25º item como resultado e repetia esse item na página seguinte.

A edição usada no benchmark compara os builds localmente no Chromium em 390 × 844. São dez repetições por cenário com respostas JSON controladas, 85 ms de latência para metadados e 25 ms para demais APIs. Os tempos abaixo foram medidos no navegador e os bytes correspondem aos corpos JSON da fixture. As fontes reais, a rede móvel, o cache de imagens e a renderização em aparelhos físicos não estão representados nesses números. Reprodução com node scripts/benchmark-catalog.mjs .local/baseline-dist dist, após gerar o primeiro build a partir de d1770bf.

| Cenário | Média antes → depois | Mediana | P95 | Requisições API | Bytes JSON |
| --- | ---: | ---: | ---: | ---: | ---: |
| Catálogo frio | 406 → 404 ms | 409 → 411 ms | 433 → 416 ms | 7 → 8 | 673 → 745 |
| Catálogo reaberto | 365 → 110 ms | 369 → 100 ms | 371 → 156 ms | 7 → 5 | 673 → 149 |
| Pesquisa inédita | 520 → 524 ms | 522 → 524 ms | 524 → 526 ms | 1 → 1 | 525 → 525 |
| Pesquisa reaberta | 368 → 120 ms | 369 → 115 ms | 385 → 174 ms | 7 → 5 | 673 → 149 |
| Ficha fria | 224 → 224 ms | 222 → 223 ms | 234 → 238 ms | 3 → 4 | 482 → 558 |
| Ficha reaberta | 248 → 105 ms | 246 → 101 ms | 265 → 152 ms | 7 → 7 | 559 → 157 |

Nas reaberturas, os metadados foram atendidos localmente em 10 de 10 tentativas por cenário. A rota privada da ficha ainda consulta o D1 para manter o estado pessoal atualizado. Em uma invocação que acerta o cache interno de IGDB, as chamadas externas e as escritas do limitador do provedor caem a zero. A Cache API compartilha resultados entre integrantes do mesmo ponto de presença. O primeiro acesso em outra região pode buscar na IGDB. O custo adicional é R$ 0, com as cotas existentes e sem nova migration, cron, produto ou dependência.

Antes da publicação, o D1 exclusivo tinha 421.888 bytes, 36 tabelas, 85.606 linhas lidas e 585 escritas na janela de 24 horas. Ainda é necessário observar o uso agregado da conta e a carga da IGDB durante uso real. O modo offline permite consultar fichas e páginas que já foram armazenadas durante uma sessão ativa. Reabrir o aplicativo inteiramente offline exibe a tela offline da PWA até o servidor poder confirmar a sessão.

Publicação da Evolução 04 em 28/11/2026 pelo fluxo existente da Cloudflare, versão `39c47f99-a1d7-49cf-8157-2fe15c79d05d`, com código em `709cb66`. A home e o service worker responderam 200 com a versão nova. A tela de login abriu no endereço do catálogo e os provedores Google e recuperação responderam como ativos. As quatro rotas separadas de catálogo e dados pessoais retornaram 401 com `Cache-Control: private, no-store` sem sessão. A navegação autenticada foi validada no ambiente de teste. A medição em produção com sessão de membro permanece pendente. Na leitura pós-publicação, tamanho, tabelas e contadores do D1 repetiram os números anteriores.

## Evolução social retrô · etapas A e B

A auditoria identificou acervo e histórico individuais da IGDB, foto de perfil privada, notificações internas, confirmação de presença, álbuns por encontro e tabelas básicas de conquistas. A fundação reaproveita esses contratos. A etapa A está no commit `0023924`. O ZIP fornecido foi empacotado em um atlas de 34.776 bytes. O JS principal da Evolução 04 tinha 401,65 kB, ou 120,08 kB gzip no Vite. A fundação ficou em 409,75 kB, ou 123,01 kB gzip. O editor é carregado ao abrir, com 5,09 kB de JS, ou 2,17 kB gzip na etapa A. Em uma fixture SQLite, aplicar 0007 e 0008 preservou os registros das oito tabelas verificadas e aumentou o tamanho de 405.504 para 413.696 bytes. Isso não mede o uso real de produção.

A regressão da fundação passou em Chromium desktop, Chromium com perfil Android e WebKit com perfil iPhone. A verificação do editor exercitou composição em canvas, troca de penteado e cor, restauração, expressão, persistência, redução de movimento e retorno ao avatar anterior. Corrigido o fallback estático quando o navegador não oferece IntersectionObserver. Também foi conferido o fluxo de autorização e de concorrência da API. O kit fornece tons de pele para uma silhueta de corpo e não fornece uma camada de sobrancelhas.

Na etapa B, conquistas, XP, níveis, destaque e missões usam apenas ações válidas da aplicação. O catálogo tem 56 conquistas e 20 níveis. Para pontuar experiências IGDB, resenhas e avaliações, o jogo precisa ter correspondência no acervo do clube. Essa decisão impede que IDs externos arbitrários gerem XP e permite unificar o mesmo título do ciclo e da IGDB. Contribuições nos encontros contam como contribuição. Presença apenas confirmada não é usada como prova de comparecimento. Eventos anteriores sem instante verificável podem contar para conquistas, mas não para uma semana. A semana começa à 0h de segunda-feira em Fortaleza. Missões coletivas exigem atividade de pelo menos dois integrantes.

TypeScript, build, Wrangler dry-run e a suíte workerd/D1 passaram com 13 testes na etapa B. Nesta validação, foram cobertos XP idempotente, autorização, isolamento, validação de jogos, compatibilidade com registros anteriores, destaque de conquistas e limites da semana. As duas verificações unitárias de calendário e níveis passaram. A jornada, o destaque, as missões e o histórico passaram em Chromium desktop, Chromium emulado no Android e WebKit emulado no iPhone. A auditoria das dependências de produção não encontrou vulnerabilidades conhecidas. O build da etapa B ficou em 410,62 kB de JS principal, ou 123,36 kB gzip. Não há dependência adicional, cron ou outro produto provisionado.

A implantação das etapas sociais e a homologação em aparelhos físicos seguem pendentes. A produção continua na Evolução 04. As migrations 0007–0010 são aditivas. Antes de publicá-las, conferir a recuperação Time Travel do banco dedicado, registrar a versão ativa do Worker, comparar integridade e contagens e validar o rollback com o bundle anterior em teste. Preservar as tabelas adicionais ao reverter o Worker. A verificação de custo em produção ainda precisa medir o efeito das consultas de projeção e das escritas dos eventos sobre as cotas agregadas da conta.

## Correção de produção · catálogo e jogo do mês

Em 28/11/2026, o site recebeu a versão `0e1a7c74-9935-40dd-8088-792f80320fce` da Cloudflare, baseada na Evolução 04, com a correção que entrou na main em `739f389`. O catálogo inicia pelos jogos retrô mais avaliados. A busca padrão consulta o título em todo o recorte e usa a relevância da IGDB. A opção de visitas continua disponível sem termo de busca. A paginação e o cache continuam em uso. A capa de Chrono Trigger (SNES, 1995) foi acrescentada ao registro atual do D1 sem migration, preservando os demais campos. A imagem veio do [cadastro original no MobyGames](https://www.mobygames.com/game/4501/chrono-trigger/).

TypeScript, build e 11 testes da base publicada passaram. O domínio passou a entregar o bundle novo. A URL da capa respondeu 200 como WebP e a consulta D1 confirmou um único registro atualizado. A API manteve HTTP 401 e cache privado sem sessão. A navegação autenticada em produção segue sem validação nesta execução. Para reverter o código, a versão anterior é `39c47f99-a1d7-49cf-8157-2fe15c79d05d`. As migrations da evolução social continuam fora da produção.

## Evolução social retrô · etapa C

A etapa C implementa a introdução de primeiro acesso em dez etapas, com progresso salvo e acesso opcional pelas configurações para contas anteriores. Diário com edição, sessões manuais ou temporizadas, estatísticas, captura privada e compartilhamento no clube. Listas com capa composta, inclusão pela ficha do jogo, ordenação, edição e visibilidade. Recomendações com explicações, ocultação, feedback e afinidade baseada nas preferências e nos registros da conta. A busca opcional de similares consulta um favorito via cache da IGDB. O diário reaproveita os estados do acervo em seus registros e guarda as sessões separadamente do status marcado na ficha. A seleção de gêneros e jogos favoritos na introdução aceita texto. A área de recomendações funciona com o acervo real disponível, sem preencher listas com dados de demonstração.

O build local passou com arquivos separados para introdução, diário, listas e recomendações. O JS principal ficou em 413,24 kB, ou 124,02 kB gzip. Os 18 testes do Worker/D1 e de regras passaram. Os casos exercitaram retomada, isolamento entre autores, compartilhamento, proteção de capturas, revisão, temporizador exclusivo, duplicação de listas, ordenação e feedback individual. As migrations 0011–0014 foram usadas localmente e seguem pendentes de publicação social. Playwright passou em Chromium desktop e nos perfis emulados Chromium/Android e WebKit/iPhone, com a introdução, o diário, as listas e a tela de recomendações. A auditoria de dependências de produção não encontrou vulnerabilidades conhecidas.

## Evolução social retrô · etapa D

A afinidade é voluntária para os dois integrantes e exige pelo menos dois sinais comparáveis. Os desafios incluem convites privados, progresso autodeclarado, confirmação por outro integrante, evidência opcional a partir de uma sessão compartilhada e limite semanal de XP. O transporte Web Push tem preferências, controle de silêncio, entrega limitada e exclusão de inscrição expirada. O teste integrado simulou o destino FCM, comprovou o envio do envelope cifrado e cobriu a resposta 410. Também foi testada a decifragem do envelope com uma chave de destinatário separada. Corrigido o modo de redirecionamento incompatível com Workers sem seguir redirecionamentos externos.

Passaram TypeScript, build, 25 testes automatizados e os fluxos de interface Chromium desktop, Android emulado e iPhone emulado. A entrega real Web Push ainda precisa da configuração do segredo e de homologação em dispositivos físicos. Lembretes por data, quando o clube estiver sem atividade, dependem da integração com calendário; mantém-se a restrição de não criar cron. A evolução social continua fora da produção.

## Correção de capas IGDB · 28/11/2026

O commit `3609674` corrige a exibição de capas quando a CDN da IGDB bloqueia CORS: o navegador tenta a leitura compatível com o cache do service worker e, em caso de falha, usa uma imagem direta sem CORS. Se a variante pequena não existe, tenta a variante maior. O service worker também segue redirecionamentos da CDN.

Passaram `pnpm typecheck`, `pnpm test` (30 testes) e o cenário Playwright de falha CORS e variante pequena ausente. `pnpm deploy` publicou a versão Cloudflare `5af4906f-340f-4679-92d8-a854709ac03e`; a home e `/sw.js` responderam HTTP 200 e o arquivo publicado contém o fluxo atualizado. Nenhuma migration estava pendente. O deploy manteve o binding ao D1 dedicado existente, com 60 tabelas e 651 kB; na consulta pós-publicação, o banco registrou 134.671 linhas lidas e 370 escritas em 24 horas. Os oito nomes de segredos permaneceram presentes; seus valores não foram consultados. Nenhum serviço pago ou recurso novo foi ativado.

A validação da renderização autenticada das capas no site publicado aguarda uma sessão de integrante ativo. A página pública permaneceu no login, preservando a autorização do catálogo.

## Evolução social retrô · etapa E

Foram adicionadas retrospectivas mensais e anuais pessoais ou coletivas, com cartões verticais e exportação PNG de totais. Os álbuns reaproveitam as fotos privadas já anexadas a publicações. A galeria inclui filtros, álbum personalizado e ampliação. O calendário reúne encontros, votações, jogo do mês, desafios privados, missões, eventos especiais e aniversários autorizados. Aniversários de jogos usam datas completas registradas pela IGDB. As exportações não incluem endereços, nomes de integrantes ou anotações privadas das sessões.

As confirmações de encontro são apresentadas como confirmações, pois a aplicação não registra presença efetiva. A evolução histórica do avatar não é exibida, pois ainda não há séries de configurações datadas. As migrations 0018–0019 são aditivas. TypeScript, build, 26 testes da etapa, uma verificação adicional de exportação ICS e Playwright em desktop, Android emulado e iPhone emulado passaram.


## Evolução social retrô · etapa F

O clube oferece cinco temas com prévia e preferência persistente, redução de movimento global, personagens nos estados vazios e animações centralizadas. Sons por síntese e vibração são opcionais e começam desligados. A navegação inferior foi preservada. Os atalhos novos ficam no perfil, em Jogos e em Encontros. A home mantém o jogo do mês e os encontros antes do feed e consulta o resumo de jornada ao expandir a seção.

Os cinco temas passaram no teste de contraste mínimo entre texto, texto secundário e as duas superfícies principais. Playwright confirmou prévia, persistência e redução de movimento no Chromium desktop e nos perfis móveis emulados Chromium/Android e WebKit/iPhone. A vibração e o áudio em dispositivos físicos ainda precisam de homologação.

## Evolução social retrô · etapa G

Administração tem controle de módulos com trilha de auditoria, consulta das regras de progressão, estado da IGDB e do Push, e indicadores agregados de utilização. A moderação do feed e a gestão de eventos e missões continuam nos fluxos de administração. A aparência e os módulos ativos são carregados na própria resposta de sessão.

O ensaio usou uma exportação somente do esquema do D1 de produção, aplicou localmente as 15 migrations e passou nas verificações de integridade e chaves estrangeiras. A versão anterior da aplicação passou em 11 testes de regressão com todas as migrations novas. O bookmark Time Travel foi verificado para o D1 exclusivo. O produto não acrescenta custo, cron, plano, serviço pago ou dependência.

### Publicação e validação · 28/11/2026

A Cloudflare publicou `31aa4b38-246d-4c6a-bf68-84be04180ffd` com o código `8f5ac17` na `main`. As 15 migrations 0007–0021 foram aplicadas e não restaram migrations pendentes. O D1 dedicado passou de 36 para 60 tabelas e de 421.888 para 651.264 bytes. As contagens de integrantes, jogos, ciclos, publicações, imagens, votos e encontros coincidiram antes e depois. A capa registrada de Chrono Trigger permanece no jogo do ciclo. Não houve criação de conta, conteúdo de teste, cron ou recurso pago em produção. As leituras e escritas de 24 horas do banco ficaram em 111.315 e 594 na conferência posterior. O consumo agregado da conta não foi estimado a partir desse instantâneo.

A home, o service worker e o atlas de avatares responderam HTTP 200. O bundle em produção é `index-9YXf6agW.js`. Foram confirmados Google e recuperação e a rejeição HTTP 401 com `no-store` em oito rotas privadas, entre elas catálogo, jogo do mês e administração. O vínculo Web Push foi confirmado como `secret_text`. O banco ainda não tinha dispositivos inscritos. A verificação em conta autenticada em produção e a entrega real de Push, som e vibração em aparelhos físicos permanecem pendentes.

Passaram TypeScript, build, 30 testes automatizados, auditoria das dependências, Wrangler dry-run e 6 cenários Playwright em Chromium desktop, perfil Android emulado e WebKit/iPhone emulado. O Worker anterior passou nos 11 testes sobre o esquema migrado. O caminho de rollback é restaurar o Worker `0e1a7c74-9935-40dd-8088-792f80320fce` preservando o banco aditivo. A referência anterior à migration no Time Travel é `0000002a-00000000-00005131-0cd1e3b4532cc9ace75baf1fd839ef11`. Use essa restauração somente em incidente de dados e avalie escritas posteriores.

#### Benchmark comparativo do catálogo

Dez repetições locais em cada cenário, Chromium 390 × 844, com respostas e latências controladas. A referência é o build publicado na correção da busca e da capa, antes dos módulos sociais. Os tempos não representam a rede de produção. Reprodução com `node scripts/benchmark-catalog.mjs .local/catalog-hotfix/dist dist`.

| Cenário | Mediana antes → depois | P95 antes → depois | Requisições antes → depois |
| --- | ---: | ---: | ---: |
| Catálogo frio | 404 → 413 ms | 438 → 422 ms | 8 → 8 |
| Catálogo reaberto | 118 → 108 ms | 170 → 152 ms | 5 → 5 |
| Pesquisa inédita | 523 → 525 ms | 526 → 527 ms | 1 → 1 |
| Pesquisa reaberta | 137 → 93 ms | 139 → 155 ms | 5 → 5 |
| Ficha fria | 219 → 236 ms | 225 → 267 ms | 4 → 4 |
| Ficha reaberta | 103 → 100 ms | 141 → 139 ms | 7 → 7 |

A ficha fria ficou 17 ms mais lenta na mediana. A reabertura do catálogo, pesquisa e ficha continuou com zero pedidos de metadados. Os corpos JSON por cenário não aumentaram. O JS principal passou de 402,03 para 418,95 kB, de 120,21 para 125,97 kB gzip. As entregas de Push dependem de inscrição e interação ou abertura de notificações. Para lembretes de prazo com o app fechado, o calendário exporta ICS.

## Correção adicional de capas · 29/11/2026

A CDN da IGDB ainda podia falhar no navegador mesmo após as tentativas com e sem CORS. Uma rota de fallback autenticada, com domínio e formato fixos, valida o identificador da imagem e limita a resposta a 2 MB. O navegador tenta essa rota somente após falharem as variantes diretas. A rota não grava imagens em D1 e responde com cache privado desabilitado. A Evolução 05 permanece em andamento: esta publicação cobre somente o incidente das capas.

## Publicação final da Evolução 05 · 29/11/2026

Commits na main: 9567d70 (fila, PWA, notificações, diagnóstico, testes e documentos) e 8bd4ad8 (retentativa administrativa). Migration 0022_progression_queue.sql aplicada ao D1 dedicado. Worker publicado: 0d721ee8-ff55-464b-a317-ca105175fbfd; domínio e /sw.js HTTP 200, /api/providers HTTP 200. Rotas de diagnóstico e sync de progressão respondem 401 sem sessão. O banco ficou em 655360 bytes; contagens preservadas: 1 usuário, 1 integrante, 1 jogo, 2 conquistas, 3 avisos e 0 imagens. A fila contém 1 trabalho para o integrante ativo já existente e 0 falhas persistentes; falta uma sessão autenticada para observar seu processamento em produção. A aplicação da migration criou o bookmark automático de backup da Cloudflare; o bookmark anterior anotado acima continua disponível via Time Travel.

Resultados finais: typecheck aprovado; 32 testes backend aprovados; dry-run aprovado; 9 testes Playwright desktop (sete larguras), 9 em Chromium Android emulado e 9 em WebKit/iPhone emulado; 8 testes de regressão focados em capas e service worker aprovados; auditoria de dependências sem vulnerabilidades altas conhecidas. Worker anterior executou 30 testes com a migration em D1 local. Não houve testes em aparelhos físicos. Custo adicional R$ 0; nenhum plano, cron ou serviço novo foi contratado. A branch main foi enviada ao GitHub e ficou limpa.

Classificação do escopo: recuperação idempotente de XP/missões, fila persistente, retentativas e reabertura administrativa: concluída e testada; processamento sem qualquer atividade do app: parcialmente concluído, sem cron disponível. Push: prazos por categoria, horário silencioso, retentativas e clique contextual implementados; indicadores históricos de entregas concluídas/expiradas/falhas e execução quando o app está fechado: parcialmente concluídos, pois dependem de agendamento e não há histórico de status consolidado. PWA e capas: testes de CORS, fallback autenticado, 403/404/429/500, cache e SW ativo concluídos; amostragem de capas reais autenticadas está pendente. Matriz de permissões, testes negativos e diagnóstico admin: concluídos nos fluxos exercitados; auditoria manual de segurança de todas as rotas, pen-test independente e homologação autenticada de produção: parcialmente concluídos/pendentes. Benchmark: concluído apenas como cenário sintético Node SQLite; métricas de Worker/D1 e chamadas IGDB reais em produção não disponíveis. Integração global de todos os módulos foi coberta pelos fluxos automatizados existentes, sem afirmar revisão manual exaustiva.


## Evolução 06 · UX/UI Experience · 29/11/2026

A experiência foi reorganizada em torno do feed. A navegação móvel agora reúne Início, Jogos, Criar, Clube e Perfil; o atalho Criar abre ações de publicação, foto, sessão de jogo, avaliação e desafio. O jogo do mês e o próximo encontro aparecem em formato compacto depois do feed, e a rolagem da home é preservada ao navegar e voltar.

O compositor ganhou rascunho local por integrante, confirmação de descarte, prévias removíveis e ações opcionais para fotos, jogos, links, menções e spoilers. Notificações podem ser filtradas, agrupadas, marcadas em lote e abertas no contexto relacionado. A área Clube reúne encontros, calendário, memórias, desafios, votações e integrantes. Foi adicionada a rota autenticada `PUT /api/notifications/read-all`; não altera campanhas, preferências pessoais ou dados de produção.

O trabalho está isolado a esta evolução. A validação usa dados fictícios locais; nenhuma migration, serviço pago ou alteração no banco de produção foi introduzida. A validação física de teclado móvel, atualização por gesto e aparelho real permanece como homologação pendente.


Validação local final: `pnpm typecheck` concluído; `pnpm test` passou com 33 testes; `pnpm test:ui` passou com 10 testes e verificação de overflow nas larguras de 320, 360, 390, 430, 768, 1024 e 1440 px. O teste móvel de toque e navegação também passou isoladamente em Chromium e WebKit. `pnpm build` e `wrangler deploy --dry-run` passaram. A homologação em aparelhos físicos e com teclado virtual permanece pendente. As capturas antes/depois foram guardadas em `.local/screenshots/evolution06-before/` e `.local/screenshots/evolution06-after/`.

## Evolução 07 · Social & Game Feel · validação local

A linha do tempo agora recebe atividades com referências estáveis e deduplicação. O compartilhamento automático fica desligado por tipo para todas as contas e só publica eventos futuros após adesão individual. O endpoint Jogando agora mostra no máximo um jogo por integrante que optou por isso. Respostas, menções e reações têm referências contextuais; comentários aceitam uma camada de resposta. Publicações podem ser salvas.

Conquistas, missões, desafios e novos níveis alimentam uma fila persistente por integrante. Uma reserva temporária impede que duas sessões exibam a mesma celebração; o evento só é confirmado como visto ao fechar ou concluir a animação. A migração `0023_social_gamefeel.sql` é aditiva, preserva as tabelas anteriores e inclui índices únicos para evitar duplicação.

A interface reutiliza os avatares, sprites de conquistas, preferências de movimento, áudio sintetizado e vibração existentes. Sons e movimento respeitam as configurações individuais. Não foram adicionadas bibliotecas ou serviços pagos. A home faz duas consultas de leitura adicionais (`/celebrations` e `/playing-now`); a fila de celebrações é consultada a cada 30 segundos enquanto a página está visível. A publicação depende de aplicar a migration no D1 antes do Worker.

Validação local: `pnpm typecheck`, `pnpm test` (34 testes incluindo integração de D1), auditoria de dependências sem vulnerabilidades conhecidas, build e Wrangler dry-run concluídos. A validação Playwright de ponta a ponta foi concluída na rodada final descrita abaixo. Benchmark sintético comparativo e publicação/validação de produção serão registrados após sua conclusão; nenhum aparelho físico foi homologado.


## Evolução 07 · validação local final · 29/11/2026

TypeScript, build e Wrangler dry-run aprovados. `pnpm test` passou com 34 testes, incluindo a integração D1 da migration; `pnpm audit --prod --audit-level=high` não encontrou vulnerabilidades conhecidas. `pnpm test:ui` passou com 10 testes: fluxo social e catálogo, sete larguras (320, 360, 390, 430, 768, 1024 e 1440 px), navegação móvel e service worker. O fluxo de catálogo móvel encerra as celebrações antes da paginação e desativa a rolagem suave apenas nessa ação do teste, sem clique forçado.

O bundle comparado à base E06 adiciona 5,86 kB gzip somando JS e CSS principais; o JS principal passou de 132,46 para 137,13 kB gzip, e o CSS de 13,43 para 14,84 kB gzip. A primeira carga faz 11 GETs, ante 9 na base. São medidas locais de tamanho e contagem de chamadas; latência e custo real do Cloudflare não foram medidos.

Pré-publicação: exportação de segurança do D1 de produção concluída (1.081.134 bytes). As contagens lidas antes da migration foram 1 usuário, 1 integrante, 1 jogo, 1 publicação, 0 comentários e 1 ciclo. A migration `0023_social_gamefeel.sql` era a única pendente; o dry-run de produção passou. A aplicação, publicação e verificação de produção serão registradas separadamente após sua conclusão. Não houve homologação em aparelho físico.


## Publicação da Evolução 07 · 29/11/2026

As migrations ficaram em dia após aplicar `0023_social_gamefeel.sql` ao D1 `clube-dos-gamers-prod`. A contagem remota passou a mostrar 10 preferências individuais iniciais e zero eventos de celebração; os dados anteriores permaneceram: 1 usuário, 1 integrante, 1 jogo, 1 publicação, 0 comentários e 1 ciclo. O D1 reportou 1.253.376 bytes após a migration e consulta de verificação. O backup foi exportado antes da alteração.

O Worker `clube-dos-gamers` foi publicado em `https://clubedosgamers.marioserafim.com.br`, versão `62e4df09-3ad6-4547-ae86-9bd140a34732`, com o bundle `index-DyRXFsqW.js`. A home e `/sw.js` responderam HTTP 200. `/api/celebrations`, `/api/playing-now` e `/api/activity/preferences` responderam 401 sem sessão, com `Cache-Control: no-store, private`, conforme esperado para rotas autenticadas. A lista do Wrangler confirmou zero migrations pendentes.

Commits incrementais publicados na `main`: `a4673fa` (backend, migration e integração), `68a5ce5` (interface e Playwright) e `4630e36` (documentação e validação local). A homologação autenticada em produção, área segura/teclado virtual e feedback de áudio/vibração em dispositivo físico permanecem pendentes.


## Estúdio de avatar · kit de sprites · 30/11/2026

O editor do Clube dos Gamers agora usa como base os sprites enviados: um corpo frontal, 40 expressões, 40 penteados, 40 torsos e 40 partes inferiores. A galeria de modelos prontos foi retirada; as escolhas do novo editor são montadas pelas peças desse kit. A composição usa grade lógica 48×48, escala nítida para Canvas 96×96 e miniaturas aproximadas próprias para torso e parte inferior. Os encaixes registrados em `docs/AVATAR_STUDIO.md` alinham pescoço, cintura, rosto e cabelo conforme as caixas opacas dos recortes. A prancha local validou 12 combinações, 40 opções por categoria, quatro silhuetas, oito personalidades, oito tamanhos/ações de animação e cinco tamanhos de renderização.

Os cinco atlas PNG somam 2.120.283 bytes (2,02 MiB) e são servidos pelo mesmo Worker como arquivos estáticos. O motor não introduz chamadas ao D1, IGDB ou serviço externo, dependências ou migration. O contrato existente continua limitado a 512 caracteres; autenticação de integrante ativo, comparação concorrente de gravações e validação server-side de itens bloqueados permanecem no endpoint atual. Avatares v1/v2 salvos seguem legíveis, sem expor os modelos antigos como escolhas do novo criador.

Recortes gerados por `node scripts/crop-avatar-assets.mjs` a partir das folhas originais, que não foram incluídas no repositório. `node scripts/render-avatar-studio.mjs` gerou as pranchas em `.local/avatar-studio/` (não versionadas). Validação local final: `pnpm typecheck` aprovado, `pnpm test` 35/35 e `pnpm test:ui` 11/11; a prancha cobre 12 montagens e 40 opções para cada camada artística. O Wrangler dry-run empacotou 97 assets (2.681,57 KiB no total), sem migration.

Custo e recursos: o D1 dedicado `clube-dos-gamers-prod` (UUID `841a47a8-1bcb-456a-9cef-37736b2ea775`) está com 1.253.376 bytes, 283.105 linhas lidas e 123 escritas nas últimas 24 h, abaixo das cotas Free atuais (5 milhões lidas/dia, 100 mil escritas/dia, 5 GB por conta). O Worker `clube-dos-gamers` usa o domínio oficial; não foi criado outro Worker ou banco. As imagens do kit são Static Assets: a Cloudflare documenta requisições gratuitas e ilimitadas e sem custo de armazenamento ([billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)). A mudança não acrescenta rotas dinâmicas ou consultas D1.

Publicação em 30/11/2026: commit `faf9a91` enviado à `main`; Worker `clube-dos-gamers` publicado na versão `c4345096-32b6-47a9-998e-0f32a43d0b90` em https://clubedosgamers.marioserafim.com.br. Sem migration. Página e `/sw.js` responderam 200; os cinco atlas PNG responderam 200 `image/png`; `/api/providers` respondeu 200 e `/api/progression/cosmetics` respondeu 401 sem sessão, conforme a autorização de membro ativo. A validação física em aparelho real permanece pendente.

## Encaixe dos avatares · 30/11/2026

Os commits `1eb1ac7` e `18d631f` refazem o encaixe pelas junções do pescoço e da cintura, com proporções calibradas pelo personagem de referência. Passaram `pnpm typecheck`, `pnpm test` (35 testes), `pnpm test:ui` (11 testes) e `node scripts/render-avatar-studio.mjs --check-fit` (7.360 quadros sem frestas nas junções ou cortes na borda). Os testes de navegador incluem editar, desfazer, recuperar rascunho e salvar o avatar.

Publicado no Worker dedicado `clube-dos-gamers`, versão `4d7af259-26af-43d4-8148-16e04f0aac1b`. O domínio oficial serviu a home, o novo JavaScript do editor, `/sw.js` e os cinco PNGs com HTTP 200. O JavaScript, o service worker e os PNGs são idênticos aos do build local. A rota de cosméticos respondeu HTTP 401 sem sessão. A alteração roda no navegador, sem migration ou consultas adicionais. Antes da publicação, o D1 dedicado reportou 1,25 MB, 247.119 linhas lidas e 113 escritas em 24 horas, dentro das [cotas publicadas do D1](https://developers.cloudflare.com/d1/platform/pricing/).


## Reconstrução do Avatar Studio · 30/11/2026

Checkpoint `avatar-studio-checkpoint-bd7b3da` criado e enviado ao GitHub antes da substituição. O commit `a7ba4c7` substitui os renderizadores antigos pelo compositor e pelas folhas nativas do RPG Pixel Pack. A configuração é versão 3, com migração de leitura das versões 1 e 2 e salvamento explícito. As folhas usam CC0 e o código reaproveitado MIT. Comparação dos três projetos, catálogo por categoria, arquivos removidos e limitações estão em `docs/AVATAR_STUDIO.md`.

Passaram `pnpm typecheck`, `pnpm test` (35 testes), `pnpm test:ui` (11 testes) e `node scripts/validate-avatar-pack.mjs` (215 configurações, 120 aleatórias, 2.580 frames, todas as categorias, existência dos 180 PNGs e exportação PNG). A interface foi exercitada em 320 e 1280 px, com histórico, bloqueios, movimento reduzido e ausência de IntersectionObserver. O teste completo integrou edição, salvamento e reabertura no perfil. O projeto não possui comando de lint; `git diff --check` passou. A inspeção visual é amostral. Aparelhos físicos e sessão autenticada em produção permanecem sem homologação.

A publicação usa o Worker dedicado `clube-dos-gamers`, versão `6af0f7d3-03c7-4762-9c04-d48dceb18b66`, no domínio oficial. A home, os dois módulos novos, a licença e PNGs de ambos os corpos responderam 200, e seus bytes coincidiram com o build local. A rota de cosméticos respondeu 401 sem sessão. Os assets com licença ocupam 740.142 bytes, o módulo Canvas 3.316 bytes e o editor 6.935 bytes. O Worker reportou startup de 77 ms. A composição e a exportação são feitas no navegador, sem novos serviços, API externa ou migration. O D1 dedicado permaneceu com cerca de 1,25 MB; antes da publicação reportou 282.354 linhas lidas e 117 escritas em 24 h. A mudança usa os Static Assets existentes e não acrescenta custo de serviços.


## UX do Avatar Studio · 30/11/2026

O commit `68121c7` implementa a interface “Meu personagem”, com cinco categorias, prévia contextual permanente, biblioteca com rolagem independente, miniaturas isoladas, amostras de cores, nove visuais e menu secundário. O checkpoint `avatar-ux-checkpoint-ee34a06` foi enviado ao GitHub. A alteração se limita ao editor, CSS, componente Canvas interno e validações; o motor de composição, biblioteca, contratos e backend permanecem os existentes.

Passaram typecheck, build, 35 testes de projeto, 11 testes de navegador e a validação dedicada de UX em Chromium/Pixel 7 e WebKit/iPhone 13 emulados. Foram verificadas larguras de 320, 360, 375, 390, 430 e 1280 px, prévia visível após rolar, ausência de overflow horizontal, cores, seleção, histórico, visuais, bloqueios, preservação de chapéu ao trocar categorias, salvamento e exportação PNG. A suíte dedicada também continua validando 215 configurações e 2.580 frames do pacote. As capturas foram inspecionadas em `.local/avatar-pack/ux-*.png`. O projeto não possui script de lint; `git diff --check` passou. A validação em aparelhos físicos permanece pendente.

Publicado no Worker dedicado `clube-dos-gamers`, versão `9be8a8e9-7761-4ea0-8b36-63630d8f0bc0`. O domínio oficial respondeu com a home nova; editor, CSS e Canvas responderam 200 e seus bytes coincidiram com os do build local. Startup informado pelo Wrangler de 68 ms. O redesign usa os mesmos recursos e assets, com execução no navegador, sem novo serviço ou consulta D1. A publicação não acrescenta custo de serviços. O comportamento e as limitações estão documentados em `docs/AVATAR_STUDIO.md`.


## Temas nostálgicos · 30/11/2026

O commit `7570c06` adiciona cinco temas de consoles, escolha e prévia no perfil, modo claro/escuro/sistema, sincronização entre abas e salvamento offline por conta. `theme-bootstrap.js` aplica a preferência local antes do React. A migration `0025_console_themes.sql` define Game Boy como modo automático somente para novos integrantes; preferências e membros existentes não são regravados. Os tokens são gerados de `shared/appearance.ts` e verificam o contraste dos textos. O seletor é um módulo lazy de 4,81 kB (2,05 kB gzip), sem chamadas adicionais ao feed durante a prévia.

Validação final: `pnpm typecheck`, `pnpm test` (35/35), `pnpm test:ui` (11/11 em Chromium desktop, 11/11 em Chromium móvel Android emulado e 11/11 em WebKit móvel iPhone emulado), além de `git diff --check`. Foram exercitados os cinco temas, claro/escuro/sistema, login, recarga, sessão/logout, sincronização entre abas, gravação offline, acessibilidade do texto do compositor e larguras de 320 a 1440 px. Capturas locais, não versionadas, estão em `.local/screenshots/`. O build do Worker leu 311 assets e informou 2.714,43 KiB (479,53 KiB gzip); o JS inicial ficou em 404,87 kB (127,01 kB gzip). Dispositivos físicos não foram homologados.

O D1 exclusivo `clube-dos-gamers-prod` manteve 70 tabelas e 1.265.664 bytes. Antes da migration registrou 333.676 linhas lidas e 153 escritas nas últimas 24 horas; depois, 334.498 lidas e 153 escritas. A migration cria apenas um trigger que grava a preferência padrão na inserção de novos integrantes; não fez backfill. A conta permaneceu abaixo dos limites diários atuais do Workers Free para D1 (5 milhões de linhas lidas e 100 mil escritas) ([preços do D1](https://developers.cloudflare.com/d1/platform/pricing/)). Nenhum banco, serviço pago ou dependência foi acrescentado. O backup remoto prévio, de 1.099.657 bytes, está em `.local/performance-backups/pre-0025-console-themes.sql` e não é versionado.

A migration remota `0025_console_themes.sql` foi aplicada e a listagem confirmou zero migrations pendentes. A `main` e o checkpoint `codex/console-themes-checkpoint-1a5ca69` foram enviados ao GitHub. O Worker `clube-dos-gamers` foi publicado no domínio oficial na versão `d9b1f5d7-0435-4bfa-95f3-86b3936d5165`. Home, manifesto, service worker, bootstrap do tema e módulo do seletor responderam HTTP 200. `/api/me` e `/api/appearance` sem sessão responderam HTTP 401 com `Cache-Control: private, no-store`. A homologação autenticada por integrante e em aparelhos físicos permanece pendente.


## Evolução 08 · O ciclo do Clube · 01/12/2026

O commit `3aebc8f` foi enviado à `main`. A migration aditiva `0027_monthly_club.sql` foi aplicada no D1 dedicado `clube-dos-gamers-prod`; Wrangler confirmou zero migrations pendentes. O backup prévio está em `.local/performance-backups/pre-0027-monthly-club.sql` (1.100.912 bytes, não versionado).

O Worker dedicado `clube-dos-gamers` foi publicado em `https://clubedosgamers.marioserafim.com.br`, versão `5b1c9b04-3bfe-4d29-9278-046fb2de1fd5`, startup reportado de 126 ms. Home, manifesto e `/sw.js` responderam 200. `/api/posts` e `/api/club/month` sem sessão responderam 401 com `Cache-Control: no-store, private`.

O D1 manteve Chrono Trigger como ciclo ativo `2026-11`; nenhum ciclo de dezembro foi criado. A enquete de janeiro de 2027 está aberta e fecha em 2 de janeiro à meia-noite de Fortaleza. O trigger `*/15 * * * *` entrega Web Push agendado, executa limpezas periódicas e só avalia o sorteio no dia 02 local após o fechamento. Conforme autorização, foi removido apenas o horário `lastro-api */5 * * * *`; os outros dois horários do Lastro e os demais triggers da conta foram preservados, mantendo cinco triggers no total. Nenhuma data ou local de encontro foi definido em código.

Validação: `pnpm typecheck` aprovado; `pnpm test` passou 37/37; `pnpm test:ui` passou 11/11 nos oito tamanhos de tela; Wrangler build e deploy aprovados; `git diff --check` passou. O benchmark de feed sintético e sua ressalva sobre páginas de tamanhos distintos constam em `docs/EVOLUTION08.md`.

Política de custo zero verificada antes do deploy no painel da conta: Workers Free, 1.280/100.000 requisições Worker no dia; D1 agregado com 1,96M/5M linhas lidas, 4,44k/100k linhas escritas, 24,42 MB/5 GB e 10/10 bancos; conta abaixo do marco de alerta de 70%. O banco do Clube ficou em 1.282.048 bytes após a migration; nenhum D1, serviço, dependência ou plano pago foi adicionado. Detalhes funcionais e de custo em `docs/EVOLUTION08.md`.


## Pacote Android · 02/12/2026

Aplicativo Android 1.0.0 preparado com Trusted Web Activity para o domínio oficial, assinatura local e Android mínimo 6. APK em public/downloads/clube-dos-gamers.apk, associação pública em public/.well-known/assetlinks.json e botão de download no próprio perfil em navegadores Android. Chave e senha ficam em .local/android-signing, fora do Git, e precisam ser preservadas para atualizações. Build local, lint sem erros, assinatura e manifesto conferidos; typecheck e 38 testes web aprovados. Teste móvel local confirmou download e associação. Detalhes, avisos e limitações em docs/ANDROID.md. A homologação física e a associação em produção permanecem pendentes. Nenhum deploy, serviço pago, migration ou chamada de API adicional.


## Publicação do desempenho móvel e APK · 02/12/2026

Os commits `c5cc072` e `81a257c` foram publicados no Worker dedicado `clube-dos-gamers`, versão `53d9ef2d-414b-411b-b3b1-42d40dd4a4f6`, no domínio oficial. A publicação contém o retorno rápido ao feed, correções de formulários móveis, botão Android no perfil e APK assinado. Wrangler confirmou zero migrations pendentes. `pnpm typecheck` e `pnpm test` (38/38) passaram antes do deploy. O APK e `/.well-known/assetlinks.json` responderam 200 e coincidiram byte a byte com o build local; o módulo do perfil também coincidiu. `/api/me`, `/api/posts` e `/api/club/month` responderam 401 sem sessão. A home respondeu 200 com o bundle novo e um beacon injetado pela Cloudflare, por isso o HTML transferido difere dos bytes locais. Não houve teste autenticado nem homologação em aparelho físico nesta publicação.

A conta foi conferida no painel antes do deploy: Workers Free com 721/100.000 requisições no dia; D1 agregado com 691,29 mil/5 milhões de linhas lidas, 888/100 mil escritas, 24,44 MB/5 GB e 10/10 bancos. Plano e quotas permaneciam abaixo de 70% nos medidores de consumo. O deploy usou apenas o Worker, D1 e Static Assets existentes. O APK está em `https://clubedosgamers.marioserafim.com.br/downloads/clube-dos-gamers.apk`.

## Publicação das tarefas recorrentes · 04/12/2026

Commit 56d4617 publicado no Worker clube-dos-gamers, versão 6b367817-8a9d-40b6-acd9-1c6a09a4ff72. Home, manifesto e service worker responderam 200. JavaScript e CSS coincidem com o build local. APIs de sessão e publicações responderam 401 sem autenticação com private, no-store.

Conferência pelo painel autenticado resolveu a pendência de custo descrita acima. Workers Free confirmado, 475/100.000 requisições e 100/200.000 eventos no dia. D1 agregado com 559,92 mil/5 milhões de linhas lidas, 780/100 mil escritas e 25,02 MB/5 GB. Reutilizados os recursos dedicados existentes. Permanecem as pendências WebKit e de homologação física já registradas.

## Capas do acervo e abertura do perfil · 04/12/2026

O acervo completa título e capa ausentes dos jogos IGDB em um lote de até 24 IDs, pelo serviço e cache existentes. Uma falha preserva os registros pessoais. A consulta é opcional e respeita os limites existentes da integração. Pode acrescentar uma consulta IGDB por página sem metadados no cache, sem nova chamada Worker pelo navegador ou consulta D1. O perfil carrega a biblioteca de conquistas sob demanda para reduzir seu módulo inicial. Typecheck e os 36 testes passaram.

Correção 6c0bef0 publicada no Worker dedicado, versão cd286082-33df-4eda-87f0-6a6fed88cb22. Typecheck, 36 testes e dois cenários WebKit de perfil/acervo aprovados. Home respondeu 200. A melhora percebida de tempo aguarda teste do integrante.
