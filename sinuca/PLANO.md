# Taco de Ouro — planta base

Sinuca 8-ball com cara de cassino, para celular e computador. Este é o
primeiro protótipo jogável: **um único arquivo** (`sinuca/index.html`), sem
dependências, que abre com duplo clique ou em qualquer hospedagem estática.

> Fichas virtuais, sem valor em dinheiro. Ver "Dinheiro real" no fim.

## O que já dá para testar

| Modo | Como funciona |
|---|---|
| **Treino** (play for fun) | Mesa grátis contra o bot mais fraco. Não mexe no saldo. |
| **Mesas com aposta** | Bronze 5 · Prata 25 · Ouro 100 · Rubi 500 · Diamante 2.500. Os dois apostam o mesmo valor; o vencedor leva o pote menos 5% da casa (aposta 100 → prêmio 190). |
| **Mesa livre** ("5 a infinito") | Você digita qualquer valor ≥ 5 que caiba no saldo. O nível do bot sobe com o valor. |
| **Luck Shot** | Paga a entrada (10, 50, 100 ou 500) e ganha **uma** tacada. Cada caçapa recebe um multiplicador sorteado (x1,5 · x2 · x2 · x3 · x5 · x10). Encaçapou a bola dourada → recebe entrada × multiplicador da caçapa. Branca caiu ou dourada ficou na mesa → perde a entrada. |

Saldo inicial de 1.000 fichas, salvo no navegador. Se ficar abaixo de 5,
aparece o botão de 1.000 fichas grátis (para o teste não travar).

### Controles
- **Mirar:** toque/clique na mesa e arraste; a mira aponta para o dedo.
  Botões ↺ ↻ (ou setas do teclado, Shift para ajuste fino) para precisão.
- **Tacar:** arraste a barra de força e solte. Arrastar de volta a zero cancela.
- **Bola na mão:** depois de falta do adversário, arraste a branca (na saída,
  só atrás da linha).
- No celular em pé a mesa gira 90° para ocupar a tela.

### Regras 8-ball implementadas
- Saída com bola na mão atrás da linha; quem começa é sorteado.
- Mesa aberta até a primeira bola encaçapada depois da saída; o grupo
  (lisas 1–7 / listradas 9–15) é o da primeira bola que caiu.
- Faltas: branca cai, não toca em nenhuma bola, toca primeiro em bola que não é
  sua (ou na 8 antes da hora). Falta = bola na mão em qualquer lugar para o
  adversário.
- 8 encaçapada na saída volta para a marca. 8 encaçapada antes de limpar o
  grupo, ou com falta, = derrota.
- Continua jogando quem encaçapa bola do próprio grupo sem falta.

### O bot
Para cada bola legal × caçapa ele calcula a "bola fantasma", descarta tacadas
com caminho bloqueado ou corte fechado demais, pontua por ângulo e distância e
calcula a força pela fórmula do atrito da própria física. Depois erra de
propósito: desvio de 1,8° no nível 1 até 0,4° no nível 7. Sem tacada boa, joga
defesa tocando a bola legal mais próxima. Com bola na mão, procura a posição
que deixa a melhor tacada.

Testado em 12 partidas completas simuladas (bot contra bot, todas as mesas):
todas terminaram, nenhuma bola saiu da mesa, nenhum erro de script.

## O que vem depois (sugestão de ordem)

1. **Calibrar o Luck Shot.** A tela mostra o "retorno observado" (ganho ÷ pago).
   Com mira perfeita o retorno passa de 100%; ajustar `LUCK_MULT`, a distância
   entre as bolas ou exigir tabela antes da caçapa, como foi feito com o RTP do
   Fortuna Real.
2. **Efeito na branca** (topspin, backspin, lateral) — é o que dá controle de
   posição e diferencia jogador bom.
3. **Linha-guia por mesa:** completa no Treino, curta nas mesas altas.
4. **Relógio de tacada** (ex.: 30 s) e regra de três faltas.
5. **Multiplayer de verdade:** servidor autoritativo (a física roda no servidor
   ou é validada lá), pareamento por mesa, carteira no servidor. Sem isso,
   qualquer saldo no navegador pode ser editado.
6. Missões diárias, ranking, tacos e panos cosméticos.

## Dinheiro real

Hoje tudo é ficha virtual. Apostar dinheiro real (ou fichas compráveis que
virem dinheiro) transforma o jogo em atividade regulada no Brasil e na maioria
dos países — licença, verificação de idade e identidade, jogo responsável,
prevenção à lavagem de dinheiro. Isso precisa de avaliação jurídica antes de
qualquer passo nessa direção.
