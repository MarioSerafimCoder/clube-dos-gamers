# Revisão de interface do Clube dos Gamers em 15/12/2026

A revisão usa o relatório visual original e a branch `codex/ux-motion`, com base em `0f0e6ee`. As 36 capturas originais foram abertas e examinadas nos seis temas. A validação roda localmente, com dados fictícios, APIs simuladas nos cenários visuais e D1 local nos fluxos de integração.

## Alterações

| Área | Resultado |
| --- | --- |
| Controles | Ações principais e secundárias compartilham espaçamento interno, área de toque e quebra de linha. As cinco ações da barra móvel têm separação, rótulos maiores e indicadores de seleção. PlayStation e Game Boy preservam molduras e relevos, com fonte de leitura nos controles. O atalho Pular para o conteúdo usa um par de cores sólido. |
| Perfil | Conquistas reúne nível, XP, próxima moldura, galeria, destaques e histórico recente. Obtidas e Todas ficam acima da galeria. Categoria, raridade, situação e ordenação ficam em Filtros. Edição dos destaques e histórico são exclusivos do titular. |
| Publicações | Salvas está em Publicações e mantém a apresentação de publicações completas do antigo atalho global. Os links de Salvos e de Minha jornada redirecionam com os parâmetros originais. Salvas abre diretamente a lista, dispensando a consulta da carteirinha. |
| Carteirinha | O perfil inicial mantém a versão completa. Seções internas apresentam o cabeçalho compacto e mantêm o acesso ao QR. A participação histórica aparece em Jogos e encontros. |
| Jogos e Clube | Explorar, Acervo e Escolha do mês substituem os caminhos ambíguos. Hall dos Clássicos continua no Acervo do clube. A busca externa indisponível destaca o acesso ao acervo e oferece retentativa em caso de erro temporário. Clube prioriza ações pendentes. O histórico de votações continua acessível, com indicações, sorteio, votação e resultado identificados pelos estados existentes. |
| Início | O Jogo do Mês e o feed mantêm a hierarquia. Criar publicação reutiliza o compositor no estado vazio. O menu Criar mantém publicação, foto e avaliação. |
| Celebrações | O aviso compacto oferece link e fechamento por teclado. A troca de tela dispensa o aviso em exibição. O tempo de exibição é suspenso enquanto há um diálogo aberto. Permanecem a reivindicação, a confirmação e a fila do servidor. |
| Configurações | Conta, temas, acessibilidade, privacidade, notificações e informações do aplicativo ficam em seções expansíveis. Os painéis consultam as preferências na primeira abertura. Sair da conta encerra a sessão local. |
| Temas | Arcade Moderno usa seu nome e amostra próprios. A prévia acompanha a luminosidade selecionada e mostra fundo, título, texto, ação principal, ação secundária e aba selecionada. Os comandos de aplicar e cancelar fazem parte do conteúdo rolável. |

Saíram do perfil a segunda linha de navegação, os atalhos independentes Minha jornada e Salvos e o nome Minha trajetória. Saíram de Jogos o subtítulo Seu acervo e o atalho Hall dos Clássicos que duplicava o destino de Acervo. No login saiu o nome repetido acima do título. As decorações semelhantes a botões junto do sino de Super Nintendo e Mega Drive foram removidas do cabeçalho móvel.

## Franquias e build

Impacto financeiro adicional de **R$ 0,00**. A revisão usa as mesmas dependências, imagens, Worker e D1 dedicados. A aba de Conquistas própria usa a consulta privada que já abastecia a Jornada e deixa de fazer a sincronização automática a cada abertura. A sincronização ao recuperar a conexão e o processamento no servidor permanecem. Privacidade e Web Push carregam sob demanda. Meu acervo e Listas de jogos reutilizam a mesma chave de cache para a primeira página. Fichas legadas com resposta negativa de vídeo usam a revalidação existente ao abrir o título com conexão. O resultado atualizado é guardado no cache e continua disponível offline.

Na preparação para publicação, o painel autenticado confirmou Workers Free. A conta registrou 627 de 100.000 requisições Worker, 698.562 de 5 milhões de linhas D1 lidas e 1.713 de 100 mil escritas no dia UTC. O inventário tinha dez bancos D1, todos preservados. O banco dedicado do Clube dos Gamers estava sem migrations pendentes. [Limites de Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [Limites de D1](https://developers.cloudflare.com/d1/platform/pricing/)

| Artefato de entrada | Antes | Depois |
| --- | ---: | ---: |
| CSS | 132,73 kB / 26,10 kB gzip | 137,45 kB / 27,01 kB gzip |
| JavaScript | 426,37 kB / 134,27 kB gzip | 428,76 kB / 134,96 kB gzip |

## Evidências

O [comparativo visual local](../.local/ui-audit/comparativo.html) usa as imagens originais da auditoria e novas capturas em Chromium. Para cada tema, a grade compara Jogos em 320 px no escuro e em 390 px no claro, com capturas adicionais das demais superfícies. Os testes medem a dimensão interna dos controles e o espaço entre os elementos da barra. Os seletores de contraste usam as cores CSS calculadas pelo navegador.

## Publicação

Publicado em 15/12/2026 às 09:54 (horário de Brasília), no commit `1e2c7c7948ba441ab6c3e4503601933842b06979` da `main`. A versão ativa do Worker é `40bd0305-7d2c-45ee-a03e-aae5d731298c`, em [clubedosgamers.marioserafim.com.br](https://clubedosgamers.marioserafim.com.br). GitHub Actions concluiu com sucesso e `pnpm deploy` terminou sem migration. Home, JavaScript, CSS e service worker responderam 200 e coincidiram com os arquivos locais. As cinco rotas privadas verificadas responderam 401 com `private, no-store` sem sessão. O painel da conta confirmou Workers Free antes do deploy; não foram adicionados serviços nem recursos.

O alvo de 44 × 44 px é uma meta deste projeto. A verificação de texto normal usa 4,5∶1, além de verificar foco visível, acesso por teclado e a apresentação na largura de 320 px. As medições cobrem os componentes exercitados nos testes. [WCAG 2.2, recomendação do W3C](https://www.w3.org/TR/WCAG22/)

| Componente | Auditoria inicial | Revisão |
| --- | ---: | ---: |
| Super Nintendo escuro, Conquistas | 1,34∶1 | 5,74∶1 |
| Super Nintendo escuro, Todos | 1,34∶1 | 5,74∶1 |
| Game Boy Color claro, Todos | 1,63∶1 | 4,50∶1 |
| Game Boy Color escuro, Criar | 1,36∶1 | 9,32∶1 |
| Pular para o conteúdo no Arcade Moderno claro | 1,00∶1 | 4,64∶1 |

## Validação e limites

- `pnpm typecheck` aprovado.
- `pnpm test` aprovado com 89 testes de unidade e integração.
- `pnpm test:ui` aprovado com 121 cenários Chromium.
- Build de produção e deploy aprovado; GitHub Actions concluiu com sucesso.
- A matriz de interface percorre os seis temas em claro e escuro, com 320, 360, 375, 390, 412, 768, 1024, 1366 e 1920 px, além de 844 × 390 px na horizontal. As combinações de tema passaram em Chromium e WebKit. As verificações focadas de redirecionamento, privacidade, compositor e fila de celebrações passaram nos dois navegadores.
- A emulação de zoom a 200% em Jogos e Configurações confirmou que as ações examinadas cabem no equivalente a 320 px, em Chromium e WebKit. O corpus visual inclui nome e título longos, contagem de três dígitos, ausência de capas, feed vazio e movimento reduzido.
- O relatório HTML local abre 96 imagens, com as 36 capturas da auditoria e 60 novas capturas.

Leitores de tela em dispositivos físicos, preferências nativas de tamanho de texto e uma auditoria manual de todos os critérios WCAG 2.2 AA continuam pendentes.
