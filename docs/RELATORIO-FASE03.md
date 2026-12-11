# Clube dos Gamers · Fase 03

11/12/2026 · Redesign V4 local · Base da Fase 02 em `66e28b7`.

## Implementação e referência

- **Início e navegação.** Arcade Moderno claro/escuro com tokens gerados, fontes locais, logos coloridos exportados do Figma e ícones pixelados do projeto. A barra usa indicador de seleção e mantém cinco áreas. O card compacto e o feed preservam componentes, ordem, dados e interações.
- **Biblioteca e Clube.** Os atalhos para acervo e Hall aparecem em Jogos. Fichas, Central, indicações e encontros compartilham os padrões de tipografia, controles, cartões e navegação. Cache, paginação, mídia e lógica das Fases 01 e 02 continuam nas mesmas rotas.
- **Encontro.** Carteirinha mostra titular, número e QR reais. O Lobby exibe a vez e o progresso de avaliações. As cinco notas usam escalas nativas de 0 a 10, operáveis por toque e teclado, com estado inicial sem nota. A revelação usa barras de média e detalhes individuais expansíveis. A API de notas mantém as validações de revisão, elegibilidade e prazo.
- **Perfil e Minha trajetória.** Identidade compacta, progresso e conquistas reaproveitam a credencial. A grade de publicações permanece em três colunas. O histórico existente reúne capa, mês, progresso, nota pessoal, check-in, média individual publicada, nota oficial e acesso às memórias.
- **XP.** A migration 0041 altera 19 regras vigentes e o padrão de novas contas. As bases e as reduções de 50% e 15% são verificadas pelo teste do D1. A tabela de raridade vale para novas concessões e a Identidade segue em 25 XP. Curva, limite de 100 níveis, cotas, eventos históricos, molduras e IDs de conquistas permanecem. A simulação mantém 36.636 XP para o nível 100.

A seção principal do Figma forneceu o inventário das 25 telas. A integração entregou 12 renderizações individuais e o Manual. O navegador permitiu conferir as 25 em conjunto e ampliar condução, turno, espera, perfil, trajetória e administração de membros. A comparação tela a tela ficou parcial após o limite da integração. A implementação usa a paleta aprovada e mantém os controles de sessão, notificações e acessibilidade. [Design oficial](https://www.figma.com/design/IjuN0ibg3kfWU54yMY2wTg/?node-id=45-14)

| Pranchetas | Entrada no aplicativo |
| --- | --- |
| 01–02 | Início claro e escuro |
| 03–06 e 22 | Jogos, ficha, Clube e indicações |
| 07 e 19 | Admissão pendente e administração de membros |
| 08–15, 20 e 23–24 | Perfil e encontro, com carteirinha, check-in, Lobby, turno e veredito |
| 16–18 | Hall, perfil e Minha trajetória |
| 21 e 25 | Criar publicação e seletor de aparência |

## Consumo e preparação

As duas fontes novas somam 36,92 kB em WOFF2. O build registrou 124,46 kB gzip de JavaScript inicial, 25,45 kB gzip de CSS inicial e 128 assets. Minha trajetória estende duas leituras da página de histórico já existente. As notas publicadas são resolvidas do snapshot por encontro. O Início usa o mesmo pipeline e o Lobby mantém a frequência local da Fase 02. A leitura do painel confirmou plano Free e margem diária. O cron existente basta. [Checklist de deploy](CHECKLIST-DEPLOY-V4.md)

O ensaio local aplicou 41 migrations e reabriu uma cópia SQLite isolada. O export SQL do Wrangler também foi importado após ajustar a ordem da view `xp_award` e de seu gatilho numa cópia do dump. O destino tinha 41 migrations, 19 regras de XP e nenhuma violação de chave estrangeira. As três migrations pendentes remotas constam no checklist. O export dos dados de produção fica para a janela autorizada.

## Desempenho e acessibilidade

| Cenário | Condição | Resultado observado |
| --- | --- | --- |
| Início com foto, card e feed | Chromium móvel e WebKit móvel emulados, 390 px, Worker e D1 locais | Conteúdo útil em 0,40–1,55 s. Feedback visual de curtida em 4–184 ms. CLS em 0–0,0232. |
| Início e perfil | Chromium, 390 px, CPU 4× mais lenta, latência de 80 ms e download de 200 kB/s | Primeira publicação em 1,10–3,46 s nas passagens de cache frio e quente. A meta de 2,5 s variou por execução. Abertura do perfil em 182–1.077 ms. |
| Lobby e revelação | Loopback, dois contextos de navegador, 320 px | Primeira escala visível em 0,30–0,86 s. Nota publicada visível em 0,38–0,55 s, incluindo persistência e atualização da sala. |

A medição da curtida vai do clique ao primeiro frame após a atualização de `aria-pressed`. Os tempos da revelação incluem a confirmação no servidor. As medições são locais e não simulam a latência de rede dos aparelhos dos integrantes. A suíte de catálogo cobre recuperação de imagens, cache bloqueado, falhas da CDN, paginação, ausência de chamada duplicada no fluxo e operação do service worker. Para as mudanças V4, verifiquei os pares de contraste WCAG AA na paleta oficial, o uso de `Home` e `End` nas escalas, os rótulos dos controles, o movimento reduzido e a largura do Início e da ficha.

## Verificações

- `pnpm typecheck` e `pnpm test` passaram no candidato. São 59 testes automatizados. O comando também verificou a geração dos tokens, executou o build Vite e empacotou o Worker em dry-run. O projeto não expõe script de lint.
- A rodada completa de Chromium aprovou 74 de 77 cenários. Corrigi o seletor do teste de foto, repus a posição do trailer e estabilizei a altura do card compacto durante carregamento. Os três casos passaram nas reexecuções dirigidas. O grupo de Início, fluxos integrados e mídia passou 16/16. O grupo de Início e navegação móvel passou 2/2.
- Três cenários dirigidos passaram em Chromium móvel e três em WebKit móvel. O fluxo presencial exercitou duas sessões, check-in, rascunho, recarga, notas 0 e 10, revelação, Hall e Minha trajetória. A câmera foi simulada onde o navegador permitiu e a alternativa manual foi testada no WebKit.
- A checagem física de câmera e a variação da rede do local do encontro ainda precisam de homologação. A pasta preexistente `output/` ficou fora da entrega versionada.
