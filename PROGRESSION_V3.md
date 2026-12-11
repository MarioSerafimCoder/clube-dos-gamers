# Progressão RPG do Clube dos Gamers

Publicada no domínio oficial em 03/12/2026. O perfil mostra o nível, título, XP, barra e distância até o próximo nível. O painel **Como ganhar XP?** usa as regras, os contadores do dia e as recompensas devolvidos pelo servidor. A engrenagem foi para o topo do cartão e as cinco abas receberam ícones com nomes acessíveis.

## Curva e recompensas

A curva usa a fórmula proposta com `k = nível − 1` e `round(30k + 2,5k(k−1) + 0,01k(k−1)(k−2))`. Os 20 primeiros limiares são iguais ou inferiores aos antigos, preservando o XP e evitando rebaixamento. Os totais vêm de um registro de ações mais as conquistas e recompensas históricas. As conquistas preservam as concessões originais.

| Ação | XP base | Limite |
| --- | ---: | --- |
| Acesso e uso ativo | 5 cada | Uma vez por dia para cada ação |
| Publicação em texto ou com foto | 10 ou 15 | Três por dia, cota compartilhada |
| Comentário e curtida | 3 e 1 | Cinco e dez por dia, respectivamente |
| Salvar e favoritar jogo | 2 cada | Cinco por dia para cada ação, sem repetir pelo mesmo título |
| Experimentar, zerar, avaliar, resenhar | 10, 25, 5, 15 | Uma vez por ação e jogo reconhecido |
| Indicar e votar em decisões do clube | 10 e 15 | Até três indicações premiadas por rodada e um voto premiado por decisão |
| Experimentar e zerar jogo do mês | 30 e 50 | Uma vez por ação e ciclo. Credita apenas a diferença se a ação pessoal já foi premiada |
| Presença e contribuição validadas | 150 e 50 | Uma vez por ação e encontro |
| Final Score completo | 75 | Uma vez por encontro, na publicação |
| Conquista | 25–150 | Uma vez por conquista |

O multiplicador usa `1 − redução × (nível − 1) / 99`, com redução de 50% para ações recorrentes e de 25% para ações relevantes. O resultado é arredondado e a recompensa elegível tem mínimo de 1 XP. O valor e o multiplicador da concessão ficam registrados. Ações em jogos de catálogo que o servidor ainda não reconhece não geram XP. O próprio autor não recebe XP por curtir ou comentar sua publicação. A administração verifica a presença de jogadores e ouvintes depois de o encontro ter começado. A intenção de comparecimento fica separada. Alterar o voto, refazer a mesma ação ou abrir o aplicativo novamente no mesmo dia não gera novo XP elegível.

O temporizador de atividade acumula intervalos entre interações reais em primeiro plano, sem polling. A API exige que tenham passado ao menos dois minutos desde o acesso registrado no mesmo dia. Um navegador modificado ainda pode imitar o pedido depois desse prazo, com a concessão limitada a uma por integrante e dia. Fotos sem texto e sem link distinguem os arquivos pelo SHA-256 dos bytes recebido no envio. A cota compartilhada também se aplica a imagens com bytes diferentes. Fotos enviadas antes da migration 0034 usam o ID da mídia como referência.

Na Fase 01 do Manual do Jogador V4, o jogo do mês é definido pelo sorteio. A substituição de uma entrada mantém a cota de XP já utilizada. “Identidade desbloqueada” (código `character-1`) fica disponível por foto e biografia, vale 25 XP e preserva todos os desbloqueios existentes. As notas pessoais continuam rendendo XP pela avaliação elegível, enquanto a participação oficial exige progresso registrado no ciclo.

## Simulação

`node scripts/simulate-progression.mjs` aplica o arredondamento por ação, sem bônus de conquistas. Os valores indicam semanas com uma cesta semanal repetida de ações elegíveis. O cenário de uso muito ativo supõe disponibilidade contínua de jogos e participações válidas. Os números descrevem o modelo, não uma previsão para cada integrante.

| Perfil | Nível 10 | Nível 25 | Nível 50 | Nível 75 | Nível 100 |
| --- | ---: | ---: | ---: | ---: | ---: |
| XP acumulado necessário | 455 | 2.221 | 8.455 | 19.614 | 36.636 |
| Casual | 10 | 49 | 200 | 503 | 994 |
| Regular | 3 | 14 | 55 | 138 | 277 |
| Muito ativo | 1 | 5 | 21 | 51 | 102 |
| Só recorrentes, no teto teórico | 1 | 4 | 14 | 38 | 77 |

## Interface, infraestrutura e reversão

O avatar em destaque usa os frames existentes e o movimento suave do retrato. Movimento reduzido do sistema ou do Clube, abas ocultas e o controle do editor pausam a animação. Coroa, equipamentos ancestrais e moldura antiga seguem disponíveis nos marcos existentes. O perfil adiciona molduras nos níveis 25, 50, 75 e 100. Não há novos arquivos de arte.

A migration 0033 adiciona regras e eventos ao D1 atual, preservando as fontes históricas e ampliando o campo de celebração. Anotações de XP ficam na mesma transação da ação quando ela é gravada no D1. Há uma escrita elegível por concessão, além dos índices, e uma leitura agrupada para o painel quando aberto. O feedback consulta o resumo após ações confirmadas, agrupadas pelo cliente. Não usa serviços, dependências, bancos ou crons novos. O impacto real na franquia compartilhada deve ser medido e o ponto de restauração do banco registrado antes da publicação. A versão anterior do Worker continua lendo as tabelas históricas. Uma reversão que também precise suspender XP de ações deve desativar os gatilhos correspondentes por migration, retendo os eventos já registrados.

A migration 0034 guarda o identificador SHA-256 junto aos metadados já escritos no upload, registra confirmações de presença independentemente da Jornada e aplica a pausa às concessões no D1. Confirmações históricas registradas como XP são preservadas. No upload há um cálculo sobre os bytes já validados e uma coluna na mesma gravação, sem outra chamada de rede ou objeto armazenado.

## Validação local

`pnpm typecheck` e `pnpm test` passaram. O build de produção local e os 34 testes de backend passaram, incluindo as transições dos 100 níveis, idempotência do XP, cotas, autorização e persistência de preferências.

Os 15 cenários Playwright passaram, incluindo oito larguras, movimento normal e reduzido, os cinco temas nos modos claro e escuro e sincronização offline de tema. No build final, uma checagem direcionada também confirmou persistência dos cinco temas após recarga, descarte da prévia, cinco ícones do perfil e guia de XP. A medição móvel registrou dez chamadas no roteiro e 1.148 ms até o primeiro post com cache quente nessa amostra. A homologação em aparelho físico permanece pendente.
