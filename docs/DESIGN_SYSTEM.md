# Design system do Clube dos Gamers

Referência visual inspecionada na aba aberta do Figma, seguida dos dois ZIPs fornecidos pelo usuário. O SVG exportado permitiu extrair os ícones pixelados e o monitor CRT originais. Os arquivos utilizados estão em public/design/. As bases dos botões são reproduzidas com CSS responsivo e texto selecionável. A composição mobile segue a referência de 390 × 844, com identidade, jogo do mês, encontro, feed e cinco ações na navegação inferior. Dados e imagens ilustrativos da referência são exclusivos dos testes.

## Tokens

As onze cores do briefing são variáveis em :root de src/style.css. Fundo #17151A, superfície #252226, borda #423B3E, texto #F6DFB8, secundário #B2A49B, vermelho #E74736, militar #526843, verde claro #93B779, laranja #E99A50, profundo #1C302A e preto #151318.

Inter Variable atende texto, controles e leitura. Pixelify Sans Variable atende identidade, títulos, botões de destaque e indicadores. Ambos são auto-hospedados por Fontsource sob SIL Open Font License. Apenas os arquivos latinos WOFF2 são enviados. As licenças acompanham os pacotes instalados.

## Componentes

src/ui.tsx fornece ícones, avatar, campos, formulário com feedback, modal nativo, estados vazio/erro/carregando, capa e estruturas futuras de conquistas e retrospectivas. As telas usam cards, seletores nativos, progress, details e dialog. O modal mantém o foco e retorna ao controle de origem. No mobile, ele ocupa a base da tela.

Controles de navegação e botões têm área mínima de 44 px. O foco usa contorno laranja. O contraste de texto principal e secundário atende a leitura sobre fundo e superfície. Verde militar funciona como preenchimento ou contorno. Feedback destrutivo usa vermelho. Animações respeitam prefers-reduced-motion. Safe areas são aplicadas ao rodapé e aos modais.
