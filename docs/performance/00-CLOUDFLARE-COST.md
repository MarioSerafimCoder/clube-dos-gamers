# Clube dos Gamers — custo zero e capacidade

Data: 13/12/2026. Esta Fase 00 acrescenta **zero invocações, leituras, escritas, armazenamento remoto, serviços, crons ou dependências de runtime**. Build diagnóstico, D1 efêmero, Playwright e relatórios são locais. Não houve deploy, consulta de dados privados remotos, contratação, upgrade, mudança de segredos ou uso de recursos de outro projeto. Compatível com [ZERO_COST_POLICY.md](../../ZERO_COST_POLICY.md).

## Evidência e limites oficiais

O conector Cloudflare retornou `UNAUTHORIZED`, exigindo reautenticação. Plano e consumo agregado ATUAIS são **não verificados**. Números históricos em STATE.md não servem como prova vigente. A ausência de painel não autoriza novas operações opcionais; os gates existentes permanecem intactos. Não se tentou renovar comprovação, habilitar APIs, efetuar assinatura ou mudar o plano.

| Produto | Referência oficial consultada nesta auditoria | Implicação |
|---|---|---|
| Workers Free | 100.000 requests/dia; CPU 10 ms/invocação | Franquia da conta, não dedicada ao Clube. Cache cliente pode evitar invocação; Cache API dentro do Worker não a evita |
| D1 Free | 5.000.000 rows read/dia; 100.000 rows written/dia; 5 GB/conta; 10 bancos | Linhas varridas, não tamanho do JSON. Índices/triggers também têm impacto; não confundir chamada SQL com linha |
| D1 tamanho | 500 MB/banco Free; 2.000.000 bytes por valor/linha | Cota de mídia do Clube de 64 MiB não representa o tamanho físico total do banco |
| Static Assets | Requests grátis/ilimitados e sem custo adicional de armazenamento | `/api/*` usa run_worker_first e sempre invoca Worker. Imagens D1 não são Static Assets |
| Rate Limiter | Limite aproximado por localização; binding já existente 240/min | Evita escrita D1 de limite para leituras, mas não é teto financeiro global. Mutações/autenticação preservam contador D1 |
| Cron | Configuração existente `*/15 * * * *` | 96 execuções/dia; não foi criado cron adicional. Limpeza, sorteio, push, score e prova de franquia continuam nos caminhos existentes |

Fontes: [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [Rate Limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/), [Cron](https://developers.cloudflare.com/workers/configuration/cron-triggers/). Consultar novamente antes de qualquer aumento de uso. O modelo abaixo não confirma plano Free nem autoriza excedentes.

## Inventário do HEAD

Worker e D1 dedicados existentes em wrangler.production.json; Static Assets Vite; sem R2, KV, Durable Objects ou serviço novo nesta fase. Cache API do catálogo guarda exclusivamente metadados públicos. O feed do HEAD usa dedup por integrante/URL, não cache global compartilhado de 30 s. Cada imagem privada revalidada implica Worker + sessão/membro + metadados de vínculo; 304 poupa BLOB, mas continua custando autorização. READ_LIMITER evita a escrita de leitura no D1; o fallback sem binding grava contador.

IGDB/Twitch usam credenciais existentes, cache RAM/L2 e contador D1 de até 3 consultas/s; mídia complementar L3/YouTube possui reserva/lease e provas de franquia. Nenhuma credencial local foi configurada e nenhum provedor real foi chamado pelo benchmark. Não inferir gratuidade financeira da mera disponibilidade de uma chave. Prefetch novo para provedores permanece fechado sem prova e orçamento.

`meeting-sync.ts` usa ~5–6 s no live, 20–21 s esperando, 60–61 s após presencial, timeout 8 s e backoff até 120 s. Para autenticação de sync, Better Auth usa leitura sem refresh; consulta revisão antes de invalidar lobby/ficha. `server/lobby-quota.ts` só libera com plano explicitamente Free e métricas agregadas completas: consumo observado + reserva de 35.000 Workers, 650.000 leituras e 100 escritas abaixo de 70% das franquias. A prova não equivale a capacidade ilimitada por integrante; vence e falha fechada.

## Projeções declaradamente estimadas

Modelo de sensibilidade, **não medição real** e não promessa de capacidade. Mesmo todos os valores abaixo somados não cobrem outros projetos da conta. Usa três sessões ativas de 20 minutos por membro/dia:

- 18 chamadas de navegação/bootstrap e 12 revalidações de imagem por sessão.
- 40 polls de celebração por sessão (30 s); 16 polls de feed e 12 de jogo do mês, supondo Home visível 60% do tempo. Total: **98/sessão, 294/membro/dia**.
- Leitura normal média assumida de **80 linhas/chamada**, incluindo autorização, projeções e listas. É coeficiente hipotético; variar 20–2.000 para refletir scans/volume. Meta D1 do provedor deve calibrá-lo antes de produção.
- Escritas normais assumidas: **200 linhas/membro/dia**, incluindo ações, contadores, índices, trilha de feed, XP e notificações; não equivalem a 200 ações.
- Dia presencial acrescenta duas horas de sync live: `ceil(7200/5.5)=1.310` chamadas/membro; 12 linhas lidas/sync assumidas; mais 20 leituras completas de lobby/membro, cada uma com `50+N` linhas; mais 80 linhas escritas/membro. Não inclui tempestade de invalidação em todas as avaliações; nesse caso cresce mais.
- Somar **96 invocações de cron/dia**; no mínimo 96 linhas da prova de cota se o verificador estiver configurado, mais limpeza/push/sorteio. Esses trabalhos variam e não têm teto de linhas comprovado aqui.

| Membros ativos | Workers normal/dia* | Reads normal/dia | Writes normal/dia | Workers presencial/dia* | Reads presencial/dia | Writes presencial/dia |
|---:|---:|---:|---:|---:|---:|---:|
| 3 | 978 | 70.560 | 600 | 4.968 | 120.900 | 840 |
| 10 | 3.036 | 235.200 | 2.000 | 16.336 | 404.400 | 2.800 |
| 25 | 7.446 | 588.000 | 5.000 | 40.696 | 1.018.500 | 7.000 |
| 55 | 16.266 | 1.293.600 | 11.000 | 89.416 | 2.273.700 | 15.400 |
| 100 | 29.496 | 2.352.000 | 20.000 | 162.496 | 4.224.000 | 28.000 |

* Inclui 96 crons; reads/writes de cron, outros projetos e provedores NÃO incluídos nas colunas D1. Fórmulas: normal reads=`N*294*80`; presencial reads=`N*(23520+1310*12+20*(50+N))`; presencial requests=`N*(294+1310+20)+96`. Arredondamentos explícitos. As tabelas podem ser recalculadas sem alterar código de produção.

No cenário de 55 membros no encontro, somente este modelo já usa ~89,4% do limite diário de Workers. Com 100, excede o Free mesmo com conta vazia. O guard deve impedir opcionais antes disso. D1 pode ser o gargalo antes: com média de 2.000 linhas/chamada, 10 membros em dia normal já projetam 5,88 milhões de reads. Medir planos, seletividade e revisões é requisito para expansão.

Economia potencial: evitar uma consulta elimina uma invocação e suas linhas, mas manter DOM sem cache de consultas NÃO elimina chamadas automaticamente. Se 30 revisitas já têm zero consultas de conteúdo, a economia de rede adicional nesse intervalo é zero; o ganho seria render/canvas/estado. Cache de imagem HTTP elimina payload em 304; não elimina invocações. Cada nova página especulativa desperdiçada custa 1 Worker + autorização/D1 e, se não houver metadados, orçamento do provedor. `N * S * P * (1-U)` é número diário de prefetches desperdiçados para S sessões, P prefetches/sessão e U fração consumida; com 100 membros, S=3, P=1, U=0,25: **225 chamadas/dia** hipotéticas. Bytes = chamadas desperdiçadas × tamanho transferido medido. Sem provedor no laboratório, desperdício de conteúdo de catálogo real permanece não medido.

## Armazenamento e variantes futuras

Cotas atuais: 512 KiB/arquivo, 8 MiB/integrante e 64 MiB/clube. 3/10/25/55/100 membros podem ter, respectivamente, até **24/64/64/64/64 MiB** de mídia sob ambos os tetos. Em ocupação igualitária, o orçamento coletivo por membro vira aproximadamente 8/6,4/2,56/1,16/0,64 MiB. Banco, índices e demais registros consomem espaço adicional; esses números não são franquia livre atual.

Exemplo **hipotético** por conjunto: original 1280 px/200 KiB + avatar96/6 KiB + thumb256/18 KiB + feed720/80 KiB = **304 KiB**, +52% sobre original. Um membro comportaria 26 conjuntos em 8 MiB, em vez de 40 originais de 200 KiB; clube comportaria 215 em 64 MiB, em vez de 327. Se original for 512 KiB e variantes 6/18/80/200 KiB adicionais: 816 KiB/conjunto, 10 por membro e 80 no clube. Não usar estimativa de dimensão como medição de compressão; gerar corpus local real e medir antes de aprovar.

Memória RGBA quadrada nominal: 96²×4=36 KiB, 256²×4=256 KiB, 720²×4≈1,98 MiB, 1280²×4=6,25 MiB; original1920²×4≈14,06 MiB. A grade atual baixa original para depois criar thumb192. Variantes podem reduzir memória/transferência, mas armazenar múltiplos arquivos acrescenta linhas, índices, tráfego de upload e complexidade de atomicidade/cotas. Não há variante implementada nesta fase, nem alteração de imagens históricas.

## Decisão

Fase 00: **R$ 0 adicional, somente execução local**. Franquia remota agregada: **pendente de acesso**, não homologada. Fases 01/02 podem pesquisar retenção/cache local sem recurso remoto novo; qualquer ampliação de prefetch/sync/variantes exige prova atual, margem compartilhada, reserva e falha fechada. Nenhuma mudança de plano/recurso está autorizada por este documento.
