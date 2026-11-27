# Estado do Clube dos Gamers

O backend e uma interface inicial funcionam localmente em Workers/D1. A instalação cria dados fictícios e um convite administrativo temporário. As rotas estão em API.md e os corpos compartilhados em shared/contracts.ts. Apenas o código e a documentação são destinados ao GitHub público.

Verificação realizada em Windows com Node 24: build Vite, empacotamento Wrangler dry-run, TypeScript estrito, aplicação de migrations em D1 local, suíte de integração em workerd com banco efêmero e auditoria das dependências de produção. A suíte exercita cadastro, negação de acesso, CSRF, aprovação, bloqueio, logout, mídia privada, moderação, votação, jogos, encontros, perfis e notificações. O comando pnpm test reconstrói o bundle usado nos testes.

Pendente de validação externa: consentimento e callback reais do Google, entrega de e-mail e implantação no domínio oficial. O login social é opcional. Recuperação por e-mail depende de um serviço gratuito compatível. A suíte local não mede o orçamento de CPU de produção nem o uso total da conta Cloudflare.
