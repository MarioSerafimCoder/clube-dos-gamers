# Evolução de performance · Feed First

## Verificação em navegador

Use pnpm test:ui para o build público e pnpm test:ui:diagnostics para os cenários que exigem métricas em memória. O diagnóstico compila em modo performance numa pasta local separada. A suíte pública verifica a ausência da instrumentação tanto na página quanto no JavaScript entregue.


## Amostra local dos índices do feed

Em SQLite com 4.000 publicações sintéticas, 20 autores e três itens salvos, a consulta de dez publicações por autor passou de 1.935 para 64 instruções da VM e deixou de ordenar em uma árvore temporária. Salvos passou de 16.029 para 58 instruções e ordenou apenas três associações. Com 200 posts do autor, a biografia passou de 200 para zero revisões e a alteração isolada de nome passou de 200 para uma. O banco sintético compactado passou de 1.478.656 para 1.568.768 bytes após a migration completa. As quantidades são locais e não equivalem a métricas de faturamento do D1.

## Escopo

A home busca primeiro o perfil e a primeira página cronológica do feed. Widgets, catálogo, composer, integrantes, notificações e ferramentas de administração são carregados apenas quando a rota ou a interação pede esses dados. O feed usa páginas de 10 publicações (máximo 20), cursor composto por data e ID, hidratação de IndexedDB por conta e filtro, sincronização incremental e atualizações locais por cartão. O Worker mantém apenas a primeira página global em cache por 30 segundos; personalização por integrante ocorre depois do cache compartilhado. Consultas de listas salvas não entram no cache compartilhado nem no deduplicador entre contas.

A migration 0024 acrescenta um índice cronológico e uma trilha pequena de mudanças para invalidar páginas e sincronizar alterações. Triggers acompanham publicações, reações, comentários, imagens, resenhas, menções e alterações de perfil. A trilha é limitada a 2.000 eventos. O endpoint de mídia confere autorização e ETag antes de ler o BLOB.

## Retorno ao Início

Durante a navegação na mesma aba, a Home permanece montada e oculta nas outras rotas, preservando cards e rolagem. O agendador de feed e jogo do mês suspende tarefas da Home oculta e da página sem visibilidade. Retornos em menos de 45 segundos dispensam sincronização incremental. Até oito feeds e 100 publicações por feed são reaproveitados em memória por conta e filtro; feeds filtrados revalidam após 60 segundos. Quando a revisão coincide, o servidor encerra a leitura antes de consultar os eventos individuais. Na abertura de uma nova página, a primeira consulta e a leitura de IndexedDB começam em paralelo. A resposta autorizada do servidor prevalece sobre a cópia local.

O teste de navegação móvel retém a resposta incremental, verifica que as publicações já estão disponíveis e conta as requisições à primeira página durante o retorno. As mudanças usam o Worker e D1 existentes, sem novos serviços, dependências ou migrations.

## Medição sintética do feed

Executado por `pnpm benchmark:feed`, com D1 em memória via Miniflare, cinco leituras por tamanho e dados sintéticos. A comparação usa a consulta anterior de página de 20 itens com subconsultas correlacionadas contra a nova página de 10 IDs, agregações limitadas a essa página e personalização em consulta separada. Tempo é local e não prevê latência de produção.

| Publicações / integrantes | Antes: ms | Depois: ms | Linhas lidas antes | Depois | JSON antes (bytes) | Depois |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 / 10 | 7,97 | 18,46 | 654 | 190 | 10.187 | 6.127 |
| 1.000 / 25 | 16,02 | 19,61 | 6.758 | 189 | 10.228 | 6.167 |
| 10.000 / 100 | 37,49 | 20,97 | 67.806 | 189 | 10.269 | 6.190 |
| 50.000 / 500 | 157,61 | 18,36 | 339.127 | 183 | 10.310 | 6.229 |

No conjunto sintético de 50 mil publicações, as linhas lidas caíram 99,95%, o JSON da primeira página caiu 39,60% e o tempo local medido caiu 88,35%. Nos conjuntos de 100 e 1.000 publicações o tempo local aumentou por causa do custo fixo das três consultas; não se espera melhoria uniforme em bancos pequenos. O plano anterior varria publicações e ordenava em árvore temporária. O novo plano lê o índice `idx_feed_chronological` e limita agregações aos IDs da página.

## Medição local no navegador

Playwright Chromium, perfil desktop sem limitação de rede, um post sintético e uma execução fria/quente do IndexedDB:

| Condição | Primeiro post desde navegação | Desde `/me` | APIs antes do primeiro post | Transferência dessas APIs | JS inicial gzip |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cache local frio | 217 ms | 87 ms | 2 | 1.194 bytes | 123.577 bytes |
| Cache local quente | 137 ms | 6 ms | 1 | 528 bytes | 123.577 bytes |

Na mesma execução, FCP/LCP/CLS foram 84 ms / 180 ms / 0,056 no cache frio e 96 ms / 176 ms / 0,056 no cache quente; não houve long tasks observadas. São medições de laboratório de uma execução, sem rede móvel, amostra populacional, sessão real ou cache da Cloudflare aquecido. Os valores não representam percentis de usuários.

O bundle inicial caiu de 471,16 kB (143,02 kB gzip) para 397,71 kB (124,58 kB gzip). O dry-run completo do Worker ficou em 2.711,78 KiB (478,67 KiB gzip), comparado a 2.699,47 KiB no baseline; os módulos adiados reduzem o JavaScript inicial, enquanto o total publicado cresce 12,31 KiB.

## Custos, limites e privacidade

O cache compartilhado guarda somente a primeira página global e sem campos pessoais; filtros, cursores e dados pessoais permanecem fora dele. Respostas da API continuam `private, no-store`. A API Cache usada pelo Worker não tem tarifa separada; cada chamada ao Worker continua sujeita ao plano da conta ([documentação de cache e preço](https://developers.cloudflare.com/workers/cache/)). O cache é local ao data center que originou a chamada, sem replicação garantida entre regiões ([Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/)).

Como referência de custo antes da migração, D1 de produção registrava 1.253.376 bytes, 57.493 consultas de leitura, 57 de escrita e 327.866 linhas lidas nas últimas 24 horas. Os limites e a cobrança de D1 dependem da conta e incluem consultas e linhas lidas/escritas ([preços e franquias de D1](https://developers.cloudflare.com/d1/platform/pricing/)). Triggers adicionam escritas para manter a revisão e a trilha de invalidação. O benchmark sintético não mede esse aumento em produção; depois de publicar, os contadores devem ser conferidos novamente antes de qualquer mudança de plano ou de escala.

O benchmark não mede tráfego simultâneo, CPU do Worker, latência de rede, cache distribuído, download de imagens, aparelhos físicos nem perfis reais. Não extrapolar seus tempos ou contagens como previsão de capacidade.


A revisão de 02/12/2026 está detalhada em [AUDITORIA_PERFORMANCE_V2.md](../AUDITORIA_PERFORMANCE_V2.md), incluindo medições, limites da comparação e metas ainda sem comprovação em aparelho físico.

## Abertura do feed e do perfil no app

Na Home, a primeira leitura do feed e a hidratação do cache começam antes da consulta do jogo do mês. A capa do jogo deixa de disputar prioridade com a mídia da primeira publicação. Em caso de erro ou espera superior a 15 segundos, a primeira leitura encerra e o feed oferece nova tentativa. As rotas que abrem diretamente o jogo do mês continuam buscando seus dados de imediato.

O perfil próprio reaproveita em memória os dados da sessão ativa de `/me`, com a validade e a invalidação já usadas por `/members/:id`. A grade adia o redimensionamento das fotos para quando o navegador está ocioso. Os retratos na navegação são estáticos. O avatar do cartão continua animado conforme as preferências de movimento.

O D1 consulta o XP e o registro de acesso do dia junto com o perfil da sessão. Somente o primeiro acesso elegível aguarda a gravação do XP. A limpeza do histórico incremental usa a mesma reserva atômica diária e roda fora da resposta do feed. A correção usa os recursos atuais e reduz chamadas redundantes.

No roteiro do Playwright com latência de 80 ms, download de 200 kB/s, CPU limitada em 4× e 12 publicações sintéticas de texto, a primeira publicação apareceu em 1.387 → 652 ms com cache frio e 1.248 → 1.068 ms com cache quente. Cada número vem de uma execução local. A prioridade do primeiro pedido do feed e a ausência da consulta repetida do cartão próprio foram verificadas nos dois estados do cache. O build final passou nos 34 testes de backend e nas seis verificações direcionadas de navegador, incluindo recuperação após 503, grade, navegação móvel e service worker. A medição em aparelho físico e na rede de produção segue pendente.


## Medições da auditoria P3 · 15/12/2026

O benchmark de feed mantém o cenário histórico e executa também o Worker compilado sobre as migrations atuais no Miniflare. Rode **pnpm build** e **pnpm benchmark:feed**. Para executar só os contratos atuais, use **node scripts/benchmark-club.mjs**. A variável CLUB_BENCHMARK_WORKER permite comparar outra compilação. Os dados são fictícios e ficam em memória.

| Fluxo | 100 integrantes, 1.000 posts | 500 integrantes, 5.000 posts |
| --- | --- | --- |
| Feed global, 10 publicações | 4.975 bytes | 5.010 bytes |
| Diretório ativo | 7.901 bytes | 40.301 bytes |
| Diretório administrativo | 11.789 bytes | 60.189 bytes |
| Exportação auditada | 100 cartões, 10.294 bytes, 100 auditorias | 500 cartões, 52.294 bytes, 500 auditorias |
| Retrospectiva pessoal, leituras locais P2 → P3 | 23.955 → 21.955 | 116.355 → 106.355 |
| Retrospectiva coletiva, leituras locais P2 → P3 | 17.853 → 14.853 | 85.853 → 70.853 |

A retrospectiva materializa a união do histórico uma vez e calcula as projeções sobre esse conjunto. O resumo de perfil lê só jogos distintos, contagem de conquistas conhecidas e os cinco primeiros destaques. No SQLite local, EXPLAIN QUERY PLAN mostrou 69 etapas para a consulta antiga de métricas completa, 20 para a projeção apenas de jogos sobre a consulta antiga e 18 para a consulta nova. A projeção já eliminava leituras de métricas ausentes no resultado e a consulta nova evitou materializar as tentativas. No ensaio com 500 integrantes e 5.000 experiências, o metadado passou de 10.865 para 10.859 linhas lidas. A exportação mantém um único lote por ação e monta até 24 SVGs de cada vez. O tamanho dos diretórios continua proporcional ao número de integrantes.

Em Chromium a 390 px com a preparação antecipada de módulos desativada, o CSS carregado na home passou de 134.296 para 132.732 bytes, dos quais 16.042 foram usados nos dois builds. No perfil, passou de 140.857 para 139.293 bytes, com 18.109 usados. Na administração, foram 134.296 e 134.299 bytes, com 10.176 usados. A cor amostrada em cada tela coincidiu. Estilos específicos de administração, planejamento e veredito agora acompanham seus módulos. Tokens, temas, CSS de abertura e estilos compartilhados continuam na entrada. A amostra descreve essas telas e condições locais.

O teste do service worker verificou zero regravações em 40 leituras com cache fresco, preservação do conteúdo após falha de escrita e limites de 120 imagens públicas e 160 arquivos estáticos com hash. São operações do Cache Storage do navegador. As leituras e tempos do benchmark do Worker são simulados e excluem chamadas D1 via first, run e tarefas em segundo plano. A amostra de tempo usa cinco execuções para leituras e uma para exportação. O teste não mede consumo faturado nem latência em produção.


## Otimizações locais de carregamento e preservação · 18/12/2026

- O Better Auth mantém suas verificações de sessão, e a verificação estrutural do esquema migrado roda explicitamente uma vez na suíte local. As consultas autenticadas deixam de repetir a introspecção de tabelas.
- A abertura da carteirinha usa a projeção leve do progresso. A retrospectiva usa predicados específicos do titular e evita repetir o filtro temporal sobre o histórico já limitado ao período. Resultados recentes são compartilhados pelo cache de consultas.
- A reabertura do feed global usa a revisão do snapshot para aplicar diferenças, preservando o cursor, os itens carregados e as exclusões confirmadas. O timeout inicial não cancela a paginação. A gravação só comunica outras abas quando o conteúdo muda. Vistas filtradas preservam páginas quando a revisão confirma a mesma lista. Salvos e reinícios determinados pelo servidor são reconciliados pela primeira página autorizada.
- As listas paginadas unem o primeiro intervalo da resposta com o intervalo carregado anteriormente quando existe interseção. Quando a sobreposição acaba, retomam a partir do novo cursor autorizado. A notificação lida é atualizada nas páginas conhecidas.
- A navegação restaura filtros, páginas e posição de leitura após a sessão ativa. Consultas selecionadas podem apresentar o snapshot enquanto revalidam, com limites por quantidade, tamanho e validade e limpeza no logout.
- O catálogo usa cache de memória, leitura conjunta de páginas armazenadas, ocupação incremental do IndexedDB e pausa da verificação de mídia quando o documento fica oculto. As consultas de integrantes são limitadas às telas que usam o diretório, com índice local e renderização da lista expandida sob demanda. O feed adia a renderização de cards distantes da área visível sem remover os elementos.
- Validações usadas por formulários e pelo servidor foram separadas dos valores necessários ao bootstrap do navegador. Os estilos e a ordem de cascata dos temas foram conservados para preservar a interface existente.

### Impacto sobre a política de custo zero

A implementação utiliza o Worker, D1, Static Assets e navegador existentes. Não cria recursos, dependências, automações externas, tabelas nem gravações adicionais no D1. O feed aquecido substitui a consulta da primeira página por uma consulta incremental já existente e usa no máximo uma requisição inicial, seguindo o ciclo de sincronização anterior. O catálogo utiliza o orçamento e os bloqueios opcionais existentes e suspende o polling em segundo plano. A restauração de cache não dispara prefetch remoto. A simulação local usa dados fictícios e não consome franquias de produção. A promoção para produção depende da confirmação de franquias compartilhadas de acordo com ZERO_COST_POLICY.md.

### Comparação móvel de laboratório

Chromium, viewport 390 × 844, CPU limitada em 4×, latência artificial de 80 ms, download de 200.000 bytes/s e upload de 90.000 bytes/s. Mesma rota de teste `tests/browser/performance-v2.spec.ts`, Worker local e dados fictícios. Uma execução fria e uma quente por revisão, com três alternâncias para a mediana de retorno. O resultado depende de hardware, rede e caches.

| Operação | Antes | Depois | Redução do tempo |
| --- | ---: | ---: | ---: |
| Primeiro post, frio | 3.510 ms | 2.345 ms | 33% |
| Primeiro post, quente | 1.324 ms | 905 ms | 32% |
| Primeira foto, frio | 3.919 ms | 2.567 ms | 34% |
| Primeira foto, quente | 1.626 ms | 1.091 ms | 33% |
| Jogo do mês, frio | 3.452 ms | 2.492 ms | 28% |
| Jogo do mês, quente | 1.298 ms | 894 ms | 31% |
| Primeira abertura do perfil, frio | 1.022 ms | 840 ms | 18% |
| Primeira abertura do perfil, quente | 756 ms | 564 ms | 25% |
| Retorno ao feed, mediana fria | 493 ms | 260 ms | 47% |
| Retorno ao feed, mediana quente | 428 ms | 271 ms | 37% |

O JavaScript inicial comprimido caiu de 135,36 para 112,82 KB (17%). A folha principal ficou em 41,64 KB gzip, ante 41,54 KB. O CLS no cenário frio passou de 0,00011 para 0,04163 e no quente permaneceu em 0,00007. Há deslocamento adicional na abertura fria a acompanhar em amostras maiores. O aplicativo aquecido substituiu o JSON da primeira página pela resposta incremental de 378 bytes transferidos, ante 739 bytes da primeira página do roteiro anterior.

### Simulação do banco de dados

O benchmark executou cinco leituras por rota com 500 integrantes e 5.000 publicações fictícias. Foram mantidos o mesmo banco local e a mesma instrumentação (metadados das operações all/batch, sem first/run e trabalho em segundo plano).

| Operação | Linhas lidas antes | Depois | Tempo local antes | Depois |
| --- | ---: | ---: | ---: | ---: |
| Feed | 1.014 | 112 | 36,66 ms | 15,59 ms |
| Diretório | 2.404 | 1.502 | 39,43 ms | 18,24 ms |
| Administração | 2.904 | 2.002 | 39,07 ms | 18,54 ms |
| Carteirinha (resumo completo antes) | 10.915 | 8 | 36,30 ms | 13,12 ms |
| Retrospectiva pessoal | 106.411 | 100.510 | 91,74 ms | 53,45 ms |
| Retrospectiva coletiva | 70.909 | 70.007 | 61,45 ms | 37,47 ms |

A variante da carteirinha omite o cálculo de `played`. O resumo completo segue disponível e passou de 10.915 para 10.013 linhas medidas. Os números não representam cobrança real nem latência de produção.

Validação final local: `pnpm typecheck`, `pnpm test` (98/98), 32 cenários Chromium de cache, navegação, comparação móvel e Super Nintendo, mais a regressão de autorização expirada após reabertura (1/1). Outros 14 cenários de aparência passaram na revisão anterior durante a implementação. O Super Nintendo foi repetido sobre arquivos isolados após uma primeira execução interrompida pela troca de arquivos do build.
