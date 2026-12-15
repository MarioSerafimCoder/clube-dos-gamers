# Auditoria e reaproveitamento

Revisão estática em 27/11/2026 usando licenças, árvores, manifests, configurações e amostras de autenticação upstream. A tabela informa o último push registrado na consulta. Os testes locais cobrem a combinação adotada. Os seis projetos completos não foram executados.

| Origem | Licença e atividade | Adequação e decisão |
|---|---|---|
| [Cloudflare Edge Fullstack Starter](https://github.com/flarelink-dev/cloudflare-edge-fullstack-starter) | MIT · 17/06/2026 | React/Worker com Better Auth, Drizzle, KV, D1 e R2. A autenticação depende de sessões KV e hashing próprio. Convites e controle de custo exigiriam substituir partes centrais. Aproveitado como referência de mesma origem. |
| [better-auth-cloudflare](https://github.com/zpg6/better-auth-cloudflare) | MIT · 12/10/2026 | Exemplo Hono confirma o modelo de integração. CLI pode provisionar recursos. Exemplo inclui geolocalização, login anônimo e Drizzle. O Better Auth instalado suporta D1 diretamente, confirmado nos testes. Dispensados wrapper e CLI. |
| [red](https://github.com/koval01/red) | MIT · 05/08/2026 | Next/OpenNext, Better Auth e Kysely, com testes dedicados de autorização. Modelo de comunidade pública e bindings de IA aumentariam esforço e superfície. Referência para separação de estado e papel. |
| [kammer](https://github.com/tskovlund/kammer) | AGPL-3.0 · 26/11/2026 | Feed e eventos para clubes, testes de autorização. Elixir/Phoenix, PostgreSQL e fila Oban exigiriam outro runtime. Referência funcional independente. |
| [FreeIDX](https://github.com/cobubu/FreeIDX) | AGPL-3.0 · 13/11/2026 | API Hono/Workers com testes de sessão, JWT e fórum público. Adaptar acesso global e armazenamento teria custo alto. Referência funcional independente. |
| [Cloudflare Templates](https://github.com/cloudflare/templates/tree/main/vite-react-template) | MIT · 20/11/2026 | Configuração do template Vite/React com assets SPA e nodejs_compat, adaptada para Hono, D1 e compilação separada. Aviso MIT em LICENSE.cloudflare. Segurança da API implementada e testada no clube. |

Hono, React/React DOM, Zod e Better Auth são dependências de execução distribuídas sob MIT. Vite, TypeScript, Wrangler, tipos Cloudflare/React e Miniflare participam do desenvolvimento. Versões exatas resolvidas constam no pnpm-lock.yaml. A aplicação usa CSS centralizado e fontes auto-hospedadas. Playwright verifica os fluxos completos do frontend em Chromium. Fontsource Inter/Pixelify Sans usam SIL Open Font License. Os SVGs originais do kit fornecido foram extraídos para public/design/. A imagem gameplay.png é uma referência ilustrativa fornecida pelo usuário, usada apenas na suíte de navegador. Nenhum código dos projetos AGPL foi incorporado.

O workspace fixa `ws` 8.23.0 para o Miniflare local, a primeira versão 8.x corrigida para o [CVE-2026-140009](https://github.com/advisories/GHSA-37g9-w4hg-h9qr).

IGDB oferece metadados e exige cliente Twitch e token de aplicação. RAWG oferece API com chave e condições de atribuição. Para o volume mensal do clube, o cadastro manual elimina segredos adicionais, chamadas externas e dependência de disponibilidade. [IGDB](https://api-docs.igdb.com/) · [RAWG](https://rawg.io/apidocs)

A Evolução 02 usa fetch para a IGDB e para o envio opcional pela Resend. Não adiciona SDKs ou pacotes. O cliente precisa de credenciais Twitch do tipo confidencial. A recuperação exige uma credencial Resend com permissão de envio e um remetente verificado.

Produção usa o domínio de envio dedicado `auth.clubedosgamers.marioserafim.com.br` no plano Free da Resend, com chave restrita ao envio nesse domínio. Os valores são instalados no Worker sob `RESEND_API_KEY` e `RECOVERY_FROM`. O dashboard confirmou a entrega simulada a `delivered@resend.dev`. [Preços da Resend](https://resend.com/pricing) · [Teste de entrega](https://resend.com/changelog/sending-test-emails)

Para liberar envio após a auditoria P2, confirme o plano e a franquia residual no painel Resend. Configure RECOVERY_FREE_VERIFIED_AT e RECOVERY_FREE_VERIFIED_UNTIL com a janela de até 24 horas e RECOVERY_DAILY_BUDGET e RECOVERY_PERIOD_BUDGET com orçamentos residuais conservadores, considerando outros consumidores. O servidor limita a reserva a 70 envios em 24 horas e 2.100 em 31 dias, sem reusar permissões de tentativas que falharam. Esses tetos não representam saldo confirmado. Se a prova expirar ou o contador falhar, o envio fica indisponível e o usuário pode recorrer à conta Google já vinculada ou à administração pelo canal habitual.


A Fase 02 carrega `qrcode.react` (ISC) ao apresentar a carteirinha e `jsqr` (Apache-2.0) ao abrir a câmera administrativa. A geração e a leitura são locais. Nenhum quadro da câmera sai do navegador.
