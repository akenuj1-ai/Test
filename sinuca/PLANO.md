# Taco de Ouro — plano

## Feito no beta 2 (motor completo, visual provisório)

| Área | Situação |
|---|---|
| Modalidades | **Sinuca brasileira** (regras CBBS), **8-ball**, **9-ball** |
| Formatos | **Mesa normal (1v1)**, **Mesa 2v2** (ordem A1, B1, A2, B2), **Contra bot** (grátis, 5 níveis) |
| Mesas | Valores fixos: Grátis, R$ 5, 10, 25, 50, 100, 250, 500, 1.000. Prêmio = 2× entrada − 5% |
| Taco | Mesas pagas: todo mundo com o Padrão (forçado pelo backend). Grátis: Padrão, Clássico, Carbono |
| Efeito | Follow, draw (puxada), inglês nas tabelas, com controle na tela (arrastar a bolinha, setas) |
| Depósito | Fluxo Pix simulado (valor → código copia-e-cola → "Simular pagamento") e extrato |
| Luck Shot | Mesmo estilo do protótipo: caçapas com multiplicador, bola dourada, entrada R$ 5 a R$ 100 |
| Servidor | Mock local que **refaz a partida pelo histórico** antes de pagar o prêmio |
| Celular | Mesa gira em pé, controles de toque, testado em 320 px e 390 px |

No beta, os adversários de 1v1 e 2v2 são **bots de teste** (nível pelo
valor da mesa) até o online existir.

## Beta 3: visual novo

- Interface refeita: topo com carteira e nível, navegação Jogar / Luck Shot / Skins
  (embaixo no celular), destaque com uma mesa que joga sozinha, fichas de cassino
  por valor de mesa, fontes embutidas (Lilita One e Outfit).
- **Bolas que rolam**: giram em 3D conforme o rolamento e o efeito do motor; a branca tem
  pontos para o giro ficar visível. Sombras suaves, bola caindo na caçapa.
- **Skins** (só visual): 5 bolas (Resina, Marfim, Neon, Mármore, Royal), 5 mesas, 6 tacos.
  Nível e XP liberam as skins; há uma chave "Liberar tudo (teste)".
- Mesa nova: feltro com textura, madeira com veios, caçapas com aro metálico, losangos de madrepérola.
- Taco afilado com anéis e animação de golpe; mira com bola fantasma e linha animada.
- HUD com bolas desenhadas, relógio circular, som liga/desliga e vibração ao encaçapar.

## Próximos passos

1. **Decidir o Luck Shot** (ver `docs/ANTICHEAT.md` §3.1): hoje um robô
   acha a tacada x10 em ~metade das mesas.
2. **Backend real**: contas, saldo em banco com extrato, partidas por
   WebSocket com o motor no servidor, pareamento, relógio no servidor.
3. **Pix de verdade** via PSP, KYC no saque, limites e autoexclusão.
4. **Visual** (com você): mesa, bolas, animações, sons, telas.
5. Ranking, histórico de partidas com replay, chat rápido.
6. Revisão jurídica antes de dinheiro real.
