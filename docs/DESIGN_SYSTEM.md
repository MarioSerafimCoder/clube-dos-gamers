# Design system do Clube dos Gamers

Referência visual inspecionada na aba aberta do Figma, seguida dos dois ZIPs fornecidos pelo usuário. O SVG exportado permitiu extrair os ícones pixelados e o monitor CRT originais. Os arquivos utilizados estão em public/design/. As bases dos botões são reproduzidas com CSS responsivo e texto selecionável. A composição mobile segue a referência de 390 × 844, com identidade, jogo do mês, encontro, feed e cinco ações na navegação inferior. Dados e imagens ilustrativos da referência são exclusivos dos testes.

## Tokens

As onze cores do briefing são variáveis em :root de src/style.css. Fundo #17151A, superfície #252226, borda #423B3E, texto #F6DFB8, secundário #B2A49B, vermelho #E74736, militar #526843, verde claro #93B779, laranja #E99A50, profundo #1C302A e preto #151318.

Inter Variable atende texto, controles e leitura. Pixelify Sans Variable atende identidade, títulos, botões de destaque e indicadores. Ambos são auto-hospedados por Fontsource sob SIL Open Font License. Apenas os arquivos latinos WOFF2 são enviados. As licenças acompanham os pacotes instalados.

## Componentes

src/ui.tsx fornece ícones, avatar, campos, formulário com feedback, modal nativo, estados vazio/erro/carregando, capa e controles de conquistas. As telas usam cards, seletores nativos, progress, details e dialog. O modal mantém o foco e retorna ao controle de origem. No mobile, ele ocupa a base da tela.

Controles de navegação e botões usam áreas de toque de 44 px. As ações compactas do perfil e os sprites usam 40 px, com espaçamento de 4 ou 8 px entre alvos. O foco usa contorno laranja. O contraste de texto principal e secundário atende a leitura sobre fundo e superfície. Verde militar funciona como preenchimento ou contorno. Feedback destrutivo usa vermelho. Animações respeitam prefers-reduced-motion. Safe areas são aplicadas ao rodapé e aos modais.

## Personagens do clube

O kit original fornecido pelo usuário é a fonte dos sprites do personagem. As peças mantêm a mesma origem e vêm de um atlas de 64 px por célula. O avatar é composto em canvas com interpolação desativada e usa os mesmos enquadramentos do avatar do clube. O editor divide os controles em Corpo, Rosto, Roupas e Acessórios, com prévia e restauração da seleção salva. O kit fornece oito variações de tom de pele sobre um corpo, 12 penteados com seis cores, além da opção sem cabelo. Sobrancelhas independentes não estão incluídas no material fornecido.

A respiração e o balanço usam transformações no canvas. As piscadas são desacopladas por tempos variáveis. O aplicativo interrompe a animação fora da área visível ou com a aba em segundo plano. A configuração do dispositivo e `prefers-reduced-motion` suspendem a animação.
