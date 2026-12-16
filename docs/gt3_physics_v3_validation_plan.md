# Physics V3 · Plano de validação da fundação

## Critérios definidos antes da execução

O tick e a fita externa permanecem em 60 Hz. O primeiro núcleo usa quatro subpassos. As execuções de resolução 4, 8, 16 e 32 usam os mesmos estados, comandos, geometria e unidades. A de 32 serve de comparador de discretização. Nenhuma trajetória V1/V2 é usada como alvo da V3.

| Grupo | Ensaios e medidas | Critério interno |
|---|---|---|
| Invariantes | Repouso, equilíbrio de carga, simetria de forças, limite elíptico, contato passivo, rolamento livre, força e impulso | Repouso exato em piso plano. Carga total em erro absoluto até 10⁻⁸ N. Uso da elipse até 1 + 10⁻¹². Energia de contato e de rolamento livre sem incremento superior a 10⁻⁷ J por subpasso. Soma dos impulsos fecha a quantidade de movimento com erro até 10⁻⁸ N·s |
| Linha reta | Aceleração 0–100 e 0–200 km/h, parada de 160 km/h, terminal após 90 s, soltura sem freio-motor | Em asfalto seco, 0–100 entre 3 e 12 s, 0–200 em até 27 s, parada entre 45 e 150 m, envelope terminal entre 220 e 290 km/h com aceleração média absoluta final de até 0,1 m/s². Bandas amplas para detectar erro de escala no protótipo |
| Curva e recuperação | Raio de 70 m, step steer, reversão, trail braking, aceleração em curva, entrada de deriva, demanda dianteira e traseira, recuperação ativa | Sinal de yaw e de força conforme convenção. Deriva, aceleração lateral e utilização registradas. Contraesterço explícito deve reduzir |β| em pelo menos metade após a perturbação no ensaio definido |
| Superfície e baixa velocidade | Faixa asfalto–zebra–grama, frenagem com lados em materiais distintos, segunda condição de velocidade e cruzamento molhado | Materiais e forças coerentes por roda. Pelo menos um intervalo com lados em pisos distintos. Ausência de NaN, explosão ou geração positiva de energia nos ensaios passivos |
| Convergência | RMS de trajetória contra 32 subpassos em rolamento, esterço, reversão, aceleração em curva e travessia passiva, com erro de rumo e yaw rate informados | Média dos RMS decrescente em 4 → 8 → 16. Nenhum RMS máximo do grupo a 4 subpassos superior a 1 m. Informar também os casos com cruzamentos, freio e piso dividido, com erro e regime de saturação |
| Determinismo | Mesmo estado, fita e ambiente em Node e numa sessão Chrome isolada. Digest de fontes e calibração | Estado e observações exatamente repetíveis dentro de cada ambiente. Comparação entre ambientes é evidência separada |
| Performance | Distribuição p50/p95 offline para 1, 10 e 20 carros com 4 subpassos. Reta uniforme e pista com consulta real por roda, medição de alocação fora da janela de tempo | Orçamento diagnóstico p95 de 1 ms para 10 carros e 4 ms para 20 carros no Node local, sem renderização ou IA. O gate integrado de 16,7 ms continua pendente para a V3 |

O protocolo executa um conjunto fixo em seco e molhado e três repetições por tamanho de grid no benchmark. O piloto de círculo usa comandos simples de velocidade e curvatura no harness. O mesmo comando em malha aberta também é exportado para V2 quando as condições iniciais são compatíveis. A V1 é comparada em trajetórias headless equivalentes onde seu adaptador oferece a mesma condição, com as demais evidências históricas identificadas à parte. A V3 conserva a mesma configuração em toda a campanha. A avaliação física externa é preliminar e nenhuma sessão humana faz parte desta fase.

## Evidências e critérios de saída

- Trajetórias a 60 Hz e resumo em JSON com velocidades, distância, rumo, yaw rate, deriva, aceleração, forças normalizadas, eixos e material de cada roda. Perfis de erro e orçamento ficam no relatório da fase.
- A regressão histórica reexecuta as suítes V2 e V1, o replay humano original, teclado, solo, pelotão, persistência, contratos e build. Os hashes de referência ficam separados da identidade V3.
- Uma futura integração requer qualificação de estabilidade sob frenagem e transições, validação de instrumento no navegador, desempenho integrado e aprovação humana explícita. Esta fase entrega a decisão arquitetural e um núcleo verificável por ensaios, ou documenta o critério reprovado.
