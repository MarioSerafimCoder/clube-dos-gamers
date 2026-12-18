# Arquitetura do Clube dos Gamers

Um Worker serve assets Vite/React e rotas Hono de mesma origem. O D1 armazena autenticação, relações e fotografias comprimidas. O banco decide unicidade e integridade referencial. Operações compostas como publicar com imagens e criar encontro com horários usam batch transacional. Os módulos compartilham esquemas Zod com o cliente. A PWA instala um service worker que informa falta de conexão ao abrir a página inicial. Dados privados usam no-store.

## Autenticação

Better Auth usa o adaptador D1 nativo. O cadastro via Google cria um integrante pendente. O vínculo a uma conta existente exige confirmação do mesmo e-mail pelo provedor. O cadastro por senha é local e contas por senha existentes podem entrar em produção. A API confere sessão e filiação ativa em cada acesso privado. A autoridade administrativa exige papel administrativo, filiação ativa e e-mail verificado. A titularidade usa o registro permanente club_owner. Bloquear um integrante revoga suas sessões. Cookies de sessão usam HttpOnly e Secure sob HTTPS. Escritas exigem a origem configurada.

Para Google, crie um cliente OAuth do tipo aplicação web, configure o consentimento e registre exatamente `https://clubedosgamers.marioserafim.com.br/api/auth/callback/google`. Em testes locais use `http://127.0.0.1:8787/api/auth/callback/google`. Identidade básica usa openid, email e profile. Configure GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET apenas no servidor. O botão aparece quando ambos existem. Qualquer conta Google pode se cadastrar; contas existentes só são vinculadas quando o provedor confirma o mesmo e-mail. [Configuração Google](https://better-auth.com/docs/authentication/google)

## Custos e produção

No plano Workers Free, a referência consultada informa 100 mil requisições por dia e 10 ms de CPU por invocação. D1 Free inclui 5 milhões de linhas lidas e 100 mil escritas por dia, com 5 GB totais na conta. Os limites são compartilhados. O limitador de leituras roda no próprio Worker, com 240 requisições por minuto por IP e por localização da Cloudflare. O IP é pseudonimizado. O D1 preserva os limites estritos de autenticação, recuperação e mutações. Antes de publicar, verificar o plano, capacidade disponível e CPU real do login. [Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [D1](https://developers.cloudflare.com/d1/platform/pricing/)

O D1 dedicado armazena as fotos privadas comprimidas. O cron de produção roda a cada 15 minutos para manutenção, tarefas de ciclo, entrega de Web Push quando habilitada e verificação de franquia do Player Lobby. Veja as cotas em [Armazenamento](STORAGE.md) e o estado efetivo em [STATE.md](STATE.md).

A configuração padrão aponta para o banco local. O setup aplica migrations localmente e instala a inicialização administrativa fictícia descrita no [README](../README.md). Em produção, o primeiro cadastro permanece pendente. O exemplo de configuração de produção documenta o domínio e o binding do banco exclusivo.

## Feed First

O bootstrap valida a sessão em `/me` e inicia `/posts`; a primeira página tem 10 publicações em ordem cronológica por `created DESC,id DESC`. A lista de integrantes e jogos só é carregada em rotas que precisam delas, no compositor ou no painel desktop após o feed. Destaques entram quando se aproximam da área visível; notificações e celebrações usam período ocioso. Composer, catálogo, jogos, perfil, encontros e painel do clube ficam em chunks sob demanda.

O feed busca uma página cronológica e concentra agregações e interações nos IDs selecionados. Consultas simultâneas idênticas compartilham trabalho por integrante e URL na mesma instância do Worker. A resposta usa private, no-store e exige filiação ativa. Salvos usam a associação do titular.

IndexedDB `clube-feed-v1` separa por ID de integrante e filtro, guarda no máximo 100 publicações por vista e até 8 vistas por conta, expira em 7 dias e troca atualizações entre abas por BroadcastChannel. `/posts/updates` sincroniza alterações do feed; logout e perda de autorização removem o cache da conta. Uma reabertura da vista global com revisão armazenada usa a consulta incremental existente para preservar as páginas e aplicar exclusões. Se o histórico de revisões não for suficiente, o servidor determina o reinício. Gravações iguais não são retransmitidas entre abas. O cache não guarda imagens. Avatares usam a foto ou as iniciais. Mídia privada usa ETag com revalidação após autorização.

Consultas do React compartilham respostas em memória por categoria: 20 segundos para notificações, 60 para jogo do mês e central, 120 para membros e jogos, 300 para configuração e 30 para as demais consultas. Respostas vencidas do mesmo filtro são exibidas durante a revalidação. A paginação cancela a leitura anterior ao sair da tela ou trocar o filtro. Mutações de feed, votação, perfil e encontros invalidam as consultas afetadas. Projeções de leitura selecionadas têm um snapshot local de até 36 consultas e aproximadamente 360 KB em UTF-16, restaurado somente após `/me` confirmar a mesma conta ativa, sempre com revalidação. A validade é de até 24 horas desde o salvamento. Administração, QR, salas ao vivo e credenciais de acesso ficam fora do snapshot. Rolagem, filtros e cursores selecionados têm armazenamento separado, limitado a 64 entradas e aproximadamente 360 KB. O logout limpa os snapshots. O contador de autenticação e mutações continua no D1, que também funciona como alternativa quando o ambiente não possui o binding de leitura. Os limites da IGDB têm contador próprio. O fluxo opcional de recuperação usa o Better Auth com token hasheado por 15 minutos, consumo único e revogação de sessões.

## Cache de catálogo

A Cache API nomeada guarda exclusivamente respostas da IGDB já validadas, com chave versionada por credencial de aplicação, endpoint e consulta normalizada. O Worker continua autorizando cada acesso à API do clube. Reutiliza consultas concorrentes na mesma instância e mantém a cota existente antes de consultar a IGDB. Uma região fria pode consultar o provedor. A evolução local de mídia acrescenta L3 em `catalog_metadata` (migration 0036), com até 1000 fichas públicas, lease e reserva atômica para a integração opcional YouTube. As novas operações exigem comprovação das franquias. Ver [contrato de provedores](GAME_PROVIDERS.md).

No navegador, uma camada volátil de até 24 respostas e aproximadamente 1 MB evita leituras repetidas de IndexedDB. O registro de ocupação da versão 7 permite descartar apenas o excesso, conferindo o total de entradas antes de cada gravação. IndexedDB guarda fichas e resumos separados por ID IGDB, e guarda listas com referências aos IDs. O limite é de 450 registros ou aproximadamente 8 MB de conteúdo serializado, com descarte por último acesso. Resultados e popularidade duram 24 horas. Filtros duram 30 dias; fichas com mídia expiram em até sete dias, resultados negativos em 24 horas. IndexedDB schema 3 invalida as fichas incompatíveis antigas. Páginas antigas podem ser exibidas durante revalidação ou falha de conexão. O service worker guarda até 120 imagens públicas da IGDB com validade de 30 dias. O navegador pode descartar esses caches.

Metadados e overlays pessoais usam rotas separadas e Cache-Control privado com no-store nas respostas HTTP. Favoritos, notas, resenhas e histórico pessoal ficam em memória no cliente, com invalidação após mutações. A posição do catálogo e os filtros têm chave por conta, são apagados no logout e podem restaurar até sete páginas adicionais disponíveis. O cache de imagens aceita somente URLs HTTPS de formatos e tamanhos reconhecidos da IGDB. [Documentação IGDB](https://api-docs.igdb.com/) · [Cache API da Cloudflare](https://developers.cloudflare.com/workers/reference/how-the-cache-works/)

## Histórico de atividade

O editor de personagens foi descontinuado. As receitas antigas permanecem no D1 como histórico. Consulte o [registro da descontinuação](CHARACTER_DECOMMISSION.md).

A tabela `member_activity` registra a primeira ocorrência por membro, tipo e origem na mesma transação da ação. Os gatilhos ficam no D1 e evitam uma chamada adicional de API. A chave composta evita repetições por troca de voto, troca de progresso e recriação de uma experiência, personagem ou resenha. A tabela guarda tipo, referência numérica e instante, sem corpo de resenha, escolhas de voto ou imagens. Retirar um registro da interface mantém a primeira ocorrência interna para evitar abuso futuro. A exclusão de um integrante remove suas ocorrências por chave estrangeira. Não há rota pública ou de leitura direta do registro.

A migration inicial não estima datas de fatos anteriores nem varre o banco. A projeção retroativa de conquistas deve usar os registros históricos que ainda existem. Votar e escolher um jogo são fatos distintos. Confirmar presença em um encontro não comprova comparecimento. Para XP por título, use a identidade do IGDB quando existir correspondência entre ciclo e acervo.

## Web Push

O Worker usa Web Crypto para o envelope aes128gcm e assinatura VAPID. A chave privada EC P-256 em JWK deve ser provisionada como segredo `WEB_PUSH_PRIVATE_JWK` em uma versão de homologação, depois promovida junto às migrations. Não trocar o segredo depois de inscrever dispositivos sem prever a renovação das inscrições. A permissão é solicitada pelo navegador a partir da ação do membro e a inscrição pertence a um dispositivo. O iOS precisa de um app Web instalado na Tela de Início. [RFC 8291](https://www.rfc-editor.org/rfc/rfc8291) · [RFC 8292](https://www.rfc-editor.org/rfc/rfc8292) · [WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)

Notificações internas elegíveis geram itens por inscrição. A entrega em lote ocorre após ações, ao abrir as notificações internas ou pelo cron, com lease, tentativas limitadas, horário silencioso e remoção de inscrições retornadas como expiradas. O payload contém texto genérico da categoria. O serviço aceita origens conhecidas de Push e não segue redirecionamentos. A pausa global bloqueia enfileiramento e entrega, inclusive pelo cron.

## Publicação da evolução social

O painel Administração › Recursos pausa o acesso aos módulos sem remover registros. A consulta de sessão entrega configuração e aparência junto do bootstrap existente. O resumo da jornada na home usa carregamento sob demanda. Os caminhos de acervo, feed, autenticação e encontros continuam disponíveis quando um módulo secundário é pausado.

Aplique 0007–0021 depois de registrar o bookmark Time Travel do D1 dedicado e a versão ativa do Worker. Use a conexão exclusiva de produção e preserve os segredos atuais. A chave Web Push nova é adicionada via arquivo temporário ignorado preparado para a publicação. O rollback normal restaura o Worker anterior mantendo o esquema aditivo. Restauração no tempo só cabe em incidente de dados, após avaliar as escritas posteriores ao bookmark. O teste de compatibilidade executa o Worker da correção de catálogo e a suíte anterior sobre todas as migrations novas em workerd.
## Fila de progressão

A fila guarda uma revisão por integrante. Gatilhos marcam novos fatos. A mesma reserva de 90 segundos atende a sincronização explícita e o processamento em segundo plano. Se a revisão mudar durante o processamento, a reserva é liberada e o trabalho novo continua pendente. Falhas têm espera exponencial e limite de cinco tentativas. A administração pode reabrir a tentativa. A pausa da Jornada bloqueia a reserva e a concessão.

O service worker armazena recursos públicos. Imagens elegíveis da IGDB têm validade de 30 dias e limite de 120 entradas. O cache de arquivos estáticos com hash conserva até 160 entradas entre versões. Respostas da API e fotos privadas ficam fora desses caches.
