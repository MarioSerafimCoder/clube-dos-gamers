# Clube dos Gamers

Nome oficial obrigatório em todas as superfícies. Domínio `clubedosgamers.marioserafim.com.br`. Repositório público `MarioSerafimCoder/clube-dos-gamers`.

Consulte docs/STATE.md e o contrato do módulo antes de alterar código. Backend em server/, dados e contratos em migrations/ e shared/. O Sol é responsável pela interface definitiva. Atualize apenas a documentação afetada. Valide com pnpm typecheck e pnpm test.

Dados do clube são privados. Toda consulta do clube passa por autorização de membro ativo. Proteja operações de administração e propriedade no servidor. Use parâmetros vinculados e D1 batch para alterações atômicas. Não versionar segredos nem o estado de desenvolvimento. Não reutilizar recursos de outros projetos. O build e os testes são locais. Produção depende de validação de custo e recursos dedicados.

## ZERO COST POLICY — regra permanente

Nenhuma implementação futura poderá introduzir serviços pagos, recargas automáticas, dependências faturáveis, upgrades ou consumo financeiro adicional sem autorização expressa do proprietário. Qualquer nova funcionalidade deve declarar antes o impacto nas franquias compartilhadas e demonstrar compatibilidade com ZERO_COST_POLICY.md. Operações opcionais devem falhar fechadas quando a franquia gratuita não estiver comprovada.
