# Privacidade do Clube dos Gamers

Política permanente: aplicativo privado, sem indexação. Escopo exclusivo clubedosgamers.marioserafim.com.br. Nenhuma alteração no portfólio ou blog.

## Não indexação

HTML principal e offline: robots noindex, nofollow, noarchive. Static Assets: X-Robots-Tag global em public/_headers. Worker: mesma diretiva em todas as respostas, inclusive autenticação, redirecionamentos e erros. robots.txt permite rastrear para reconhecer noindex; não é controle de acesso. Sem canonical nem divulgação de sitemap. Endpoints usuais de sitemap retornam 410 pelo Worker, configurados em run_worker_first.

## Acesso e cadastros

Migração 0035 muda somente o gatilho de contas futuras para pending. Não altera integrantes nem sessões existentes. Administrador ativo aprova pelo endpoint PUT /api/admin/members/:id. Conta pendente acessa apenas seu próprio /api/me e rotas de autenticação; demais dados exigem sessão e status active. Operações administrativas exigem papel admin calculado no servidor; escritas pessoais verificam propriedade.

Fotos dos integrantes ficam no D1 dedicado e são entregues por /api/images/:id após autorização, incluindo respostas 304. Rascunhos exigem propriedade. Sem bucket R2 ou URL pública de fotos. Capas públicas de jogos na IGDB não contêm fotografias dos membros. Service worker não armazena respostas /api/; cache offline restrito ao shell e mídia pública do catálogo.

workers_dev e preview_urls permanecem false. O Worker recusa origem diferente de ORIGIN antes de consultar dados. Não habilitar domínios alternativos sem revisar também Static Assets. PWA, manifesto, assetlinks, login Google, recuperação, push e integrações existentes são preservados.

## Custo e validação

Reutiliza Worker Free, D1 e Static Assets existentes. Sem dependência, recurso ou serviço novo. Migração muda um gatilho sem reescrever dados existentes. Nenhuma consulta extra no fluxo autenticado. Typecheck e suíte workerd/D1 verificam não indexação de todas as respostas API, cadastro pendente, aprovação, bloqueio anônimo, mídia, propriedade, revogação, CSRF, recuperação e push.

Em 07/12/2026, Search Console mostrou a home do Clube indexada. Remoção temporária solicitada exclusivamente para o prefixo https://clubedosgamers.marioserafim.com.br/, status em processamento. A exclusão permanente depende de o Google reconhecer noindex; não solicitar indexação deste aplicativo.
