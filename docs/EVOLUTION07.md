# Evolução 07 — Social & Game Feel

## Entrega

- Uma central persistente entrega celebrações de conquista, missão, desafio, nível e item cosmético em qualquer rota. Ela usa o sprite original, título, descrição, raridade, XP e duração de 4,5 s. A reserva de 60 s por UUID de sessão evita exibição simultânea em mais de um dispositivo; o servidor só confirma a exibição depois da conclusão ou dispensa. Índices únicos preservam idempotência.
- O feed é cronológico. Atividades existentes são identificadas por tipo e referência deduplicada; eventos automáticos ficam separados por preferência. Avaliações continuam sendo resenhas identificadas pelo contrato existente.
- Status Jogando agora usa os estados `playing` reais do acervo IGDB. A seção mostra até 12 integrantes ativos que aderiram, com avatar, perfil e link para o jogo. É um estado declarado, não presença online.
- Curtidas continuam disponíveis. A pessoa pode escolher uma reação temática (`Nostalgia`, `Obra-prima`, `Respeito`, `Desafio aceito`), ver contagens e nomes, remover/salvar posts e abrir a coleção Salvos.
- Comentários suportam edição, remoção, menções por autocomplete, reações e uma camada de respostas. Respostas/menções geram avisos com destino para o post e comentário; no mobile, a conversa abre em bottom sheet.
- Recomendações podem ser compartilhadas manualmente no feed. Listas, progresso de jogos do mês, desafios, RSVP, missões, conquistas, nível e status de jogo reutilizam dados existentes. Não há seguidores nem classificação por popularidade.
- O onboarding orienta, sem bloquear, o primeiro jogo e uma publicação opcional. Avatares, expressões, respiração, piscada, sprites, áudio, vibração e preferência de movimento reduzido reutilizam a infraestrutura que já existia.

## Privacidade, acessibilidade e custo

Cada categoria de compartilhamento automático começa desligada para todas as contas existentes e novas. A pessoa escolhe individualmente quais acontecimentos futuros podem virar posts. Jogando agora só retorna integrantes com `catalog.playing` habilitado. Recomendação e publicação continuam sendo ações explícitas. As notificações usam os canais e horários silenciosos atuais; a entrega push autônoma não é declarada como homologada.

O aviso de celebração não é modal. No mobile, a mensagem breve da ação muda de posição enquanto a celebração ocupa a área inferior, evitando que uma confirmação fique encoberta. Animação, som e vibração obedecem às preferências existentes e às capacidades do dispositivo.

A migration `0023_social_gamefeel.sql` só acrescenta colunas, tabelas, índices e triggers; não apaga campanhas, publicações, favoritos ou dados pessoais. Não há novos serviços, bibliotecas, tarefas agendadas ou planos pagos. A implantação exige aplicar essa migration antes de publicar o Worker.

## Rotas e armazenamento

O contrato está detalhado em [API.md](API.md). A migration registra atividade tipada, preferências, reações, comentários-resposta, menções, salvos, eventos de celebração e o último nível visto. Chaves únicas impedem repetir a mesma atividade/celebração. Endpoints são autenticados e sempre usam a identidade da sessão.

## Verificações e pendências

`tests/club.test.mjs` cobre duas identidades ativas, opt-in, deduplicação, reações, salvos, resposta de um nível, menção, destino da notificação, consentimento Jogando agora, XP idempotente e reserva/ack com dois UUIDs. Playwright cobre a tela do feed, reações, coleção Salvos e respostas móveis; os screenshots ficam em `.local/screenshots/` e usam dados efêmeros.

Comparação de build local no mesmo ambiente: a referência é o commit-base da Evolução 06 (`b78451a`), compilado em worktree temporária; a mudança acrescenta 14,12 kB ao JavaScript principal (4,45 kB gzip) e 7,47 kB ao CSS principal (1,41 kB gzip). A primeira carga da home passou de nove para onze GETs de API, pois agora consulta `/celebrations` e `/playing-now`. `/playing-now` executa uma consulta D1; `/celebrations` executa três leituras iniciais e pode inicializar uma linha de nível, depois faz três leituras por verificação de 30 segundos enquanto a página está visível. A projeção de feed inclui quatro subconsultas indexadas para reação, contagens, nomes e salvos. Isso descreve operações e tamanhos, não custo monetário ou latência real de Cloudflare; nenhuma métrica de cotas/billing ou teste em rede lenta foi simulada.

Validação local final: TypeScript aprovado; `pnpm test` passou com 34 testes; auditoria de dependências sem vulnerabilidades altas conhecidas; build e Wrangler dry-run passaram. Playwright passou com 10 testes, incluindo os fluxos sociais, a paginação do catálogo em viewport móvel, sete larguras entre 320 e 1440 px, navegação inferior e cache do service worker. Um primeiro ensaio encontrou a celebração interativa e a rolagem suave interferindo no clique de paginação; o fluxo automatizado agora encerra os avisos e usa rolagem instantânea, sem clique forçado. Os tamanhos comparativos e limitações de medição permanecem descritos acima. Backup, migração e publicação de produção serão registrados em `docs/STATE.md`; aparelhos físicos não foram homologados.


## Publicação

A migration `0023_social_gamefeel.sql` foi aplicada ao D1 de produção após exportação de backup. As contagens de registros anteriores foram preservadas e não restaram migrations pendentes. O Worker foi publicado no domínio oficial; home e service worker responderam HTTP 200. As rotas privadas novas exigiram autenticação e responderam `no-store`. O registro completo, inclusive versão e identificador dos commits, está em [STATE.md](STATE.md). A homologação em conta real e aparelho físico continua pendente.
