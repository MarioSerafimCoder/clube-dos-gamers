# Estado do Clube dos Gamers

O backend e o frontend responsivo funcionam localmente em Workers/D1. A interface agora integra login/cadastro, feed, fotos e comentários, jogos, votos, encontros, perfis, notificações, configurações e administração. O design usa o kit e a home mobile fornecidos pelo usuário. A instalação cria dados fictícios e um convite administrativo temporário. As rotas estão em API.md e os corpos compartilhados em shared/contracts.ts. Apenas o código e a documentação são destinados ao GitHub público.

Verificação realizada em Windows com Node 24: build Vite, empacotamento Wrangler dry-run, TypeScript estrito, aplicação de migrations em D1 local, suíte de integração em workerd com banco efêmero e auditoria das dependências de produção. A suíte de backend exercita cadastro, negação de acesso, CSRF, aprovação, bloqueio, logout, mídia privada, moderação, votação, jogos, encontros, perfis e notificações. O comando pnpm test reconstrói o bundle usado nos testes.

Google OAuth e recuperação de senha por e-mail estão habilitados em produção; `GET /api/providers` confirma ambos. A suíte local não mede o orçamento de CPU de produção nem o uso total da conta Cloudflare.

O comando pnpm test:ui reconstrói a aplicação e executa Playwright sobre um Worker e um D1 exclusivos de teste, com sete larguras de tela. Capturas ficam em .local/screenshots/. O service worker guarda apenas assets públicos e uma página offline. A API e fotografias privadas ficam fora do cache. DESIGN_SYSTEM.md e UX.md registram componentes, fontes, navegação e lacunas verificadas dos contratos. O plano Free foi confirmado pelo painel Cloudflare antes da publicação.
Verificação final do frontend em 27/11/2026: seis verificações de backend aprovadas, um fluxo completo Playwright aprovado, typecheck sem erros e build com bundle separado para administração. Foram revisadas as capturas mobile e desktop e corrigidos o estado de comentários após recarregar os dados e o redirecionamento do HTML offline nos assets Cloudflare. A suíte UI percorreu as sete larguras e confirmou ausência de rolagem horizontal.


Publicação realizada em 27/11/2026 em https://clubedosgamers.marioserafim.com.br. Worker clube-dos-gamers e banco exclusivo clube-dos-gamers-prod. Versão Cloudflare e79cba90-01f7-4d14-88a8-4b29283bf9f8. Migrations remotas aplicadas. Página e manifest HTTP 200, feed público HTTP 401. Cadastro, login, sessão autenticada, publicação, exclusão e logout verificados online. Usuário e conteúdo temporários foram removidos, deixando zero usuários e zero publicações antes do cadastro do fundador. O convite inicial está somente nos arquivos locais ignorados de primeiro acesso.

A conta atingiu a cota gratuita de cinco crons. A configuração de produção usa crons vazios e a limpeza de fotos sem vínculo ocorre durante uploads. Outros Workers e bancos foram preservados. Nenhum plano pago foi ativado. O Google foi habilitado em produção. A leitura de produção em 27/11/2026 confirmou uma conta Google associada ao único administrador ativo.


## Evolução 02 · 27/11/2026

A branch de referência foi `69d9356`. As migrations 0003–0005 preservam as tabelas antigas e adicionam a visão de participação, payloads de imagem e identidade externa dos jogos. Antes da publicação, o banco dedicado reportou 327.680 bytes e 17.101 linhas lidas e 394 escritas nas últimas 24 horas. Esses contadores são de produção no momento da consulta. A capacidade de 64 MiB é uma cota de aplicação, e o consumo futuro depende de atividade e das franquias da conta.

Medição local em Chromium, chamadas à API sem downloads de imagens, no mesmo fluxo com um jogo, uma votação e um encontro:

| Ação | Antes | Depois |
| --- | ---: | ---: |
| Carregar a home com sessão | 10 | 10 |
| Curtir | 10 | 2 |
| Comentar com conversa já aberta | 11 | 3 |
| Votar com o cartão carregado | 7 | 2 |

A navegação quente para votação registrou zero chamadas na versão nova, dentro da validade local do cache. A navegação de referência foi registrada junto ao progresso e não serve como comparação isolada. Cada chamada de API continua usando o contador D1 compartilhado. Os totais de SQL e CPU por interação em produção não foram medidos.

A validação local cobre Chromium nas sete larguras solicitadas, upload de fotografia e screenshot na mesma publicação, ampliação, reload de curtida e voto, empate com dois integrantes, autorização, expiração e reutilização de token e revogação de sessão. IGDB real respondeu HTTP 200 a uma consulta de busca com cinco resultados. O teste integrado usou resposta simulada para a importação. A recuperação usa o provedor simulado e exige configuração de envio real. Esta versão não adiciona recursos pagos, dependências ou crons.

Para reverter, mantenha as migrations e restaure a versão anterior do Worker `6776c00d-55ca-4bfd-a112-cf8940322b95`. O Time Travel do D1 foi conferido antes da migração. Use-o somente para recuperar dados em incidente, após avaliar escritas posteriores. Veja [armazenamento](STORAGE.md) para a limitação de renderização de formatos estendidos durante rollback.

A Cloudflare publicou a versão `1c6f7c05-32e7-492b-ab99-1a85787a1e3a` e confirmou a aplicação das migrations 0003, 0004 e 0005. Após publicar, o banco reportou 356.352 bytes. As contagens de integrantes, publicações, jogos, imagens e convites coincidiram com o estado anterior. A sessão existente abriu a busca publicada e a ficha de Chrono Trigger pela IGDB. Nenhum jogo foi importado na homologação. Feed, catálogo, imagem e administração responderam 401 sem sessão. O endpoint público confirmou Google habilitado e recuperação por e-mail indisponível.

## Evolução 03.1 — exploração e experiência pessoal

A alteração adiciona exploração IGDB sem importação automática, filtros combináveis, ordenação e paginação, fichas com informações externas, acervo privado por integrante, histórico, notas pessoais e resenhas ligadas ao feed. A migration 0006, aditiva, foi aplicada ao banco de produção exclusivo em 27/11/2026 (14 comandos DDL). O Worker foi publicado como `70c2527e-d203-4ddb-9f68-f9433d172cb4`; commit `e1148d9` está em `main`. Não adiciona Worker, banco, fila, cron, dependência ou serviço pago. Os segredos IGDB já estão cadastrados no Worker de produção; os valores não foram lidos nem registrados.

Validação local: `pnpm typecheck`, `pnpm test` (11 testes), Playwright Chromium e Playwright WebKit móvel passaram. Os testes da nova exploração usam respostas IGDB fictícias, D1/Worker efêmeros e não alteram conteúdo de produção. As capturas permanecem em `.local/screenshots/`, ignorado pelo Git. A emulação WebKit não substitui teste em iPhone físico.

Validação HTTP após a publicação: a home e o manifest retornaram 200; `/api/providers` retornou `google=true` e `recovery=true`; o bundle ativo contém a exploração, a lista Quero jogar e o fluxo de resenhas. `/api/catalog` e `/api/catalog/explore` retornaram 401 sem sessão, conforme a regra de acesso privado. A consulta autenticada à IGDB e a navegação das telas publicadas permanecem sem confirmação ao vivo nesta execução.

Conferência de custo: `wrangler d1 info` confirmou que `clube-dos-gamers-prod` é o banco dedicado configurado pelo Worker. Antes da migration, no recorte de 24 horas, o banco registrou 356.352 bytes, 7.694 consultas, 38.601 linhas lidas e 482 linhas escritas. Após a migration, reportou 421.888 bytes, 36 tabelas, 39.100 linhas lidas e 482 linhas escritas. As cotas gratuitas documentadas são 5 milhões de linhas lidas e 100 mil escritas por dia, 500 MB por banco e 5 GB por conta; o uso agregado de outros bancos da conta precisa ser acompanhado no painel. A alteração não troca de plano nem cria recursos adicionais. Exceder cotas gratuitas pode interromper consultas até a renovação diária, sem gerar cobrança automática por upgrade.

## Fechamento da Evolução 02 · 27/11/2026

Versão Cloudflare `aa6bf0dc-1a70-4636-b850-5e0f7f4f7b0b`. Rollback de código para `c5db9f57-8a50-4fd1-9aaa-b1e623e92c22`. Nenhuma nova migration. O D1 registrou 356.352 bytes e as contagens de integrantes, publicações, jogos e imagens coincidiram antes e depois.

O binding READ_LIMITER limita leituras a 240 por minuto por IP pseudonimizado e localização. O teste local registrou 240 leituras aceitas, uma leitura rejeitada com HTTP 429 e zero incrementos na tabela limits. O teste de solicitação de recuperação ainda acrescentou um incremento no D1. Leituras da API que consultam recursos de domínio continuam sujeitas à autorização. Fora de ambientes com o binding, o contador existente do D1 atende as leituras.

A recuperação está ativa em produção pela Resend Free com domínio exclusivo e chave de envio restrita. A API da Resend aceitou a mensagem de teste com HTTP 200 e o dashboard marcou o evento simulado como entregue. A solicitação publicada com endereço inexistente retornou a confirmação genérica, e origem externa recebeu HTTP 403. A redefinição completa passou em teste local. A primeira entrega a um integrante real fica para quando houver uma conta ativa por senha. Não houve upgrade, ativação de excedente ou envio a destinatários reais durante a validação.

Typecheck, build, dez verificações de backend e o fluxo de interface passaram. Chromium desktop, Chromium em perfil Pixel 7 e WebKit em perfil iPhone 13 passaram nas sete larguras. Os perfis são emulados no Playwright para Windows. A validação em aparelhos físicos segue pendente. Os botões sem texto visível no mobile agora preservam nomes acessíveis.

## Evolução 04 — Performance e Cache Inteligente

Na revisão de d1770bf, a memória do navegador retinha GETs por 15 segundos e a memória do Worker retinha consultas IGDB por 5 minutos. Reabrir o aplicativo descartava a primeira camada. O ranking global consultava 25 jogos antes de aplicar filtros, o que deixava trechos vazios mesmo quando havia candidatos adiante. A paginação comum devolvia o 25º item como resultado e repetia esse item na página seguinte.

A edição usada no benchmark compara os builds localmente no Chromium em 390 × 844. São dez repetições por cenário com respostas JSON controladas, 85 ms de latência para metadados e 25 ms para demais APIs. Os tempos abaixo foram medidos no navegador e os bytes correspondem aos corpos JSON da fixture. As fontes reais, a rede móvel, o cache de imagens e a renderização em aparelhos físicos não estão representados nesses números. Reprodução com node scripts/benchmark-catalog.mjs .local/baseline-dist dist, após gerar o primeiro build a partir de d1770bf.

| Cenário | Média antes → depois | Mediana | P95 | Requisições API | Bytes JSON |
| --- | ---: | ---: | ---: | ---: | ---: |
| Catálogo frio | 406 → 404 ms | 409 → 411 ms | 433 → 416 ms | 7 → 8 | 673 → 745 |
| Catálogo reaberto | 365 → 110 ms | 369 → 100 ms | 371 → 156 ms | 7 → 5 | 673 → 149 |
| Pesquisa inédita | 520 → 524 ms | 522 → 524 ms | 524 → 526 ms | 1 → 1 | 525 → 525 |
| Pesquisa reaberta | 368 → 120 ms | 369 → 115 ms | 385 → 174 ms | 7 → 5 | 673 → 149 |
| Ficha fria | 224 → 224 ms | 222 → 223 ms | 234 → 238 ms | 3 → 4 | 482 → 558 |
| Ficha reaberta | 248 → 105 ms | 246 → 101 ms | 265 → 152 ms | 7 → 7 | 559 → 157 |

Nas reaberturas, os metadados foram atendidos localmente em 10 de 10 tentativas por cenário. A rota privada da ficha ainda consulta o D1 para manter o estado pessoal atualizado. Em uma invocação que acerta o cache interno de IGDB, as chamadas externas e as escritas do limitador do provedor caem a zero. A Cache API compartilha resultados entre integrantes do mesmo ponto de presença. O primeiro acesso em outra região pode buscar na IGDB. O custo adicional é R$ 0, com as cotas existentes e sem nova migration, cron, produto ou dependência.

Antes da publicação, o D1 exclusivo tinha 421.888 bytes, 36 tabelas, 85.606 linhas lidas e 585 escritas na janela de 24 horas. Ainda é necessário observar o uso agregado da conta e a carga da IGDB durante uso real. O modo offline permite consultar fichas e páginas que já foram armazenadas durante uma sessão ativa. Reabrir o aplicativo inteiramente offline exibe a tela offline da PWA até o servidor poder confirmar a sessão.

Publicação da Evolução 04 em 28/11/2026 pelo fluxo existente da Cloudflare, versão `39c47f99-a1d7-49cf-8157-2fe15c79d05d`, com código em `709cb66`. A home e o service worker responderam 200 com a versão nova. A tela de login abriu no endereço do catálogo e os provedores Google e recuperação responderam como ativos. As quatro rotas separadas de catálogo e dados pessoais retornaram 401 com `Cache-Control: private, no-store` sem sessão. A navegação autenticada foi validada no ambiente de teste. A medição em produção com sessão de membro permanece pendente. Na leitura pós-publicação, tamanho, tabelas e contadores do D1 repetiram os números anteriores.
