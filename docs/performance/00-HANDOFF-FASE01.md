# Clube dos Gamers — continuidade para a Fase 01

Fase01 **não implementada**. Auditado HEAD `0a9e958c064d908075a2938782d459e21b0f2f6a`, sem deploy. Antes de modificar código, ler STATE.md, ZERO_COST_POLICY.md, contratos compartilhados/API e os seis documentos de performance/JSON desta fase.

**Escopo final revisado pelo proprietário:** baseline essencial com3 amostras em Chromium mobile, aproveitando testes/medições anteriores; exigência de30 amostras e sessão contínua de20 minutos dispensadas. Percentis pequenos são descritivos, sem comprovação de estabilidade de memória ou metas populacionais. A fase está pronta para continuidade de planejamento com essas limitações explícitas.

## Decisões que já podem ser tomadas

Baseline final mobile: revisita útil/principal37–43,2 ms, imagens visíveis prontas70,9–82,5 ms;3 montagens do perfil e3 do Feed,0 montagens da Home nas janelas C; render React9,9–11,6 ms por revisita e0 requests API nessas janelas. Primeira visita: identidade409–417 ms, progresso749–803 ms. Feed frio2,10–2,48 s; foto inicial de1920×1280/515.563 bytes pronta em8,07–8,17 s desde navegação. São3 amostras de fixture sintética; espera da imagem inclui rede e não isola CPU de decode. Não somar durações paralelas nem extrapolar para fotos reais.

Isso comprova reconstrução sem necessidade de rede no cenário fresco, mas não lentidão universal de toda revisita. Primeira abertura e mídia merecem atenção além da retenção. Preservação de filtros/scroll e invalidação destrutiva são oportunidades de código confirmadas; vazamento de memória e custo remoto real continuam não medidos, sem obrigação de investigação adicional nesta fase reduzida.

A Home já fica montada (`main.tsx:531`); não refazer esse mecanismo. O `main key={section}` reconstrói as outras seções. Perfil próprio usa `/me` para identidade e outro useQuery para progress-summary; não presumir que toda volta precisa buscar `/members/:id`. Feed de autor tem snapshot próprio e pode dispensar rede em60 s; React/DOM/canvas ainda são reconstruídos.

React/React DOM19.3.1 do lockfile comportam Activity sem upgrade. Activity conserva estado/DOM, mas limpa Effects oculta e os reinstala na revelação. Importar/implementar somente na fase seguinte, com protótipo pequeno comparado à Home `hidden` atual. Limitar retenção inicialmente às seções principais já visitadas, sem pre-render de conteúdo privado nunca aberto. Telas profundas/formulários não entram automaticamente na retenção.

Separar identidade de sessão, chave de tela e estado de navegação. Chaves de membro/jogo/encontro continuam necessárias: remover `key` global sem isolamento equivalente pode misturar perfis. Limite de três seções secundárias é hipótese inicial para protótipo, sujeito à série de memória/DOM do baseline. Cache de navegação é alternativa para filtros/páginas/scroll de telas profundas sem manter DOM inteiro.

## Contratos de segurança e preservação

- Troca de integrante, logout, sessão inválida e bloqueio conhecido devem destruir TODAS as superfícies privadas retidas, limpar overlays e cancelar assinantes da sessão anterior. 403 precisa da mesma fronteira de autorização que401 quando representar perda da filiação; não transformar404 de entidade em logout indiscriminado.
- A API valida membro ativo em cada acesso; continuar autorizando antes de qualquer cache. Retenção não autoriza leitura offline após revogação. Evitar Promise antiga repovoar RAM depois de logout; usar geração de sessão ou mecanismo equivalente.
- Pausar foreground sync, vídeo, listeners e timers de seções ocultas conforme contrato. Não alterar periodicidade de Player Lobby, XP, credencial permanente, encontros, sorteios, histórico ou Final Score.
- Preservar todos os temas, markup/identidade aprovados, foco e acessibilidade. Não usar novos componentes visuais para mascarar remontagem. A interface definitiva pertence ao Sol.
- Restaurar scroll/filtro/paginação por identidade de destino, não somente seção. Home já preserva scroll; catálogo tem caminho próprio de até7 páginas. Collection/usePaged precisam contrato explícito.

## Validação objetiva

Na Fase01, validar alterações com typecheck/testes pertinentes e build diagnóstico; comparar inicialmente com o mesmo comando reduzido da metodologia (`--samples=3 --matrix=historical --essential=1`). Manter ambiente, fixture, aquecimento e seletores iguais e registrar commit/hash do harness. Comparar n/min/mediana/P75/P95/máximo, queries de conteúdo, montagens, render React, frames com loading e bytes. Ampliar amostra/memória apenas quando necessário e autorizado pelo escopo da fase seguinte. Não repetir verificações desta Fase00 para encerrar esta entrega. Não comparar cold FCP com revisita nem feedback/API de F com latência programática de C.

Critérios de referência: revisita≤100 ms P95; primeira visita perfil≤800 ms P75; primeira publicação fria≤1.500 ms P75; feedback≤100 ms P95; INP≤200 ms P75 somente quando efetivamente medido; CLS≤0,1; zero consultas redundantes com dados frescos; sem crescimento indefinido nem regressão de autorização/estado. Se o cenário fresco já satisfizer rede/latência, justificar retenção pela preservação de estado/CPU e cenários com mídia/tempo prolongado, não inventar ganho de rede.

Playwright atual tem7 falhas de contraste comprovadas no HEAD original. Preservar testes; correção visual deve ser tratada com o responsável pela interface. Lighthouse/INP de campo/aparelho físico/uso agregado Cloudflare não se tornam aprovados por passar Chromium local.

## Custos e pendências

Fase01 deve declarar impacto remoto antes de implementar: retenção local em si não deve criar request, write, cron, recurso ou serviço novo. Recriar Effects na revelação pode aumentar revalidação se a política não for explícita. Quota agregada atual é desconhecida porque conector exige reautenticação. O guard do Lobby e demais opcionais permanece fechado sem prova. Não há autorização para publicar, fazer upgrade ou criar recursos.

Prontidão: diagnóstico e procedimento disponíveis para planejar/prototipar a Fase01. Homologação de produção depende de métricas agregadas vigentes, validação física e tratamento das limitações do baseline. Não iniciar automaticamente essa fase.
