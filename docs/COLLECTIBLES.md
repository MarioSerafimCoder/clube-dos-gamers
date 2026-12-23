# Cartas colecionáveis do Clube dos Gamers

O álbum fica em **Meu perfil → Acervo → Minha coleção de cartas**. O cadastro fica em **Administração → Cartas**.

## Cadastro e impressão

1. Prepare frente e verso WebP distintos, de até 350 KiB cada, na proporção 57,11 × 80,47 mm. As artes privadas ficam em `public/assets/collectibles/` no deploy autorizado, fora do Git público. O verso digital não contém QR.
2. Informe número da carta, personagem, jogo e caminhos das artes. Opcionalmente importe o QR original já impresso (formato CDG-CARD:UUIDv4). Ao confirmar, o servidor cria exatamente um QR permanente, único no catálogo e libera a carta imediatamente.
3. Em **QR Code → Preparar arquivos de impressão**, exporte o QR original para SVG ou CSV. Todas as impressões da mesma carta usam esse código. Não há tiragem digital, série individual, reserva ou distribuição por usuário. Códigos legados, se existentes, continuam válidos como aliases da carta; novas cartas têm um único código.
4. Metadados e artes podem ser corrigidos; o número da carta e o QR não mudam.

## Resgate e privacidade

Qualquer integrante ativo que tenha acesso ao QR pode desbloquear a carta. Não há limite de titulares por carta, encontro ou presença exigidos. O banco registra uma posse permanente por par carta/conta. Repetir o QR abre a carta existente sem duplicar a posse nem a animação. Os titulares anteriores permanecem registrados. Conta bloqueada não pode resgatar; a exclusão preserva a identidade histórica da posse.

A troca de tema e de luminosidade preserva a coleção da conta. O resgate fica disponível quando a página do álbum carrega. A confirmação atualiza a carta e os totais nas páginas em memória, inclusive se a edição foi lançada enquanto o álbum estava aberto. Essa atualização usa a resposta do resgate, sem consultas adicionais.

A câmera usa jsQR local, com as duas polaridades e entrada manual alternativa. As artes privadas e APIs ficam fora do cache do service worker. Frente acessível somente a quem desbloqueou a carta; verso acessível a integrantes ativos. A exportação administrativa é auditada e não registra o token nos logs.

## Custo

Desde a migração 0050, as artes são arquivadas no D1 privado junto do cadastro, da edição ou do lançamento. Cada edição mantém uma cópia de frente e verso, com teto de 64 MiB de dados em Base64. São até uma leitura adicional por imagem e uma gravação por alteração de arte. A autorização de membro ativo e de posse da frente continua obrigatória. Publicações sem os arquivos de arte podem servir a cópia arquivada. Para edições antigas sem cópia, os ativos privados continuam sendo usados. Crono 001 foi arquivada em produção em 18/12/2026.

O teto agregado é de 768 unidades por dia UTC, com 4 unidades por cadastro e 1 por demais operações. O cron existente verifica o plano e as métricas agregadas de Workers e D1 a cada 15 minutos. A prova dura até 18 minutos ou até a virada UTC. O álbum mantém uma leitura indexada por operação e reutiliza as duas consultas e a gravação do cron. A margem de 70% inclui reservas de 35 mil requisições, 650 mil leituras e 3.500 escritas.

O [Workers Free é o plano padrão](https://developers.cloudflare.com/workers/platform/pricing/). Quando a [lista de assinaturas da conta](https://developers.cloudflare.com/api/accounts/subscriptions/methods/get/) omite Workers, o álbum compara a configuração atual com a que foi conferida no painel com Workers Free. O segredo `COLLECTIBLES_FREE_BASELINE` contém o SHA-256 vinculado à conta e às assinaturas ordenadas. A comparação exige a lista inteira, com identificadores distintos. Uma mudança exige nova conferência da configuração. O cron nunca substitui a referência automaticamente. A prova `album_usage_verified` é exclusiva do álbum.

Em produção, erros de API, prova vencida, plano ambíguo ou pago e consumo acima da margem bloqueiam o álbum. As datas manuais são usadas apenas nos testes locais com cadastro por senha e sem conta Cloudflare configurada.

O Worker consulta os endereços de assinatura e métricas diretamente. Usa `redirect: "manual"` nas duas chamadas e rejeita respostas 3xx. Um redirecionamento interrompe a renovação antes que o token possa ser encaminhado a outro destino.

O saldo de unidades observado acompanha listagem e resgate, reaproveitando a escrita de reserva. Ao esgotar a cota, a câmera e entrada manual ficam indisponíveis até reabrir o álbum após a renovação às 21h de Fortaleza. Outros integrantes e artes podem consumir esse saldo entre chamadas. O QR permanece permanente. Uma prova `baseline_verified` permite o Lobby quando houver atestação específica do painel vigente. A prova exclusiva do álbum continua disponível quando a atestação do Lobby vencer.

As artes já carregadas ficam apenas na memória por até dois minutos após fechar o álbum, limitadas a 48 imagens. Reabrir na mesma sessão evita novas leituras para o mesmo caminho versionado. Troca de conta, saída ou perda de autorização descartam as URLs imediatamente.

## Experiência de revelação e inspeção 3D

A coleção ocupa a tela do celular, com cabeçalho da marca, grade de duas colunas e ações de escanear ou digitar o código no rodapé fixo. As miniaturas ocupam 90% da largura de cada coluna. A proporção vertical de 57,11 × 80,47 mm é preservada nas miniaturas e na inspeção, com a arte inteira visível. A busca por carta, jogo ou número, a organização por jogo e a ordenação operam nas edições da página já carregada, mantendo as imagens existentes na grade. A paginação fica acessível. Cartas bloqueadas exibem o verso e o número da edição. A coleção e o detalhe usam os tokens semânticos da aparência ativa, nos modos claro e escuro. Cabeçalho, rodapé, pesquisa, seleção e botões incorporam os acabamentos dos consoles. A revelação conserva a cena de recompensa 3D.

A revelação usa a arte original e apresenta um painel de recompensa com brilho e partículas decorativas. A inspeção ocupa a tela do celular e oferece ampliação no cabeçalho e controles **Frente** e **Verso**. Um toque breve vira a carta. Ao arrastar o dedo, a carta e o brilho acompanham o toque, com inclinação de até 9 graus. O efeito também responde ao mouse e à orientação relativa do aparelho, calibrada na primeira leitura.

O sensor fica ativo por padrão onde o navegador permite acesso. O primeiro consentimento parte do botão **Ativar movimento do aparelho**. Depois de autorizado, o toque para abrir a carta retoma o acesso ao sensor em uma nova sessão. O app também reconecta o sensor ao voltar do segundo plano. Se nenhuma leitura chegar em dois segundos, oferece **Reativar movimento do aparelho**. O navegador pode solicitar nova autorização. O movimento reduzido continua prioritário. [Permissão de orientação do aparelho](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission_static)

A interação, a animação e a escolha do sensor são locais. Consumo adicional de franquias compartilhadas de Workers e D1: zero. A posse já está persistida quando a revelação é exibida.

A grade continua montada enquanto a inspeção está aberta e recupera a rolagem ao voltar. As artes já solicitadas são reutilizadas por URL versionada em memória, com deduplicação de requisições e limite de 48 imagens de até 350 KiB durante a abertura do álbum. As miniaturas são solicitadas ao se aproximarem da área visível. Ao fechar o álbum, encerrar a sessão ou trocar de conta, as URLs locais são revogadas e as solicitações pendentes canceladas. O servidor continua autorizando cada nova consulta e enviando private, no-store. Sem gravações no IndexedDB, service worker, dependências ou consumo adicional das franquias. A economia depende das artes revisitadas.
