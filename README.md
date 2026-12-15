# Clube dos Gamers

Aplicação para um clube de amigos que experimenta um jogo retrô por mês. O repositório é público. Cadastro via Google entra como pendente. Feed, imagens, perfis e endereços de encontros exigem sessão e filiação ativa. Cadastros por senha ficam disponíveis somente no desenvolvimento local.

**Domínio oficial** `clubedosgamers.marioserafim.com.br`
**Repositório** [MarioSerafimCoder/clube-dos-gamers](https://github.com/MarioSerafimCoder/clube-dos-gamers)

## Executar localmente

Use Node 24 e pnpm 11. Na pasta do repositório, execute:

```sh
pnpm install --frozen-lockfile
pnpm run setup
pnpm build
pnpm dev
```

Abra `http://127.0.0.1:8787` e escolha **Criar conta**. Em um banco local novo preparado com `pnpm setup`, use o endereço fictício `admin@example.test` e uma senha de pelo menos 12 caracteres para cadastrar a conta administrativa de teste. As demais contas entram como pendentes. O setup opera apenas no D1 local. Também prepara as variáveis locais quando necessário e cria um jogo fictício e um ciclo do mês.

O build empacota a interface e o Worker em modo dry-run. O endereço oficial está reservado na configuração de exemplo. A aplicação está publicada no domínio oficial com Worker e D1 exclusivos.

## Entrega ao Sol

Comece pelos [contratos de API](docs/API.md), [tipos e validadores compartilhados](shared/contracts.ts) e [estado verificado](docs/STATE.md). A interface responsiva integra feed, jogos, votações, encontros, perfis, notificações e administração. O design segue o kit retrô fornecido, com Pixelify Sans e Inter auto-hospedadas.

```sh
pnpm typecheck
pnpm test
pnpm audit --prod
pnpm exec playwright install chromium
pnpm test:ui
```

A suíte executa o build e cria um D1 temporário separado do ambiente de desenvolvimento. O guia de [arquitetura](docs/ARCHITECTURE.md) cobre OAuth, infraestrutura e limites de custo.
# Estado da Evolução 05

A fila durável de progressão, o diagnóstico administrativo e a proteção do cache do service worker estão em homologação. Consulte [o estado](docs/STATE.md), [a arquitetura](docs/ARCHITECTURE.md) e [a matriz de permissões](docs/SECURITY_MATRIX.md) antes de publicar alterações.
