# Estúdio de avatar

O Estúdio de avatar do Clube dos Gamers usa o novo kit de sprites fornecido para montar os personagens por camadas. A galeria de modelos pré-montados foi removida. A pessoa escolhe corpo e tom de pele, uma entre 40 expressões, um entre 40 penteados, um entre 40 torsos, uma entre 40 partes inferiores, personalidade, animação e fundo. As miniaturas de torso e parte inferior têm recortes aproximados próprios para facilitar a comparação.

## Recortes e encaixe

O script `scripts/crop-avatar-assets.mjs` recorta as cinco folhas em células transparentes de 96 × 96 px e as grava em `public/assets/avatar/`. São 12 sprites de corpo e 40 de cada categoria: cabelo, torso, parte inferior e expressão. O corpo frontal é a base compartilhada; cabelos, expressões, roupas e calças ficam alinhados com a área visível dessa base. A composição é desenhada sem suavização para manter as bordas pixeladas.

O avatar usa coordenadas de 48 × 48 antes da escala para 96 × 96. As posições das camadas (x, y, largura, altura) são: parte inferior `(14, 34, 20, 12)`, torso `(11, 25.5, 26, 18)`, expressão `(10, -0.5, 28, 36)` e cabelo `(8, -4, 32, 38)`. As roupas são desenhadas da cintura para cima depois da calça; rosto e cabelo ficam por cima. Os campos antigos e avatares já gravados continuam legíveis para compatibilidade, mas não aparecem como opções de criação.

As cinco folhas PNG publicadas ocupam 2.120.283 bytes (cerca de 2,02 MiB). O editor carrega os arquivos estáticos quando precisa desenhar a nova composição; eles não fazem consultas ao D1 nem chamadas à IGDB. A Cloudflare informa que requisições e armazenamento de Static Assets não têm custo adicional ([faturamento e limites](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)); continuam valendo os limites do Worker para as rotas dinâmicas. Não foi adicionada dependência ou migration. O contrato existente mantém o limite de 512 caracteres e a gravação protegida pela comparação com a versão anterior. O endpoint do perfil continua exigindo uma sessão de integrante ativo.

O rascunho, favoritos, desfazer e refazer ficam no dispositivo. A gravação do novo avatar continua explícita no botão Salvar. Avatares v1 e v2 antigos são preservados até a pessoa decidir alterá-los. As regras de coroa de nível 5 e louro de nível 8 permanecem validadas no servidor.

## Gerar e revisar os assets

Passe, nesta ordem, os caminhos das folhas base, penteados, torsos, parte inferior e expressões:

```powershell
node scripts/crop-avatar-assets.mjs "<base.png>" "<penteados.png>" "<torsos.png>" "<parte-inferior.png>" "<expressoes.png>"
node scripts/render-avatar-studio.mjs
```

O primeiro comando confere as dimensões das fontes e o número de recortes. Pranchas transparentes de conferência e as pranchas renderizadas ficam em `.local/avatar-studio/`, ignoradas pelo Git. O segundo comando exercita as combinações, as 40 opções de cada peça, as personalidades, as animações e os tamanhos de renderização.

A validação automatizada usa navegadores emulados. Encaixe em aparelhos físicos e acessibilidade com zoom/navegação por toque seguem pendentes.
