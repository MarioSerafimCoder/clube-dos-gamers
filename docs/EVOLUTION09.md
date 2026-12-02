# Evolução 09 — Experiência social

## Interface

- A Home mostra o jogo do mês e imediatamente depois as publicações. Criar abre o compositor pela navegação. O feed mantém páginas de 10 itens, hidratação do IndexedDB por integrante, sincronização incremental e carregamento progressivo das imagens.
- Jogos prioriza a indicação. A ficha mostra o uso das três vagas, a autoria de indicações existentes e as opções de troca ou retirada. Progresso usa um seletor. Favoritos, salvos e compartilhamento usam ícones. O menu reúne publicação no feed, cópia do link privado e compartilhamento nativo quando disponível.
- Clube apresenta o encontro do mês, atividades do próximo jogo, integrantes, calendário, memórias e desafios. Disponibilidade, indicação, proposta de datas e confirmação usam diálogos. Administradores propõem e confirmam. Integrantes ativos escolhem horários e registram presença.

## Dados e recuperação

A migration `0028_social_experience.sql` altera somente o mês do ciclo cadastrado de Chrono Trigger, de novembro para dezembro de 2026, quando dezembro está livre. O ID do ciclo e seus vínculos continuam os mesmos. Se dezembro estiver ocupado, a migration preserva os dois registros.

O cron existente de 15 em 15 minutos procura a votação mensal vencida mais antiga ainda sem decisão. A data mínima do sorteio continua sendo o dia 2 em Fortaleza. Se a execução falhar, o próximo disparo elegível volta a tentar. A gravação de finalistas, vencedor e ciclo é atômica e a publicação oficial é criada uma vez. Com votos, participam os três mais votados e os empatados no corte. Sem votos, participam todos os candidatos. Um sorteio sem candidatos sinaliza a necessidade de escolha administrativa uma única vez. A abertura do próximo ciclo e as tarefas de limpeza e push têm execução independente.

## Desempenho e custo

Na Home, a requisição de atividades mensais dá lugar à projeção com jogo, progresso e nota da própria sessão. A página também deixa de buscar votações, participantes do ciclo, painel lateral e atividade de outros jogadores. Notificações e celebrações continuam adiadas até o feed estar pronto. Nas fichas e grades, um único estado de indicações alimenta todas as ações pela rota privada `/polls/monthly`. A central busca os detalhes ao abrir o diálogo.

A recuperação acrescenta uma consulta indexada por execução do cron existente, até 96 consultas de verificação por dia. Depois de resolver uma votação, o índice exclui o registro resolvido. Nenhum cron, serviço, plano, dependência ou binding foi acrescentado. A conta usa Workers Free e o D1 dedicado, com os limites agregados verificados no painel no dia da entrega. [Franquias Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [Franquias D1](https://developers.cloudflare.com/d1/platform/pricing/)

Em uma execução local no Chromium, o primeiro post apareceu em 264 ms com IndexedDB frio e 144 ms com cache quente. O navegador recebeu três respostas da API antes do primeiro post no cenário frio e uma no quente. A amostra usou dados sintéticos e mede apenas o ambiente local. Comparados aos arquivos da versão anterior em produção, o JavaScript inicial passou de 125.958 para 126.220 bytes gzip e o CSS de 18.553 para 18.070. Os dois arquivos juntos ficaram 221 bytes menores, usando o mesmo compressor para as duas versões.

## Validação

- Typecheck, build e 38 testes Node/D1 aprovados. Uma falha simulada na gravação de um ciclo no dia 2 deixou a votação intacta. Duas execuções concorrentes no dia 3 produziram um resultado e uma publicação oficial.
- 12 testes Playwright em cada ambiente: Chromium desktop, Chromium móvel com Pixel 7 emulado e WebKit com iPhone 13 emulado. O fluxo cobre oito larguras entre 320 e 1440 px, os cinco temas, navegação inferior, fluxo de criação, cache, fotos, reações, comentários, votação e disponibilidade. Os dois navegadores móveis também verificaram os ícones e o estado visual de favorito no build final em 320 px.
- Dispositivos físicos não foram usados na homologação.

## Publicação em 02/12/2026

O Worker `clube-dos-gamers` foi publicado na versão `00e32bd5-cdeb-4ff2-9e9c-025b9fde1b6a`. O domínio oficial serviu HTML, JavaScript, CSS, manifesto e service worker com HTTP 200. Os arquivos conferidos coincidem com o build local. As rotas privadas de publicações, central, indicações e jogo do mês retornaram HTTP 401 com `private, no-store` sem sessão. Google e recuperação continuam habilitados. Com uma sessão ativa existente, a primeira publicação apareceu imediatamente após Chrono Trigger e a central abriu a votação de janeiro. [Clube dos Gamers](https://clubedosgamers.marioserafim.com.br)

A migration foi aplicada ao D1 dedicado e não restaram migrations pendentes. O jogo 1 continua associado ao único ciclo, ID 1, agora em `2026-12`. A conferência antes e depois encontrou um registro de progresso, zero avaliações e um único cadastro de Chrono Trigger. A votação de `2027-01` permanece aberta. O índice de recuperação acrescentou 4.096 bytes ao D1. O cron continua em `*/15 * * * *`. Antes da alteração foi verificada a disponibilidade de Time Travel. A versão anterior do Worker é `5b1c9b04-3bfe-4d29-9278-046fb2de1fd5`.
