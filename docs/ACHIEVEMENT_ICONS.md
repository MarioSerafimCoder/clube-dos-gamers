# Sistema visual de ícones de conquistas

## Escopo e integridade

O catálogo mantém os 56 códigos persistentes definidos em `shared/progression.ts`. A camada visual não altera critérios, XP, níveis, raridade, histórico ou dados. `shared/achievement-icons.ts` associa cada código ao PNG local, título, categoria, raridade e célula de origem. O componente reutilizável está em `src/achievement-icon.tsx`.

## Fontes e recorte

- `Sprite Sheet de Ícones Retrô em Pixel Art.png`: 30 ícones, 6 colunas por 5 linhas; linhas delimitadas visualmente em Y = 0, 218, 418, 616, 808 e 1024 px para evitar cortar os desenhos. Alfa mínimo de 32 remove resíduos translúcidos da primeira prancheta.
- `clube_dos_gamers_conquistas_31_a_56.png`: 26 ícones em células de 272 × 272 px; quatro últimas células vazias; alfa mínimo de 16 preserva sombras e contornos.
- Componentes isolados abaixo de 500 px visíveis e fragmentos estreitos nas bordas são descartados. O conteúdo restante recebe margem, redimensionamento nearest-neighbor sem distorção e centralização em canvas transparente de 128 × 128 px.
- Saída: `public/assets/achievements/<codigo>.png`; PNG local, carregado sob demanda. Peso agregado atual: 913.1 KiB (935.060 bytes).

Para repetir a extração localmente, com as duas pranchetas originais disponíveis:

```powershell
pnpm exec node scripts/extract-achievement-icons.mjs --sheet30 "C:\Users\pc mario\Documents\Sprite Sheet de Ícones Retrô em Pixel Art.png" --sheet26 "C:\Users\pc mario\Documents\clube_dos_gamers_conquistas_31_a_56.png"
```

## Mapeamento conferido

| Código persistente | Conquista | Categoria | Prancheta | Célula (linha:coluna) |
|---|---|---|---|---|
| registered-1 | Player One | Comunidade | sprite-sheet-retro | 1:1 |
| character-1 | Identidade desbloqueada | Comunidade | sprite-sheet-retro | 1:2 |
| reviews-1 | Primeira resenha | Comunidade | sprite-sheet-retro | 1:3 |
| reviews-3 | Caderno de crítica | Comunidade | sprite-sheet-retro | 1:4 |
| reviews-5 | Recomendações em dia | Comunidade | sprite-sheet-retro | 1:5 |
| reviews-10 | Crítico gamer | Comunidade | sprite-sheet-retro | 1:6 |
| reviews-20 | Editor de cartuchos | Comunidade | sprite-sheet-retro | 2:1 |
| tried | Primeiro contato | Exploração | sprite-sheet-retro | 2:2 |
| played-3 | Mapa aberto | Exploração | sprite-sheet-retro | 2:3 |
| played-5 | Fora da rota | Exploração | sprite-sheet-retro | 2:4 |
| played-10 | Explorador retrô | Exploração | sprite-sheet-retro | 2:5 |
| played-25 | Desbravador | Exploração | sprite-sheet-retro | 2:6 |
| played-50 | Guia de cartuchos | Exploração | sprite-sheet-retro | 3:1 |
| played-100 | Arquivo vivo | Exploração | sprite-sheet-retro | 3:2 |
| platforms-1 | Console ligado | Exploração | sprite-sheet-retro | 3:3 |
| platforms-2 | Troca de cartucho | Exploração | sprite-sheet-retro | 3:4 |
| platforms-3 | Estante variada | Exploração | sprite-sheet-retro | 3:5 |
| platforms-5 | Viajante de gerações | Exploração | sprite-sheet-retro | 3:6 |
| platforms-8 | Museu jogável | Exploração | sprite-sheet-retro | 4:1 |
| genres-1 | Gênero descoberto | Exploração | sprite-sheet-retro | 4:2 |
| genres-2 | Outro estilo | Exploração | sprite-sheet-retro | 4:3 |
| genres-3 | Sem gênero favorito | Exploração | sprite-sheet-retro | 4:4 |
| genres-5 | Gosto variado | Exploração | sprite-sheet-retro | 4:5 |
| genres-8 | Curadoria eclética | Exploração | sprite-sheet-retro | 4:6 |
| finished | Missão cumprida | Jogos | sprite-sheet-retro | 5:1 |
| finished-3 | Rumo aos créditos | Jogos | sprite-sheet-retro | 5:2 |
| finished-5 | Chefes superados | Jogos | sprite-sheet-retro | 5:3 |
| finished-10 | Final alternativo | Jogos | sprite-sheet-retro | 5:4 |
| finished-25 | Maratona retrô | Jogos | sprite-sheet-retro | 5:5 |
| finished-50 | Mestre dos créditos | Jogos | sprite-sheet-retro | 5:6 |
| finished-100 | Lenda retrô | Jogos | achievements-31-56 | 1:1 |
| ratings-1 | Primeira nota | Jogos | achievements-31-56 | 1:2 |
| ratings-3 | Escala pessoal | Jogos | achievements-31-56 | 1:3 |
| ratings-5 | Olhar crítico | Jogos | achievements-31-56 | 1:4 |
| ratings-10 | Estrelas retrô | Jogos | achievements-31-56 | 1:5 |
| ratings-25 | Guia de avaliações | Jogos | achievements-31-56 | 1:6 |
| votes-1 | Escolha feita | Participação | achievements-31-56 | 2:1 |
| votes-3 | Minha vez | Participação | achievements-31-56 | 2:2 |
| votes-5 | Voto de confiança | Participação | achievements-31-56 | 2:3 |
| votes-10 | Voz da comunidade | Participação | achievements-31-56 | 2:4 |
| votes-15 | Decisões em grupo | Participação | achievements-31-56 | 2:5 |
| votes-25 | Conselho do clube | Participação | achievements-31-56 | 2:6 |
| votes-50 | Memória das urnas | Participação | achievements-31-56 | 3:1 |
| cycles-1 | Jogo do mês | Dedicação | achievements-31-56 | 3:2 |
| cycles-2 | Segunda rodada | Dedicação | achievements-31-56 | 3:3 |
| cycles-3 | Trimestre retrô | Dedicação | achievements-31-56 | 3:4 |
| cycles-6 | Seis capítulos | Dedicação | achievements-31-56 | 3:5 |
| cycles-9 | Longa campanha | Dedicação | achievements-31-56 | 3:6 |
| cycles-12 | Fiel ao clube | Dedicação | achievements-31-56 | 4:1 |
| cycles-18 | Ano e meio de partidas | Dedicação | achievements-31-56 | 4:2 |
| cycles-24 | Dois anos de histórias | Dedicação | achievements-31-56 | 4:3 |
| meetings-1 | Ajuda no encontro | Encontros | achievements-31-56 | 4:4 |
| meetings-3 | Parceiro de mesa | Encontros | achievements-31-56 | 4:5 |
| meetings-6 | Encontros em equipe | Encontros | achievements-31-56 | 4:6 |
| meetings-12 | Ponto de apoio | Encontros | achievements-31-56 | 5:1 |
| meetings-24 | Guardião dos encontros | Encontros | achievements-31-56 | 5:2 |

## Apresentação

- Jornada: sprites bloqueados dessaturados; sprites ganhos coloridos; progresso e critérios existentes continuam visíveis. Desbloqueios recentes têm animação breve.
- Perfil e conquistas em destaque: sprite vinculado ao código real da conquista.
- Histórico de XP: ícone nas entradas de conquista.
- Aviso de desbloqueio e central de notificações: ícone local contextual.
- Catálogo de conquistas do painel administrativo: usa os mesmos sprites.
- A raridade colore somente o contorno/cartão. `prefers-reduced-motion` desativa a animação.

A aplicação não possui um feed separado de eventos de conquistas: os eventos correspondentes são apresentados na central de notificações e no histórico de XP.

## Auditoria e teste

Prancheta de conferência (fora de `public/`): `.local/achievement-icons/contact-sheet.png`. Manifesto técnico dos limites e dimensões: `.local/achievement-icons/crop-manifest.json`.

`tests/achievement-icons.test.mjs` valida quantidade e unicidade dos identificadores, correspondência exata com o catálogo, presença de cada PNG, dimensão, canal alfa, transparência de margem e os estados visuais de bloqueio, progresso e animação. A suíte Playwright verifica carregamento real dos ícones da jornada, do perfil e o estado bloqueado, além das larguras responsivas existentes.
