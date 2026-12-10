# Design System V2

A marca horizontal usa a matriz vetorial fornecida pelo Clube dos Gamers. Sua cor vem da superfície, preservando contraste em temas claros e escuros. A versão colorida identifica as superfícies institucionais. O símbolo reduzido aparece nos ícones e nos estados vazios genéricos.

## Camadas

| Camada | Origem e uso |
| --- | --- |
| Cor de superfície, texto, foco, navegação e feedback | Tokens semânticos de `shared/appearance.ts`, gerados em `src/console-theme-tokens.css`. |
| Tipografia | Inter para leitura e navegação. Pixelify permanece em detalhes de identidade e celebração. |
| Espaçamento | Escala de 4 px, com margens de 16 px e divisões de 8, 12, 24 e 32 px conforme a densidade. |
| Interação | Controles principais com altura mínima de 44 px, foco visível e estados ativos com indicação textual ou semântica. |
| Movimento | Transições existentes respeitam a preferência do sistema e a opção de reduzir movimento do Clube. |
| Diálogo | O `Modal` nativo controla foco, tecla Escape e retorno ao botão de origem. O slot de rodapé mantém a ação acessível enquanto o corpo rola. |

`src/ui.tsx` concentra avatar, marca, controles de formulário, feedback, capas, estados vazios, skeleton e diálogos. Feed e catálogo reaproveitam seus componentes de domínio. A camada `experience-v2.css` usa os tokens existentes para ajustar hierarquia sem duplicar as paletas.

Avatares circulares enquadram fotos verticais pela parte superior para destacar o rosto. A credencial define seu próprio recorte para a moldura pixelada.
