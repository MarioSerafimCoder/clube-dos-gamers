# Armazenamento de imagens

As ilustrações privadas do Manual do Jogador têm armazenamento separado, no mesmo D1 dedicado, com teto de 8 MiB e 160 arquivos. São comprimidas, deduplicadas por SHA-256 e vinculadas a revisões imutáveis. A visibilidade exige autorização de integrante ativo e vínculo à revisão publicada, ou administração efetiva. Veja [Manual do Jogador](MANUAL.md).

O D1 dedicado mantém as cotas de 512 KiB por arquivo, 8 MiB por integrante, 64 MiB para o clube e quatro imagens por publicação. O limite de 64 MiB mede os bytes de mídia, com folga para dados e páginas do D1. Antes da migração, a Cloudflare reportou 327.680 bytes para o banco dedicado. No D1 Free, os limites publicados são 500 MB por banco, 5 GB por conta e 2.000.000 bytes por valor ou linha. A vazão ainda depende das franquias compartilhadas do plano. R2 Standard pode cobrar excedentes e não foi ativado.

JPEG prioriza as fotografias. WebP preserva detalhes das screenshots, com tentativa inicial sem perda no Chromium e ajustes de qualidade e resolução do canvas. A imagem é limitada a 1920 px no lado maior. A recomposição remove metadados. O servidor limita o corpo, inspeciona contêiner, dimensões e segmentos permitidos, e entrega apenas o MIME aceito, com autorização de membro ativo, no-store e nosniff. A validação é estrutural. A decodificação do conteúdo ocorre no navegador.

A migration 0004 deixa as imagens legadas no lugar, aplica as cotas em gatilhos e mantém exclusão em cascata para os novos payloads. A administração pode consultar o consumo. Rascunhos órfãos são limpos no próximo upload após 24 h. O registro e seu payload são inseridos juntos. Durante rollback do Worker, mantenha as tabelas. Versões anteriores não conseguem renderizar WebP ou JPEGs estendidos já gravados e voltam a funcionar após restaurar a versão nova. Use Time Travel apenas para incidente de dados e confirme o ponto de restauração.

- [Limites do D1](https://developers.cloudflare.com/d1/platform/limits/)
- [Preços do R2](https://developers.cloudflare.com/r2/pricing/)
