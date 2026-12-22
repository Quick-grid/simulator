# Acesso privado após liberação do Nível B

**BLOQUEADO · serviço desligado.** O endereço planejado é `http://127.0.0.1:5237/` nos dois computadores. Cada endereço aponta para a própria máquina. No segundo computador a conexão só chegará ao anfitrião se houver um encaminhamento privado autenticado ativo. O relatório anterior descreve esse mecanismo, mas o encaminhador, a autenticação e a revogação ainda precisam ser inspecionados.

## Pré-requisitos de operação

- Revalidar o manifesto, o lançador e o bloqueio por padrão. Confirmar instalação segregada, versão experimental e mesmo fingerprint nos dois clientes e no servidor. Não iniciar o lançador antes da autorização.
- Manter o laboratório em loopback. Na mesma LAN, usar o encaminhador autenticado entre os endereços privados dos dois equipamentos. Em redes distintas, usar um canal privado autenticado com acesso restrito aos dois dispositivos e prazo limitado. Não publicar o serviço via roteador, domínio público, Vite ou regra geral de firewall.
- Exigir identificação do anfitrião e do convidado, credencial individual revogável, expiração e criptografia entre máquinas. Encaminhar HTTP e upgrade WebSocket juntos. Usar a origem local prevista. Recusar origens divergentes ou ausentes, ticket reutilizado ou vencido, acesso a outra sala, terceiro jogador e cliente V1. Verificar limites por conexão e conta, inclusive quando o túnel apresenta todos os clientes como loopback.
- Conferir cookies exclusivos do laboratório, escopo e validade, proteção contra acesso por script e política SameSite. Validar a política Secure no navegador e transporte escolhidos. Não registrar segredos ou códigos em evidências. O código da sala não substitui a autenticação do canal.

## Corrida proposta

1. Depois da autorização e da verificação do canal, cada participante abre o endereço local. O anfitrião seleciona **Physics V3 — Multiplayer Experimental**, cria uma conta temporária e escolhe **Criar sala**.
2. Usar Interlagos, seco, transmissão automática, WASD, duas pessoas e zero adversários. Habilitar telemetria, incidentes e replay. Desativar recordes oficiais e treinamento. Manter a configuração experimental sem ABS. Molhado e manual ficam para sessões posteriores.
3. O anfitrião compartilha o código por canal privado. O convidado usa uma segunda conta, confere pista, clima e voltas e seleciona **Entrar com código**. Ambos selecionam **Estou pronto**. O anfitrião inicia após a confirmação dos dois.
4. Cada participante usa **Marcar incidente** quando necessário e **Exportar sessão** antes de iniciar outra sessão, inclusive em caso de abandono. Guardar dois JSON distintos, identificados localmente por P1 e P2, sem sobrescrever o outro. Conferir replay, identificador da sessão, piloto, fingerprint e duração de cada arquivo. Preservar os originais com SHA-256.
5. Voltar ao lobby, fechar a sala, encerrar o serviço e o encaminhamento, revogar permissões temporárias e verificar que a porta fechou nos dois equipamentos. Confirmar que a sessão anterior não permite reconexão.

Os nomes dos controles vêm do relatório da campanha anterior. Nenhum túnel, conta ou regra de rede foi criado nesta fase.
