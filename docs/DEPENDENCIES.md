# Auditoria e reaproveitamento

Em 23/12/2026, a verificação local do lockfile com `pnpm audit:deps` confirmou zero ocorrências moderadas, altas ou críticas. A auditoria completa sinalizou GHSA-fchq-xxfc-3c5m (baixa), específica do adaptador AWS Lambda do Hono. O Clube usa `app.fetch` no Cloudflare Workers e não importa esse adaptador. Atualizar Hono na próxima rodada isolada, após validar as políticas de instalação e regressões. O CI usa `pnpm lint` para sintaxe JavaScript e `pnpm audit:deps` como gate de severidade alta, além de typecheck. Nenhum pacote ou serviço novo.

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

Em 23/12/2026, a consulta ao painel confirmou margem para a reserva conservadora de dez envios em 24 horas e cem em 31 dias. O excedente pago estava desabilitado e o domínio dedicado estava verificado. A prova permanece limitada a 24 horas. [Limites oficiais da Resend](https://resend.com/features/email-api).


A Fase 02 carrega `qrcode.react` (ISC) ao apresentar a carteirinha e `jsqr` (Apache-2.0) ao abrir a câmera administrativa. A geração e a leitura são locais. Nenhum quadro da câmera sai do navegador.

## Exceções e revisão de versões

A revisão P3 manteve as versões de execução. Os tipos de Node 24 declaram o ambiente local de teste e CI.

| Controle | Motivo | Validação e critério de remoção |
| --- | --- | --- |
| Better Auth 1.7.28 exato | A combinação de sessão, OAuth verificado, recuperação e adaptador D1 é sensível a mudanças. | Exercitar cadastro pendente, vínculo Google, recuperação e saída em atualização isolada. Revisar o pin após confirmar os contratos suportados. |
| Wrangler 4.169.0 e workers-types 5.20261127.1 | Combinação homologada para build, bindings, D1 e CLI da aplicação. | Rodar build e dry-run, migrations locais e integração antes de trocar. |
| Miniflare 5.20261127.0-beta, workerd 1.20261127.1, cinco binários da mesma revisão e workers-utils 0.58.0 | Compatibilidade do simulador com Wrangler e o runtime em Windows, macOS e Linux. | Remover cada exceção de idade quando a versão cumprir o prazo normal ou sair da combinação. Substituir a beta por estável compatível após build, integração D1, simulação e Chromium. |
| Override Miniflare → ws 8.23.0 | Versão corrigida para a vulnerabilidade documentada acima. | Retirar quando a resolução nativa do Miniflare selecionar uma versão corrigida e a integração local passar. |
| Scripts de instalação de esbuild e workerd permitidos, sharp bloqueado | Os dois primeiros preparam binários usados pelo build e simulador. A aplicação dispensa o build nativo de sharp. | Validar instalação com lockfile, build e testes. Retirar permissões de pacotes que deixarem de exigir a etapa. |
| pnpm 11.25.0 e Node 24 no CI | Alinhamento com o lockfile e o ambiente local. | Aprovar instalação congelada, tipos, build e Playwright antes de substituir. |

Revisar ferramentas em mudança isolada. As verificações de rotina usam o lockfile congelado. O CI usa runners Linux padrão apenas no repositório público e mantém a matriz completa sob demanda. [Cobrança do GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
