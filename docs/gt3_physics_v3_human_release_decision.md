# Decisão de liberação humana · fase 4.7.1

**Nível B bloqueado para solo e dois jogadores. Nível C não autorizado. V1 permanece como padrão.** O Nível A e os resultados favoráveis de telemetria e replay são os últimos relatados. Nesta fase eles não foram requalificados na V3.

| Requisito | Decisão | Fundamento |
|---|---|---|
| RAF p95 ≤ 16,700 ms | FAIL preservado | As medições V3 disponíveis excedem o limite. A página vazia também excedeu o limite nesta máquina. |
| Solo e multiplayer em tempo real | BLOCKED | Ausência da versão alvo, seu lançador, dependências isoladas e servidor. |
| Dirigibilidade mínima | BLOCKED | Eventos de teclado verificados sem veículo. Não há volta V3 com os novos perfis. |
| Corrida automatizada | BLOCKED nesta fase | PASS histórico com relógio controlado. Falta repetir em tempo real. |
| Segurança e acesso | BLOCKED | O encaminhamento e a árvore de execução do laboratório ainda exigem verificação. |
| Frenagem e pneus | FAIL e PARTIAL históricos | Frenagem experimental sem ABS com critérios mínimos. Risco de bloqueio, desvio em aderência assimétrica e distância em curva. Calibração externa preliminar. |
| Adversários | FAIL_EXCLUDED | Não participam da sessão experimental. |
| Dois computadores e aceitação humana | NOT_TESTED | Nenhum teste físico ou humano realizado. |

Não substituir o gate automaticamente, não habilitar o lançador, não promover a versão e não iniciar ML. Antes de reconsiderar, conferir o manifesto e a cópia de recuperação, confirmar os controles de isolamento e segurança, fechar as lacunas de dirigibilidade e corrida, repetir RAF autorizado, telemetria, replay, rollback e regressões na versão alvo. As reprovações históricas permanecem no registro. A decisão final de disponibilização depende de autorização.

[Estado e evidências](gt3_physics_v3_phase_4_7_1_evidence.json) · [Procedimento condicionado à liberação](gt3_physics_v3_private_access_guide.md)
