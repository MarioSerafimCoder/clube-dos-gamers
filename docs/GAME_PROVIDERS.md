# Catálogo IGDB

O Clube dos Gamers usa o plano não comercial da IGDB via aplicação confidencial da Twitch. Cadastre `IGDB_CLIENT_ID` e `IGDB_CLIENT_SECRET` como segredos do Worker. A autenticação usa client credentials e mantém o token em memória até a expiração. O redirect local é exigência cadastral da Twitch e não é utilizado pela aplicação. `IGDB_MAX_YEAR` ajusta o recorte, com padrão 2006 e base na primeira data de lançamento do registro. A categoria e os vínculos originais permitem identificar versões quando presentes.

A busca usa debounce e retorna até 12 opções. O Worker mantém respostas por cinco minutos por instância, aplica timeout, limita saídas globais por janela e trata HTTP 429. Os dados da IGDB, a capa e a origem aparecem com atribuição. A tabela `game_sources` impede duplicar a importação pela mesma identidade. Dados importados entram apenas sob confirmação. Uma nova consulta do administrador exibe dados atuais sem sobrescrever revisões locais. Uma ficha manual continua disponível. O provedor não oferece downloads de jogos.

[Documentação e condições da IGDB](https://api-docs.igdb.com/)
