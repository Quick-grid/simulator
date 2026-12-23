# Multiplayer experimental · 4.7.2

## Escopo

Servidor Node autoritativo em loopback, física fixa de 60 Hz, comandos lógicos a 30 Hz e estados a 20 Hz, com publicação extra nas mudanças de fase. A contagem de três segundos usa tempo real. O servidor mede o tempo monotônico, acumula ticks devidos e executa até doze por chamada. Não altera o relógio. O cliente de navegador interpola os dois últimos estados em 50 ms. O servidor aceita sequências crescentes, até 12 ticks passados e 24 futuros, e neutraliza o comando depois de 15 ticks sem atualização.

A identidade inclui protocolo, revisão, fingerprint, calibração e pista. O cliente web exige os valores previamente fixados e o servidor verifica o hello. A configuração de uma ou duas voltas, clima e transmissão precisa coincidir na entrada da sala. Uma versão incompatível é encerrada. Não há fallback para V1. O caminho de V1 não conhece as salas V3.

## Corrida sem relógio controlado

Três contas diferentes, um solo e dois WebSockets em uma sala simultânea. Interlagos seco, uma volta, automático, sem bots. Comandos binários gravados previamente a cada dois ticks, enviados em lotes de até 18 ticks de antecedência. A prova exercita relógio, processamento, autoridade e publicação. Ela não mede reação humana nem equivale a entregar cada pacote exatamente a 30 Hz.

| Participante | Tick de chegada | Ticks cronometrados | Tempo | Validade |
|---|---:|---:|---:|---|
| Solo | 13.030 | 12.928 | 215,467 s | válida |
| P1 | 13.528 | 13.426 | 223,767 s | válida |
| P2 | 12.708 | 12.575 | 209,583 s | válida |

Decorreram 229,104 s incluindo a contagem e a verificação de término. P2 assumiu a liderança no tick 345 e terminou à frente. Os dois fluxos concordaram nas 4.510 comparações. As três sessões foram exportadas com incidente marcado, sem rejeições de comando ou contatos na prova principal. Uma colisão dirigida separada gerou um impacto por jogador no tick 117 e estados idênticos. Retorno ao lobby e encerramento confirmados. As suítes defensivas testaram reconexão com ticket novo, interrupção brusca em corrida, isolamento da sala solo concomitante e recusa de terceiro jogador. O prazo de reconexão é 30 s.

O p95 da física e da preparação/publicação dos estados foi respectivamente 0,105 e 0,223 ms no solo e 0,249 e 0,556 ms na dupla. A idade local p95 foi 1 ms e o intervalo de chegada p95 foi 63 ms. Nenhum acúmulo registrado acima de três ticks. O tempo de preparação inclui a chamada de envio e não equivale ao tempo de entrega.

## Sensibilidade a atraso e perda

| RTT nominal (ms) | Idade p95 na chegada (ms) | Idade p95 na consulta (ms) | Erro p95 de extrapolação (m) | Comparações sem divergência |
|---:|---:|---:|---:|---:|
| 0 | 16 | 78 | 0,059 | 110 |
| 30 | 32 | 94 | 0,071 | 112 |
| 60 | 48 | 95 | 0,052 | 109 |
| 100 | 63 | 123 | 0,052 | 112 |
| 150 | 94 | 155 | 0,067 | 110 |

Cada perfil usa 120 oportunidades de comando e um atraso de meio RTT mais uma senoide de amplitude 10 ms, truncado em zero. Uma em cada 20 entradas e uma em cada 20 observações de saída são omitidas. O teste mantém o fluxo íntegro em paralelo para comparar os ticks iguais. Os números de comparação se referem ao fluxo íntegro. A perda é lógica, não perda TCP real. A idade usa o mesmo relógio local. Todos ficaram abaixo de 300 ms. O erro compara a pose recebida com avanço retilíneo desde a última entrega, não deslocamento medido em pixels. A latência percebida por pessoas permanece desconhecida. Foram segmentos curtos em loopback, sem prova de WAN, congestionamento prolongado ou relógios de máquinas distintas.

## Telemetria e replay

Exportação individual antes da primeira volta validada nos dois navegadores e no solo. Os arquivos incluem identidade, posição, velocidade, comandos brutos e resolvidos, esterço, rpm, marcha, torque, slip, deriva, guinada, forças, cargas, material e escorregamento por roda no último subpasso, freio, TC, saídas, impactos, marcas e voltas. O cliente acrescenta RTT de ping, variação do intervalo e erro de extrapolação por estado. A exportação de servidor sozinha não contém as métricas coletadas no cliente. As poses do outro carro permitem o replay visual. A reprodução física independente usou os comandos dos dois arquivos e comparou exatamente 13.030 + 26.236 registros, incluindo identidade e hashes de sessão.

A primeira tentativa de replay com a câmera original terminou cedo quando o timestamp do RAF antecedeu o clique. O índice inicial foi limitado ao quadro zero. Repetições confirmaram pausa, replay e reinício. A corrida completa com duas páginas Chrome usou um controlador de teste no envio de comandos e o mesmo servidor. O resultado de pista coincidiu com os clientes Node. Nenhum participante humano ou segundo equipamento físico participou. Consultar [acesso privado](gt3_physics_v3_private_access_guide.md) e [segurança](gt3_physics_v3_security_requalification.md).
