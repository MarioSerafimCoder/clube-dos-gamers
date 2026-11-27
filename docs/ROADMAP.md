# Próximas etapas do Clube dos Gamers

1. Validar a interface integrada em aparelhos físicos com Safari iOS e Chrome Android. Coordenar os campos de curtida e voto atuais com o backend, conforme docs/UX.md.
2. Configurar OAuth Google e validar retorno e convite com uma conta de teste. Avaliar envio gratuito antes de oferecer recuperação de senha.
3. Acompanhar o consumo real após o início do uso. O plano Free, o domínio, o banco exclusivo e o login já foram verificados em produção.
4. Implementar concessão automática de conquistas e retrospectivas mensais/anuais sobre os dados históricos. Avaliar push após validar permissões, infraestrutura e custo.

## Evolução 02

As correções de curtida, voto, participação, armazenamento, catálogo e atualização seletiva foram implementadas. A recuperação por e-mail depende da homologação do remetente e da credencial. A redução das escritas de rate limiting por leitura e os testes em Safari/iOS e Chrome/Android reais ficam como itens de acompanhamento.
