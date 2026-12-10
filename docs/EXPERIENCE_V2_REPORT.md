# Relatório de validação da Experiência V2

## Comparação local

| Medida | Baseline 78121e3 | Experiência V2 |
| --- | ---: | ---: |
| JavaScript inicial | 419.630 bytes | 397.862 bytes |
| JavaScript inicial, gzip | 132.635 bytes | 124.163 bytes |
| CSS inicial | 125.892 bytes | 127.941 bytes |
| CSS inicial, gzip | 23.659 bytes | 24.168 bytes |
| Arquivos do pacote de personagens | 181 | 0 |
| Altura do cartão de perfil em 390 × 844 px | 340,78 px | 156 px |

Os builds usam a mesma instalação local do Vite. A compressão foi medida com gzip sobre os arquivos emitidos. O JavaScript inicial caiu 5,2% em bytes e 6,4% em gzip. O CSS cresceu 2.049 bytes, concentrados na camada visual compartilhada. O build V2 também elimina o chunk do editor, antes com 11,36 kB de JavaScript e 5,50 kB de CSS.

A medição do perfil foi feita em Chromium na mesma viewport e com as mesmas respostas simuladas de perfil, XP e conquistas. A altura caiu 54% nessa amostra, que representa um perfil sem biografia. O resultado individual varia com nome, fotografia, biografia e preferências.

## Testes e evidências

- `pnpm typecheck` aprovado e `pnpm test` aprovado com 48 testes. O segundo comando inclui o build e o dry-run local.
- O dossiê mobile tem 78 páginas, 52 capturas correspondentes à auditoria anterior, 25 capturas dos cinco temas e sete comparativos. As capturas V2 têm 390 × 844 px efetivos. Os arquivos originais usados no antes têm 390 × 664 px efetivos, preservados no comparativo.
- O teste de Votações e filtros passou em Chromium e WebKit em 320, 360, 390, 430, 768 e 1280 px, incluindo aplicação, cancelamento, foco e largura. O filtro de Memórias passou em WebKit após a correção da seleção de integrante.
- As capturas V2 ficaram dentro da largura de 390 px. As verificações de contraste dos cinco temas passam nos dois modos, e os cenários do player exercitam proporção, carregamento após clique, timeout, indisponibilidade e falhas de incorporação com respostas simuladas.
- O cenário Playwright de performance confirma a primeira publicação e os retornos ao feed no ambiente local efêmero. Os tempos registrados variaram entre rodadas e não constituem comparação controlada de latência com produção.
- O fluxo integrado do Clube passou em Chromium, assim como os cenários corrigidos de navegação, perfil e jogos. Os 14 cenários de gameplay passaram em WebKit. As falhas iniciais de navegador foram repetidas de forma direcionada após os ajustes.
- O benchmark sintético de feed foi concluído com 100 e 1.000 publicações. Como compara consultas com páginas de 20 e 10 itens, serve como verificação do script e da instrumentação. A conclusão sobre redução do bundle vem da comparação dos builds.

## Validação restante

Reprodução com provedores reais no ambiente publicado, teclado virtual nativo, leitor de tela e homologação em aparelhos físicos continuam pendentes. O catálogo conserva o contrato existente de capas. A ficha pode usar arte do próprio jogo quando a capa falha. O catálogo de exploração usa o placeholder quando a resposta não fornece uma capa utilizável.

A V2 foi preparada na branch `codex/experience-v2`. A publicação requer validação de custo e revisão técnica e visual. A reversão depende de um checkpoint coerente de cliente, Worker e arquivos estáticos. Esta etapa não tem migrações de banco.
