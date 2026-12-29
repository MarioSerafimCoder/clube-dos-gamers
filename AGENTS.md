# Clube dos Gamers

Nome oficial obrigatório em todas as superfícies. Domínio `clubedosgamers.marioserafim.com.br`. Repositório público `MarioSerafimCoder/clube-dos-gamers`.

Consulte docs/STATE.md e o contrato do módulo antes de alterar código. Backend em server/, dados e contratos em migrations/ e shared/. O Sol é responsável pela interface definitiva. Atualize apenas a documentação afetada. Valide com pnpm typecheck e pnpm test.

Dados do clube são privados. Toda consulta do clube passa por autorização de membro ativo. Proteja operações de administração e propriedade no servidor. Use parâmetros vinculados e D1 batch para alterações atômicas. Não versionar segredos nem o estado de desenvolvimento. Não reutilizar recursos de outros projetos. O build e os testes são locais. Produção depende de validação de custo e recursos dedicados.

## ZERO COST POLICY — regra permanente

Nenhuma implementação futura poderá introduzir serviços pagos, recargas automáticas, dependências faturáveis, upgrades ou consumo financeiro adicional sem autorização expressa do proprietário. Qualquer nova funcionalidade deve declarar antes o impacto nas franquias compartilhadas e demonstrar compatibilidade com ZERO_COST_POLICY.md. Operações opcionais devem falhar fechadas quando a franquia gratuita não estiver comprovada.

Reaproveite a verificação manual de custo zero na mesma conversa e no mesmo dia local para o mesmo escopo. Consulte novamente diante de mudança relevante, alerta ou evidência vencida, conforme ZERO_COST_POLICY.md. Preserve os controles automáticos de consumo.

## Equipe Codex

A sessão principal atua como Tech Lead. Classifique cada demanda e siga o [protocolo de delegação](docs/CODEX_TEAM.md). Em tarefa simples, acione só o especialista responsável se a delegação for útil. Em tarefa intermediária, acrescente QA quando o risco justificar. Em tarefa complexa, planeje e delegue em paralelo as frentes independentes. Em tarefa crítica, delegue uma revisão independente e reúna testes, avaliação de riscos e plano de rollback. Use os agentes nativos em `.codex/agents/` e atribua um responsável por arquivo durante a execução paralela.

Solicite aprovação expressa do proprietário para mudanças significativas de identidade visual, remoções de funcionalidades, mudanças de regras de negócio, migrações destrutivas, contratação de serviços pagos e publicação em produção. Preserve as diretivas de não indexação. Use dados sintéticos nos testes e mantenha conteúdo privado e segredos fora de prompts de delegação, relatórios e commits.

## Gestão e continuidade

Em toda demanda real, confira a janela de tempo e a cobertura de tokens de cada instância. Revise as leituras repetidas como evitáveis, necessárias ou indeterminadas, com motivo. Compare tokens com execução individual apenas quando houver grupo e condições equivalentes registrados. Após encerrar o turno, a próxima abertura do placar reconcilia a telemetria. Mantenha lacunas explícitas até a confirmação. Consulte os comandos em `docs/TEAM_PILOT.md`.

Especialistas usam o repasse, o contrato afetado e, se necessário, `node scripts/lead-context.mjs "tema"` em leitura. Reproduzam o problema, testem o cenário afetado e devolvam evidências curtas. Para falhas visuais, confirmem a interação real antes da integração. Preservem a revisão independente.

Para tarefas autônomas, gere o repasse com `node scripts/lead-context.mjs --repasse ID PERFIL "objetivo e critérios" arquivos...` e prefira `fork_turns="none"` quando disponível. Inclua decisões indispensáveis. Use `node scripts/lead-browser-check.mjs --tarefa ID [--mobile] [--retest] [--sem-build] tests/browser/arquivo.spec.ts` para testes focados. Reteste apenas cenários repetíveis e reutilize o build somente se estiver atualizado.

Só a sessão principal atualiza memória e placar. Comece com `node scripts/project-context.mjs --resumo "tema"`. Passe o ID do rascunho aos especialistas. Para diagnóstico use `node scripts/lead-check.mjs --tarefa ID --auto arquivos...` e confira lacunas. Após validar o cenário, o Tech Lead executa `node scripts/lead-check.mjs --tarefa ID` uma vez por versão integrada. Aguarde a conclusão e abra logs por trecho.

Abra o rascunho do [placar](docs/TEAM_PILOT.md) no início de cada demanda real. Defina critérios e grupo equivalente quando pertinente. Rode o teste focado primeiro, reutilize o servidor nos retestes compatíveis e rode a suíte completa depois do aceite do cenário. Registre imediatamente a primeira revisão, mesmo se pedir ajustes. No fechamento, confira participantes, tempo total, tokens e cobertura, evidências e correções. Registre a demanda uma vez no histórico, excluindo ensaios e subtarefas.

O Tech Lead pode reorientar, interromper e substituir instâncias de especialistas que não entreguem resultados verificáveis. Informe falhas recorrentes ao proprietário conforme docs/CODEX_TEAM.md. Mudanças permanentes de perfil exigem revisão e autorização do proprietário.

Consulte e atualize `.local/PROJECT_MEMORY.md` ao concluir ou interromper. Preserve notas úteis fora do Git. Execute `node scripts/project-context.mjs` para atualizar dados Git e acrescente `--fetch` para conferir a divergência antes de integrar. Commit e push exigem autorização do conteúdo.
