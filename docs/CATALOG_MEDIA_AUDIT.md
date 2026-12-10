# Auditoria local de mídia e cache · Clube dos Gamers

## Homologação real · 07/12/2026 · publicada

Esta seção atualiza as pendências das auditorias históricas abaixo. Versão publicada `9833f1fb-443d-44b2-85c2-46c09ab18278`, Worker e D1 dedicados existentes, migration 0036 já aplicada anteriormente. API ativada pelo proprietário; chave dedicada restrita à YouTube Data API v3 e guardas configurados como segredos. Sem criação de recurso, plano pago, expansão de cota ou uso de créditos promocionais como prova de franquia.

### Evidências de provedores reais

Sessão de membro ativo no domínio oficial, Chrome conectado e viewport de 390×844. Todas as capas carregaram na CDN IGDB (264×352); todos os banners carregaram 1280×720 e todas as miniaturas YouTube 480×360. O contêiner do player mediu 351×197,4375 (16:9), sem overflow. Não havia iframe antes do clique.

| Jogo / identidade IGDB | Banner IGDB | Vídeo YouTube e origem da descoberta | Reprodução efetiva no iframe |
|---|---|---|---|
| Battletoads, Mega Drive, 1993 / 262942 | ar44o5 | lcH9tSbSW5U / busca YouTube | 6,808557 → 11,150718 s |
| Super Mario World, SNES, 1990 / 1070 | ar3nae | Vxg5eOPmzHI / associação IGDB | 7,782691 → 13,105983 s |
| Super Mario 64, Nintendo 64, 1996 / 1074 | ar3nab | b7FoucuWU1s / associação IGDB | 8,655157 → 13,693567 s |
| God of War, PlayStation 2, 2005 / 549 | j11tguq3dy5fqmpsipsp | 8xZlEqhKAP0 / associação IGDB | 5,493170 → 9,697885 s |

Em todas as duas leituras por jogo: elemento HTMLVideoElement real com `paused=false`, `readyState=4`, tempo avançando e player da aplicação com `aria-busy=false`. Leitura DOM do vídeo dentro do iframe, sem chamar métodos privados do YouTube. As respostas públicas persistidas no D1 confirmaram schema 4, status resolved e `validated=true` para os quatro IDs. Battletoads tem origem youtube; os demais, igdb. A captura do vídeo no navegador pode mostrar a superfície de mídia preta; a prova de reprodução utilizada é o avanço do elemento de vídeo, não o screenshot nem o evento load.

O caso de Battletoads identificou duas falhas reais de cobertura/identidade: cinco resultados não incluíam um gameplay com ano obrigatório, e um resultado de Battletoads & Double Dragon compartilhava título parcial/ano/plataforma. Corrigidos com 25 resultados na mesma busca e rejeição conservadora de subtítulos adicionais. O candidato escolhido exige os mesmos sinais anteriores e foi validado público/processado/incorporável, sem restrição regional. Nenhuma exceção manual ou ID de vídeo foi adicionado ao resolvedor.

O timeout relatado na rodada anterior não se reproduziu nesta sessão: Super Mario World avançou mais de cinco segundos entre as medições. Corrigida a confirmação prematura no código anterior, que cancelava timeout no load do iframe. Agora somente PLAYING confirma reprodução. Não se atribui a causa do timeout anterior a essa correção sem evidência de rede daquela sessão. Os quatro casos atuais não estabelecem cobertura universal ou homologação de aparelho físico.

### Custo e configuração

Painel Google: API ativada, chave dedicada restrita à API; cotas recorrentes de 100 buscas e 10.000 consultas/dia, consumo inicial zero. A conta Cloud Billing está em teste gratuito, sem upgrade; seus créditos não são a franquia utilizada para atestar o YouTube. Conferidas as páginas oficiais de [cotas](https://developers.google.com/youtube/data/determine_quota_cost), [extensão mediante auditoria](https://developers.google.com/youtube/data/guides/quota_and_compliance_audits) e [quotaExceeded/403](https://developers.google.com/youtube/data/reference/rest/v3/errors). Não houve pedido de expansão ou pagamento.

Painel pré-publicação: Workers Free, 1.166/100.000 requisições, 148/200.000 eventos. D1 agregado: 1,04M/5M leituras, 1,3k/100k escritas, 25,06 MB/5 GB; 10/10 bancos existentes. Apenas recursos dedicados atuais usados. Bindings iniciais: 20 buscas e 100 unidades/dia, verificação até **08/12/2026, 15:29:37 America/Sao_Paulo**. Guardas continuam falhando fechados e a ficha informa suspensão por configuração/orçamento. Renovação exige nova verificação, sem cron ou extensão automática.

Duas buscas diretas de auditoria foram reservadas no contador D1 antes da rede para inspecionar 5/25 candidatos; uma delas também fez videos.list. As reservas finais no D1 foram 4 buscas e 7 unidades, incluindo validação dos quatro jogos. Reservas conservadoras não são devolvidas; não equivalem ao consumo instantâneo do provedor. Na conferência intermediária, o painel Google ainda mostrava 3 buscas/1 consulta, com atraso de métricas. A integração usa deduplicação, lease, cache e reservas já implementados.

### Verificações desta publicação

Typecheck, build e 48 testes de projeto aprovados. Uma rodada intermediária falhou no teste existente do limitador: a leitura que esperava 429 recebeu 200. A causa não foi isolada; a repetição completa passou sem alterar o limitador ou seu teste. Os 22 cenários Chromium de vídeo/cache passaram após as alterações finais. Cobrem timeout sem PLAYING, cancelamento após PLAYING, invalidação automática do cache negativo schema 3, aviso de verificação expirada, fallback de candidato, privacidade, reconexão e layouts. Esses testes continuam usando fixtures; estão separados das quatro reproduções reais acima.

Módulo publicado `external-game-C8_6OZty.js` respondeu 200 e coincidiu byte a byte com o build local. Home 200, CSP permite somente youtube-nocookie.com para esse iframe. Sem sessão: `/api/me`, `/api/posts` e `/api/catalog/games/262942?metadata=1` responderam 401 com private, no-store. Não houve gravação de registros pessoais durante os testes reais. A pasta output/ anterior foi preservada fora do commit.

## Registro histórico da auditoria local

Data: 07/12/2026. Escopo: versão local, contratos do catálogo, autorização, consultas IGDB, normalização, imagens, vídeos, CSP, cache do navegador, Cache API, persistência D1 e regressões automatizadas. As alterações locais anteriores foram preservadas. Não houve deploy, migration remota, criação de recursos ou chamadas reais IGDB/YouTube nesta execução.

## Achados e correções

| Achado | Correção local |
|---|---|
| Battletoads tinha uma exceção manual; os demais jogos dependiam apenas de `games.videos`. | Exceção removida; resolvedor por ID IGDB e complemento `/game_videos`. |
| Banner podia repetir a capa vertical com blur. | Capa removida da seleção horizontal; largura, altura, proporção, prioridade artwork/screenshot e fallback neutro. |
| Thumbnail do vídeo era artwork, screenshot ou capa. | Miniatura YouTube; falha mantém fundo neutro e botão, sem substituir pela capa. |
| Apenas um vídeo escolhido, sem validação Data API. | Candidatos, classificação, `videos.list`, fallback secundário pesquisado e próximo candidato validado após erro. |
| IndexedDB schema 1 não conhecia a estrutura enriquecida. | Schema 2, invalidação dos registros antigos, whitelist pública ampliada, deduplicação e preservação da ficha completa. |
| Cache API regional não compartilhava descobertas duráveis entre regiões. | `catalog_metadata` no D1 dedicado, L2 aquecido a partir do L3, limite de 1000 fichas e lease compartilhado. |
| Ausência, indisponibilidade e configuração não eram diferenciadas. | Estados pending/resolved/absent/retry, diagnóstico, resultado negativo de 24 h e backoff. |
| Descoberta poderia bloquear a ficha ou aumentar o consumo silenciosamente. | Resposta inicial com os dados disponíveis; resolução em background, acompanhamento limitado apenas na ficha e gates de franquia. |

O acesso continua protegido pelo middleware de membro ativo do Worker real. Metadados públicos são separados dos registros pessoais; as respostas HTTP da API continuam privadas/no-store. Nenhum dado pessoal entra no novo cache persistente. O harness de mídia fica exclusivamente em `tests/fixtures/` e não é referenciado pela configuração de produção. A suíte do Worker real valida autenticação e autorização; o harness isolado exercita provedores e cache com dados fictícios.

## Configuração constatada

Consulta somente dos **nomes** dos segredos do Worker dedicado `clube-dos-gamers`: IGDB configurada; **`YOUTUBE_API_KEY` ausente em produção**. A `.dev.vars` local contém apenas o segredo de autenticação, sem credenciais IGDB ou YouTube. Nenhum valor de segredo foi impresso, copiado ou versionado.

As novas operações opcionais permanecem bloqueadas sem comprovação da franquia compartilhada e parâmetros de reserva. O funcionamento IGDB anterior é preservado. A migration `0036_catalog_media_cache.sql` foi validada em D1 efêmero nos testes. Aplicação na base local de desenvolvimento e na produção permanece pendente; nenhum estado privado existente foi migrado para testes.

O contrato operacional e os parâmetros estão em [GAME_PROVIDERS.md](GAME_PROVIDERS.md). A conferência do plano/cota agregada atual do Google não foi possível pela conexão disponível. Não se presume gratuidade com base apenas na existência de uma chave. Não se habilitou cobrança, expansão de cota, outro banco, storage de vídeos, serviço pago ou novo cron.

## Resultados medidos

**Os 20 casos usam respostas simuladas e IDs IGDB sintéticos. Não comprovam disponibilidade, autenticidade visual ou precisão editorial de mídias reais.** A fixture fornece imagens horizontais e vídeos válidos como entradas positivas; os percentuais abaixo verificam o processamento dessas entradas.

| Indicador | Resultado local controlado | Resultado com provedores reais |
|---|---:|---|
| Seleção de banner horizontal associado à identidade da fixture | 20/20 (100%) | Não medido |
| Vídeo confirmado pela resposta simulada de `videos.list` | 20/20 (100%) | Não medido |
| Correspondência positiva de título/ano/plataforma | 20/20 | Não auditada editorialmente |
| Rejeição de títulos negativos (edição, sequência, análise, mod, ano ou plataforma incorretos) | 120/120 | Não é estimativa estatística de precisão real |
| Primeira resposta de metadados, média de 20 fichas | 87.7 ms | Não medido |
| Resolução concluída no servidor, média de 20 fichas | 201.3 ms | Não medido |
| Reutilização D1 em outra origem de cache, média | 17.2 ms | Não medido |
| Acerto nas 20 releituras compartilhadas | 20/20 (100%) | Não medido |
| Requisições de provedor nas primeiras resoluções | 42 simuladas: 22 IGDB + 20 YouTube | 0 executadas nesta auditoria |
| Requisições de provedor nas 20 releituras | 0 | Não medido |
| Requisições evitadas nessa rodada de releituras | 42, comparadas às primeiras resoluções | Não medido |
| Cota de validação dos 20 jogos | 20 unidades simuladas; 0 buscas (vídeos vieram da IGDB) | 0 de consumo real por este teste |
| Fallback secundário | Pesquisa e validação simuladas, inclusive após vídeo IGDB indisponível | Bloqueado pela configuração ausente |

O token Twitch acrescenta uma chamada simulada de autenticação, excluída dos 42 pedidos de conteúdo. Há também uma segunda releitura por ficha que verifica L2; ela não entra na média D1 nem no cálculo de 42 pedidos evitados. Os testes de falha e concorrência consomem reservas adicionais fictícias, fora do recorte de 20 jogos.

Os tempos são de API no workerd local, com respostas instantâneas simuladas, limites reais do código e polling de teste a cada 100 ms. Não são LCP, tempo de download de imagens, tempo de player ou desempenho de rede de produção. No aplicativo, o acompanhamento da resolução ocorre a cada dois segundos, até oito vezes. A verificação de L1 no navegador confirmou que recarregar a ficha enriquecida mantém o número de consultas de metadados em duas, sem uma terceira chamada; uma posterior resposta parcial preserva a ficha completa.

Métricas brutas reproduzíveis: `.local/catalog-media-tests/metrics.json` (fora do Git). Executar `node --test tests/catalog-media.test.mjs` após instalar as dependências existentes. A medição pode variar com a carga local; esta rodada ocorreu junto da validação WebKit.

## Conjunto de 20 identidades

| Jogo | Ano | Plataforma da fixture |
|---|---:|---|
| Battletoads | 1993 | Sega Genesis |
| Sonic the Hedgehog | 1991 | Mega Drive |
| Chrono Trigger | 1995 | SNES |
| Super Mario World | 1990 | SNES |
| Castlevania | 1986 | NES |
| EarthBound | 1994 | SNES |
| Metal Slug | 1996 | Neo Geo |
| Street Fighter II | 1991 | Arcade |
| Resident Evil | 1996 | PlayStation |
| Final Fantasy VII | 1997 | PlayStation |
| Super Metroid | 1994 | SNES |
| The Legend of Zelda | 1986 | NES |
| Super Mario 64 | 1996 | Nintendo 64 |
| GoldenEye 007 | 1997 | Nintendo 64 |
| Shenmue | 1999 | Dreamcast |
| Sonic Adventure | 1998 | Dreamcast |
| Halo: Combat Evolved | 2001 | Xbox |
| Metroid Prime | 2002 | GameCube |
| Castlevania: Aria of Sorrow | 2003 | Game Boy Advance |
| God of War | 2005 | PlayStation 2 |

## Typecheck

`pnpm typecheck`: aprovado. A correção final de tipagem do retorno stale não altera o comportamento executável.

## Build

`pnpm build`: aprovado, Vite e Wrangler em dry-run local; nenhum upload/deploy. Bundle Worker: 2726,85 KiB, gzip 484,39 KiB na rodada final. Sem dependências novas.

## Testes automatizados

`pnpm test`: 47/47 aprovados, incluindo o build. A suíte dedicada de mídia também passou novamente 10/10 após acrescentar a métrica de resolução concluída. Cobre seleção horizontal, identidades, L2/L3, descarte de campos pessoais, resolução concorrente, reserva atômica, teto, contador indisponível, ausência de chave, verificação expirada, 429, 503, timeout e preservação de ficha stale.

Chromium: 31/31 cenários direcionados aprovados em catálogo, mídia, cache e service worker. Inclui dez combinações de tema/modo, larguras de 320 a 1440 px, nenhum iframe antes do clique, troca de candidato após erro, proporção, atualização automática, persistência L1, resposta parcial, filtros/páginas/rolagem/offline e ausência de APIs privadas no cache do service worker. Captura de 390 px inspecionada visualmente com arte e thumbnail fictícios.

WebKit/iPhone emulado: 17/17 cenários de mídia e cache aprovados, incluindo as dez combinações de tema/modo e quatro larguras. Não substitui aparelho físico. `git diff --check` aprovado.

## Pendências para homologação real

As metas de 100% de banners **autênticos** e mais de 90% de vídeos **realmente reproduzíveis** permanecem **não verificadas**. Não foram substituídas por percentuais de fixtures. Para medi-las, faltam credenciais IGDB no ambiente local, configuração YouTube com franquia comprovada e orçamento residual verificado, além de conferir visualmente as mídias de cada edição e testar o player real.

A heurística de títulos pode gerar falsos negativos; `videos.list` não assegura reprodução em todo dispositivo, sessão ou país. Não existe outra integração confiável de imagens disponível neste repositório. Se as fontes acessíveis não contiverem uma imagem apropriada, o fundo permanece neutro. Dados ou mídias incorretos não são usados para alcançar metas.

Não foi feita uma varredura exaustiva de segurança de todas as funcionalidades do repositório; as validações de regressão exercitam os contratos existentes e o escopo auditado é mídia/cache do catálogo. Publicação, baseline agregado atual das franquias Cloudflare/Google, teste com sessão real e aparelhos físicos continuam fora desta validação local.

## Complemento · prioridade de gameplay

Após o pedido para disponibilizar gameplay, o resolvedor passou a escolher gameplay antes de trailer e a pesquisar no YouTube mesmo com trailer IGDB presente. Deduplica IDs preservando a classificação do gameplay descoberto. Quando a busca é adiada por falta de chave, verificação ou orçamento, a ficha sem gameplay é revalidada em 24 horas; falha temporária usa um minuto. Schema público/IndexedDB e L2 passam a 3. Os resultados históricos de medição acima correspondem à rodada anterior, sem pretensão de cobertura real.

O painel Google Cloud autenticado confirmou o projeto dedicado `clube-dos-gamers`, API YouTube Data API v3 desativada e aceite de termos na página de ativação. A criação de credencial e o aceite aguardam ação do proprietário, conforme política de controle do navegador. Não houve ativação, chave, migration, faturamento ou publicação remota. O aviso de avaliação promocional não foi tratado como prova de franquia gratuita.

Validação deste complemento: typecheck e build local aprovados; testes de mídia 11/11 e 17/17 cenários Chromium de vídeo/cache. A suíte completa passou 48/48 após as correções finais.

## Publicação para teste no celular · 07/12/2026

O código `a7024ae` foi enviado ao GitHub, branch `codex/aplicativo-android`, e publicado no domínio oficial na versão `3551e2d7-55c7-4a8b-a80a-9925354d9e89`. A migration 0036 foi aplicada no D1 dedicado existente com backup privado prévio. Plano Workers Free e consumo agregado foram conferidos no painel antes da publicação; detalhes em STATE.md. Esta publicação substitui as pendências anteriores de deploy e migration, mas não a homologação de mídias reais.

Os guards de descoberta complementar, L3 e YouTube permaneceram desativados, preservando a política de custo zero e o funcionamento da consulta IGDB existente. O código da integração foi publicado, mas não se declara a busca automática YouTube disponível. Nenhuma chave ou alteração de faturamento foi criada.

Typecheck, build e 48 testes aprovados novamente. Verificação remota confirmou home 200, oito arquivos de interface/manifesto/service worker idênticos ao build, CSP do YouTube e 401 private/no-store em três APIs privadas sem sessão. Sem login real ou gravação de dados de integrantes durante a verificação. Teste em aparelho físico fica a cargo do integrante que solicitou a publicação.

## Identidade geral e capas ausentes · 07/12/2026 · correção local

Golden Axe e Flimbo’s Quest exercitam somente o matcher geral: ele escolhe uma plataforma de console reconhecida quando Linux/PC aparece primeiro, e aceita aliases C64 e grafias com ou sem apóstrofo. O filtro ainda exige identidade, plataforma e classificação de gameplay, rejeitando continuações e títulos incompatíveis. Tobal 2 (IGDB 1662) tem a capa IGDB `co2u6p`; o endpoint privado do acervo recupera em lote capas ausentes e o teste Chromium verifica que essa imagem aparece no cartão. A fixture não representa uma validação remota do estado do integrante.

A revisão 5 invalida resultados negativos anteriores nos três caches; o service worker v4 remove o bundle estático antigo. A leitura de IndexedDB travada perde prioridade após dois segundos para que a ficha possa solicitar os metadados autenticados. Typecheck e 48 testes de projeto passaram. A validação Chromium direcionada passou 28/28 após corrigir o fixture Tobal. Mídias e consumo real dos três registros na produção ainda precisam de verificação após publicar; não extrapolar os resultados simulados anteriores para toda a biblioteca.
