# Privacidade do Clube dos Gamers

## Diretório, listas e rascunhos

O diretório usa ID, nome, apelido e avatar. O perfil compartilhado mantém os detalhes exibidos dentro do clube e o aniversário sem o ano. A edição autenticada conserva o ano cadastrado pelo titular. A data completa não sai nas consultas de outro integrante.

Quando uma lista é recolhida ou excluída, o anúncio automático passa a mostrar texto neutro sem título nem link. Curtidas e comentários permanecem. Compartilhar de novo pode criar um novo anúncio, conforme o consentimento atual.

O texto do compositor fica no navegador por até sete dias e é apagado ao publicar, descartar, sair explicitamente da conta ou entrar com outro titular. Uma expiração de sessão permite ao mesmo titular recuperar o texto após voltar a entrar. Rascunhos antigos ganham o prazo na primeira abertura. Fotos e outros anexos só ficam no formulário aberto. As cópias em IndexedDB do feed expiram após 24 horas, com limpeza na leitura e nas gravações. Em aparelho compartilhado, use a saída explícita ao terminar.


Política permanente: aplicativo privado, sem indexação. Escopo exclusivo clubedosgamers.marioserafim.com.br. Nenhuma alteração no portfólio ou blog.

As migrations históricas 0030 e 0035 incluem um identificador pessoal que precede a autoridade vinculada ao ID em 0044. O repositório tem histórico público e o tratamento desse registro histórico exige coordenação específica com o proprietário, preservando a sequência de migrations aplicada.

## Não indexação

HTML principal e offline: robots noindex, nofollow, noarchive. Static Assets: X-Robots-Tag global em public/_headers. Worker: mesma diretiva em todas as respostas, inclusive autenticação, redirecionamentos e erros. robots.txt permite rastrear para reconhecer noindex; não é controle de acesso. Sem canonical nem divulgação de sitemap. Endpoints usuais de sitemap retornam 410 pelo Worker, configurados em run_worker_first.

## Acesso e cadastros

Migração 0035 muda somente o gatilho de contas futuras para pending. Não altera integrantes nem sessões existentes. Administrador ativo aprova pelo endpoint PUT /api/admin/members/:id. Conta pendente acessa apenas seu próprio /api/me e rotas de autenticação; demais dados exigem sessão e status active. Operações administrativas exigem papel admin calculado no servidor; escritas pessoais verificam propriedade.

O titular ativo apresenta e baixa o QR original em SVG. A administração ativa pode exportar nome, número, ingresso e QR original de todos os integrantes ativos com código emitido, inclusive administradores por POST /api/admin/credentials/export. A auditoria registra ator, integrante, número e data. O QR identifica a carteirinha e exige confirmação de presença por administrador autenticado. Bloqueio ou exclusão desabilitam o check-in. O registro histórico conserva ID interno, número, ingresso, código e data de emissão quando conhecida. Um novo cadastro com o mesmo e-mail recebe outra identidade.

Fotos dos integrantes ficam no D1 dedicado. Uma consulta decide a visibilidade e entrega os bytes ou confirma a revalidação com 304. Imagens históricas sem identificador de versão usam `no-store`. Rascunhos exigem propriedade. Capas públicas de jogos na IGDB não contêm fotografias dos membros. O cache offline do service worker é restrito ao shell e à mídia pública do catálogo.

O logout iniciado no aplicativo descarta dados privados também nas outras abas abertas da mesma conta, independentemente do IndexedDB. Se o servidor não confirmar o encerramento, a aba que iniciou a saída permite repetir a operação.

workers_dev e preview_urls permanecem false. O Worker recusa origem diferente de ORIGIN antes de consultar dados. Não habilitar domínios alternativos sem revisar também Static Assets. PWA, manifesto, assetlinks, login Google, recuperação, push e integrações existentes são preservados.

## Custo e validação

Reutiliza Worker Free, D1 e Static Assets existentes. Sem dependência, recurso ou serviço novo. Migração muda um gatilho sem reescrever dados existentes. Nenhuma consulta extra no fluxo autenticado. Typecheck e suíte workerd/D1 verificam não indexação de todas as respostas API, cadastro pendente, aprovação, bloqueio anônimo, mídia, propriedade, revogação, CSRF, recuperação e push.

Em 07/12/2026, Search Console mostrou a home do Clube indexada. Remoção temporária solicitada exclusivamente para o prefixo https://clubedosgamers.marioserafim.com.br/, status em processamento. A exclusão permanente depende de o Google reconhecer noindex; não solicitar indexação deste aplicativo.

## Relatório de publicação — 07/12/2026

Código de segurança: commit 227c70c, enviado ao GitHub na branch codex/aplicativo-android. Worker de produção confirmado na versão f63ae3e5-2ee5-4543-8451-94d46ef03436. Migração 0035 aplicada ao D1 dedicado. Preservadas alterações de catálogo e vídeo já presentes no diretório; não incluídas no commit de privacidade.

| Verificação | Antes | Depois, confirmado em produção |
|---|---|---|
| Cabeçalho de não indexação | Ausente na home e API | noindex, nofollow, noarchive em páginas, recursos estáticos e API |
| Meta robots | Ausente | Presente no shell de login e offline |
| sitemap.xml | 200 com HTML do fallback SPA | 410, sem sitemap |
| robots.txt | Conteúdo gerenciado pelo Cloudflare | Texto sem HTML ou sitemap; arquivo próprio permite rastreamento |
| Novas contas | Gatilho criava integrante ativo | Gatilho cria pending; aprovação por administrador ativo |
| Dados sem sessão | APIs protegidas | Mantido: 401 em me, posts, members, images, admin e catálogo |
| Domínio padrão | Configurado desativado | Painel confirma workers.dev e previews desligados; HTTP 404 no endereço padrão |
| Integrantes existentes | 3 ativos, 1 bloqueado | Contagens preservadas após migração |

Typecheck e 36 testes completos passaram. Um teste adicional passou em workerd cobrindo três variantes de sitemap, origem alternativa e guardas de configuração/HTML/robots. Testes usam dados fictícios e cobrem aprovação, contas pendentes, autorização e propriedade de mídia, sessões, recuperação, push e fluxos existentes. Produção validada por HTTP sem cookies em 15 endpoints, incluindo manifesto e service worker (200). Evidência local detalhada: .local/privacy-production.json e .local/privacy-tests.log, sem dados privados.

Workers Free ($0) confirmado no painel. Nenhum serviço, binding, assinatura, dependência ou recurso novo. Sem consultas adicionais de D1 por requisição. A migração só substitui o gatilho de novas contas. Não foram criadas contas de teste nem enviadas notificações em produção.

Limites: login Google completo, aprovação pela interface e push em aparelhos físicos não foram exercitados com contas reais nesta rodada. A remoção no Google permanece em processamento. A diretiva noindex protege a política de busca; autenticação e autorização são as barreiras efetivas para os dados. Não houve alteração de indexação no domínio principal, blog ou demais subdomínios.

As projeções privadas mais usadas e o estado de navegação são armazenados localmente com titular, limite de tamanho e validade. A aplicação exige a confirmação de integrante ativo em `/me` antes de recuperar o snapshot, revalida a consulta e remove dados quando a resposta indica perda de acesso. A troca de conta e o logout limpam o estado correspondente. QR, códigos, tokens, administração e salas ao vivo não entram nesse armazenamento. O service worker continua restrito aos recursos públicos.
