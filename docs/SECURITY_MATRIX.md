# Matriz de permissões

| Recurso | Visitante | Pendente ou bloqueado | Integrante ativo | Administração ativa |
| --- | --- | --- | --- | --- |
| Login, cadastro Google e recuperação | Solicita | Solicita | Solicita | Solicita |
| Estado da sessão /me | Exige sessão | Próprio estado | Próprio estado | Próprio estado |
| Feed, catálogo, jogos e encontros | Sem acesso | Sem acesso | Lê e participa | Lê, participa e modera conforme a rota |
| Diário, listas e preferências | Sem acesso | Sem acesso | Próprios e conteúdo compartilhado | Mesmas regras de leitura |
| Imagens | Sem acesso | Sem acesso | Titular ou integrante autorizado pelo vínculo | Mesmas regras de leitura com moderação da origem |
| Conquistas e credencial | Sem acesso | Sem acesso | Lê conquistas de perfis ativos e o próprio QR | Valida credenciais e exporta QRs ativos com auditoria |
| Governança, diagnóstico e alteração de membros | Sem acesso | Sem acesso | Sem acesso | Conforme autoridade no servidor, com titularidade protegida |


As rotas `/api/*` exigem sessão válida, exceto autenticação e configuração pública dos provedores. Integrantes bloqueados não acessam dados do clube. Escritas exigem `Origin` igual ao domínio configurado, recebem limites de corpo e taxa e usam parâmetros SQL vinculados. A rota de capa usa apenas a CDN IGDB com identificador e tamanho validados. Uploads validam estrutura JPEG/WebP, dimensões e tamanho. O service worker não armazena respostas da API.

Esta matriz descreve o contrato de acesso. Os testes de integração cobrem negações em administração, conteúdo privado, listas, diário, imagens, credenciais, sessões e recuperação. Uma revisão manual de cada rota e um teste de penetração independente ainda não foram concluídos.
