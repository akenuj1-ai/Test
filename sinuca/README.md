# Taco de Ouro — beta

Sinuca para celular e computador com mesas grátis, mesas com entrada e
Luck Shot. **Dinheiro de teste**: o depósito é simulado e nenhum
pagamento é real.

**Para jogar:** abra `dist/taco-de-ouro.html` (um arquivo só, funciona
com duplo clique e no celular).

## Comandos (na raiz do repositório)

```bash
npm run sinuca:test     # 33 testes: física, regras, partida/replay, backend
npm run sinuca:bundle   # gera dist/taco-de-ouro.html a partir de src/
```

## Organização

```
src/engine/          o motor: zero DOM, zero Math.random, roda no Node e no navegador
  config.js          mesa, física, tacos, valores das mesas, Luck Shot, níveis do bot
  physics.js         bolas com efeito (follow/draw/inglês), tabelas, caçapas, passo fixo
  rng.js             sorteio com semente (determinístico)
  rules/oito.js      8-ball (lisas × listradas, 8 cantada)
  rules/nove.js      9-ball (menor bola primeiro, 3 faltas)
  rules/sinuca.js    sinuca brasileira (regras CBBS: 7 bolas, castigo, bola livre, desempate)
  match.js           partida: vez (1v1, 2v2), validação, faltas, bola na mão, replay
  bot.js             bot que simula tacadas com a física de verdade (5 níveis)
  luck.js            Luck Shot
  economia.js        prêmios e taxa da casa (centavos inteiros)
src/services/api.js  backend simulado (perfil, depósito, mesas, extrato, Luck Shot)
src/ui/              a parte visual (pode ser refeita sem mexer no motor)
  theme.js           TODAS as cores/estilos do que é desenhado no canvas
  styles.css         variáveis CSS no topo: cores, fontes, raios
  render.js          desenho da mesa, bolas, mira e taco
  app.js             telas, controles e o loop do jogo
docs/ANTICHEAT.md    como pensar o anti-cheat (com medição do risco do Luck Shot)
```

## Trocar o visual

- Cores do pano, madeira, bolas, linha-guia, taco: `src/ui/theme.js`.
- Cores e fontes das telas: variáveis no topo de `src/ui/styles.css`.
- Layout das telas: `src/ui/index.html` + `styles.css`.
- `app.js` só conversa com o motor por funções (`criaPartida`,
  `iniciaTacada`, `avanca`, `concluiTacada`, `planejaBot`…). Dá para
  trocar o canvas por outra coisa (Pixi, Phaser, nativo) mantendo
  `src/engine` e `src/services`.

## Trocar o backend

`src/services/api.js` é assíncrono de propósito: cada método vira uma
chamada HTTP/WebSocket sem mudar a interface. O servidor real usa o
mesmo `src/engine` para validar e refazer as partidas (`refazPartida`).
Veja `docs/ANTICHEAT.md` antes de ligar dinheiro real.

## Para testes automáticos

`window.__taco` expõe o estado e atalhos (`jogar`, `dispara`,
`turbo.x` para acelerar o tempo). Remover antes de produção.
