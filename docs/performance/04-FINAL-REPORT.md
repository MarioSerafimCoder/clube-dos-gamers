# Clube dos Gamers — arquitetura de fluidez concluída

13/12/2026. Consolidação das fases 00–04. Evidência sanitizada em [04-RESULTS.json](04-RESULTS.json). Publicação autorizada pelo proprietário no adendo 17; nenhuma funcionalidade de negócio, mídia histórica, QR permanente, credencial, regra ou tema foi alterado.

## Resultado descritivo

Uma rodada do benchmark existente, sem alterar fixture, seletores ou metodologia: três amostras, Chromium mobile 390×844, CPU 4×, latência 80 ms, download 200 kB/s, sem Service Worker ou sessão prolongada. Valores abaixo são medianas; Δ compara a versão final com a Fase 00. Zero no denominador não recebe percentual.

| Métrica | Fase 00 | Fase 01 | Final | Δ vs 00 |
|---|---:|---:|---:|---:|
| Primeiro post frio | 2.155,9 ms | 2.190,7 ms | 2.306,7 ms | +7,0% |
| Primeira imagem pronta | 8.117,3 ms | 8.223,9 ms | 7.584,2 ms | −6,6% |
| Primeiro perfil, conteúdo principal | 799,8 ms | 799,1 ms | 797,0 ms | −0,4% |
| Revisita ao perfil | 42,2 ms | 54,7 ms | 47,2 ms | +11,8% |
| Imagens prontas na revisita | 76,3 ms | 68,9 ms | 79,0 ms | +3,5% |
| Render React por revisita | 11,1 ms | 7,4 ms | 3,7 ms | −66,7% |
| Queries na revisita | 0 | 0 | 0 | estável |
| Bytes na janela de revisita | 300 | 0 | 2.663 | +787,7% |
| Frames de loading na revisita | 0 | 0 | 0 | estável |

Abas, até o shell/container existente: Jogos 30,3→32,5 ms (+7,3%); Clube 42,9→51,6 ms (+20,3%); Perfil 44,6→30,2 ms (−32,3%); retorno real ao Início 20,0→21,7 ms (+8,5%). Esses seletores não homologam todos os dados. A sessão principal registrou 12 requests API, zero cancelamentos e zero duplicatas concorrentes; as aberturas frias são medidas separadamente.

A revisita ficou entre 43,3 e 53,5 ms, abaixo de 100 ms nas três observações. Primeiro perfil: 757,1–1.239,4 ms; mediana próxima de 800 ms, mas a maior observação ultrapassa a referência. Feed frio: 2.228,5–2.321,3 ms, ainda distante de 1.500 ms. Primeira imagem: 7.536,5–7.630,6 ms, melhora descritiva pequena; permanece transferência do original de até 515.563 bytes, além de bootstrap, espera de rede e outras imagens. Não são oito segundos isolados de decodificação. Não se atribuiu causalidade ao servidor de produção ou ao D1 a partir do laboratório.

## Alterações e benefício comprovado

- Fotografias passam a receber URL quando visíveis, com fallback para navegadores sem IntersectionObserver; prioridade alta na primeira fotografia relevante, decode assíncrono e dimensões reservadas. Imagens visíveis contam como trabalho prioritário: importações oportunistas aguardam seu término. Não há prefetch remoto de imagens. Imagens já admitidas permanecem no DOM retido.
- A grade reutiliza a URL privada e o recorte CSS existente. Removidos canvas, agendamento de resize, WebP derivado e Object URLs de miniaturas após baixar o original. Teste direcionado confirmou zero conversões e mesma imagem/DOM na revisita; isso elimina trabalho demonstrável, sem prometer redução da memória decodificada do original.
- Avatares têm dimensões explícitas/decode assíncrono; capas compartilhadas também usam decode assíncrono. Compressão de upload, qualidade da fotografia ampliada, IDs e entrega autorizada/ETag permanecem intactos. Não foram modificados server/images.ts, cotas ou schema.
- Preservadas navegação/Activity, estado/scroll por sessão, cache não destrutivo/LRU, IndexedDB, geração e cancelamento, atualização incremental/otimista e Smart Prefetch. Não foi demonstrada necessidade de virtualização ou nova memoização; nenhuma biblioteca foi acrescentada.
- Service Worker passa a static-v6, ativa com skipWaiting/clients.claim, remove caches estáticos anteriores e mantém HTML pela rede e API privada fora do cache. Registro usa updateViaCache:none. Teste confirmou remoção do cache v5; páginas já abertas recebem o documento novo na próxima navegação/reabertura, sem recarga forçada que descarte formulários.

Redução observada do render e da primeira imagem não demonstra percentis populacionais nem garante causalidade individual de cada mudança. Preservação de estado, descarte de sessão e orçamento fechado são benefícios arquiteturais verificados funcionalmente. O benchmark não demonstra economia adicional de queries na revisita: o baseline já tinha zero. Bytes totais dessa janela aumentaram; não foram apresentados como economia de rede.

## Variantes, qualidade e infraestrutura

Avaliação pontual local do mesmo corpus sintético 512/1280/1920 e da fixture gameplay existente, sem fotografias de integrantes. Para o original 1920×1280 de 515.563 bytes: WebP de referência 192 px usa 17.802 bytes; 256 px, 30.586; 960 px, 365.786. Compacta de 192 px acrescentaria 3,45% de armazenamento por foto desse tamanho e pouparia teoricamente 96,55% do payload de uma leitura de grade. Guardar original+compacta soma 533.365 bytes, acima de 512 KiB se enviados como arquivo único; arquivos separados exigiriam novo contrato atômico de upload/cotas. Acrescentar ainda 960 px elevaria o armazenamento em 74,4% nessa amostra.

Não foram adotadas variantes persistentes: a amostra não homologa qualidade fotográfica real, não corrige históricos sem conversão, e a duplicação reduz espaço útil nas cotas existentes. PSNR no JSON compara cada derivado à referência local já redimensionada, não mede aprovação visual humana. Uma futura implementação precisa contabilizar o derivado nas cotas de 8 MiB/membro e 64 MiB/clube e reservar a escrita adicional. Para arquivos separados seriam pelo menos um upload/invocação, metadados e payload adicionais por imagem, mais leituras autorizadas; índices/triggers impedem tratar essa estimativa como número exato de rows D1. Uma URL de variante substitui a original na grade, mas usar ambas em superfícies distintas pode acrescentar requests. Nada disso foi ativado.

Impacto implementado: zero bytes persistentes adicionais, zero novas operações D1 e zero requisições especulativas ao Worker/provedores. Franquia agregada conferida no painel em 13/12: Workers Free; 644/100.000 requests e 108/200.000 eventos no dia UTC; D1 aproximadamente 682,21 mil/5 milhões de leituras, 1,35 mil/100 mil escritas, 28,49 MB/5 GB, 10/10 bancos. Nenhum banco ou serviço novo. Métricas têm atraso; comprovação não habilita automaticamente operações opcionais. Prefetch remoto e guards dos provedores permanecem fechados conforme configuração vigente. Compatível com ZERO_COST_POLICY.md e [Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)/[D1](https://developers.cloudflare.com/d1/platform/pricing/).

## Validação e publicação

`pnpm typecheck` aprovado. `pnpm test` executado uma vez na versão final de código: build convencional, temas, dry-run e **79/79 testes unitários/integração** aprovados, incluindo autorização de mídia, propriedade, ETag/304, upload/cotas, migrations e QR permanente. **Quatro cenários Chromium distintos** diretamente afetados passaram: prioridade/viewport/isolamento do prefetch, imagem/DOM sem canvas e descarte no logout, Activity/estado/scroll e Service Worker/cache privado. Somente casos ajustados foram repetidos. Build diagnóstico e benchmark reduzido executados; sem Lighthouse, matriz completa ou sessão longa. As sete falhas preexistentes de contraste continuam pendentes, sem alteração ou enfraquecimento de testes.

Sem migration nova nas fases 00–04; Wrangler confirmou zero pendentes no D1 dedicado. Configuração e nomes de bindings da versão anterior conferidos: mesmos Worker, D1, Static Assets, limitador, variáveis e segredos existentes; cron de 15 minutos preservado. Artefato convencional aprovado pode ser publicado pelo mesmo comando Wrangler do procedimento do projeto, sem repetir build/testes. Identificar a versão por mensagem/tag Git e comparar assets publicados com o build; realizar somente o smoke funcional essencial solicitado.

Parecer: **apto à publicação controlada e homologação do proprietário**, sem alegar cumprimento integral das metas de desempenho. Restam a homologação física/visual, melhora do feed frio e da imagem original, o outlier de primeiro perfil, memória prolongada e contraste preexistente. Rollback seguro de código: versão anterior `fb2cf7fb-df06-4a62-8993-e7cf7862a8df`, commit base `0a9e958`; usar `pnpm exec wrangler rollback fb2cf7fb-df06-4a62-8993-e7cf7862a8df --config wrangler.production.json`. Nenhuma reversão do banco é necessária ou autorizada por esta entrega; dados novos e QR permanentes devem ser preservados. A consolidação permanece no Git para correção futura.
