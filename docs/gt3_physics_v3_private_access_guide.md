# Acesso privado · 4.7.2

**Bloqueado para humanos.** O servidor não inicia pelo comando comum. A validação automatizada usa portas temporárias em loopback. O endereço previsto depois da liberação é http://127.0.0.1:5237/ nos dois computadores. Hoje não há sala ou convite disponível. Não há motivo para alterar o roteador ou o firewall.

## Preparação feita

O auxiliar [Connect-Private.ps1](../lab-v3/Connect-Private.ps1) recusa a operação enquanto o relatório indicar bloqueio. O modo de verificação local aceita um IPv4 privado da LAN ou de uma VPN autenticada e conta restrita. Foram testados endereços privados de LAN e de rede sobreposta e a rejeição de um endereço de documentação fora das faixas. A verificação não abre o túnel. O serviço SSH do anfitrião não estava ativo na inspeção. Nenhuma conta de sistema, regra de rede, chave ou configuração de confiança foi criada.

## Procedimento após nova decisão de liberação

1. O responsável técnico deverá validar o lançador, a revisão e os arquivos em ambas as máquinas. Iniciar somente em 127.0.0.1 na porta prevista, com convites independentes e descartáveis. Conferir o encerramento automático e o processo de revogação. Nunca usar o servidor Vite como transporte.
2. Na mesma LAN, usar o endereço privado do anfitrião. Em redes diferentes, primeiro estabelecer uma VPN privada autenticada com política que permita apenas os dois equipamentos. Não usar endereço público. Limitar a conta SSH ao encaminhamento para o serviço de loopback, sem shell, agente, PTY ou outros destinos. Pré-validar a chave do anfitrião por outro canal e instalar uma chave individual revogável.
3. No segundo computador, iniciar o auxiliar e informar o endereço e a conta restrita. A conexão local de 5237 ao loopback de mesmo número no anfitrião transporta HTTP e upgrade WS. O auxiliar exige chave conhecida e autenticação não interativa. Sem o túnel, localhost no segundo computador só alcança a própria máquina.
4. O anfitrião entrega um convite por participante em canal privado, dentro da validade de 120 s. Cada navegador abre seu próprio convite em perfil isolado. Escolher Interlagos, seco, automático, uma volta, sem bots. O anfitrião usa **Criar sala** e envia o código de sala em privado. O convidado escolhe os mesmos parâmetros e **Entrar com código**. Ambos usam **Estou pronto**. O anfitrião inicia a contagem.
5. WASD controla direção e pedais. Q/E comandam redução e subida no modo manual. Marcar incidentes e exportar em cada computador antes de sair ou reiniciar, mesmo sem volta válida. O JSON pode conter dados de identificação temporária. Guardar separadamente, sem publicação ou treinamento. No solo, pausar antes de rever o replay.
6. Retornar ao lobby, encerrar a sala, fechar o processo local e o encaminhamento, revogar as chaves temporárias e verificar que não há listener ou reconexão. Sem aprovação e ensaio dos controles de segurança, manter o serviço desligado.

<details><summary>Registro anterior da fase 4.7.1</summary>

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

</details>
