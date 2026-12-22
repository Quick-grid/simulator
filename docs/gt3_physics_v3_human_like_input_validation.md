# Entradas binárias e dirigibilidade

**Dirigibilidade V3 · BLOCKED.** A revisão instalada no diretório temporário não contém o laboratório solicitado. O ensaio executado mede o transporte de eventos em uma página neutra do Chrome. Nenhuma volta ou manobra veicular pode ser inferida dele. A referência anterior de até 21,3 transições/s permanece uma observação do piloto automatizado.

## Ensaio reproduzível

`qualification/keyboard.mjs` aciona `keyboard.down` e `keyboard.up` do Playwright em Chrome visível. A página registra tempo monotônico, código físico, foco, visibilidade, repetição e `isTrusted`. O sinal de início é agendado por RAF. O atraso programado começa depois da resposta do navegador. O tempo registrado inclui o transporte e não mede reação humana ou a chegada de fótons ao monitor.

Cada sequência contém quatro pulsos de W de 60, 140, 240 e 800 ms e quatro de S de 70, 170, 270 e 600 ms. Os primeiros pulsos têm espaçamento de 320 ms. As teclas A e D alternam após retorno ao neutro e incluem uma retenção de dois intervalos. O comando oposto ensaia a sequência necessária para contraesterço, sem verificar recuperação dinâmica. Conta-se cada borda de A/D, inclusive soltura, em janelas móveis de um segundo. Nenhuma leitura do veículo, relógio simulado ou estabilização.

| Teto experimental por segundo | Pico observado | Menor intervalo A/D | Atrasos observados para 150 / 250 / 350 ms | Séries válidas |
|---|---|---|---|---|
| 2 | 2 | 510,4 ms | 166,7 / 265,7 / 358,0 ms | 3/3 |
| 4 | 4 | 262,1 ms | 163,2 / 258,7 / 358,9 ms | 3/3 |
| 8 | 7 | 139,4 ms | 162,7 / 256,6 / 361,9 ms | 3/3 |

Foram recebidos 216 eventos, 24 por série, na ordem prevista, sem repetição, com foco, visibilidade e `isTrusted=true`. São eventos automatizados pelo navegador. Os tetos são hipóteses experimentais. O perfil de 8 não atingiu oito transições em um segundo. As fitas e os tempos efetivos estão em `.harness/logs/phase-4-7-1/keys-*.json`.

## Validação que falta

Aplicar os perfis no laboratório alvo com assistência oculta proibida e referência apenas visual da pista e do HUD. Medir após a sessão, por telemetria separada, a contagem de voltas válidas, tempos e velocidades por setor, deriva, saídas, duração da recuperação, inversões e frenagem. Confrontar ritmo e estabilidade com a referência anterior em condições equivalentes. Identificar qualquer necessidade de condução excessivamente lenta. Não usar o estado interno para corrigir trajetória, substituir o piloto ou alegar aceitação humana. Manter bloqueio se a dirigibilidade mínima não for demonstrada.
