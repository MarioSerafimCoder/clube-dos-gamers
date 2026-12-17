# Temas do Clube dos Gamers

O seletor fica no perfil da própria conta em `#/perfil/:id/temas`, com atalho em Aparência e temas nas Configurações. A grade de duas colunas reúne o Arcade Moderno e cinco identidades de console com ilustrações em pixel art, amostras de cores e ano de lançamento. O contorno e o selo identificam a seleção. A prévia usa o fundo, o texto, as ações e a aba selecionada do tema e da luminosidade em edição. A escolha é gravada depois de “Aplicar tema”. Cancelar restaura a preferência aplicada.

A prévia em modo automático acompanha a luminosidade do sistema enquanto o seletor está aberto. Sair da página restaura a última escolha confirmada. Uma escolha salva com conexão descarta a pendência offline anterior do mesmo dispositivo.

Em telas móveis, o seletor abre com uma transição de opacidade. A largura permanece dentro da tela desde o primeiro quadro, inclusive a 320 px.

As cinco ilustrações fornecidas pelo clube foram recortadas em WebP transparente e somam 57.494 bytes. Elas carregam ao abrir o seletor pelos Static Assets existentes. O mascote usa a marca do Arcade Moderno. A atualização visual não acrescenta consumo das franquias do Worker e do D1 ou chamadas a serviços externos. [Política de custo zero](../ZERO_COST_POLICY.md)

## Identidades e paletas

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

O Super Nintendo usa carcaça cinza-lilás, logo do console no cabeçalho móvel, controles com ícones monocromáticos e ação de QR em magenta. A carteirinha tem fundo violeta sólido. A navegação flutuante tem base escura e realce amarelo na aba selecionada. A resposta dos botões respeita a redução de movimento. O tema usa o logo fornecido como arquivo estático, sem operações adicionais no Worker ou no D1.

O Mega Drive usa a grade de perspectiva da prévia do Início, superfícies grafite e molduras azuis. A moldura do jogo do mês inclui o botão “Ver detalhes”. No modo escuro, a navegação usa ícones claros e seleciona em amarelo. O modo claro conserva a geometria e usa texto escuro para contraste. A ilustração é estática e decorativa. O jogo do mês, o feed e as demais áreas exibem os dados do clube pelas rotas existentes.

O PlayStation usa uma moldura CRT fotorealista e mantém a carcaça metálica nos controles. As ações do perfil, Criar e Fechar usam os mesmos ícones monocromáticos dos demais temas. O visor embutido combina linhas de varredura com uma paisagem noturna original em pixel art. A moldura do visor e a textura da carcaça vêm da mesma imagem gerada. O cabeçalho tem tampa circular, as abas compartilham uma base metálica e o realce azul fica na borda inferior da seleção. As miniaturas do perfil usam molduras chanfradas. A abertura do visor e as microinterações respeitam a redução de movimento. Os arquivos WebP são estáticos e não acrescentam chamadas de API.

O Game Boy Color usa moldura violeta texturizada, tela LCD verde na carteirinha, controles com ícones monocromáticos, ação de QR em verde-lima e painéis de perfil claros ou escuros conforme a preferência. O acabamento vem de CSS e dos ícones, da marca e das artes que o aplicativo já carrega.

O card de perfil do Arcade Moderno segue a carteirinha do Clube dos Gamers nos modos claro e escuro. A tipografia pixelada e as faixas angulares vermelhas e amarelas aparecem sobre fundo escuro texturizado. O card mantém avatar, nome, apelido, registro, ingresso, XP, biografia, capa e conquistas quando disponíveis.

## Elementos de hardware e interação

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

A ficha do jogo do mês compartilha a estrutura aprovada com bordas e sombras leves em todas as aparências. Cabeçalho do cartão e seleção usam primária/contraste do tema; texto e superfícies usam os tokens locais. A mídia ilustra a plataforma do título independentemente da aparência selecionada. Os ícones do perfil e da navegação ficam visíveis em todos os temas, sem substituições por letras ou sprites de hardware.
