# Evolução 10 do Clube dos Gamers

Versão publicada para homologação no domínio `clubedosgamers.marioserafim.com.br`.

## Alterações

| Área | Resultado |
| --- | --- |
| Limpeza | Remoção das interfaces e rotas de diário, Jogando agora, desafios, missões e afinidade. A migration 0031 desativa gatilhos exclusivos. As tabelas, publicações históricas, conquistas obtidas e fontes de XP acumulado permanecem. O catálogo de conquistas já usa fatos verificáveis de jogos, votos, avaliações, encontros e criação de personagem. |
| Perfil | Grade de três colunas, fotos quadradas, indicador de galeria, cartões textuais e spoiler oculto. Publicações completas abrem sobre a grade, com navegação entre os itens carregados. O perfil próprio oferece salvos e acervo privado. Outros perfis mostram somente listas compartilhadas. Configurações do perfil agrupam temas, administração e instalação. |
| Interações | Curtidas, salvos, comentários, favoritos, avaliações, progresso, indicações e votos respondem antes da conclusão da escrita e mostram falhas. Fotos aceitam toque duplo para curtir, carrossel e abertura ampliada. Os estados confirmados são recarregados do servidor. A API de estado pessoal aceita alterações parciais. O comentário usa o índice de operação existente para evitar duplicatas em retentativas da mesma tentativa. |
| Jogos | Ações diretas no catálogo e na ficha IGDB. O progresso dos ciclos e do catálogo é salvo por seleção. Histórico de participação e resenhas precedem os detalhes da IGDB. O acervo pessoal pagina jogos e inclui filtros e contadores, listas, avaliações e resenhas. |
| Clube | A central dá acesso ao jogo do mês, disponibilidade, presença, indicações, votação, sorteio, integrantes, calendário e memórias. Elegibilidade, limite de três indicações, votação e sorteio continuam no servidor. |
| Inteligência contextual | A recomendação aproveita preferências, avaliações, histórico, votos e registros públicos. As candidaturas apresentam justificativas e priorizam jogos ainda não escolhidos. A indicação pode começar em Quero jogar. O histórico e as memórias oferecem retrospectiva mensal ou anual. A galeria agrupa fotos por jogo, encontro ou mês. |

## Desempenho e custo

A Home usa a mesma paginação, o cache por conta e as atualizações incrementais da Performance V2. A grade usa uma fotografia por publicação, pagina sob demanda e só abre a conversa após interação. A mídia continua na rota privada existente e o navegador reutiliza a URL na ampliação. O limite de upload segue em 512 KiB e miniaturas de 192 px são geradas no navegador depois da leitura autorizada da primeira foto, em memória e sem cópia persistida. A primeira leitura ainda transfere o original.

As consultas novas rodam no Worker e D1 atuais. O acervo abre sob demanda, com até 24 jogos por página e duas consultas em um batch para itens e contadores. O catálogo acrescenta histórico de ciclo à consulta em lote já usada pelos cards. A ficha inclui uma consulta limitada à participação pública. A retrospectiva é solicitada quando o painel é aberto. A retirada dos módulos elimina as consultas de calendário associadas e o cálculo de missões na fila de progressão. Não foram adicionados serviços, tabelas, dependências, cron, armazenamento remoto ou recursos faturáveis.

As franquias documentadas do Workers Free são 100.000 requisições por dia e, para D1, 5 milhões de linhas lidas e 100 mil escritas por dia. Os testes usam apenas instâncias locais. A conferência no painel constatou Workers Free e utilização agregada de Workers e D1 abaixo de 70%. [Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [D1](https://developers.cloudflare.com/d1/platform/pricing/).

## Validação

O teste dedicado da grade cobre 320, 390, 768 e 1280 px, postagem textual, spoiler, fotos múltiplas, navegação entre publicações, curtida via toque duplo e reversão após erro HTTP. As métricas são amostras locais sob emulação e não medem o tempo de produção.

| Build local | Após a limpeza | Após as integrações |
| --- | ---: | ---: |
| JavaScript inicial, gzip | 128,54 kB | 129,72 kB |
| CSS inicial, gzip | 18,15 kB | 18,78 kB |
| Pacote do Worker, gzip | 475,98 KiB | 477,64 KiB |

O build local, o typecheck e os 33 testes de Node/workerd passaram na rodada de validação do código consolidado. Essa suíte exercitou autorização de integrante ativo, isolamento do acervo, alterações parciais concorrentes, idempotência de comentários, privacidade de retrospectivas, spoilers em memórias, votação, sorteio mensal e encontros.

A suíte completa de navegador passou com 14 testes e percorreu oito larguras, cinco temas e a instalação PWA. A revisão seguinte passou nos três testes direcionados de grade, persistência do acervo e desempenho móvel em Chromium. O WebKit com iPhone emulado passou nos quatro testes direcionados de grade, acervo, navegação e central mensal.

O benchmark sintético do feed compara a consulta histórica de 20 itens à paginação de 10 itens. O script não mudou entre as rodadas. Com 50 mil publicações, a consulta histórica e a atual tiveram medianas de 147,9 ms e 17,2 ms após a limpeza, e de 265,7 ms e 27,7 ms na rodada final. Os payloads foram 10.310 e 6.229 bytes em ambas. A variação entre rodadas e os tamanhos diferentes de página impedem atribuir a diferença à Evolução 10. O teste Playwright mede o aplicativo completo em ambiente local.

Na última amostra consolidada da Home, a primeira publicação apareceu em 276 ms com cache frio e 156 ms com cache quente. Foram 3 e 1 chamadas de API antes da primeira publicação. Esses tempos usam os dados e serviços simulados dos testes. Em outra medição com rede e CPU móveis emuladas, o percurso fez 10 chamadas de API e teve retorno quente mediano de 197 ms. A abertura quente até a primeira publicação levou 670 ms, acima da referência de 500 ms. As duas medições têm condições diferentes.

## Fechamento da homologação online

- A migration 0032 amplia a chave do acervo existente, preserva as preferências IGDB e permite favoritos e Quero jogar em jogos manuais.
- A revisão final valida o isolamento das preferências manuais, escritas parciais concorrentes e miniaturas na grade.
- A sincronização confirmada do feed entre abas usa o canal do navegador. Entre dispositivos, a leitura seguinte obtém o estado persistido.
- O teste com conta real e aparelho físico fica para a homologação do proprietário.

O commit `c77eb66` foi enviado ao GitHub e publicado no Worker dedicado `09807313-f27b-496c-b1e5-4e1a17f98c09`. Migrations 0031 e 0032 aplicadas, sem pendências. Home, manifesto, service worker e módulos de perfil/acervo responderam HTTP 200. Os bundles verificados coincidem byte a byte com o build local. O acervo e as rotas privadas retornaram 401 sem sessão. A contagem das preferências IGDB foi preservada após a migration.
