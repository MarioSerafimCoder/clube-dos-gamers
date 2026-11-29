# Experiência do Clube dos Gamers

O mobile mostra o jogo do mês e o encontro antes do feed. Início, Jogos, Publicar, Encontros e Perfil ficam na navegação inferior. Desktop com espaço usa navegação à esquerda, feed central e encontro, integrantes, votação e recado à direita. Abaixo de 1200 px, o encontro volta para a coluna principal.

O compositor comprime fotos antes do envio e exibe prévias removíveis. Publicações podem associar jogo, encontro, link, spoiler e menções. A galeria amplia fotos em dialog e permite deslizar para trocar. Spoilers ocultam texto, links e fotos. Comentários, edição, exclusão e fixação usam as permissões do backend. Compartilhamento usa um link privado. Links para publicações antigas percorrem a paginação até localizar o item.

Jogos oferece as abas Explorar, Acervo do clube e Votações. Explorar combina filtros de plataforma, gênero, tema, década e intervalo/ano, busca e ordenação com paginação; detalhes IGDB mostram informações, arte, semelhantes, notas externas e resenhas. A ficha mantém separado o acervo pessoal, estado, favorito, lista Quero jogar, histórico e nota do integrante. Resenhas usam o feed do clube e não alteram a votação do jogo do mês. Votações mostram o prazo, as justificativas e o resultado. A administração confirma um líder após o encerramento. Encontros oferecem presença em um toque, disponibilidade, contribuições, mapa, arquivo de calendário e álbum via feed relacionado.

Perfil permite fotos privadas, preferências e histórico. Administração oferece convites, aprovação/bloqueio, jogos, ciclos, votações, encontros e avisos. As mensagens de sucesso são anunciadas por role=status. Erros ficam próximos da ação e permitem tentar novamente.

## Limitações do contrato atual

GET /posts fornece o total de curtidas e GET /polls/:id/results fornece os totais de votos. Ambos precisam incluir o estado atual do usuário para restaurar a seleção após navegar ou recarregar. Até a correção, o botão indica a seleção somente após uma ação confirmada nesta tela. O menu da publicação oferece retirar a curtida mesmo após recarregar. Nenhuma seleção é persistida no dispositivo.

GET /cycles/:id/participants inclui a nota somente quando existe progresso. O frontend permite participar antes de avaliar. A tela de histórico de perfil usa os limites atuais do backend, de 50 ciclos e 30 encontros.

As capas de jogos são URLs públicas configuradas pela administração. Elas exigem permissão HTTPS na CSP e usam referrerPolicy=no-referrer. Fotografias do clube continuam na rota privada autenticada. A prévia de link mostra domínio e endereço. Metadados Open Graph dependem de uma futura rota do backend que valide destinos.

Recuperação por e-mail, conquistas e retrospectivas exibem sua disponibilidade real. Google aparece somente com provedor configurado. A aplicação está publicada no domínio oficial. O teste completo OAuth ainda depende das credenciais Google.

## Verificação

A suíte Playwright usa Worker e D1 locais isolados do desenvolvimento. Chromium verifica cadastro e login, upload, curtida, comentário, galeria, participação, voto, presença, contribuição, perfil, convite administrativo, logout, fallback offline e a exploração IGDB simulada. Emulação iPhone com WebKit verifica o fluxo da exploração, filtros, ficha, acervo, nota, imagens e resenhas. Capturas são geradas em .local/screenshots/ nas larguras 320, 360, 390, 430, 768, 1024 e 1440. Também há capturas de login e encontro em 390 px. Emulação WebKit não equivale a homologação em iPhone físico.

Os testes automatizados usam Chromium e WebKit em emulação móvel. Testes físicos em Safari iOS e Chrome Android continuam pendentes. Screenshots usam dados fictícios em um banco efêmero.

Na Evolução 02, a busca IGDB aparece no catálogo, no compositor e na indicação. A publicação mostra o progresso do envio de imagens. A lista de votação recupera o voto e sinaliza empate após o prazo. O coração responde de imediato e retorna ao estado anterior se a API falhar.

No próprio perfil, em iPhone ou iPad, o botão **Salvar app** explica como adicionar o Clube dos Gamers à Tela de Início pelo Safari. O botão aparece quando a pessoa está usando o navegador e desaparece ao abrir o app instalado.

## Evolução 06 · UX/UI Experience

A página inicial abre pelo feed; o compositor fica no topo da linha do tempo e o jogo do mês e o próximo encontro aparecem em cartões compactos depois das publicações. O retorno da home restaura a posição da rolagem. Atualizar por botão ou puxar a tela no topo invalida as consultas do app. O feed e o catálogo mantêm carregamento paginado.

A navegação principal usa Início, Jogos, Criar, Clube e Perfil. Criar abre uma folha de ações para publicação, foto, registro de sessão, avaliação e desafio, encaminhando para as fichas e formulários já existentes. O Clube reúne encontros, calendário, galeria, votações, desafios e integrantes; as rotas anteriores continuam válidas.

O compositor prioriza texto e fotos, esconde os campos opcionais atrás de ferramentas, salva o rascunho no dispositivo e confirma o descarte. As imagens mantêm prévia removível e compressão local. Em telas móveis, o formulário respeita a área segura e mantém ação de publicar disponível no cabeçalho.

A central de notificações agrupa por período, oferece filtros por tipo, marca todas como lidas no servidor e abre o destino correspondente ao tocar na mensagem. O horário relativo aparece à direita e a data completa continua disponível pelo rótulo acessível. O serviço mantém limites por integrante e não altera campanhas, publicações ou permissões administrativas. Datas do feed também são relativas, com data e hora completas disponíveis no rótulo acessível.

O refinamento visual preserva logotipo, paleta e sprites; Pixelify fica em títulos e identidade, com Inter nos controles e textos operacionais. Os testes de tela usam dados fictícios e medem overflow nas sete larguras registradas em `.local/screenshots/`.

No catálogo, o título introdutório foi reduzido, a ordenação fica junto da busca, filtros avançados abrem em uma folha inferior com chips removíveis e as capas usam o tamanho IGDB de maior resolução disponível. A grade mantém proporção 3:4 e nomes podem ocupar duas linhas. A tela de criação ocupa a altura disponível no celular, respeitando as safe areas. O perfil mantém seu cartão compacto e organiza os atalhos secundários em botões com ícones. O primeiro carregamento do feed usa esqueletos com a forma das publicações.
# Evolução 05

A seção Diagnóstico da administração consulta indicadores apenas quando aberta e separa valores medidos, recursos configurados e informações indisponíveis. As notificações Push abrem a votação, o ciclo, o encontro ou o desafio correspondente quando o destino é válido; outros tipos abrem a central de notificações. O aplicativo exige autenticação antes de mostrar conteúdo privado.
