# Estúdio de avatar

O Estúdio de avatar do Clube dos Gamers usa o novo kit de sprites fornecido para montar os personagens por camadas. A galeria de modelos pré-montados foi removida. A pessoa escolhe corpo e tom de pele, uma entre 40 expressões, um entre 40 penteados, um entre 40 torsos, uma entre 40 partes inferiores, personalidade, animação e fundo. As miniaturas de roupa mostram cada peça inteira. O personagem inicial usa cabelo azul espetado, piscadela, jaqueta universitária azul e calça cargo grafite.

## Recortes e encaixe

O script `scripts/crop-avatar-assets.mjs` recorta as cinco folhas em células transparentes de 96 × 96 px e as grava em `public/assets/avatar/`. São 12 sprites de corpo e 40 de cada categoria (cabelo, torso, parte inferior e expressão). A gola ilustrada fornece o pescoço ou o tecido sob o queixo e começa atrás da mandíbula. As mãos vêm do torso e as pernas e os calçados vêm da parte inferior. A composição é desenhada sem suavização para manter as bordas pixeladas.

O avatar usa coordenadas de 48 × 48 com renderização de 192 × 192 na prévia principal e 96 × 96 nas miniaturas. A parte inferior se alinha pela cintura e pela sola. O torso se alinha pela gola e cobre a borda da cintura. A expressão se alinha pelo queixo e pela largura do rosto na altura das orelhas. Cada penteado tem uma referência própria de abertura da franja para manter os olhos visíveis. Os encaixes acompanham a silhueta e a animação, inclusive no perfil e nas prévias do editor. Os campos antigos e avatares já gravados continuam legíveis para compatibilidade, mas não aparecem como opções de criação.

As cinco folhas PNG publicadas ocupam 2.120.283 bytes (cerca de 2,02 MiB). O editor carrega os arquivos estáticos quando precisa desenhar a nova composição; eles não fazem consultas ao D1 nem chamadas à IGDB. A Cloudflare informa que requisições e armazenamento de Static Assets não têm custo adicional ([faturamento e limites](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)); continuam valendo os limites do Worker para as rotas dinâmicas. Não foi adicionada dependência ou migration. O contrato existente mantém o limite de 512 caracteres e a gravação protegida pela comparação com a versão anterior. O endpoint do perfil continua exigindo uma sessão de integrante ativo.

O rascunho, favoritos, desfazer e refazer ficam no dispositivo. A gravação do novo avatar continua explícita no botão Salvar. Avatares v1 e v2 antigos são preservados até a pessoa decidir alterá-los. As regras de coroa de nível 5 e louro de nível 8 permanecem validadas no servidor.

## Gerar e revisar os assets

Passe, nesta ordem, os caminhos das folhas base, penteados, torsos, parte inferior e expressões:

```powershell
node scripts/crop-avatar-assets.mjs "<base.png>" "<penteados.png>" "<torsos.png>" "<parte-inferior.png>" "<expressoes.png>"
node scripts/render-avatar-studio.mjs
node scripts/render-avatar-studio.mjs --check-fit
```

O primeiro comando confere as dimensões das fontes e o número de recortes. Pranchas transparentes de conferência e as pranchas renderizadas ficam em `.local/avatar-studio/`, ignoradas pelo Git. O segundo comando exercita o personagem inicial em `reference.png`, as combinações, as 40 opções de cada peça, as personalidades, as animações e os tamanhos de renderização.

A opção `--check-fit` renderiza todos os pares de cabelo com expressão, expressão com torso e torso com parte inferior. Também cobre as quatro silhuetas, os 12 tons de pele e as oito personalidades em quadros estáticos e animados. A checagem detecta frestas no pescoço ou na cintura e sprites que tocam a borda do quadro. Para conferir detalhes, como a visibilidade dos olhos, use as pranchas.

A validação automatizada usa navegadores emulados. Encaixe em aparelhos físicos e acessibilidade com zoom/navegação por toque seguem pendentes.
