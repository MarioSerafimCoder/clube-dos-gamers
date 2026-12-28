# Clube dos Gamers · Placar e piloto de gestão

## Medição em cada nova demanda

- Abra o rascunho com `nova` antes de trabalhar. A janela do turno raiz mede o tempo transcorrido até o encerramento, incluindo espera e correções, sem somar tempos paralelos. O placar reconcilia o turno encerrado na próxima execução de `nova` ou do relatório. Sem telemetria vinculada, os marcos locais medem da abertura ao registro e excluem a resposta final. Indique essa limitação.
- Confira tokens e cobertura por instância. Cache faz parte da entrada. Use `node scripts/team-scorecard.mjs consolidar ID` para tentar recuperar uma medição anterior já encerrada. O encerramento pode continuar incompleto se o provedor não disponibilizar os registros.
- Declare um grupo antes do trabalho quando houver tarefas equivalentes. Preencha `comparabilidade` no rascunho com `escopo`, `risco`, `modelo`, `cache` e `janela`, usando descrições iguais somente quando verificadas. A comparação automática usa entregas individuais reais anteriores do mesmo grupo, classe e tipo, com qualidade aprovada, evidências e tokens completos. O percentual é descritivo e mostra os IDs e n. Sem par válido fica n/d. Não crie tarefas artificiais.
- Use `node scripts/team-scorecard.mjs listar-leituras ID` para obter os índices de consultas repetidas reconhecidas por instância. Depois de revisar os trechos e as alterações entre leituras, registre `node scripts/team-scorecard.mjs revisar-leitura ID INSTANCIA CONSULTA evitavel "motivo"` ou use `necessaria` ou `indeterminada`. O placar mostra classificadas e pendentes. A detecção abrange apenas comandos simples reconhecidos. Uma repetição pode ser necessária após edição ou mudança de contexto. Nunca persista argumentos ou conteúdo privado.
- O Tech Lead verifica lacunas antes de registrar e retorna ao relatório na sessão seguinte. A classificação de necessidade exige julgamento e motivo, com os índices servindo de referência para a revisão local.

O [protocolo da equipe](CODEX_TEAM.md) atribui o registro ao Tech Lead da sessão principal. O [script local](../scripts/team-scorecard.mjs) usa Node e o Zod já instalado. Não chama modelos, GitHub, serviços ou produção. Os dados ficam em `.local/agent-evaluation/`, fora do Git. Custo adicional previsto de R$ 0,00, sem consumo de Workers, D1 ou provedores. A [política de custo zero](../ZERO_COST_POLICY.md) continua valendo para cada demanda.

## Validações por entrega

Para navegador, execute `node scripts/lead-browser-check.mjs --tarefa ID [--mobile] [--retest] [--sem-build] tests/browser/arquivo.spec.ts`. O build é feito por padrão. O reteste opcional usa o mesmo servidor e separa aprovações iniciais, aprovações após reteste, falhas, ignorados e tentativas. Use dados sintéticos únicos por execução, como em `tests/fixtures/identity.ts`. Confira as referências do cenário antes de iniciar. Um reteste aprovado não altera o primeiro resultado. O resumo local entra no relatório ao registrar a demanda.

As etiquetas históricas `teste-fixture` e `fixture-teste` são agrupadas como `fixture-teste` nos indicadores. Eventos herdados do turno raiz são desconsiderados na contagem de turnos dos filhos. A cobertura só é total quando os turnos reais têm medição disponível.

Após abrir o rascunho, use `node scripts/lead-check.mjs --tarefa ID --auto` para diagnóstico e `node scripts/lead-check.mjs --tarefa ID` para integração conforme o [protocolo](CODEX_TEAM.md#contexto-do-tech-lead). Aguarde o fim das execuções antes de registrar. Sem ID, os logs continuam disponíveis localmente e ficam fora da contagem.

Ao registrar, o placar lê os resumos em `validacoes/ID/validacao-*/resumo.json` dentro da pasta de gestão local. Mostra focos, integrações, falhas, pastas sem resumo e duração acumulada nas últimas dez entregas com registros. A duração pode sobrepor etapas. Execuções interrompidas sem resumo ficam sem tempo. Verifique motivos de repetições e lacunas na revisão. A coleta não altera critérios, evidências, correções ou aceite.

## Operação

1. Inclua as próximas dez demandas reais encerradas, em ordem, com ou sem delegação, inclusive resultados insuficientes. Exclua esta preparação, simulações, testes do placar, tarefas abandonadas antes da entrega e divisões artificiais. Uma interrupção vai para a memória até a retomada. Correções, revisões e substituições continuam no mesmo ID.
2. Antes do trabalho, combine critérios observáveis, tipo estável, complexidade, responsável, forma de medir e eventual referência histórica. Anote o início. Crie o rascunho local substituindo os parâmetros abaixo. A pasta aceita vários rascunhos.
3. No arquivo `rascunho-ID.json`, comece com todos os critérios em `entrega.pendentes`. Ao revisar, mova os atendidos para `atendidos`. Registre o resultado mesmo se faltar evidência. Confira os dados e marque `real` como `true` apenas para uma demanda real. Registre uma vez, em série, pela sessão principal.
4. Confira `REPORT.md` após cada registro. Na próxima sessão ou turno, rode o comando sem argumentos para consolidar medições abertas, validar o histórico e recriar o relatório. Os arquivos em `entregas/` são numerados por ordem de registro. O rascunho permanece fora das métricas. Preserve a sequência. Documente eventuais retificações em `REVISAO.md`, corrija o registro de origem e recalcule. Não apague resultados ruins.
5. Depois de dez, o placar histórico continua. A amostra do piloto permanece nas primeiras dez. Conclua a revisão manual antes de recomendar mudanças.

```text
node scripts/team-scorecard.mjs
node scripts/team-scorecard.mjs nova ID PERFIL CLASSE TIPO [GRUPO]
node scripts/team-scorecard.mjs medir ID
node scripts/team-scorecard.mjs registrar ID
```

## Acompanhamento após o piloto

1. Abra o rascunho antes de implementar ou delegar. Fixe critérios, classe e tipo. Declare o grupo antes de medir quando escopo, risco, aceite e ambiente forem equivalentes.
2. Valide o cenário afetado antes da integração. Reutilize o servidor se a versão e o isolamento dos dados permitirem. Para os dois temas móveis use `node scripts/lead-mobile-check.mjs`. Anote inicializações e o motivo dos retestes na revisão. Preserve a revisão independente prevista pelo risco.
3. No primeiro aceite técnico formal, grave `entrega.primeira` no rascunho. Use `true` se aprovou todos os critérios naquele momento, `false` se solicitou correção e `null` se a revisão não ocorreu ou ficou sem evidência. Preserve o veredito ao corrigir. Conte cada ajuste pedido por falha de aceite uma vez. Registre mudanças de escopo e incidentes de ambiente em separado.
4. No encerramento, confira tempo decorrido, tokens e cobertura. Registre evidências e benefício concreto da delegação, se houver. Consolide o turno quando a telemetria estiver disponível. Preserve medidas desconhecidas como ausentes.
5. Compare entregas individuais e delegadas no mesmo grupo e mostre o tamanho de cada amostra. Examine o tempo total junto com aprovação inicial, correções e tokens completos. Inclua coordenação, espera e diferenças de ambiente na interpretação. Preserve a série original de dez entregas e use o histórico para as comparações subsequentes.

## Comparações e alertas

- Declare o código opcional `grupo` ao criar tarefas com escopo, risco, critérios, modelo, cache e janela de medição comparáveis. Sem equivalência confirmada, omita o grupo. A abertura mostra o histórico da família e os tamanhos das amostras equivalentes. O relatório compara por classe, tipo, grupo e modalidade em todo o histórico. Não reutilize esses casos como base formal do piloto.
- Como regra exploratória inicial, exija ao menos três entregas de cada modalidade para sugerir uma delas. Todas precisam de aprovação e evidências por participante e entrega, custo zero confirmado, validações vinculadas sem interrupções conhecidas, primeira revisão, correções, tempo e tokens totais conhecidos. A sugestão exige tempo e tokens médios menores sem piora na aprovação inicial ou nas correções médias. Confira fatores de confusão. O protocolo de risco prevalece, inclusive delegação complexa e revisão independente crítica. Nenhum agente é iniciado automaticamente.
- O relatório também agrupa etiquetas de falha da equipe inteira em duas ou mais demandas, contando cada ID uma vez por etiqueta. Confira a causa antes de atribuir responsabilidade.
- A integração vinculada, `medir ID` e `node scripts/team-telemetry.mjs --alertas` consultam os registros disponíveis naquele momento. O alerta experimental de contexto usa o pico de entrada por instância, ao menos 8.000 tokens e 50% acima da entrada inicial. Confira a evolução mesmo após compactação. O alerta não interrompe trabalho nem mede desperdício.
- O coletor reconhece parte das leituras literais com `Get-Content`, `Select-String`, `rg` e consultas Git simples. Compara comandos idênticos em memória por instância e turno raiz. Só persiste contagens, sem argumentos, conteúdo ou assinaturas. Ausência de leituras reconhecidas fica como n/d. Comandos dinâmicos, variações e lotes podem escapar. Repetições podem ser necessárias após edições ou para confirmar o estado.

## Coleta local do Codex

- `nova` tenta vincular o turno atual pelo `CODEX_THREAD_ID` da sessão principal. `medir` atualiza o rascunho e prepara as avaliações individuais após a delegação. Confira a ordem e os perfis, inclusive substituições, antes de avaliar. `registrar` relê o turno vinculado. O mesmo turno não pode alimentar duas demandas.
- O [coletor](../scripts/team-telemetry.mjs) consulta cabeçalhos de JSONL em `sessions/` e `archived_sessions/` no diretório local do Codex. Confere a pasta do projeto, o vínculo pai–filho e o turno raiz. Usa só os registros de uso por resposta e os marcos de execução para medir. Guarda os IDs de vínculo em `coleta` apenas no arquivo local. Não exporta textos, argumentos, credenciais ou logs. Não exige banco de dados, serviço contínuo ou API.
- A soma usa `usage.input_tokens + usage.output_tokens` por `response_id` único e confere o acumulado do turno. Cache e raciocínio já incluídos não são adicionados. Cada subagente entra somente com suas próprias respostas vinculadas à demanda, mesmo se reutilizado. O auxiliar automático `guardian` fica fora da equipe. Tokens do grupo medem uso observado dos agentes, sem indicar saldo ou preço.
- Enquanto faltar o encerramento, o tempo total fica ausente e tokens observados são parciais. O comando sem argumentos só atualiza registros provisórios do mesmo turno quando a leitura fica completa, sem diminuir o total nem trocar participantes. Preserva o aceite e a revisão. A duração da equipe usa o relógio do turno principal. Para um filho com várias ativações, somam-se apenas suas durações. Nunca some tempo de pai e filho.
- O formato é o observado localmente. Se faltarem logs, IDs válidos, vínculos, filhos ou contadores coerentes, investigue os alertas. A cobertura depende dos eventos disponíveis. Para conferir sem alterar o placar, execute `node scripts/team-telemetry.mjs` ou acrescente o número do turno da conversa, começando em 1. Sem vínculo disponível, a coleta manual continua possível. Uma demanda com vários turnos, pausas externas ou composição ambígua exige revisar as janelas, retirar `coleta` do rascunho e preencher as métricas com fonte ou `null`. Não apresente uma fração da demanda como total.

### Contexto da sessão principal

O quadro de contexto mostra as últimas dez entregas registradas. A coleta usa somente as respostas do Tech Lead no turno vinculado. Para cada chamada, a entrada já inclui o cache. A entrada fora do cache é a diferença entre os dois valores. Se faltar cache em alguma resposta, as duas métricas dependentes ficam ausentes. Compare número de respostas, entrada inicial, final e pico, saída, qualidade e retrabalho em demandas equivalentes. A variação das entradas pode refletir histórico, ferramentas ou compactação. Não equivale a desperdício nem identifica o custo financeiro.

Registros antigos continuam válidos sem o novo detalhamento. O comando de telemetria permite verificar o turno anterior na conversa de origem. Não use parciais, diferenças de tamanho de arquivos ou percentuais de cache para declarar economia real de tokens.

### Contexto dos especialistas

O campo opcional `contribuicoes[].contexto` guarda os mesmos indicadores para cada instância delegada da coleta vinculada. A primeira posição corresponde à sessão principal e continua em `coleta.contextoLead`. O relatório separa as instâncias por entrega, perfil e identificador. A soma de entrada e saída deve coincidir com os tokens da participação. Os valores já integram o total da equipe. Não os adicione de novo.

O quadro mostra as últimas dez entregas. Contexto ausente aparece como `n/d`, inclusive no histórico anterior à mudança. Compare o mesmo perfil em trabalhos equivalentes com cobertura completa, considerando qualidade, aceite, retrabalho e evidências. A redução do tamanho de um perfil não comprova economia por execução.

### Medidas que exigem marcação

- Ao iniciar trabalho exclusivo de coordenação ou correção, use `node scripts/team-scorecard.mjs fase ID coordenacao` ou `node scripts/team-scorecard.mjs fase ID correcao`. Trocar de fase encerra a anterior. Ao voltar à execução comum, use `node scripts/team-scorecard.mjs fase ID fim`. Encerre antes do registro. As fases são intervalos de relógio exclusivos e já integram a duração global. Sem marcação, ficam ausentes. Um intervalo não equivale necessariamente a um pedido de correção.
- Preencha `retomada` com `util`, `parcial`, `insuficiente`, `inaplicavel` ou `null`. Na primeira demanda de outra sessão, confira se o resumo permitiu identificar objetivo, arquivos, pendências e última evidência sem refazer diagnóstico. Registre em `revisao` o que precisou reconstruir. A proporção de retomadas úteis considera apenas avaliações aplicáveis e conhecidas.
- O relatório separa classe, tipo e modalidade e alerta para aumentos de retrabalho e tokens em pares comparáveis. A média das correções observadas cria uma referência para o ciclo seguinte. Mantenha as taxas de aceite e evidências ao lado da economia. Atribuir ganho à delegação exige justificar a qualidade do par ou apontar um benefício verificável, como uma regressão evitada.

## Contrato dos registros

Use identificadores neutros, letras sem acento, números, hífen ou sublinhado, até 64 caracteres. Nunca copie prompts, dados do clube, credenciais ou logs brutos. Use `null` para medidas indisponíveis. Zero só vale quando observado.

| Campo | Regra |
|---|---|
| `id`, `responsavel`, `classe`, `tipo` | ID único, um dos sete perfis, classe `simples`, `intermediaria`, `complexa` ou `critica` e família de trabalho, por exemplo `revisao-api`. |
| `custoCentavos` | Custo financeiro adicional da demanda com fonte na revisão. Custo desconhecido não autoriza operação opcional. Em caso de cobrança, interrompa a operação e avise o proprietário. |
| `entrega` | Avaliação global da demanda, incluindo coordenação e retrabalho. |
| `contribuicoes` | Lista vazia no trabalho individual. Se houver delegação, repita a estrutura da avaliação com `agente` para cada participante, inclusive coordenação e responsável. Use `instancia` distinta nas substituições do mesmo perfil. O tamanho da equipe inclui cada instância uma vez. |
| `base` | Use `null` sem histórico comparável. Se existir, informe `id` anterior único, `real` verdadeiro, `classe`, `tipo`, `fonte` com a justificativa e referência verificável, `correcoes`, `tokens` e `cobertura`. Não reutilize o mesmo controle nem uma entrega do piloto. |

### Avaliação global ou de uma participação

- **Aceite** — `atendidos` e `pendentes` formam a lista original de critérios, sem repetição. `resultado` é `aprovado`, `ajuste` ou `insuficiente`. Preencha `primeira` com o veredito da primeira revisão, preservado após correções. Conte em `correcoes` cada pedido distinto de ajuste por descumprimento do escopo, uma vez no total da equipe. Exclua novo escopo. Um retorno a qualquer participante por falha de aceite impede aprovação global na primeira tentativa.
- **Evidência** — `evidencias` contém referências sanitizadas com comando ou artefato, resultado e critério. Lista vazia conta como ausência. Registre em `revisao` quem conferiu, escopo, qualidade, limitações, motivo da delegação, orientação e nova verificação quando aplicável. Registre em `falhas` etiquetas estáveis de falhas atribuíveis confirmadas, inclusive corrigidas. Separe incidentes de ambiente.
- **Tempo** — `segundos` mede o tempo transcorrido do início até o encerramento da revisão, incluindo retrabalho. Desconte apenas pausas externas registradas. O total é medido diretamente, sem somar tempos sobrepostos.
- **Tokens** — use entrada mais saída informadas, sem contar cache em dobro. Em `cobertura`, marque `total` apenas com cobertura comprovada de todas as instâncias daquele escopo, `parcial` se há exclusões conhecidas ou `desconhecida` na dúvida. Preserve valores informados mesmo incompletos. Não some totais do pai e filhos quando puder haver sobreposição. Atribuição individual indisponível fica `null`. Registre fonte e limites na revisão.

## Leitura e decisões

- Metas experimentais de 90% de aprovação inicial, 100% com evidências, 20% menos correções, economia de 15% a 30% em tokens comparáveis e R$ 0 adicional. A restrição financeira vigora desde o início. Para cada taxa ou média, use apenas medições conhecidas e confira o n contra o total. Uma amostra incompleta não confirma a meta da equipe.
- Pareie antes de conhecer o resultado. Exija tipo e classe iguais e confira manualmente escopo, risco, critérios, janela de medida, modelo e cache. Justifique diferenças na fonte. Sem equivalência, deixe a base ou a medida afetada ausente. Para cada redução, use `100 × (soma anterior − soma atual) / soma anterior` nos mesmos pares válidos. Base agregada zero fica sem percentual. Apenas tokens completos em ambos os lados entram. Analise também por família e investigue regressões mesmo com média positiva.
- Ao detectar a mesma falha em duas demandas distintas de um perfil, confira IDs, evidências, impacto e causa antes de informar o proprietário. A marca é um alerta. Reoriente uma vez com critério e verificação específicos. Se a mesma insuficiência persistir comprovadamente após a revisão, interrompa a instância, preserve partes úteis, repasse arquivos e pendências ao substituto e confira de novo. Siga o protocolo de suspensão em caso de reincidência confirmada entre tarefas. Mudança permanente exige autorização.
- Na décima entrega, preencha `REVISAO.md` com os IDs e amostras que sustentam ganhos, perdas de qualidade, tempo e custo, orientações por perfil, casos em que delegar compensou e práticas a continuar ou ajustar. Compare modalidades com escopo equivalente e registre benefícios como defeito evitado com evidência. Não atribua causalidade a diferenças brutas. Se faltarem pares ou cobertura, declare inconclusivo. Qualidade, segurança e revisão crítica prevalecem sobre economia.

## Referências avaliadas

- [Superpowers](https://github.com/obra/superpowers/blob/main/skills/subagent-driven-development/SKILL.md) — [projeto MIT](https://github.com/obra/superpowers) com [versões publicadas](https://github.com/obra/superpowers/releases). Adaptamos o repasse por referência e a revisão de escopo e qualidade ao Codex local. Novas instâncias e commits seguem o protocolo do clube.
- [Promptfoo](https://github.com/promptfoo/promptfoo) — projeto MIT com [versões publicadas](https://github.com/promptfoo/promptfoo/releases). Aproveitamos a comparação de casos com critérios verificáveis. A implementação local dispensa instalação do framework, chamadas a provedores e envio de dados.

As referências orientam a operação. O efeito real dessas práticas depende do piloto. Valide o instrumento em isolamento com `node --test tests/team-scorecard.test.mjs tests/team-telemetry.test.mjs`.
