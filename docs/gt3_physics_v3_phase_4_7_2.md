# Quick-grid · Physics V3 · fase 4.7.2

**22/12/2026 · Nível A operacional para automação. Nível B bloqueado para solo e dupla. Nível C sem autorização. V1 padrão.**

A [recuperação](gt3_physics_v3_recovery_inventory.md) foi parcial. A base exata 643156c9 e os 129 arquivos verificados da campanha local foram preservados. A cópia extraída do arquivo de recuperação passou em qualification/verify.mjs. A versão posterior a 4.1.0 e o manifesto histórico não foram encontrados. O [conjunto reconstruído](gt3_physics_v3_reconstruction_report.md) tem identidade própria, sem equivalência reivindicada com a versão antiga. O escopo da cópia remota é código, testes e relatórios sanitizados. Evidências brutas, arquivos pessoais, sessões e logs permanecem locais.

## Decisão

- [Integração](gt3_physics_v3_integrated_requalification.md) com motor, câmbio, diferencial, pneus, TC, aero, freio, WASD e contatos. A frenagem sem ABS reprovou em asfalto/grama nos dois climas. Pneus parciais. Voltas válidas nos três tetos secos sem atraso adicional. Os três testes atrasados e as duas recuperações de derrapagem forte falharam.
- [Multiplayer](gt3_physics_v3_multiplayer_requalification.md) com corrida em tempo real, ultrapassagem, chegada, classificação e retorno ao lobby. Replay físico exato em 39.266 registros. Os modos disponíveis são exclusivos da automação. A interface reutiliza os elementos visuais originais, inclusive o semáforo de largada, sem alterar V1 ou V2.
- [Desempenho](gt3_physics_v3_performance_protocol_review.md) com p95 de 16,8 ms em todas as condições para o limite obrigatório de 16,7 ms. Proposta complementar mantida como diagnóstico. A repetição da prova integral em Chrome, iniciada ainda na contagem após estabilizar o foco, teve 13.637 intervalos com p50/p95/p99/máximo de 16,7/16,8/16,8/17,2 ms, callback p95 de 0,9 ms, zero perdas estimadas e zero long tasks. Cada bloco de 60 s e o trecho final tiveram p95 de 16,8 ms. Foram duas páginas no mesmo computador, medindo P1 em primeiro plano. O solo integral foi cronometrado em Node.
- [Segurança](gt3_physics_v3_security_requalification.md) com testes locais aprovados e [acesso privado](gt3_physics_v3_private_access_guide.md) bloqueado entre computadores. Sem porta pública, túnel ativo, deploy ou teste humano. A [decisão formal](gt3_physics_v3_human_release_decision.md) mantém o serviço humano desligado.

## Regressões da base

Execução em cópia temporária dos arquivos Git de 643156c9 com instalação pelo lockfile, sem scripts de instalação. Sem diferenças na árvore convencional em src, scripts, server, public, index ou manifests de dependências. Não somar as contagens de suítes sobrepostas.

| Verificação | Resultado |
|---|---|
| V1, 20 solos e 20 pelotões | Hash oficial 9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3 |
| Física, instrumentação, V2, V3 | 141/141, mais 19 de IA GT3 e 7 de esteira |
| Fundação V3 | 170 simulações, convergência, envelope reto, recuperação e contraste de aderência positivos. Fingerprint 3180c68b2b4fc62454613099e274ee903f86d8915726e4de6c84bee893bfd762 |
| ML2.2, controles, online, API, autenticação e build | 426 verificações, incluindo 19 de online, 10 de controles, 13 de autenticação e 9 de online-auth |
| ML3.5 e ML3.6 | 19 verificações de contrato e 11 de captura, sem treinamento |
| Preview estático e corrida rápida | 1 de produção e 8 DEV. Quatro timeouts no início da V2 em execuções concorrentes, com tela pausada observada. Passou com diagnóstico e depois com o roteiro original em execução separada. Não se conclui a causa da pausa. |
| Matriz e persistência | 24 cenários, 6 alternâncias, 36 criações e descartes, zero gravações oficiais. Seis verificações de persistência, incluindo replay após reload de 35.331 ticks, dez checkpoints e rollback para V1 |
| Laboratório | 15 testes Node aprovados, além das baterias de pista, rede, telemetria e navegador. Falhas físicas e de RAF preservadas. |

Os testes de navegador convencionais interceptaram arquivos locais e o build dist, sem expor Vite. A captura antiga de 7.538 ticks, replays históricos ausentes, arquivos brutos da outra máquina e campanhas completas dependentes desses dados continuam indisponíveis. O teste de duas máquinas, revogação real do túnel e a aceitação humana não foram realizados.

## Reprodução e continuidade

A partir da raiz, usar checkout LF, Node 24 e instalação isolada com `npm ci --prefix lab-v3 --ignore-scripts`. Executar `npm test --prefix lab-v3` e `node lab-v3/test/verify.mjs`. O verificador confere os hashes publicados e invariantes do resumo. Não substitui os dados privados.

Para repetir, usar pastas locais novas em .harness/logs e executar os scripts de lab-v3/test. handling.mjs e realtime.mjs recebem cada um uma pasta existente vazia. replay.mjs recebe a pasta preenchida por realtime.mjs. cost.mjs, recovery.mjs e network.mjs recebem caminhos JSON. O parâmetro --reference em cost.mjs seleciona a consulta anterior. desktop.ps1 usa -Ref para a raiz, -Out para nova pasta, Chrome instalado e Playwright de teste. -Endurance executa a corrida integral. analyze.mjs recebe a raiz de resultados e os nomes das pastas na ordem de coleta. Para esta campanha, visual, repeat, confirmed, long e long2. A exclusão da primeira rodada V3 em visual corresponde à versão inicial do conta-giros.

A [evidência pública](gt3_physics_v3_phase_4_7_2_evidence.json) contém os estados, medidas e hashes. O inventário privado em .harness/logs/phase-4-7-2/continuity.json vincula os checkpoints e arquivos locais. O commit final de documentação sucede a revisão do runtime usada no manifesto. A próxima decisão depende de resolver a frenagem assimétrica, verificar a dirigibilidade atrasada e cumprir o gate de RAF, seguida de requalificação de transporte e segurança. Sem merge, mudança de produção ou treinamento.

```text
V3_SOURCE_RECOVERY=PARTIAL
V3_RECONSTRUCTION=PARTIAL
V3_ENGINE=PASS
V3_TRANSMISSION=PASS
V3_GEAR_SHIFT=PASS
V3_DIFFERENTIAL=PASS
V3_AERODYNAMICS=PASS
V3_TIRE_DYNAMICS=PARTIAL
V3_TRACTION_CONTROL=PASS
V3_BRAKE_QUALIFICATION=FAIL
V3_EXPERIMENTAL_BRAKING=FAIL
V3_INTEGRATED_PHYSICS=FAIL
V3_DETERMINISM=PASS
V3_OFFLINE_PERFORMANCE=PASS
V3_HISTORICAL_RAF_GATE=FAIL
V3_COMPLEMENTARY_PERFORMANCE_PROTOCOL=PROPOSED
V3_COMPLEMENTARY_PERFORMANCE_GATE=NOT_AUTHORIZED
V3_HUMAN_LIKE_INPUT_VALIDATION=PASS
V3_SOLO_RUNTIME=AVAILABLE
V3_MULTIPLAYER_RUNTIME=AVAILABLE
V3_REALTIME_MULTIPLAYER=PASS
V3_NETWORK_SYNCHRONIZATION=PASS
V3_SECURITY=BLOCKED
V3_TWO_PHYSICAL_COMPUTERS=NOT_TESTED
V3_PRIVATE_ACCESS=BLOCKED
V3_TELEMETRY=PASS
V3_REPLAY=PASS
V3_REMOTE_BACKUP=COMPLETE
V3_LEVEL_A=PASS
V3_LEVEL_B=BLOCKED
V3_LEVEL_C=NOT_AUTHORIZED
V3_HUMAN_ACCEPTANCE=NOT_TESTED
READY_FOR_SOLO_HUMAN_TEST=NO
READY_FOR_TWO_PLAYER_HUMAN_TEST=NO
READY_FOR_PROMOTION_REVIEW=NO
DEFAULT_PHYSICS=V1
```
