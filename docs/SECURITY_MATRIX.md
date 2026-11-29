# Matriz de permissões

| Recurso | Visitante | Pendente | Ativo | Bloqueado | Administrador ativo |
| --- | --- | --- | --- | --- | --- |
| Login, cadastro por convite, recuperação | Solicita | Solicita | Solicita | Solicita | Solicita |
| Próprio estado `/me` | Não | Próprio | Próprio | Próprio | Próprio |
| Catálogo, feed, jogos, encontros | Não | Não | Lê e participa | Não | Lê e participa |
| Diário, listas, preferências, personagem | Não | Não | Próprios; compartilha onde permitido | Não | Próprios; conteúdo compartilhado permitido |
| Imagens, álbuns e desafios | Não | Não | Próprios ou autorizados | Não | Próprios ou autorizados |
| Conquistas e missões | Não | Não | Próprias; destaque público limitado | Não | Próprias; administração de missões |
| Administração, membros, recursos, diagnóstico | Não | Não | Não | Não | Lê e altera conforme rota |

As rotas `/api/*` exigem sessão válida, exceto autenticação e configuração pública dos provedores. O middleware central bloqueia pendentes e bloqueados, exceto `/me`. Escritas exigem `Origin` igual ao domínio configurado, recebem limites de corpo e taxa e usam parâmetros SQL vinculados. A rota de capa usa apenas a CDN IGDB com identificador e tamanho validados. Uploads validam estrutura JPEG/WebP, dimensões e tamanho. O service worker não armazena respostas da API.

Esta matriz descreve o contrato de acesso. Os testes de integração cobrem negações em administração, conteúdo privado, personagem, listas, diário, imagens, desafios, sessões e recuperação. Uma revisão manual de cada rota e um teste de penetração independente ainda não foram concluídos.
