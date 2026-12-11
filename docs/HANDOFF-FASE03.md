# Clube dos Gamers · Handoff da Fase 03

A Fase 02 está no repositório local. Consulte o [relatório](RELATORIO-FASE02.md), a [API](API.md) e o [schema](SCHEMA.md). Confirme a sequência de migrations do ambiente antes de qualquer implantação. A Fase 01 também foi entregue localmente.

## Minha trajetória

- Parta de `GET /members/:id/history` e `/members/:id/meetings` para navegação. Cruze o ciclo com `meetings.cycle`, a presença com `verified_attendance` e a contribuição com `contributions.validator`. A intenção de ir fica em `attendance`.
- Consulte `GET /verdicts/:meeting` para um registro publicado. `ballots[].member` identifica a avaliação completa do titular. `marks` preserva os cinco inteiros na ordem das Diretrizes. Use `score`, `categories`, `count` e `published`. Zero é válido. Resultado nulo indica que não houve publicação. Uma publicação com nota nula significa “Sem veredito”.
- Para uma visão agregada, consultar no servidor por sessão ativa e agrupar por ciclo e encontro. Tratar renúncias e rascunhos como dados do titular. Manter o controle disciplinar restrito à administração. A nota pessoal de cinco pontos e as resenhas permanecem separadas.
- A progressão usa `xp_totals`. Os eventos `attend`, `contribute` e `final_score` referenciam o encontro. Somar os ajustes de presença quando for necessário apresentar um extrato. Não conceder XP ao montar a página.

## Interfaces para o Sol

Refinar a carteirinha e câmera em `credential-qr.tsx`, as ações de presença em `meetings.tsx`, a ordem, o turno e o formulário em `lobby.tsx`, a revelação e o Hall em `verdict.tsx`. As entradas atuais são Perfil, Clube → encontro e Jogos → Acervo do clube. Manter acesso por teclado, movimento reduzido e validação manual.

## Antes da publicação

Homologar a câmera em aparelhos físicos e a leitura com pouca luz. Simular dois dispositivos, reconexão, última nota simultânea à revelação e prazo de 24 h. Validar os recursos dedicados, confirmar o plano e medir a franquia agregada segundo ZERO_COST_POLICY.md. O intervalo automático de 12 segundos funciona exclusivamente em localhost. Uma eventual ativação remota requer orçamento e proteção de cota. Preservar a atualização explícita e ao retornar à tela.

Preparar export privado e ensaiar a restauração local. Aplicar a migration 0040 depois da 0039, conferir chaves estrangeiras, totais históricos e compatibilidade do Worker. Evitar a troca durante um encontro ativo. Não há autorização de deploy nesta entrega.
