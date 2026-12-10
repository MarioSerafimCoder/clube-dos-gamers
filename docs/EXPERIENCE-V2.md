# Experiência V2 do Clube dos Gamers

A interface usa a identidade oficial, Inter nos títulos operacionais e os cinco temas de console. O Game Boy escuro ganhou superfícies grafite discretamente tonalizadas. O tema escolhido fica armazenado no mesmo contrato.

- Início concentra jogo do mês e publicações. O cartão compacto mostra ciclo, jogo, plataforma e ano. A atualização do feed continua disponível pelo gesto e por um botão rotulado.
- Jogos tem entrada explícita para Votações. As opções de filtro são preparadas em rascunho e aplicadas em conjunto. A ficha IGDB apresenta sinopse e indicação antes do gameplay, seguida de progresso e avaliação.
- Clube apresenta encontro, votação e ciclo mensal nessa ordem. A prioridade da ação continua respondendo ao prazo e ao estado da participação. Encontros são apresentados no horário de Fortaleza.
- Perfil usa foto ou iniciais e dá acesso direto a Publicações, Acervo e Conquistas. Histórico, Salvos e Jornada aparecem em links secundários. Textos sem foto são identificados na grade e abertos integralmente ao tocar.
- Configurações usa grupos separados por divisores. A administração distribui as abas em linhas quando o espaço é reduzido.
- O editor de personagens foi retirado. O histórico de XP e conquistas continua disponível.

O trabalho reutiliza os endpoints, o Worker, o D1 e os Static Assets existentes. A aplicação da marca usa arquivos locais. A redução dos dados de perfil e a retirada de sprites diminuem a carga entregue. A sugestão e a reprodução de gameplay continuam dentro dos limites e contratos existentes.

## Arquivos e verificação

A interface está em `src/`. A camada visual desta etapa está em `src/experience-v2.css` e os temas são derivados em `shared/appearance.ts`. A retirada do editor afeta contratos, projeções de membros e feed, progressão e governança em `shared/` e `server/`.

- [Design system](DESIGN_SYSTEM_V2.md)
- [Descontinuação do editor](CHARACTER_DECOMMISSION.md)
- [Relatório de validação](EXPERIENCE_V2_REPORT.md)
