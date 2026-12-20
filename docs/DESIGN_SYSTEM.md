# Design system do Clube dos Gamers

Na interface social, Pixelify Sans compõe títulos e Inter compõe texto e controles. O cabeçalho mede 56 px no celular e 62 px no desktop. A Home usa uma coluna para jogo do mês e publicações. A central usa cards com ações próximas ao status. Indicação e criação usam o estilo primário, ícones de ação usam o secundário, e links auxiliares usam o estilo discreto. Diálogos de atividades tornam-se folhas inferiores até 767 px e respeitam as áreas seguras. Na grade compacta do perfil, o texto da miniatura usa `--color-surface-text` sobre `--color-surface`. As duas cores mudam juntas ao trocar o tema. Os cinco temas usam os mesmos componentes e estados de foco, com animações vinculadas à preferência de movimento reduzido.

O conjunto de ícones comum tem geometria de 32 × 32, traço uniforme e passos discretos de pixel em `src/icon-paths.ts`. `Icon` herda a cor do controle. PlayStation e Mega Drive usam símbolos próprios de hardware nos controles temáticos do celular, com os mesmos rótulos e estados acessíveis. As artes ficam em `public/design/`. A referência móvel de 390 × 844 orienta a identidade e as cinco ações da navegação inferior.

## Marca oficial

O cabeçalho e as telas de acesso usam o logotipo horizontal do PDF vetorial oficial. Uma máscara SVG aplica a cor de texto da superfície, com contraste nos modos claro e escuro. O brasão colorido aparece na apresentação de acesso em telas largas. A prévia social usa a versão horizontal colorida sobre fundo claro.

O símbolo oficial do PDF aparece nos estados vazios genéricos e compõe os ícones do navegador, da PWA, da página offline e do projeto Android. Os arquivos web ficam em `public/brand/` e `public/icon*`. O cache estático v5 substitui a versão anterior e armazena apenas recursos públicos nessas rotas. São arquivos locais, sem chamadas adicionais de API, operações D1, dependências ou serviços.

## Tokens

As onze cores do briefing são variáveis em :root de src/style.css. Fundo #17151A, superfície #252226, borda #423B3E, texto #F6DFB8, secundário #B2A49B, vermelho #E74736, militar #526843, verde claro #93B779, laranja #E99A50, profundo #1C302A e preto #151318.

Fontsource fornece Inter Variable e Pixelify Sans Variable sob SIL Open Font License. Os dois arquivos latinos WOFF2 são auto-hospedados. As licenças acompanham os pacotes instalados.

## Componentes

Nas fichas e nos controles dos jogos, Salvar selecionado tem fundo amarelo e Favoritar selecionado tem fundo rosa. No acervo do perfil, os dois controles ficam sobre a capa, em círculos de 44 px com fundo escuro; título e progresso usam texto branco sobre degradê escuro. A nota fica na faixa inferior e abre o seletor de estrelas em diálogo. No catálogo, as ações continuam abaixo da capa. Estrelas avaliadas ficam amarelas com contorno escuro para leitura nos temas claros. Esses estados persistem independentemente do tema e de movimento reduzido; desmarcar ou uma falha na gravação restaura o estado correspondente.

src/ui.tsx fornece ícones, avatar, campos, formulário com feedback, modal nativo, estados vazio/erro/carregando, capa e controles de conquistas. As telas usam cards, seletores nativos, progress, details e dialog. O modal mantém o foco e retorna ao controle de origem. No mobile, ele ocupa a base da tela.

Controles de navegação e botões usam áreas de toque de 44 px. As ações compactas do perfil e os sprites usam 40 px, com espaçamento de 4 ou 8 px entre alvos. O foco usa contorno laranja. O contraste de texto principal e secundário atende a leitura sobre fundo e superfície. Verde militar funciona como preenchimento ou contorno. Feedback destrutivo usa vermelho. Animações respeitam prefers-reduced-motion. Safe areas são aplicadas ao rodapé e aos modais.

## Personagens do clube

O kit original fornecido pelo usuário é a fonte dos sprites do personagem. As peças mantêm a mesma origem e vêm de um atlas de 64 px por célula. O avatar é composto em canvas com interpolação desativada e usa os mesmos enquadramentos do avatar do clube. O editor divide os controles em Corpo, Rosto, Roupas e Acessórios, com prévia e restauração da seleção salva. O kit fornece oito variações de tom de pele sobre um corpo, 12 penteados com seis cores, além da opção sem cabelo. Sobrancelhas independentes não estão incluídas no material fornecido.

A respiração e o balanço usam transformações no canvas. As piscadas são desacopladas por tempos variáveis. O aplicativo interrompe a animação fora da área visível ou com a aba em segundo plano. A configuração do dispositivo e `prefers-reduced-motion` suspendem a animação.

## Ficha do jogo do mês

A ficha usa um cenário horizontal quando há arte cadastrada, capa oficial em destaque, ícone pequeno da mídia, galeria de imagens e identificação, progresso e avaliação, participação do clube, etapas numeradas, sinopse e ações secundárias. Em “Quem está jogando”, cada integrante aparece com a foto do perfil cadastrada e iniciais quando a foto está ausente ou indisponível. As bordas são finas e as sombras discretas. Superfícies, texto, foco e seleção vêm dos tokens de cada tema nos modos claro e escuro. Progresso e nota preservam seus contratos. A administração aparece em seção própria.

As cinco artes originais fornecidas pelo proprietário foram recortadas em PNG transparente para Super Nintendo, disco, Mega Drive, Game Boy e Game Boy Color. Na estante a capa é enquadrada na etiqueta; na ficha a capa aparece separada e o ícone identifica a mídia. O componente compartilhado usa o formato identificado por plataforma no Clube, ficha e estante. O cartão compacto do Início e sua prévia usam a capa do jogo. GameCube recebe um disco menor. Formatos reconhecidos sem arte fornecida usam molduras CSS, e formatos ambíguos ou desconhecidos usam capa neutra. A mídia permanece identificável com a capa indisponível. A inspeção respeita redução de movimento e usa diálogo nativo.

As cinco artes são locais e somam 783.484 bytes. Elas carregam sob demanda nos Static Assets existentes. A capa reutiliza a URL cadastrada e o tratamento atual de erros. Os avatares reutilizam o diretório de membros, a rota privada de imagens e o cache HTTP existente. Cada foto carregada ou revalidada pode consumir uma requisição ao Worker e a leitura D1 da rota atual. Sem novas APIs, dependências ou recursos de infraestrutura. A publicação depende da verificação das franquias gratuitas compartilhadas.
