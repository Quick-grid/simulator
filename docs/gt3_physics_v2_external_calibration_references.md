# Physics V2 · Referências externas de desempenho GT3

**GT3_EXTERNAL_CALIBRATION=PRELIMINARY**. A 3.9.6 verificou a referência de potência no virabrequim, a geometria nominal e tempos oficiais de Interlagos. Os ensaios medem o envelope do simulador. A qualificação dinâmica por veículo depende de dados sincronizados do mesmo carro, pneus, carga, configuração e contexto de pista.

## Fontes e aplicação

| Categoria e veículo | Referência | Uso na fase |
| --- | --- | --- |
| FIA GT3 · Porsche 911 GT3 R 992, modelo 2026 | Porsche Motorsport, ficha técnica publicada em agosto de 2025. Boxer 4,194 L, potência aproximada de 416 kW dependente de BoP, máximo de 9.250 rpm, seis marchas e freio-motor ajustável. [Ficha Porsche 2026](https://newsroom.porsche.com/dam/jcr%3A3b5e8287-01fb-481f-9d5c-2add88364f30/250808e_Technical%20Data%20911%20GT3%20R26.pdf) | Âncora de potência e referência de arquitetura. Os mapas reais de torque, freio-motor ou TC de São Paulo permanecem desconhecidos. |
| FIA GT3 · Ferrari 296 GT3, lançamento 2022 | Especificação divulgada pelo campeonato do SRO. V6 biturbo, cerca de 600 hp a 7.250 rpm e 710 Nm a 5.500 rpm dependentes de BoP, 1.250 kg sem piloto ou combustível, entre-eixos de 2.660 mm. [Ficha publicada pelo GT World Challenge Europe](https://www.gt-world-challenge-europe.com/news/2378/ferrari-296-gt3-a-v6-for-a-new-sporting-history?filter_meeting_id=94&filter_team_news=0) | Referência de arquitetura e escala. A ficha da versão GT3 não determina a curva do 296 LMGT3 Evo na corrida do WEC. |
| FIA GT3 · Mercedes-AMG GT3, evolução 2020 | Mercedes-AMG Customer Racing. V8 aspirado de 6.208 cm³, seis marchas, massa indicada de 1.285 kg dependente de BoP e ajustes de ABS e TC. [Brochura técnica Mercedes-AMG](https://customerracing.mercedes-amg.com/dam/acr/dokumente/2020/2020_GT3-GT4_Brochure.pdf/_jcr_content/renditions/original.1596443534004./2020_GT3-GT4_Brochure.pdf) | Referência de arquitetura e massa. Sem extrapolar a brochura para a potência do #61 do WEC. |
| FIA WEC LMGT3 · Mercedes-AMG #61, Iron Lynx | Rui Andrade, **1:34,283**, FP3, Interlagos, 11/07/2026. Média geométrica de 164,53 km/h em 4.309 m. [WEC FP3](https://www.fiawec.com/en/news/the-headlines-from-fp3-at-rolex-6-hours-of-sao-paulo/13679) | Ritmo de referência do evento. BoP, combustível, pneus e afinação da volta não identificados na publicação. |
| FIA WEC LMGT3 · Lexus #87, Akkodis ASP | Clemens Schmid, **1:34,498**, FP2, Interlagos, 10/07/2026. Média geométrica de 164,16 km/h. [WEC FP2](https://www.fiawec.com/en/news/headlines-from-fp2-at-the-rolex-6-hours-of-sao-paulo/13677) | Ritmo de uma sessão diferente. As médias calculadas são velocidades médias da volta. |
| Porsche 911 GT3 Cup 992 | Carro da categoria monomarca, 4,0 L e 375 kW na ficha 2021. [Ficha Porsche Cup](https://download.newsroom.porsche.com/dam/jcr%3A59df115c-98ee-435f-af5d-4deae2db4341/PI20201212d_TechDaten_Porsche%20911%20GT3%20Cup.pdf) | Categoria distinta. Excluída dos alvos da V2. |
| Porsche 911 GT3 RS 992 | Carro rodoviário, 386 kW na apresentação de 2022. [Porsche GT3 RS](https://newsroom.porsche.com/en/2022/products/porsche-911-gt3-rs-world-premiere-29177.html) | Categoria distinta. Excluída dos alvos da V2. |
| Telemetria de terceiros e simuladores | Os links informados incluem iRacing, Assetto Corsa e páginas de voltas/telemetria com origens e condições distintas. Nenhuma série pública por distância auditável de LMGT3 do evento foi obtida nesta fase. [Track Titan · iRacing](https://app.tracktitan.io/track-guides/en/ferrari_296_gt3-interlagos_gp-iRacing-Track-Guide) · [Track Titan · Assetto Corsa](https://app.tracktitan.io/track-guides/en/ks_porsche_911_gt3_rs-interlagos-assettoCorsa-Track-Guide) · [LapMeta](https://lapmeta.com/pt/track/variation/342) · [The Tenths](https://www.thetenths.com/laps/33309/telemetry) | Material para formular hipóteses. Sem série externa sobreposta ao gráfico interno. |

A homologação FIA GT3 é documentada no Art. 257A. O WEC rege a classe LMGT3 por regulamento e decisões próprias. A tabela FIA de BoP para GT World Challenge é de outra competição e não foi aplicada aos testes de julho em São Paulo. [FIA GT3 2026](https://www.fia.com/system/files/documents/257a_2026_wmsc_2026.06.23_lg-mr.pdf) · [FIA WEC LMGT3 2026](https://www.fia.com/sites/default/files/wec_2026_d07_lmgt3_technical_information_25032026.pdf) · [FIA BoP GTWC](https://www.fia.com/system/files/documents/2026-11-03_fia_bop_gt3_gtwc_v1.pdf)

## Envelope medido na V2

Foram usados 60 Hz, oito subpassos, calibração atual, reta plana com material fixo, ABS e TC de série do modelo. Os limiares de 100, 160 e 200 km/h foram interpolados entre ticks. As frenagens foram medidas até 0,5 m/s. Na velocidade terminal, o critério interno é `|ax médio nos últimos 5 s| ≤ 0,02 m/s²` para distinguir equilíbrio de um ensaio simplesmente curto. A tolerância de ±1 kW para reproduzir a âncora é numérica e não representa incerteza ou homologação de um carro real. As métricas dinâmicas sem referência comparável ficam sem banda externa de aprovação.

| Ensaio | Seco | Molhado |
| --- | ---: | ---: |
| 0–100 km/h | 3,91 s | 6,21 s |
| 0–200 km/h | 9,83 s | 12,85 s |
| 80–160 km/h | 3,84 s | 5,02 s |
| 100–200 km/h | 5,92 s | 6,63 s |
| Velocidade terminal, 100 s partindo de 180 km/h | 259,69 km/h | 257,96 km/h |
| Frenagem a partir de 100 km/h, asfalto | 28,32 m | 40,86 m |
| Frenagem a partir de 180 km/h, asfalto | 84,27 m | 120,80 m |
| Frenagem a partir de 100 km/h, zebra / runoff / grama | 32,59 / 38,34 / 71,94 m | 47,09 / 54,92 / 99,60 m |
| Soltar a 180 km/h, velocidade após 5 s | 151,98 km/h | 152,00 km/h |

A curva V2 entregue tem pico de **416,0 kW a 7.500 rpm**, por construção da calibração, e 616,0 N·m a 5.500 rpm. Usa 1.300 kg, entre-eixos de 2,75 m e seis relações com diferencial final 3,70. Na sexta, o limite cinemático de 8.200 rpm corresponderia a 271,74 km/h com roda sem slip. A velocidade terminal simulada é inferior devido à potência entregue, ao arrasto, à resistência ao rolamento e ao corte progressivo perto do limitador. Aos 230 km/h, o modelo calcula 2,35 kN de arrasto, 4,00 kN de carga aerodinâmica e 234 N de resistência ao rolamento. Aos 260 km/h são 3,00 kN, 5,11 kN e 250 N. São resultados do modelo, sem medição equivalente de túnel de vento ou desaceleração livre para o veículo externo.

O skidpad da 3.9.5 repetido nesta fase fornece as manobras de aderência lateral, frenagem e aceleração combinadas, retirada de acelerador e recuperação. No raio alvo de 60 m, a V2 seca se manteve perto de 88 km/h partindo de 90. No molhado, o braço de 70 km/h permaneceu perto da trajetória e o de 90 km/h rodou. A saturação combinada e a sensibilidade a superfícies também estão nos ensaios A–L e nas ramificações locais do incidente humano. A aderência, a distribuição de carga e os tempos de retomada continuam medidas internas.

## Interlagos e comparabilidade

O WEC confirma 4.309 m. A linha central V2 mede 4.311,833 m, diferença de 2,833 m (0,066%). A fita do jogador tem setores do simulador a cada terço da linha central. O desenho oficial numerado ajuda a alinhar a ordem de curvas e a chegada, mas os setores de cronometragem FIA têm posições próprias. [Guia WEC de Interlagos](https://www.fiawec.com/en/news/how-to-watch-the-2026-rolex-6-hours-of-sao-paulo-preview-and-guide/13675) · [Mapa FIA de São Paulo, p. 2](https://www.fia.com/system/files/decision-document/2026_sao_paulo_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2)

A V2 usa piso plano no cálculo de forças e largura constante de 24 m, com 1,6 m de zebra, 3,4 m de runoff e 6 m de brita antes da grama em ambos os lados. A geometria original tem desnível de aproximadamente 34,63 m no renderer e na trilha V1. A V2 recebe só `xM,yM`, sem inclinação, cambagem, limites reais, barreiras ou zonas variáveis de escapatória na versão do laboratório. O ambiente dessa sessão permite que o carro continue na grama a dezenas de metros do asfalto.

O mapeamento abaixo compara a sequência de formas do traçado com o mapa FIA e os marcos C1, C3 e C6 já medidos no projeto. `sM` começa na linha de chegada e retorna a zero a cada volta. Os raios são de picos locais da linha central, calculados pela mudança de rumo entre cordas de 15 m. Em curvas compostas, a escolha da janela altera o raio. As bandas orientam a leitura do gráfico e não identificam o ápice de uma volta externa. [Mapa FIA de São Paulo, p. 2](https://www.fia.com/system/files/decision-document/2026_sao_paulo_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2) · [Medições geométricas da fase 3.7](gt3_physics_v2_phase_3_7.md)

Os setores locais terminam em **1.437,28 m**, **2.874,56 m** e **4.311,83 m**. A comparação por distância normaliza cada passagem pela linha central da V2, de 0% a 100%. A janela A ocorre no trecho C6–C7, B na aproximação e passagem pela região de C10, e C/D no trecho final até a reta. Essa atribuição é aproximada. Os números de setor locais não são usados para comparar parciais externas.

| Região aproximada na V2 | `sM` (m) | Marcos de curvatura ou fase do trecho |
| --- | ---: | --- |
| Reta principal e aproximação de C1 | 3.960–4.312 e 0–230 | Linha de chegada em 0. Separar máxima antes da frenagem do ponto de entrada em C1. |
| S do Senna, C1–C2 | 230–470 | Picos em ~320 e 425 m, com raios locais ~31 m e inversão de sinal. |
| Curva do Sol, C3 | 475–780 | Curva prolongada. Pico local ~100 m em 550 m. |
| Reta Oposta e Descida do Lago, C4–C5 | 780–1.630 | Reta e aproximação antes de 1.390 m. Raios locais ~36 m em C4 e ~63 m em C5. |
| Ferradura e Laranjinha, região C6–C7 | 1.900–2.130 | Picos locais ~47 m em 1.990 m e ~59 m em 2.120 m. |
| C8 e região do Pinheirinho, C9 | 2.220–2.530 | Inversão com picos ~24 m em 2.305 m e ~40 m em 2.490 m. |
| Região do Bico de Pato, C10 | 2.600–2.800 | Pico ~20 m em 2.730 m. |
| Região do Mergulho, C11 | 2.840–3.080 | Múltiplos picos de raio local ~71–95 m. |
| Região da Junção, C12 | 3.130–3.290 | Pico ~26 m em 3.225 m. |
| Subida e curvas finais | 3.290–3.960 | Picos locais de 60–156 m. A inclinação visual da subida não entra no modelo V2. |

Em Interlagos seco, o bot V2 Elite qualificado completou uma volta em **121,215 s**, sem saída, com pico amostrado de **238,97 km/h**. A revisão de cronometragem repetiu os mesmos 7.273 ticks e velocidades, com diferença submicrossegundo na interpolação de chegada. No molhado, a versão de cronometragem finita completou em **143,815 s**. O bot V1 Pro completou em **4.034 ticks**, com pico geométrico amostrado de **298,22 km/h**. Os controladores e modelos são distintos. O máximo humano de **230,47 km/h** e os **125,631 s** registrados na revisão antiga incluem uma volta inválida. O tempo da V2 Elite ficou cerca de 27 s acima do FP3 LMGT3. Essa diferença combina veículo, geometria, linha, estratégia, condições e sessão. Ela não estabelece a potência, o grip ou o desempenho esperado do piloto.

As faixas sugeridas servem de hipóteses de campo, preservando a distinção entre aproximação, ápice, saída e máxima. Reta principal 250–260 km/h, S do Senna 110–140, Curva do Sol cerca de 140–160+, aproximação da Descida do Lago 195–210, aproximação da Ferradura 155–185, Laranjinha cerca de 115, Pinheirinho 65–95, Bico de Pato 75–95, Mergulho cerca de 180–200 e Junção 95–115. Ajustes por curva exigem posição, zona do trecho, geometria e telemetria comparáveis. O pico em reta plana de 259,69 km/h mede capacidade terminal e não valida uma meta para a reta de Interlagos.

[Diagnóstico da captura humana e gráficos](gt3_physics_v2_phase_3_9_6.md)
