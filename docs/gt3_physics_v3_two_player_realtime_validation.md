# Corrida privada em tempo real

**Nova execução bloqueada. Dois computadores físicos não testados.** O servidor autoritativo, a interface experimental, o lançador e o encaminhador da versão alvo não estavam no checkout. A revisão histórica disponível não implementa essa integração. O multiplayer convencional foi mantido fora da prova V3.

## Evidência anterior

O relatório final anterior informa uma corrida com relógio controlado entre dois contextos do Chrome no mesmo computador, contas independentes e WebSockets reais. Houve 9.948 ticks sincronizados, 4.974 comandos por cliente, duas voltas válidas, chegadas nos ticks 9.897 e 9.948 e zero divergências nos estados comparados. Colisão, retorno ao lobby, desconexão e reconexão foram relatados. As ultrapassagens foram observadas em perfis de rede simulados. A interface em tempo real foi exercitada separadamente. Esses dados não demonstram uma corrida integral em tempo real.

## Roteiro de repetição

| Etapa | Evidência exigida na versão alvo | 4.7.1 |
|---|---|---|
| Admissão | Duas contas e armazenamentos independentes, credenciais temporárias, código de sala, terceiro cliente recusado, mesma identidade V3 | BLOCKED |
| Largada | Prontidão de ambos, contagem regressiva e início único no servidor com relógio real | BLOCKED |
| Prova | WASD simultâneo, contato, ultrapassagem, classificação, setores e validade de voltas, chegada de ambos e retorno ao lobby | BLOCKED |
| Transporte | Sequências de entrada, timestamps monotônicos e ticks, RTT, jitter, bytes, custo de serialização, estados comparados no mesmo tick | BLOCKED |
| Interrupção | Desconectar e reconectar sem duplicar piloto ou perder autoridade. Verificar saída voluntária e expiração em sessão separada | BLOCKED |
| Encerramento | JSON P1 e P2, replay individual e conferência dos resultados, encerramento da sala e recusa de reentrada | BLOCKED |

Não avançar ticks por automação. Registrar tempo real e tempo simulado de ponta a ponta, perdas de foco, lacunas e quantidade de comparações efetivas. Separar dados de interrupção da prova contínua. Uma corrida completa local com dois clientes não certifica dois computadores físicos.

[Procedimento de conexão e exportação](gt3_physics_v3_private_access_guide.md)
