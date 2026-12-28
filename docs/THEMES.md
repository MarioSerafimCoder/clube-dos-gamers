# Temas do Clube dos Gamers

O seletor fica no perfil da própria conta em `#/perfil/:id/temas`, com atalho em Aparência e temas nas Configurações. A galeria reúne o Arcade Moderno e cinco identidades de console com ilustrações em pixel art. A prévia do Início mostra a ficha real do jogo do mês, incluindo a capa cadastrada, e a carteirinha usa dados de exemplo. Ambas refletem o tema e a luminosidade escolhidos. É possível ampliar a prévia e deslizar sobre ela para alternar entre temas. O selo “Em uso” indica o tema salvo.

A prévia em modo automático acompanha a luminosidade do sistema. “Aplicar tema” grava a escolha e oferece “Desfazer”. Voltar leva à origem e restaura a escolha salva. Uma escolha salva com conexão descarta a pendência offline anterior do mesmo dispositivo.

No celular, o rodapé da galeria ocupa o lugar da navegação inferior e mantém “Aplicar tema” visível durante a rolagem, inclusive a 320 px.

As cinco ilustrações fornecidas pelo clube foram recortadas em WebP transparente e somam 57.494 bytes. Elas carregam ao abrir o seletor pelos Static Assets existentes. O mascote usa a marca do Arcade Moderno. A ficha do jogo do mês reutiliza a leitura autenticada `/cycles/current`, com o mesmo cache em memória de 60 segundos do Início. Uma abertura da galeria sem cache recente pode gerar uma leitura adicional do Worker e D1. A alternância de tema, tela e ampliação compartilha a resposta já carregada, sem polling. A capa usa o componente de imagem existente. Se a consulta falhar ou não houver jogo escolhido, a prévia informa a situação. A atualização reutiliza a infraestrutura e as proteções atuais, com orçamento adicional de R$ 0,00. [Política de custo zero](../ZERO_COST_POLICY.md)

## Identidades e paletas

Na navegação móvel do Mega Drive, a arte com a inscrição 16-BIT ocupa uma faixa acima dos cinco controles. A altura da barra continua em 84 px e os controles preservam áreas de toque de pelo menos 44 × 44 px. O atalho Clube usa o símbolo temático, a seleção também sublinha o rótulo e a ficha do mês ganha um friso inspirado no encaixe do cartucho. O fundo atenua a grade atrás do conteúdo principal.

No PlayStation móvel, o aro da tampa do CD ocupa uma área maior dentro do cabeçalho, os controles usam foco claro com contorno escuro e Jogos reaproveita o acabamento de visor. Os temas preservam os rótulos e as ações atuais. A atualização reutiliza CSS e ativos locais e mantém as regras do desktop.

| ID | Console | Paleta principal |
|---|---|---|
| `snes` | Super Nintendo | `#201A34`, `#35294D`, `#643CB0`, `#DEDBE6` |
| `playstation` | PlayStation | `#23262D`, `#414650`, `#7296BA`, `#D5D4CF` |
| `gameboy` | Game Boy | `#303832`, `#879B69`, `#B6C28B`, `#F1E8CA` |
| `gameboy-color` | Game Boy Color | `#261C38`, `#794698`, `#CBDC51`, `#EFE6D5` |
| `megadrive` | Mega Drive | `#080C19`, `#1B3265`, `#568BFF`, `#FFDB63` |

`shared/appearance.ts` é a fonte de nomes, metadados, paletas, validação e tokens. `scripts/generate-console-themes.mjs` gera os tokens claros e escuros em `src/console-theme-tokens.css`; `pnpm themes:check` impede que o bundle publique tokens fora de sincronia.

## Tokens semânticos

As duas variações de cada identidade usam tonalidades acessíveis inspiradas na paleta principal. Os componentes usam tokens para fundo, superfície, superfície elevada, borda, texto, texto secundário, texto sobre cartão, primária, contraste primário, secundária, destaque e texto do destaque, ícones, navegação, campos, botões, foco, sombra e estados de erro, sucesso e alerta. Cor de texto, texto secundário, destaque textual, texto em cartões, texto de botões e texto da navegação selecionada são verificados para contraste WCAG AA (4,5:1).

O fundo claro do Game Boy é creme, e os cartões de conteúdo usam grafite esverdeado com texto creme; a navegação e seleção usam a escala oliva/sálvia. A versão escura usa fundo grafite e superfícies elevadas derivadas da paleta. Fotografias, capas, avatares, sprites e ilustrações de conquistas não recebem filtros.

O Game Boy original usa botões pixelados em relevo, seleção em verde LCD e um direcional com botões vinho no cabeçalho. O tema reutiliza o bundle e a fonte local, sem novas requisições ou operações no D1.

O Super Nintendo usa uma carcaça cinza-lilás com encaixe roxo e uma paisagem original de 16 bits no visor azul. Nome, avatar, XP, conquistas e QR continuam sendo exibidos pelos componentes da conta. As abas do perfil usam as teclas Y/X/B e o rodapé flutuante usa base prateada e seleção violeta. Início, Jogos, Clube e diálogos compartilham o cabeçalho, os controles em relevo e o acabamento do tema. Os PNGs transparentes da [carcaça](../public/design/snes-profile/carcaca.png) e do [panorama](../public/design/snes-profile/panorama.png) somam 437.529 bytes e são carregados na carteirinha completa. O tema respeita a redução de movimento e usa apenas os recursos estáticos existentes, sem consultas adicionais ao Worker ou ao D1.

No Mega Drive móvel, o cabeçalho grafite, a grade de fundo e os cinco símbolos da navegação compartilham a identidade da carteirinha. A ação Criar usa a tecla vermelha e a seção ativa usa realce azul com texto amarelo nos dois modos. O perfil conserva a moldura de 16 bits, com nome e identificação legíveis, experiência em uma linha própria, acesso às conquistas com rótulo e controles A/B. As quatro seções do perfil formam uma grade de duas por duas com áreas de toque de pelo menos 44 px. As seções internas usam uma carteirinha compacta e a barra inferior de todas as rotas mantém a arte da base em 84 px de altura. Os campos de conteúdo seguem as superfícies clara e escura do tema. O cartão compacto do jogo do mês conserva a moldura e a ação “Ver detalhes”. Cabeçalho e navegação reutilizam os recursos estáticos existentes. Sem novas chamadas de API, operações D1 ou serviços.

O PlayStation mantém a mesma carcaça metálica e base ilustrada nas telas móveis, incluindo Início, Jogos, Clube e Perfil. Os cinco símbolos físicos da navegação são os da base do perfil; o LED azul acompanha a seção ativa. Abas e botões compartilham as faces chanfradas prateada, grafite e azul, e o jogo do mês usa acabamento CRT. A carteirinha mantém a paisagem noturna original e as teclas de cruz e quadrado. Fechar usa círculo nos painéis Criar, Carteirinha e editor de publicações. As superfícies respondem ao modo claro ou escuro e os controles mantêm rótulos acessíveis e foco visível. A prévia da galeria usa a mesma base de navegação. Reutilizados os arquivos estáticos existentes, sem novas dependências ou consultas às APIs do clube.

O Game Boy Color usa moldura violeta texturizada, tela LCD verde na carteirinha, controles com ícones monocromáticos, ação de QR em verde-lima e painéis de perfil claros ou escuros conforme a preferência. O acabamento vem de CSS e dos ícones, da marca e das artes que o aplicativo já carrega.

O card de perfil do Arcade Moderno segue a carteirinha do Clube dos Gamers nos modos claro e escuro. A tipografia pixelada e as faixas angulares vermelhas e amarelas aparecem sobre fundo escuro texturizado. O card mantém avatar, nome, apelido, registro, ingresso, XP, biografia, capa e conquistas quando disponíveis.

## Identidade do perfil nas demais telas

O Início reaproveita o acabamento da carteirinha no jogo do mês, inclusive antes da escolha do jogo. O Arcade Moderno usa grafite e faixas vermelha e dourada. O Game Boy combina visor LCD com teclas vinho. O Game Boy Color usa a moldura violeta e a seleção verde-lima. Super Nintendo, PlayStation e Mega Drive mantêm seus visores e teclas de console.

As abas de Jogos, os atalhos do Clube e de Criar, as ações selecionadas das publicações e a navegação lateral usam os acabamentos definidos em `src/theme-surfaces.css`. A navegação inferior reserva 8 px entre as ações. No Mega Drive, a barra inferior permanece com 84 px ao mudar de seção. O cabeçalho móvel mede entre 64 e 76 px, além da área segura, e distribui a marca, o símbolo do console e os controles em três colunas. O teste `tests/browser/visual-check.spec.ts` compara a navegação das quatro rotas, verifica largura e alvos de toque a 320 e 390 px e registra capturas em claro e escuro. A revisão reutiliza CSS e arquivos estáticos existentes, sem novas consultas, serviços, dependências ou custo adicional.

## Elementos de hardware e interação

Nos cabeçalhos móveis de Mega Drive e PlayStation, a marca do clube usa uma escala reduzida e preserva sua proporção, com espaço para a marca do console e os controles de sessão.

Os quatro temas de console usam molduras de perfil, botões e cenas em arquivos locais. A navegação móvel continua flutuante e o menu Criar mantém Publicar no feed, Compartilhar foto e Avaliar jogo em todas as seis aparências. Cada tema dá resposta própria aos botões e respeita a preferência de movimento reduzido.

## Persistência e compatibilidade

O D1 continua guardando um JSON privado por integrante em `appearance_preferences`. `consoleTheme` e `mode` são campos adicionais ao tema legado. Um cliente antigo que não envia esses campos mantém a escolha de console e luminosidade já gravada. Preferências legadas sem os campos novos são exibidas sem substituição; o integrante pode escolher uma identidade nova voluntariamente.

A migration `0041_arcade_moderno.sql` torna Arcade Moderno automático para novas contas. Preferências e contas antigas mantêm suas escolhas. O Arcade Moderno usa Space Grotesk, Pixelify Sans e IBM Plex Mono e alterna a marca oficial conforme a luminosidade. Cache local, fila offline e comunicação entre abas são particionados pelo ID opaco do integrante e armazenam apenas aparência. O HTML aplica o último tema confirmado com `theme-bootstrap.js` antes de iniciar React; `/me` substitui esse valor pela preferência do servidor após validar a sessão. Logout e sessão expirada limpam a referência local e a fila pendente. A próxima conexão sincroniza uma preferência offline por `PUT /appearance`.

## Validação

`tests/appearance.test.mjs` checa as cinco paletas, o padrão de novos integrantes, a compatibilidade de entradas legadas, os dez conjuntos de tokens e contraste mínimo WCAG AA. `tests/browser/frontend.spec.ts` cobre prévia sem chamada de feed, aplicação, modo automático, troca entre abas, recarregamento e capturas do feed, perfil, jogos, Avatar Studio, conquistas e seletor para cada console. `tests/browser/super-nintendo.spec.ts` verifica as cinco áreas principais do tema e o contraste visual da navegação nos dois modos. `tests/browser/mega-drive.spec.ts` percorre as mesmas áreas, verifica o visual do jogo do mês e testa os controles de publicação a 320 px.

Os perfis móveis de PlayStation e Mega Drive usam molduras, controles e bases inspirados nas referências fornecidas, com avatar, progresso e publicações vindos dos dados do clube.

As seis aparências têm GIFs decorativos no cabeçalho ou na marca do console, na carteirinha e na navegação móvel. Os dois Game Boys usam LEDs pulsantes e uma camada de cenário. A preferência do sistema ou do clube por movimento reduzido mantém a versão estática. O navegador baixa apenas os GIFs usados pela aparência ativa. Os arquivos são servidos como Static Assets, sem novas chamadas de API, consultas D1 ou dependências em produção.

No Arcade Moderno, apenas as pontas da chama da logo se movem no cabeçalho. A caveira e o texto ficam fixos, com contraste para os modos claro e escuro. Cada modo carrega um único GIF para a marca quando a animação está ativa e usa o SVG correspondente com movimento reduzido.

O cabeçalho móvel PlayStation mantém as marcas em alto contraste abaixo da tampa e da área segura. No modo escuro do Game Boy, um aro verde fosco separa o LCD da carcaça e a faixa superior dá contraste à marca do console.

## Sincronização e publicação de temas

A branch `main` do GitHub é a referência do código em produção. Antes de editar, confirme a branch atual, faça fetch de `origin` e compare HEAD com `origin/main`. Se houver alterações locais, preserve-as e integre-as sem sobrescrever o trabalho existente; não publique a partir de uma branch antiga.

O comando `pnpm themes:check` verifica os tokens e os GIFs dos temas (presença, referências CSS e múltiplos quadros). O comando `pnpm build` incorpora essa checagem. Execute `CLUB_MOBILE=webkit pnpm exec playwright test tests/browser/theme-gifs.spec.ts` em ambiente compatível para validar as seis aparências e as animações do Arcade Moderno e do Game Boy.

O menu móvel do Game Boy mantém a base compacta com margens, a seleção verde LCD, o botão Criar vinho e o indicador animado. Publique a revisão validada com `pnpm deploy` e confirme o CSS e os GIFs no domínio de produção. Artes privadas de colecionáveis permanecem fora do Git público.

A ficha do jogo do mês compartilha a estrutura aprovada com bordas e sombras leves em todas as aparências. Cabeçalho do cartão e seleção usam primária/contraste do tema; texto e superfícies usam os tokens locais. A mídia ilustra a plataforma do título independentemente da aparência selecionada. No PlayStation e no Mega Drive, os símbolos próprios do hardware substituem os ícones comuns nos controles descritos acima.

A coleção de cartas e a tela de detalhe também usam a superfície, os campos e a tipografia da aparência ativa. Os botões de escanear, filtrar e virar a carta compartilham o acabamento da seleção em cada console. Cabeçalho e rodapé reproduzem as cores da carcaça e das barras do tema. As artes conservam a proporção física de cada carta.

## Conferência da ficha mensal · 18/12/2026

As novas identidades dos consoles e seus símbolos de hardware são preservados. O teste `monthly-ui.spec.ts` confere a ficha em seis temas, nos modos claro e escuro e a 320 px. Também mede as bordas de 1 px e as sombras discretas dos cartões e controles para impedir que o relevo geral dos temas altere o acabamento aprovado da página.

As mídias são escolhidas pela plataforma do título, sem relação com a aparência. O teste renderiza capa local dentro de cartuchos Super Nintendo, Game Boy e Mega Drive, disco PlayStation, miniDVD GameCube, UMD PSP e capa neutra de PC. O miniDVD ocupa dois terços da largura do disco comum também no celular. Aliases e plataformas desconhecidas continuam cobertos pelos testes de identificação. Capturas e medições ficam em `.local/screenshots/monthly-ui/`, fora do Git. Sem serviços, dependências, consultas de produção ou consumo adicional nas franquias compartilhadas.

## Refinamento de UX/UI · 19/12/2026

Os seis temas compartilham a mídia física da plataforma do jogo, estados de participação e etapa na ficha, quatro abas de perfil em duas colunas, rótulos legíveis, XP restante e áreas de toque. A galeria usa a capa do jogo na prévia real do cartão compacto. O PlayStation claro recebe cartões mais luminosos, e os fundos Game Boy Color e Mega Drive usam texturas discretas. Os ajustes preservam a estrutura e os controles temáticos, com cinco PNGs transparentes locais e sem novas chamadas de API ou operação D1.

Na galeria, cada ilustração tem uma área própria de 52 px e espaçamento de 5 px até o nome. O cartão pode crescer para acomodar nomes em duas linhas e o selo “Em uso”, inclusive a 320 px. O teste `theme-picker-layout.spec.ts` verifica o espaçamento nas seis aparências, nos modos claro e escuro e em três larguras. A correção usa apenas CSS, sem novas consultas, recursos, dependências ou impacto adicional nas franquias compartilhadas.
