# Estúdio de avatar do Clube dos Gamers

> Documentação histórica. A Experiência V2 retirou o editor da aplicação. Consulte a [descontinuação do editor](CHARACTER_DECOMMISSION.md).

O editor utiliza exclusivamente as folhas nativas do RPG Pixel Pack, de Jaineil Rana (JaKing). A arte é CC0 e o compositor e a substituição exata de paleta foram adaptados do código MIT de `docs/app.js`. A licença integral acompanha os assets em `/assets/avatar-pack/LICENSE.txt`.

## Referências avaliadas

- RPG Pixel Pack, commit `7f7c682f49da4a40d7dd4805a27051b76d002950`, fornece a arte e o compositor reaproveitado. A demonstração local abriu sem exceções.
- Character Creator, commit `e1b3bc852eec3ce8c842fed57cd905857044dc9d`, tem código MIT e starter art CC0. O Studio local foi executado e o resolver e renderer foram analisados. Seus perfis, rigs e arte vetorial do starter usam outro contrato. Sua biblioteca não foi adicionada ao aplicativo.
- Universal LPC, commit `86a3719ee4a7e2e9fb27c7c152e29a741d3e930a`, foi clonado e usado como referência de organização e atribuições. O código é GPL-3.0 e cada imagem tem suas próprias licenças e créditos. A execução local sem dependências encontrou configuração TypeScript ausente. A demonstração oficial abriu e exibiu Canvas. Nenhum código ou imagem LPC foi incorporado.

## Catálogo real

O manifesto `shared/avatar-pack.json` registra origem, licença, animações, ordem, paletas, incompatibilidades e desbloqueios. Há 180 folhas PNG em dois corpos, totalizando 737.806 bytes.

| Categoria | Estilos por corpo |
| --- | ---: |
| Tons de pele | 6 |
| Cabelo | 12 |
| Cabelo posterior | 1, acoplado ao longo |
| Torso | 14 |
| Calças e calçados conjuntos | 8 |
| Chapéus e capacetes | 15 |
| Acessórios, incluindo barba e óculos | 6 |
| Capas | 2 |
| Escudos e livros | 6 |
| Equipamentos | 20 |

Cada folha tem 192×576 pixels, com células 32×32. Corpo, roupas e equipamentos usam a mesma origem e o mesmo frame. O editor oferece idle, caminhada e ação frontal. A reação de conquista usa os frames reais de ataque. Não há frames próprios de piscada ou comemoração, nem olhos, boca ou sobrancelhas independentes. O estilo nativo é RPG de baixa resolução, mais simples que a referência chibi do pedido.

## Persistência e segurança

O JSON versão 3 guarda identificadores, corpo e três paletas. O perfil continua usando o endpoint com comparação concorrente e autorização existentes. O servidor valida o catálogo, bloqueia itens por nível de XP e normaliza incompatibilidades. Coroa exige nível 5, capuz ancestral, cajado ancestral e escudo de energia exigem nível 8. Capacetes fechados ocultam cabelo e acessórios faciais; armas de duas mãos ocultam o item secundário.

As versões 1 e 2 são lidas pelo contrato histórico e convertidas para versão 3 na renderização e na abertura do editor. A conversão aproxima a pele e preserva a coroa reconhecida. A aparência antiga muda para o novo kit. O novo JSON só é persistido ao salvar. Receita inválida permite recomeçar pelo avatar padrão. A coluna D1 existente permanece suficiente e não há migration. PNG exportado é um Blob local, sem Base64 no banco.

## Renderização e desempenho

`avatar-pack-renderer.ts` é o compositor central. O componente Canvas é compartilhado pelo editor e pelo componente global de personagem, usado no perfil, feed e outras superfícies existentes. As folhas são carregadas sob demanda com cache de promessas. O cache retém até 32 imagens e 48 folhas com cores substituídas. A animação pausa fora da tela, em aba oculta, ao desativar movimento e com movimento reduzido. Os PNGs usam os Static Assets existentes, sem API externa ou recursos adicionais.

O retrato do perfil e o atalho no cabeçalho exibem a animação. Na Home, a animação do cabeçalho começa depois da primeira leitura do feed. Os avatares repetidos nas publicações e na barra lateral usam retratos estáticos.

## Validação

Execute `node scripts/validate-avatar-pack.mjs`, `pnpm typecheck`, `pnpm test` e `pnpm test:ui`. O projeto não possui comando de lint. O validador confere a existência dos 180 arquivos, gera 120 configurações aleatórias, exercita todas as categorias e exporta PNG. Foram 215 receitas e 2.580 frames em aproximadamente 5,1 segundos no ambiente local, com PNG padrão de 3.370 bytes. A prancha dos 100 primeiros fica em `.local/avatar-pack/combinations.png`. O tempo inclui composição e cache local, e não representa medição em celular físico. Os testes de servidor cobrem versão 3, item inexistente, salvamento, concorrência e bloqueios por nível. A validação visual é amostral e não prova todas as combinações possíveis.

Foram removidos os renderizadores procedural e de recortes, o Canvas antigo, os cinco atlas anteriores, a prancha antiga e os scripts exclusivos de recorte e encaixe. Os schemas históricos permanecem apenas para migração. Não há dependências novas de runtime.

A validação isolada da interface cobre 320 px e 1280 px, seleção, desfazer/refazer, requisito da coroa, salvamento, movimento reduzido e ausência de IntersectionObserver. O compositor/Canvas compilado ocupa 3.316 bytes e o editor 6.935 bytes, sem gzip. O conjunto com a licença ocupa 740.142 bytes. A suíte completa de navegador cobre também a integração no perfil, recuperação do rascunho e recarga após salvar.


## Redesign de personalização · 30/11/2026

A interface mostra “Meu personagem” e cinco categorias — Corpo, Cabelo, Roupas, Equipamentos e Extras. Cabeçalho, prévia e navegação ficam fora da rolagem, com uma biblioteca de itens independente. São três colunas em 320 px e quatro a partir de 375 px. O menu de opções reúne exportação PNG, restauração, movimento, pausa de animações e licença, com apresentação de bottom sheet no mobile e tratamento de foco e Escape.

Miniaturas são montadas pelo mesmo compositor com somente a camada selecionada, recortadas automaticamente pelos pixels opacos e mantidas estáticas. Um cache limitado a 24 folhas reutiliza as composições. Corpo usa amostras de pele e cartões de tipo de corpo. Cabelo e roupas oferecem paletas visuais com nomes em português. A prévia aproxima cabeça, torso ou pernas conforme a categoria; cabeleireiro oculta chapéus e roupas ocultam equipamentos somente na prévia. O botão de corpo inteiro permite substituir esse enquadramento. A reação ao toque usa frames reais e não altera a receita.

Nove visuais combinam peças existentes e podem ser desfeitos em uma ação. Bloqueios e exclusividade continuam usando o nível existente no manifesto. O indicador “Novo” compara o nível atual com a última visita registrada neste dispositivo, sem inventar raridades ou condições. Não há histórico global de visualização dos itens entre dispositivos. Calças e calçados continuam sendo conjuntos, e o pacote não oferece roupa samurai específica.

O redesign altera apenas o editor, seu CSS e o componente Canvas interno, além das validações. Motor, sprites, schema e endpoint permanecem os existentes. O checkpoint é `avatar-ux-checkpoint-ee34a06`. A validação cobre 320, 360, 375, 390, 430 e 1280 px em Chromium com Pixel 7 emulado e WebKit com iPhone 13 emulado, rolagem com prévia visível, escolha, histórico, visuais, preservação do chapéu ao trocar categorias, movimento reduzido, salvamento e PNG. As capturas ficam em `.local/avatar-pack/ux-*.png`. Foram aprovados typecheck, 35 testes de projeto e 11 testes de navegador. O projeto não possui script de lint, e `git diff --check` passou. Safari e Chrome em aparelhos físicos ainda não foram exercitados.
