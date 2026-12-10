# Matriz de permissões

| Recurso | Visitante | Ativo | Bloqueado | Administrador ativo |
| --- | --- | --- | --- | --- |
| Login, cadastro Google aberto e recuperação | Solicita | Solicita | Solicita | Solicita |
| Próprio estado `/me` | Não | Próprio | Próprio | Próprio |
| Catálogo, feed, jogos, encontros | Não | Lê e participa | Não | Lê e participa |
| Diário, listas, preferências, personagem | Não | Próprios; compartilha onde permitido | Não | Próprios; conteúdo compartilhado permitido |
| Imagens, álbuns e desafios | Não | Próprios ou autorizados | Não | Próprios ou autorizados |
| Conquistas e missões | Não | Próprias; destaque público limitado | Não | Próprias; administração de missões |
| Administração, membros, recursos, diagnóstico | Não | Não | Não | Lê e altera conforme rota |

As rotas `/api/*` exigem sessão válida, exceto autenticação e configuração pública dos provedores. Integrantes bloqueados não acessam dados do clube. Escritas exigem `Origin` igual ao domínio configurado, recebem limites de corpo e taxa e usam parâmetros SQL vinculados. A rota de capa usa apenas a CDN IGDB com identificador e tamanho validados. Uploads validam estrutura JPEG/WebP, dimensões e tamanho. O service worker não armazena respostas da API.

Esta matriz descreve o contrato de acesso. Os testes de integração cobrem negações em administração, conteúdo privado, personagem, listas, diário, imagens, desafios, sessões e recuperação. Uma revisão manual de cada rota e um teste de penetração independente ainda não foram concluídos.
