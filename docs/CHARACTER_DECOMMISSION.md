# Descontinuação do editor de personagens

O editor, Canvas, compositor, estilos e catálogo de peças saíram do build. A retirada inclui 181 arquivos em `public/assets/avatar-pack`, somando 740.142 bytes no Git. As 56 artes de conquistas permanecem, incluindo a de Identidade desbloqueada.

## Substituições

- Perfil e feed usam foto de perfil ou iniciais. Os estados vazios genéricos exibem o símbolo do Clube.
- A introdução usa o nickname na etapa de identidade. O progresso salvo continua com os mesmos marcos.
- O guia de XP e a administração deixam de oferecer acessórios do editor. Molduras de perfil continuam disponíveis.
- As rotas legadas de escrita do personagem e consulta de acessórios encerram com HTTP 410 após a autorização. Feed, sessão e diretório deixaram de carregar a receita antiga.
- Uma configuração administrativa que incluía a flag antiga mantém as demais opções válidas.

## Dados e reversão

A coluna `members.character`, o registro `avatar.created`, as fotos, o XP e o histórico de conquistas foram preservados. Quem já desbloqueou Identidade desbloqueada mantém a conquista. Desde a [Fase 01 do Manual V4](DIRETRIZES-V4.md), novos integrantes veem a conquista e podem desbloqueá-la ao adicionar uma foto de perfil e uma biografia.

A reversão em Git deve incluir cliente, Worker e arquivos estáticos do mesmo checkpoint. Como esta etapa é compatível com o esquema anterior, a reversão do código dispensa rollback de banco. O procedimento depende da validação de custo e dos recursos dedicados antes de uma eventual publicação.
