# Próximas etapas do Clube dos Gamers

1. Validar a interface integrada em aparelhos físicos com Safari iOS e Chrome Android. Coordenar os campos de curtida e voto atuais com o backend, conforme docs/UX.md.
2. Acompanhar a entrega dos e-mails de recuperação e os testes em dispositivos físicos.
3. Acompanhar o consumo real após o início do uso. O plano Free, o domínio, o banco exclusivo e o login já foram verificados em produção.
4. Implementar concessão automática de conquistas e retrospectivas mensais/anuais sobre os dados históricos. Avaliar push após validar permissões, infraestrutura e custo.

## Evolução 02

As correções de curtida, voto, participação, armazenamento, catálogo e atualização seletiva foram implementadas. A recuperação por e-mail está habilitada com domínio dedicado na Resend. A primeira entrega para um integrante real ainda será acompanhada. O limitador de leituras do Worker elimina as escritas do contador no D1 para esse tráfego. Os testes em Safari/iOS e Chrome/Android físicos seguem como etapa de homologação.

## Evolução 04

Cache persistente para catálogo, fichas e imagens públicas da IGDB. Os dados pessoais têm consulta e invalidação próprias. O catálogo restaura filtros e páginas disponíveis e prepara uma página adicional em conexões 4G detectadas. As medições locais, a homologação e as limitações de acesso offline estão em [STATE.md](STATE.md).

## Evolução social retrô

- [x] A · Fundação. Conferir composição, edição, permanência, fallback do avatar e acessibilidade em três perfis de navegador. Registrar como as ações novas geram os eventos e como validar a migration sobre registros da versão anterior.
- [x] B · Gamificação. Homologar 50 conquistas com fatos objetivos, XP idempotente, 20 níveis, itens cosméticos e missões pessoais e coletivas delimitadas no fuso de Fortaleza.
- [x] C · Experiência pessoal. Homologar retomada do onboarding, diário com sessões editáveis e privacidade, listas ordenáveis e recomendações explicadas.
- [x] D · Experiência social. Homologar afinidade com consentimento e amostra suficiente, convites com permissões e Web Push opcional com preferências e horários silenciosos.
- [x] E · Memória e comunidade. Homologar retrospectivas baseadas em dados reais, galeria com mídia privada e calendário com exportação ICS.
- [x] F · Identidade e experiência. Homologar temas, transições, áudio e vibração opcionais e navegação mobile sem regressões.
- [x] G · Consolidação. Homologar flags e permissões administrativas, cotas, segurança, testes, benchmarks, recuperação do banco, publicação e verificação final.

- [ ] Homologar sessão de membro e entrega real de notificações, áudio e vibração em aparelhos físicos.

## Evolução 06 · UX/UI Experience

- [x] Priorizar o feed e manter jogo do mês e próximo encontro compactos.
- [x] Unificar navegação em Início, Jogos, Criar, Clube e Perfil; preservar rotas antigas.
- [x] Compactar catálogo, melhorar qualidade/proporção de capas e usar filtros avançados em bottom sheet.
- [x] Preservar o cartão compacto do perfil e uniformizar atalhos com ícones e alvos de toque adequados.
- [x] Centralizar encontros, calendário, memórias, votações, desafios e integrantes na área Clube.
- [x] Simplificar o compositor, oferecer ações rápidas, rascunho local e confirmação de descarte.
- [x] Agrupar e filtrar notificações, permitir leitura em lote e abrir destinos contextualizados.
- [x] Validar responsividade, acesso por teclado e fluxos com dados locais fictícios.
- [ ] Homologar teclado móvel e gestos de atualização em aparelhos físicos com Safari iOS e Chrome Android.

## Evolução 07 — Social & Game Feel

- [x] Fila persistente de celebrações com reserva entre sessões, reconhecimento após exibição e deduplicação.
- [x] Feed cronológico com atividades opt-in, preferência independente por categoria e IDs estáveis.
- [x] Cartões Jogando agora apenas para integrantes que aderiram.
- [x] Reações temáticas, salvamento, respostas encadeadas em um nível, menções e notificações contextuais.
- [x] Recomendações diretas ao feed e integração das atividades já existentes (listas, ciclos, missões, desafios e encontros).
- [x] Reaproveitar avatares, sprites e feedback audiovisual existentes; respeitar preferências de acessibilidade.
- [x] Cobrir com testes D1, contratos, regressões de feed, interfaces móveis, build e dry-run.
- [ ] Homologar área segura, teclado móvel, toque, áudio e vibração em aparelho físico.
- [x] Aplicar migration aditiva, publicar e verificar o domínio de produção.

## Estúdio de avatar

- [x] Criador dedicado com perfis v1/v2 compatíveis, kit artístico em atlas e oito personalidades; os antigos modelos pré-montados foram removidos.
- [ ] Homologar o encaixe e a navegação do kit em aparelhos físicos. O motor refinado e publicado, e suas [medidas de composição](AVATAR_STUDIO.md), já passaram pela revisão automatizada local.
