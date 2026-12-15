# Cartas colecionáveis do Clube dos Gamers

O álbum fica em **Meu perfil → Acervo → Minha coleção de cartas**. A administração usa **Administração → Cartas**. O ambiente local usa dados de teste isolados. A edição oficial depende da homologação descrita no [relatório](RELATORIO-CARTAS-COLECIONAVEIS.md). Não há requisito de encontro ou presença.

## Produção física e distribuição

1. Prepare frente e verso WebP de até 350 KiB cada, na proporção **57,11 × 80,47 mm**. Use nomes novos a cada revisão em `public/assets/collectibles/` (artes privadas instaladas localmente para o deploy, fora do Git público) e mantenha o verso digital sem QR impresso. O painel cadastra caminhos de arquivos já instalados nos Static Assets e mostra o resultado antes da confirmação.
2. Confira edição, personagem, jogo, artes e tiragem de 1 a 50. A confirmação numera, preserva os QR Codes existentes importados em ordem de série, gera UUIDs aleatórios para os demais, sela, lança e audita a tiragem em um único lote D1. A edição fica imediatamente no álbum.
3. Abra **Exemplares** e **Preparar arquivos de impressão**. O CSV contém edição, exemplar e QR completo. O lote ZIP tem um SVG por exemplar. O SVG individual contém QR preto sobre branco, margem de quatro módulos e identificação fora dessa margem. A reexportação lê o código original.
4. Antes do lançamento, vincule os exemplares aos destinatários conhecidos. O vínculo é opcional, pode ser corrigido enquanto o exemplar está disponível e preserva o QR. Em cartas sem vínculo, qualquer integrante ativo que tenha o código pode efetuar o primeiro resgate.
5. O painel acompanha disponibilidade, reserva, titular e data. Personagem, jogo e artes podem ser corrigidos depois da emissão. Número da edição, tiragem, séries e QRs permanecem permanentes. A etapa de lançamento manual fica apenas para tiragens legadas.

## Resgate e privacidade

A câmera tenta abrir a traseira. O jsQR examina o visor no dispositivo e tenta ambas as polaridades (QR escuro sobre fundo claro ou branco sobre fundo escuro). A impressão invertida ainda exige prova óptica nos aparelhos reais. O código pode ser digitado manualmente. O servidor exige conta ativa, edição lançada e respeito a eventual vínculo explícito. Não consulta encontros ou presenças. O primeiro resgate grava o titular e o horário. Ao ler o mesmo exemplar, o titular abre a carta existente. Falhas para códigos válidos em formato recebem uma resposta genérica.

A conta bloqueada perde acesso. Se a conta for excluída pelo procedimento de governança, os resgates preservam data e um identificador interno histórico e o painel mostra **Conta removida**. Uma reserva ainda aberta é desvinculada. Um novo cadastro tem outra identidade, mesmo que use o mesmo e-mail.

O álbum exibe edições lançadas e progresso por edição distinta. A frente é autorizada apenas para o titular ativo de uma cópia. O verso de uma edição lançada é acessível a integrantes ativos. O cache do álbum em memória pertence à sessão. As APIs e as imagens privadas ficam fora do cache do service worker. CSV, ZIP e SVG baixados ficam sob responsabilidade de quem exportou. O registro administrativo guarda ação, edição, série quando pertinente, data e ator, com exportação auditada antes da resposta.

## Custo e ativação

A função reutiliza Worker, D1 e Static Assets dedicados e as bibliotecas existentes. Não há serviço novo ou custo adicional autorizado. As rotas exigem o limitador de leitura existente e uma atestação vigente de até 24 h por `COLLECTIBLES_FREE_VERIFIED_AT` e `COLLECTIBLES_FREE_VERIFIED_UNTIL`. A reserva global atômica usa 768 unidades por dia UTC, com 64 por emissão e uma por demais chamadas admitidas. O resgate tem ainda seis tentativas por integrante por minuto, além dos limites gerais. Veja [medição e procedimento de publicação](RELATORIO-CARTAS-COLECIONAVEIS.md).

## Jornada

A posse no D1 fornece a fonte de verdade para conquistas futuras. As tabelas de XP e conquistas existentes seguem fora desta etapa. A proposta e as decisões de balanceamento estão no [relatório](RELATORIO-CARTAS-COLECIONAVEIS.md).
