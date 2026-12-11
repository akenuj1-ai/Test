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
  skins.js           catálogo de skins (bolas, mesas, tacos), raridade, nível e XP
  ballfx.js          bolas 3D: orientação por bola, giram com o rolamento do motor (follow, puxada, efeito)
  render.js          mesa (madeira, feltro, caçapas, diamantes), mira com bola fantasma, taco
  icons.js           ícones SVG, logo e fichas de cassino (tudo em código)
  theme.js           valores do canvas que não dependem de skin
  fonts.css          Lilita One + Outfit embutidas em base64 (o jogo funciona offline)
  styles.css         variáveis CSS no topo: cores, fontes, raios
  index.html         telas
  app.js             lobby, skins, partida, controles e o loop do jogo
docs/ANTICHEAT.md    como pensar o anti-cheat (com medição do risco do Luck Shot)
```

## Trocar o visual

- Skins de bola, mesa e taco: `src/ui/skins.js` (um item novo na lista já aparece na loja).
  Um estilo novo de bola (como Neon ou Mármore) é uma função em `ballfx.js` que
  recebe o ponto da superfície e devolve a cor.
- Linha-guia, cor padrão do pano de cada modo: `src/ui/theme.js`.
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

`window.__taco` expõe o estado e atalhos (`jogar`, `dispara`, `vista`,
`turbo.x` para acelerar o tempo). Remover antes de produção.

## Como as bolas rolam

O motor já calcula, para cada bola, a velocidade do centro (`vx, vy`), a da
superfície (`rx, ry`) e o efeito lateral (`sz`). `ballfx.js` transforma isso
em velocidade angular e gira um quaternion por bola. A textura é procedural:
para cada pixel da esfera ele descobre qual ponto da bola aparece ali e pinta
conforme a skin. Nada disso entra no motor, então o resultado das partidas
continua idêntico no servidor.
