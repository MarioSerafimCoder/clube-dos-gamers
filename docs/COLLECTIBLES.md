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

O modelo não impõe limite de resgates por carta nem o antigo limite específico de seis tentativas por minuto. Permanecem os limites gerais de proteção de infraestrutura, o teto agregado de 768 unidades/dia UTC e a atestação de franquia de até 24h (4 unidades por cadastro, 1 por demais operações). Isso não restringe a quantidade total de pessoas que podem ter a carta. Nenhum serviço pago novo autorizado.

## Experiência de revelação e inspeção 3D

A revelação usa a mesma arte original e apresenta um painel de recompensa com brilho e partículas decorativas. Depois da animação, tocar na carta alterna frente/verso em 3D. A inspeção no álbum usa o mesmo componente, com ampliação opcional. O movimento reage à orientação relativa do aparelho (até 9 graus, calibrada na primeira leitura) ou ao mouse; a permissão de movimento em iOS é solicitada apenas por botão explícito. Sem sensor, permissão ou com movimento reduzido, a carta continua legível e pode virar por toque ou teclado. Eventos e animações são locais, sem coleta de sensores, chamadas de API adicionais ou novas dependências. A posse já está persistida no momento em que a revelação é exibida.
