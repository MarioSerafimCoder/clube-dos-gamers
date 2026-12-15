# Android do Clube dos Gamers

O pacote `br.com.marioserafim.clubedosgamers` abre somente a URL inicial oficial `https://clubedosgamers.marioserafim.com.br/`. Usa Trusted Web Activity com Android Browser Helper 2.5.0 e um navegador compatível instalado. O navegador mantém a sessão, autenticação Google, uploads, service worker e permissões do site. Android mínimo 6, SDK alvo 35, versão inicial 1.0.0.

A associação pública `/.well-known/assetlinks.json` precisa corresponder ao certificado do APK e estar publicada no domínio HTTPS. Antes dessa publicação, o navegador pode mostrar sua barra de endereço. Instalar o pacote exige a confirmação do Android para a origem do download. A instalação não concede acesso ao clube, que continua exigindo sessão e membro ativo.

## Compilação local

Instale JDK 17 em `.local/android-tools/jdk/`, Gradle 8.11.1 em `.local/android-tools/gradle/` e o Android SDK em `.local/android-tools/sdk/`, com plataforma android-35 e build-tools 35.0.0. As pastas JDK e Gradle contêm o diretório extraído da distribuição. As licenças do SDK são gerenciadas pelo sdkmanager.

Execute **pwsh -File scripts/build-android.ps1 -Mode VerifyPublished** para conferir pacote, certificado, versão e SHA-256 do APK atual contra o domínio oficial.

Para uma atualização nativa, aumente **versionCode** e altere **versionName** em android/app/build.gradle. Execute **pwsh -File scripts/build-android.ps1 -BackupDirectory CAMINHO** com a chave original e a senha em .local/android-signing/. Aponte CAMINHO para o diretório protegido fora do repositório que contém a cópia desse par. O operador confirma a proteção e a disponibilidade do backup. O script verifica a correspondência da cópia, a assinatura, o pacote, a versão e o SHA-256 do candidato. O modo **InitializeSigning** serve para uma distribuição inédita sem APK, associação ou material local. Se a chave de atualização estiver ausente, restaure a original.

Após validar o candidato em .local/android-release/, distribua-o em public/downloads/clube-dos-gamers.apk com a associação vigente. Compare o hash entregue com o do candidato. Mantenha a chave e a senha fora do Git e do CI público. Uma publicação exclusiva do site reutiliza o APK versionado.

Na Experiência V2, o link **Baixar app Android** fica no diálogo **Configurações do perfil**, acessível pelo ícone de engrenagem. O link aparece em navegadores Android fora do modo instalado.

## Custo e recursos

Compilação e assinatura locais, sem conta de loja, serviço novo ou dependência faturável. O APK abre a aplicação existente e reutiliza suas rotas, autorização e limites. Não adiciona consultas, sincronização, métricas ou serviço de push próprio. O download usa os Static Assets existentes e transfere o tamanho do pacote uma vez por download. O uso do site continua consumindo as franquias compartilhadas já definidas em ZERO_COST_POLICY.md. Publicação e verificação das franquias de produção pertencem à etapa de deploy.

## Verificação

Validar assembleRelease, Android lint, assinatura por apksigner e manifesto empacotado. Login, upload, links externos, botão Voltar, notificações e abertura sem barra exigem homologação em Android físico com navegador compatível e associação publicada. Esses fluxos não foram homologados em aparelho físico nesta etapa.

## Pacote inicial de 02/12/2026

APK de release com 423.495 bytes. SHA-256 do arquivo `5D3C396734711ABAEBB6B95A8EC2E9E31F284E64529BB382269BE1566EFC1C12`. Certificado SHA-256 `D1:7B:7D:A6:36:B2:25:20:50:1C:8A:09:3A:57:56:D6:B3:49:F1:2B:17:D9:8D:EB:B9:DF:15:E9:24:C3:49:7C`.

Passaram assembleRelease, lintRelease (zero erros, dois avisos sobre versão de dependência e regras de backup), apksigner e inspeção do manifesto. O aplicativo solicita somente INTERNET. O wrapper não armazena os dados web em processo próprio. Android Browser Helper 2.5.0 foi fixado por compatibilidade com o SDK 35. Os metadados META-INF geram avisos de cobertura da assinatura JAR, enquanto a verificação completa do APK é aprovada.

A aplicação web passou pnpm typecheck e pnpm test (38 testes). O teste em Chromium Android emulado verificou o botão no perfil, download com MIME de APK e assinatura ZIP, além do JSON público de associação. O pacote e a associação foram preparados no Git para publicação posterior.

Referências de implementação — [Trusted Web Activities](https://developer.android.com/develop/ui/views/layout/webapps/guide-trusted-web-activities-version2) e [OAuth em navegadores seguros](https://developers.google.com/identity/protocols/oauth2/policies).

A regressão adicional em WebKit/iPhone emulado falhou na verificação anterior do retorno à home, que esperava scrollY 220 e observou 165. A falha ocorre antes do trecho novo de download no perfil. O APK não foi homologado por esse teste, que também não executa Android nativo. A checagem de instalação/download aprovada foi a de Chromium Android emulado.
