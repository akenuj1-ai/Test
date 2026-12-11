# Anti-cheat — como pensar

Rascunho para discutir, não uma especificação pronta. A ordem é por
prioridade: o que custa dinheiro primeiro.

## 0. Onde estamos hoje (beta)

O "servidor" é `src/services/api.js`, um mock que roda **no próprio
navegador** e guarda tudo no `localStorage`. Qualquer pessoa consegue
mudar o saldo pelo DevTools. Com dinheiro de teste isso não importa, mas
**nada deste beta pode receber dinheiro real**. O que já está pronto é a
base certa para o servidor de verdade:

| Já feito | Por que importa |
|---|---|
| Física com passo fixo (1/600 s) e contagem inteira de passos | A mesma tacada dá o mesmo resultado em qualquer máquina |
| Sorteios só com semente (`rng.js`), sem `Math.random` no motor | O servidor sabe tudo que vai acontecer a partir da semente |
| `refazPartida(config, hist)` | O servidor refaz a partida inteira só com as tacadas e decide quem ganhou |
| `validaTacada` | Força 0–1, efeito ≤ 1, branca na zona, visada válida, caçapa cantada |
| Mesa paga força o taco `padrao` | Ninguém compra vantagem |
| Apostas só da tabela, centavos inteiros, extrato (ledger) | Sem valor inventado nem erro de arredondamento |

## 1. Regra de ouro: o celular manda **intenção**, o servidor decide

O cliente envia só `{ang, forca, efeitoX, efeitoY, branca?, visada?, cacapa?}`.
O servidor:

1. valida a tacada (mesmo código de `validaTacada`);
2. simula com o motor (mesmo código de `physics.js`);
3. manda o resultado (posições finais + eventos) aos dois jogadores;
4. o celular só anima. Se a animação local divergir, vale a do servidor.

O cliente nunca envia "encaçapei a 8", "ganhei" ou "meu saldo é X". Com
isso morrem os cheats mais comuns: editar memória, mudar a física
local, inventar resultado, mexer no saldo.

**Cuidado com o determinismo entre motores.** `Math.sin`, `Math.cos`,
`Math.atan2` e `Math.hypot` podem diferir no último bit entre V8,
JavaScriptCore (iPhone) e SpiderMonkey. Isso não é problema se o
**servidor é o único que simula de verdade** (o celular só prevê). Se um
dia o resultado do celular tiver que bater bit a bit (ex.: replay
offline), troque por senos/cossenos próprios (tabela ou polinômio) em
`physics.js`.

## 2. Sementes: o jogador não pode saber o futuro

Hoje a semente nasce no mock. No servidor:

- **commit–reveal**: antes da partida o servidor publica `sha256(semente)`;
  depois do fim revela a semente. O jogador pode conferir que o sorteio
  (quem sai, posição no Luck Shot, multiplicadores) não foi trocado no
  meio. Isso protege o *jogador* contra a casa, e é bom para confiança.
- A semente só sai do servidor quando já não dá vantagem (fim da partida).

## 3. O maior risco: robô de mira (aimbot)

Sinuca online tem um problema que os cheats de memória não têm: **a
física é pública e determinística, então um programa calcula a tacada
perfeita.** O servidor autoritativo não resolve isso, porque a tacada do
robô é uma tacada válida.

### 3.1 Luck Shot — medido neste repositório

Testei um robô ingênuo de força bruta (varre ângulo ±3,4° em passos de
0,1° × 4 forças, usando `resolveLuck`): ele achou a tacada que manda a
dourada na caçapa **x10 em 14 de 30 mesas**, gastando **0,14 s por
mesa**. Com uma busca melhor passa disso. Resultado: retorno esperado
de **várias vezes a entrada** para quem roda o robô. A casa quebra.

Mesmo sem robô, um jogador muito bom mira a caçapa de maior
multiplicador. Hoje o Luck Shot é um **jogo de habilidade com prêmio
fixo e visível**, e isso não fecha a conta. Opções (precisa decidir):

| Opção | Efeito | Contra |
|---|---|---|
| **A. Multiplicadores escondidos**, revelados depois da tacada | Mirar numa caçapa não ajuda; retorno = P(encaçapar) × média dos multiplicadores | Com média 3,92 e um robô que encaçapa ~100%, continua dando prejuízo. Precisa de caçapas "x0" ou média < 1 |
| **B. Tremor de mão no servidor** (ruído no ângulo/força, igual para todos) | Tacada perfeita deixa de existir; dá para calibrar o RTP por simulação | Jogador sente que "o jogo errou a tacada" |
| **C. Mesas mais difíceis** (bola longe, sem linha-guia, tempo curto) | Diminui a taxa de acerto humana | Não segura um robô |
| **D. Preço por habilidade medida** | Limita quem acerta demais | Complexo e punitivo |

Minha recomendação: **A + B juntos**, com os números escolhidos por
simulação Monte Carlo (como o RTP da Fortuna Real na raiz do repo) para
o caso pior: um robô perfeito. O objetivo é que até o robô perca no
longo prazo. Atenção: quanto menos habilidade e mais sorte, mais o Luck
Shot vira jogo de azar do ponto de vista legal (ver §7).

### 3.2 Mesas 1v1 e 2v2 com aposta

Aqui o robô não quebra a casa (a casa só cobra 5%), mas **rouba os
outros jogadores**, e isso mata o produto. Camadas:

1. **Linha-guia igual para todos e curta nas mesas pagas.** A guia longa
   (com o caminho da bola objeto) é meio caminho do aimbot. Já é igual
   para todos; falta encurtar por mesa no servidor.
2. **Relógio da tacada no servidor** (hoje 40 s só no cliente). O
   servidor aplica o estouro mesmo que o cliente não mande nada.
3. **Telemetria de mira**: além da tacada final, enviar uma amostra do
   movimento da mira (tempo, ajustes finos, toques). Humano mira com
   correções, pausas, variação; robô cai direto no ângulo ótimo.
4. **Estatística por conta**: compara o ângulo de cada tacada com o
   ângulo ótimo (o servidor sabe calcular, `bot.js` já faz isso). Humano
   tem erro com distribuição larga e que cresce com a dificuldade;
   robô tem erro ~0 em todas as distâncias. Taxa de acerto em tacadas
   difíceis muito acima da média → revisão manual.
5. **Tempo entre "vez começou" e tacada**: robô é rápido e constante.
6. **Integridade do app** (Play Integrity / App Attest), detecção de
   overlay e de emulador. Ajuda, mas é contornável: nunca a única
   barreira.
7. **Punição com atraso e em lote** (banir semanas depois, junto com
   outros), para não ensinar ao criador do cheat o que foi detectado.

## 4. Conluio e entrega de fichas (2v2 e 1v1)

- **Chip dumping**: conta A perde de propósito para conta B para lavar
  ou transferir saldo. Sinais: as mesmas duas contas se encontrando
  muito, uma perdendo sempre, tacadas "erradas" óbvias (o servidor sabe
  o quanto uma tacada piorou a posição), saídas e abandonos.
- **2v2**: duplas que se repetem, jogadores do mesmo IP/aparelho em
  times opostos, um parceiro sabotando.
- **Pareamento aleatório** e não deixar escolher adversário nas mesas
  pagas. Bloquear mesmo IP/aparelho/conta de pagamento na mesma mesa.
- **Abandono** já conta como derrota (`abandonarPartida`); no servidor,
  desconexão longa também.

## 5. Contas e dinheiro

- **Multi-contas**: KYC com CPF no primeiro saque (e, para valor alto,
  no depósito), uma conta por CPF, impressão digital do aparelho.
- **Pix**: depósito só de conta bancária no mesmo CPF; saque só para o
  mesmo CPF. Isso fecha boa parte da lavagem e da fraude com conta de
  terceiros.
- **Bônus**: se houver bônus de depósito, exigir rolagem e bloquear
  saque do bônus; é o primeiro alvo de quem abre várias contas.
- **Limites**: depósito diário/mensal, autoexclusão, alerta de perdas
  (jogo responsável). Também protege contra conta roubada.
- **Ledger**: nunca "saldo = X"; sempre lançamentos imutáveis e saldo =
  soma. O mock já segue isso (`extrato`). No banco: transação, lock por
  conta, chave de idempotência em cada operação (depósito, entrada,
  prêmio) para não pagar duas vezes.

## 6. Servidor — checklist mínimo antes de dinheiro real

- [ ] Partidas em tempo real via WebSocket, estado só no servidor
- [ ] Motor (`src/engine`) rodando no Node do servidor (já roda: os testes usam Node)
- [ ] Semente com commit–reveal; relógio no servidor
- [ ] Saldo e extrato em banco com transação e idempotência
- [ ] Decisão do Luck Shot (§3.1) simulada com robô perfeito
- [ ] Telemetria de mira + painel de revisão de contas suspeitas
- [ ] KYC, Pix no mesmo CPF, limites e autoexclusão
- [ ] Logs de todas as partidas pagas (o `hist` já é o replay completo)

## 7. Legal (não é parecer jurídico)

Apostas com dinheiro real no Brasil são reguladas (Lei 14.790/2023 e
portarias da SPA/Ministério da Fazenda), exigem autorização do operador,
e a fronteira entre "jogo de habilidade" e "jogo de azar" muda o
enquadramento. Luck Shot com multiplicador sorteado tende a ser visto
como azar. **Antes de qualquer dinheiro real, falar com advogado da
área.** Até lá: só dinheiro de teste, como no beta.
