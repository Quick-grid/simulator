# Physics V2 — Estabilização do ritmo em pelotão

## Objetivo e critérios

A referência é a Fase 3.8 já entregue, com a mesma física e a mesma grade. Em Interlagos seco, a mediana era 167,69 s com dez carros de ritmo uniforme e 185,53 s com ritmos variados. Com ritmos variados, a pressão média no acelerador era 26,34%, e 12,07% dos ticks em reta pediam pelo menos 95% do pedal. O acelerador pleno mede o comando da IA, antes das intervenções do TC e da transmissão.

O principal critério é melhorar a mediana de volta do pelotão, com ênfase nos dois grids de Interlagos. Os quatro grids variados devem manter pelo menos as 12 ultrapassagens consolidadas. Nos cenários limpos, o limite é zero contatos, saídas, sobreposições ou saltos de projeção. O cenário de estresse deve continuar com seus dois impactos intencionais. Os ensaios repetem a configuração e a duração de 360 s nos circuitos completos. A volta é a duração de uma passagem da linha até a seguinte, sem o tempo do carro entre sua posição de largada e a primeira passagem.

## Aceleração e seguimento

A versão `3.8-competitive-2` aplica a reserva de pedal em circuitos fechados. O RacePlanner continua selecionando corredores e comandando ultrapassagens. Suas margens de previsão, seguimento e aborto continuam a decidir os tetos em disputa.

- Em pista livre, a IA usa a tendência crescente do perfil de velocidade, a marcha, o torque estimado e o erro em relação à velocidade-alvo para antecipar o acelerador.
- No pelotão, a reserva de pedal depende de um corredor assentado, da previsão de frenagem e dos rivais. Quando o estado é de seguimento, o alvo continua limitado pelo RacePlanner. A proximidade, o fechamento, o veículo à frente freando e a velocidade-alvo acima da velocidade dele retiram a reserva na janela de seguimento.
- Numa reta ou curva suave com corredor livre, o limite de pista pode subir até 1 m/s, limitado pelo perfil da linha na posição atual e à frente. Um limite de tráfego, preparação, passagem, reentrada de emergência ou recuperação continua governado pelo RacePlanner.
- A reserva diminui conforme aumenta o uso dos pneus e é suspensa com ABS, TC, derrapagem ou roda fora do asfalto. A telemetria do laboratório usa o alvo efetivo depois dessas decisões.

Mais pedal por si só não foi critério de aprovação. As primeiras opções melhoraram a volta do líder, mas algumas atrasaram o centro do pelotão ou perderam uma ultrapassagem. A ampliação da janela de atuação também produziu dois contatos no ensaio de pista aberta `F-lost-opportunity`. A versão final usa a política anterior nas pistas abertas. O novo controle é selecionado pelos níveis 3.8 no laboratório. Os benchmarks conseguem reproduzir a 3.8 anterior usando a configuração histórica.

## Resultados

As oito medianas dos grids uniformes e variados melhoraram. O conjunto variado passou de **12 para 14 ultrapassagens mantidas**, com duas a mais em Monza.

| Grid | Mediana 3.8 | Mediana estabilizada | Ultrapassagens |
|---|---:|---:|---:|
| Monza seco, 10 uniformes | 180,57 s | 177,64 s | 0 → 0 |
| Mônaco molhado, 20 uniformes | 192,29 s | 191,10 s | 0 → 0 |
| Interlagos seco, 10 uniformes | 167,69 s | 165,66 s | 0 → 0 |
| Spa molhado, 20 uniformes | 269,83 s | 268,89 s | 0 → 0 |
| Monza seco, 10 variados | 182,50 s | 178,74 s | 4 → 6 |
| Mônaco molhado, 20 variados | 219,62 s | 217,77 s | 0 → 0 |
| **Interlagos seco, 10 variados** | **185,53 s** | **177,67 s** | **2 → 2** |
| Spa molhado, 20 variados | 290,71 s | 285,38 s | 6 → 6 |

Em Interlagos variado, a redução foi de 7,87 s por volta mediana, ou 4,24%. A pressão média do pedal subiu de **26,34% para 28,24%**, e o tempo em reta com pelo menos 95% do pedal subiu de **12,07% para 18,33%**. No uniforme, o pedal médio subiu de 31,31% para 33,53% e o acelerador pleno em reta de 28,83% para 32,73%. “Reta” usa a mesma definição anterior, curvatura central absoluta abaixo de 0,003 m⁻¹ e velocidade acima de 10 m/s. As séries excluem ticks posteriores à chegada.

Os oito casos solo tiveram uma volta limpa, aumento do acelerador pleno em reta e ganho marginal de poucos milissegundos. O benefício maior foi no pelotão. O tempo com freio acionado no grid variado de Interlagos subiu de 27,84% para 29,97% dos ticks, apesar da volta mais rápida. O resultado indica aceleração e frenagem mais ativas, sem justificar uma afirmação de menor uso de freio.

Os 27 cenários de corrida ficaram sem saídas, sobreposições ou saltos de projeção. Houve zero contatos nos 26 casos limpos e os mesmos dois no estresse. Os grids adicionais com 2 e 4 carros em Interlagos também terminaram limpos. As duas corridas suplementares com identidades usadas pelo navegador completaram Interlagos com 10 e Mônaco com 20 sem incidentes.

Passaram 109 testes V2, incluindo a proteção contra liberar pedal perto de um líder que freia, com pequeno vão, TC ativo ou durante ultrapassagem. Também passaram 51 entradas de GT3/controles, 19 de multiplayer, 35 de lineage/ML2.2, 19 de ML3.5 e 11 de ML3.6. Os 40 benchmarks V1 reproduziram o SHA-256 histórico após a normalização de CRLF. O build de produção manteve os mesmos assets. O navegador passou 16 verificações funcionais e seis de determinismo, além da corrida automatizada com teclado e adversário e da repetição da volta Elite. A nova política também reproduziu os hashes nos checkpoints de uma corrida a 30, 60 e 144 Hz de apresentação, inclusive com a ordem de entrada do grid invertida na execução a 60 Hz.

Nas amostras ativas do Chrome headless, o p95 RAF ficou em 16,8 ms. Uma das seis janelas ficou sem frames e foi descartada dessa leitura. Esses trechos curtos de 10 e 20 carros não substituem a qualificação histórica de apresentação. A avaliação humana continua pendente.

## Evidências e preservação

Snapshot de partida verificado com 344 arquivos. SHA-256 `21b9988c3b36a3766443d178f712060b28f314d66032e49683b730902bdbd0a7`. O benchmark anterior e suas evidências ficam em `Quick-grid-validation/gt3-phase-3-8/` e `.harness/logs/phase-3-8/`. As medições novas, scripts, candidatos descartados e logs dos testes estão em `.harness/logs/phase-3-8-stabilization/`. O novo manifesto fica em `Quick-grid-validation/gt3-phase-3-8-stabilization/`.

A física V1, as forças e parâmetros V2, o adaptador humano Precisão 3.7.1, os contratos ML e as políticas V1 são preservados por comparação de arquivos. A solicitação de aceleração continua sendo um pedal normalizado de 0 a 1. As validações com teclado no navegador são automatizadas. A avaliação humana da 3.7.1 continua pendente e o gate histórico de 16,7 ms continua não atendido.
