# Quick-grid · Physics V3 · Fase 4.7.1

**22/12/2026 · Qualificação parcial · acesso humano bloqueado.** A revisão indicada permite medir os controles e repetir regressões históricas. O laboratório integrado da campanha posterior não está no commit. Não houve reconstrução, alteração de dinâmica, promoção, publicação ou substituição do limite de RAF.

## Procedência e preservação

A pasta Quick-Grid abriu com Git sem commits em master, sem remoto, arquivos, alterações ou artefatos ignorados. O histórico do chat anterior apontava para `%USERPROFILE%\Documents\simulator`, ausente neste computador. O relatório anexado àquele chat foi recuperado em `previous-report.txt`. Esse texto registra que havia trabalho local ainda sem commit. Os dois endereços GitHub consultados apontam para a mesma ponta V3 publicada. Não foi encontrada cópia correspondente no Drive pesquisado.

A branch indicada pelo usuário, `codex/gt3-physics-v3-phase-4-1-0`, foi selecionada localmente em `643156c9f79281a1811e0a690c22eacae108622b`. O histórico recuperado não contém `61a82bd`. O único AGENTS.md e o PROJECT_STATE.md dessa revisão foram consultados. A pasta src/physics/v3 contém experiment.js, parameters.js, tire.js e vehicle.js. Há testes isolados, sem o lançador ou o servidor privado V3. A porta 5237 estava sem listener. A consulta de referências e o inventário estão em `refs.txt` e `preflight-branch.json`.

**Manifesto anterior indisponível.** O SHA-256 esperado de `docs/gt3_physics_v3_final_evidence.json` é `c219d970c517d93caa19a237b8889c3daeaefcd51f91f1c4118fc58869ae519c`. Não foi possível recalculá-lo. A ausência do arquivo não comprova divergência de hash. Os dez documentos alvo, o manifesto de continuidade original, backups, 1.551 itens de recuperação, 204 fontes/documentos e 344 artefatos citados no relato não puderam ser auditados. A continuidade desta rodada fica separada em `.harness/logs/phase-4-7-1/continuity.json`. A captura original de 7.538 ticks, replays Senna e Verstappen e dados brutos históricos indisponíveis permanecem BLOCKED.

## Resultado por frente

- [Ambiente e RAF](gt3_physics_v3_raf_environment_qualification.md). As nove janelas com foco confirmado deram p95 de 16,8 ms. O controle vazio não perdeu slots estimados. A contribuição ambiental é observável. Os resultados anteriores V3 de 16,920 ms solo e 16,780 ms por cliente, com 17,080 ms no controle antigo, continuam reprovados e separados. Não houve nova medição de V3 integrada.
- [WASD](gt3_physics_v3_human_like_input_validation.md). Nove sequências e 216 eventos válidos em página neutra. A dirigibilidade V3 não foi avaliada.
- [Dois jogadores](gt3_physics_v3_two_player_realtime_validation.md). A corrida histórica usou relógio controlado. A prova em tempo real e a verificação do servidor autoritativo, da física a 60 Hz, dos comandos a 30 Hz e da publicação a 20 Hz estão bloqueadas.
- [Acesso](gt3_physics_v3_private_access_guide.md). Procedimento documentado para LAN e redes distintas. O encaminhador, sua autenticação e seu encerramento ainda não foram validados.
- [Decisão](gt3_physics_v3_human_release_decision.md) e [evidências](gt3_physics_v3_phase_4_7_1_evidence.json). Preservados Nível A histórico, V1 padrão, reprovação da frenagem ampla e exclusão de adversários. A configuração experimental sem ABS não é uma simulação GT3 plenamente qualificada.

## Regressões de 643156c9

| Verificação | Evidência observada nesta rodada |
|---|---|
| Benchmark V1 | 20 solos e 20 pelotões. SHA-256 oficial idêntico `9a071fd91c54f59f3e9e1f151020b2e4a4c2a1b57e8067fe5a188310abdc7ac3` na saída com `--failures`. O diagnóstico `--plain` tem outro conteúdo e foi guardado separadamente. |
| GT3, instrumentação e física | 141/141 com os bytes originais do Git. Duas falhas de fingerprint na extração CRLF preservadas. Sem edição de testes, hashes ou aliases. Mais 19 verificações de IA GT3 histórica e sete de esteira. |
| Fundação V3 | 170 execuções históricas, quatro verificações numéricas positivas. Fingerprint `3180c68b2b4fc62454613099e274ee903f86d8915726e4de6c84bee893bfd762`. Duas reproduções Chrome de 240 ticks com mesmo digest. Digest diferente entre Node e Chrome, erro posicional final de 0 m. |
| Contratos, API e build | 426 verificações do gate ML2.2, incluindo 19 online, 10 controles, 13 autenticação, 9 online-auth e build. Outras 19 de contrato ML3.5 e 11 de captura ML3.6. Sem treinamento. |
| Navegador | Oito verificações DEV e uma no build estático. Matriz de 24 cenários e seis alternâncias, 36 criações, 36 descartes, zero gravações oficiais detectadas. Seis verificações de persistência, incluindo replay V2 após reload de 35.331 ticks e dez checkpoints. |

A matriz de navegador usou perfis descartáveis e interceptação local de arquivos. O preview validou o conteúdo de dist sem iniciar o serviço de preview. A grade espacial da versão posterior não foi tocada. Os 44.000 pontos não foram reexecutados. Não há nova qualificação física, avaliação de condutores ou modificação em produção. Não se somam contagens de suítes potencialmente sobrepostas.

## Segurança

O relatório anterior registrava quatro alertas na raiz, um crítico, e zero na instalação segregada à época. Nesta revisão o npm audit identificou **seis pacotes afetados**, dois críticos, três altos e um moderado. Os avisos, faixas e URLs constam de `audit.json`, com a árvore em `deps.txt`. As instalações históricas foram feitas a partir do lockfile, separadas do checkout e sem scripts de instalação.

| Caminho histórico | Risco e decisão |
|---|---|
| Vite 8.2.2 e PostCSS → source-map-js 1.2.1 | Crítico em Vite e alto em source-map-js. Não expor o servidor de desenvolvimento, middleware ou processamento de mapas ao convidado. |
| Express 5.2.1 → proxy-addr 2.0.7, body-parser 2.3.0 e qs 6.15.3 | Crítico na confiança de endereços sob condições específicas e riscos de indisponibilidade no tratamento de requisições. A árvore convencional usa JSON e configura confiança de proxy em produção. A aplicabilidade depende do caminho efetivo e da configuração. |
| ws 8.21.3 | Alerta alto sobre esgotamento de memória. O socket convencional usa a dependência. O limite de payload por si só não demonstra mitigação. |

Não há comprovação de que a instalação V3 resolva esses módulos ou de que os exclua. Para reabrir, verificar lockfile, resolução efetiva de cada importação e dependências transitivas do processo e do encaminhador. Recusar fallback para node_modules da raiz. Repetir auditoria e testes defensivos de conta, origem, cookies, expiração, taxa e isolamento. O firewall estava habilitado nos três perfis. Não houve modificação de regras. Nenhuma atualização indiscriminada ou garantia de segurança baseada em auditoria.

## Continuidade

Os ensaios usaram arquivos de `git -c core.autocrlf=false archive` da revisão acima. A primeira extração Windows converteu bytes de fontes para CRLF. A repetição em LF confirmou o fingerprint V2 `2b04ee9156f09f0fdbb048c258322932ceca9227153fb41f88df17de44fef2db`. O checkout foi criado com core.autocrlf desabilitado apenas neste Git para manter esses bytes.

O diretório `qualification/` inclui preflight de leitura, controle do desktop, observador de referência, adaptadores de testes locais, teclado, análise e gráfico. Em `.harness/logs/phase-4-7-1/` estão as séries originais, séries excluídas, capturas, traces filtrados, saída de testes e manifesto. Os arquivos ignorados devem acompanhar uma transferência privada. Para retomar, recuperar a árvore posterior completa com arquivos locais, testar a correspondência do manifesto e conferir os itens indexados antes de alterar o laboratório. Nenhum checkpoint Git novo foi necessário.
