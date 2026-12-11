# Temas do Clube dos Gamers

O seletor fica no perfil da própria conta em `#/perfil/:id/temas`, com atalho também em Configurações. Ele apresenta o Arcade Moderno e cinco identidades de console e uma miniatura CSS da interface, permite pré-visualização imediata e grava somente depois de “Aplicar tema”. Cancelar restaura a preferência aplicada.

Voltar ao perfil também restaura a última escolha confirmada. A prévia em modo automático acompanha a luminosidade do sistema enquanto o seletor está aberto. Uma escolha salva com conexão descarta a pendência offline anterior do mesmo dispositivo.

## Identidades e paletas

| ID | Console | Paleta principal |
|---|---|---|
| `snes` | Super Nintendo | `#292735`, `#454152`, `#8875B5`, `#E2DDE8` |
| `playstation` | PlayStation | `#23262D`, `#414650`, `#7296BA`, `#D5D4CF` |
| `gameboy` | Game Boy | `#303832`, `#879B69`, `#B6C28B`, `#F1E8CA` |
| `gameboy-color` | Game Boy Color | `#29243D`, `#77649E`, `#BED68A`, `#F0EDE4` |
| `megadrive` | Mega Drive | `#191C23`, `#303B4C`, `#BC4C45`, `#E4E0D8` |

`shared/appearance.ts` é a fonte de nomes, metadados, paletas, validação e tokens. `scripts/generate-console-themes.mjs` gera os tokens claros e escuros em `src/console-theme-tokens.css`; `pnpm themes:check` impede que o bundle publique tokens fora de sincronia.

## Tokens semânticos

As duas variações de cada identidade derivam tonalidades acessíveis das quatro cores principais. Os componentes usam tokens para fundo, superfície, superfície elevada, borda, texto, texto secundário, texto sobre cartão, primária, contraste primário, secundária, destaque e texto do destaque, ícones, navegação, campos, botões, foco, sombra e estados de erro, sucesso e alerta. Cor de texto, texto secundário, destaque textual, texto em cartões, texto de botões e texto da navegação selecionada são calculados para contraste WCAG AA (4,5:1).

O fundo claro do Game Boy é creme, e os cartões de conteúdo usam grafite esverdeado com texto creme; a navegação e seleção usam a escala oliva/sálvia. A versão escura usa fundo grafite e superfícies elevadas derivadas da paleta. Fotografias, capas, avatares, sprites e ilustrações de conquistas não recebem filtros.

## Persistência e compatibilidade

O D1 continua guardando um JSON privado por integrante em `appearance_preferences`. `consoleTheme` e `mode` são campos adicionais ao tema legado. Um cliente antigo que não envia esses campos mantém a escolha de console e luminosidade já gravada. Preferências legadas sem os campos novos são exibidas sem substituição; o integrante pode escolher uma identidade nova voluntariamente.

A migration `0041_arcade_moderno.sql` torna Arcade Moderno automático para novas contas. Preferências e contas antigas mantêm suas escolhas. O Arcade Moderno usa Space Grotesk, Pixelify Sans e IBM Plex Mono e alterna a marca oficial conforme a luminosidade. Cache local, fila offline e comunicação entre abas são particionados pelo ID opaco do integrante e armazenam apenas aparência. O HTML aplica o último tema confirmado com `theme-bootstrap.js` antes de iniciar React; `/me` substitui esse valor pela preferência do servidor após validar a sessão. Logout e sessão expirada limpam a referência local e a fila pendente. A próxima conexão sincroniza uma preferência offline por `PUT /appearance`.

## Validação

`tests/appearance.test.mjs` checa as cinco paletas, o padrão de novos integrantes, a compatibilidade de entradas legadas, os dez conjuntos de tokens e contraste mínimo WCAG AA. `tests/browser/frontend.spec.ts` cobre prévia sem chamada de feed, aplicação, modo automático, troca entre abas, recarregamento e capturas do feed, perfil, jogos, Avatar Studio, conquistas e seletor para cada console.
