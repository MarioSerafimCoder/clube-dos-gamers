# Clube dos Gamers — auditoria de movimento e interação

## Refinamento móvel da fase 4

As transições móveis preservam a posição dos alvos durante a mudança de rota. O feedback dos controles usa os estados visuais de seleção e envio, com movimento reduzido respeitado tanto pelo sistema quanto pelas preferências do clube. Fechar a conversa devolve o foco ao botão de comentários quando ele permanece na tela.

Na homologação física, conferir primeiro a navegação com gesto Voltar, a abertura e o fechamento da conversa, a escrita com o teclado virtual, a pressão rápida nos botões de curtir e salvar e a abertura da carteirinha. Fazer a mesma verificação com movimento reduzido, depois com a PWA instalada. Registrar o modelo do aparelho e a versão do navegador.

14/12/2026 · Base conferida em origin/main, 8dcd13b7. Prioridade para telas de celular.

## Impacto e limites

A proposta foi limitada ao cliente antes da implementação. Não há novos endpoints, serviços, dependências, armazenamento remoto, migrations ou prefetch de dados privados. As respostas existentes alimentam o cache. A fila de celebrações usa o protocolo de confirmação existente e guarda somente os últimos 64 identificadores exibidos por membro na sessão da aba. O envio não cria tentativas automáticas. As verificações usam dados sintéticos locais.

Conforme [ZERO_COST_POLICY.md](../ZERO_COST_POLICY.md), o painel autenticado confirmou Workers Free, uso diário de requisições, observabilidade, leituras, gravações e armazenamento abaixo de 70% e D1 dedicado sem migration pendente. Todos os slots de banco estão ocupados. Nenhum novo banco é necessário. Referências oficiais de [Workers](https://developers.cloudflare.com/workers/platform/pricing/) e [D1](https://developers.cloudflare.com/d1/platform/pricing/).

## Achados e intervenções

| Área | Problema encontrado | Mudança |
| --- | --- | --- |
| Movimento | Três regras de pressão, animação dupla de diálogo e duas entradas nos comentários | Tokens em motion.css e comportamento em motion.ts. Pressão de 100 ms, ações de 160–260 ms, navegação de 210 ms, painéis de 200–240 ms e recompensa de 560 ms. |
| Navegação | A entrada dependia da montagem da tela | Animação disparada pela rota, com transições de aba, detalhe e retorno. As telas Activity, o histórico, as chaves de filtros e a restauração de scroll foram preservados. Indicadores usam a cor da seleção em cada tema. |
| Painéis | Escape e toque fora desmontavam imediatamente. WebKit podia perder o foco de Criar | Saída aguardada apenas ao dispensar o painel, foco restaurado após a atualização do DOM, gesto no cabeçalho e cancelamento horizontal. Diálogos usam o cancelamento nativo do navegador. Comentários aceitam CloseWatcher quando disponível e Escape como alternativa. |
| Feed | Atualização manual sem retorno, rolagem suave forçada e ações sem sinal de espera | Indicador transitório proporcional a 72 px, conclusão e falha acessível, sincronização automática silenciosa. Preservados o duplo toque e os bloqueios separados de curtir e salvar. O filtro de resenhas passou a reconhecer provider=igdb junto ao identificador do jogo. Inserção da publicação confirmada e do comentário local, reação otimista e compartilhamento com bloqueio próprio. |
| Formulários | Publicar externo não acompanhava o formulário, com risco de duplo envio | Trava síncrona, estado compartilhado, porcentagem real de imagens, bloqueio dos campos durante envio, rascunho e fotos mantidos no erro. Um POST confirmado não aguarda a leitura complementar. |
| Catálogo | Favoritar bloqueava a nota e a lista. Respostas completas podiam sobrescrever outro campo | Alterações independentes por ação, retorno ao estado anterior no erro e aplicação seletiva da resposta PATCH. Progresso e Quero jogar compartilham o estado legado want. Ações de indicação e voto mantêm as regras anteriores. |
| Temas e mídia | O gradiente do PlayStation não tinha cor de fundo sólida para a medição. Havia conflitos de especificidade no acervo | Cor de base compatível com o gradiente, contraste nos cartões, skeletons sincronizados e entrada após a carga de fotos e capas sem alterar dimensões. |
| Gamificação | O tipo de aviso de XP ocupava o argumento do ícone. Avisos podiam se sobrepor e uma recarga antes do ACK podia repetir a celebração | Correção dos argumentos, animação de nível em CSS, pausa do aviso comum durante a celebração, deduplicação na sessão e proteção da interface quando o módulo social falha offline. Sem mudança no cálculo de XP. |
| Compatibilidade | Uma conexão parcial sem addEventListener impedia a abertura | Registro opcional do evento. O movimento reduzido do sistema e do clube cobre CSS, gestos e rolagem programática. |

## Arquivos

- Interface compartilhada em src/main.tsx, src/context.ts, src/ui.tsx, src/motion.ts, src/motion.css, src/feedback.ts e src/prefetch.ts.
- Feed em src/feed.tsx, src/feed-cache.ts, src/feed-composer.tsx, src/feed-events.ts, src/reaction-picker.tsx e src/viewport-image.tsx.
- Catálogo e ações em src/api.ts, src/game-feedback.ts, src/game-quick-actions.tsx, src/external-game.tsx, src/nomination.tsx, src/poll-card.tsx e src/console-theme-settings.tsx.
- Recompensas em src/progression-feedback.ts, src/social.tsx e src/profile-credential.tsx.
- Estilos em src/style.css, src/experience.css, src/evolution10.css, src/social.css, src/catalog-cards.css e src/playstation.css.
- Validação em scripts/performance/run.mjs e tests/browser/{ux-motion,catalog-cards,evolution10,frontend,persistent-navigation,recurring-tasks}.spec.ts.

## Método de validação

O benchmark identificava também o perfil oculto e trocava cookies antes da conclusão do logout. O script agora seleciona a tela visível, aguarda o encerramento da sessão e faz uma navegação de documento para a segunda conta. Os testes do carrossel e da grade simulam o carregamento sob demanda e a variante de miniatura já adotados pela main.

A comparação usa benchmark:fluid com três amostras no Chromium móvel, viewport 390 × 844, CPU 4× mais lenta, latência de 80 ms e download de 200.000 B/s. A resposta visual representa o primeiro quadro observado com alteração de estado ou bloqueio, contando desde pointerdown. O teste não agrupa interações para calcular INP. Outros testes locais em paralelo tornam os tempos indicativos.

## Resultados locais

| Medição | Base | Candidato |
| --- | ---: | ---: |
| Curtir, em ms | 83,6 | 69,0 |
| Descurtir, em ms | 70,5 | 39,6 |
| Salvar, em ms | 75,2 | 34,2 |
| Remover dos salvos, em ms | 62,2 | 27,2 |
| Primeiro post a frio, mediana em ms | 3.827 | 3.435 |
| Revisita ao perfil, mediana em ms | 143,5 | 77,5 |
| Render React por revisita, mediana em ms | 10,9 | 5,3 |
| Chamadas por revisita e quadros de espera | 0 e 0 | 0 e 0 |
| Requisições rastreadas na sessão e duplicatas concorrentes | 52 e 0 | 49 e 0 |
| JS principal gzip, kB | 130,43 | 132,09 |
| CSS principal gzip, kB | 25,82 | 26,44 |

O acervo preservou o filtro Favoritos e retornou a 219 px nas duas rodadas. O benchmark pareado terminou sem exceções, antes dos ajustes finais no filtro de resenhas e no fechamento durante a troca de tela. Os tamanhos são do build normal já com o ajuste. Os quatro tempos de interação são observações individuais. Uma tentativa preliminar sob carga registrou 127,8 ms. Os resultados não garantem o limite de 100 ms nem demonstram INP de 200 ms.

O script benchmark:feed executou cinco leituras por cenário com Miniflare local. Para 50 mil publicações, a consulta atual manteve 183 linhas lidas e 6.229 bytes, com medianas de 43,0 e 28,0 ms. O heap do processo de teste passou de 61,6 a 62,5 MiB. O SQL permaneceu igual, portanto essa variação não comprova ganho de desempenho.

## Testes e correções

- pnpm typecheck, pnpm build com dry-run e pnpm test. Os 81 casos passaram na repetição após falhas intermitentes do limitador por janela de tempo e das ausências com o computador sob carga.
- Playwright em Chromium. A rodada completa teve 100 aprovações e 9 falhas em 109 testes. A execução direcionada com o build de desempenho aprovou os sete casos de imagens e prefetch que usam instrumentação ausente em produção. Os retestes de contraste, miniaturas e recuperação offline passaram após as correções. A navegação mensal de dois clientes, o QR e o service worker passaram.
- WebKit iPhone 13 e Chromium Pixel 7 em emulação. Os seis casos de pulsos e interação passaram nos dois motores em execução dedicada, incluindo movimento reduzido, rollback, foco, gesto e envio repetido. Uma rodada WebKit concorrente perdeu o pico do pulso. A repetição sem alterar a asserção passou.
- O percurso integrado detectou que a tela persistente podia suspender um diálogo durante os 200 ms de saída. A limpeza do painel agora conclui o pedido de fechamento antes de reexibir a tela. Há um caso dedicado para essa sequência.

## Pendências de validação física

WebKit com perfil de iPhone e Chromium com perfil de Pixel não substituem Safari e Chrome em dispositivos físicos. O teste do service worker não cobre instalação real da PWA. Verificar gesto Voltar do aparelho, teclado virtual, vibração e áudio habilitados pelo membro. Não há medição de INP de campo nem ensaio prolongado de memória. A trava do formulário cobre envios concorrentes no cliente. Uma perda de resposta depois da gravação continua ambígua em uma tentativa manual posterior.

A medição de base também mostrou que uma publicação excluída em outra sessão podia continuar na grade já carregada até a sincronização. O GET direto retornou 404. Não se acrescentou consulta por abertura para contornar essa janela de cache.
