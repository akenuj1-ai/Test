/**
 * Interface: telas, entrada (toque e mouse), laço de animação.
 * Regras, física e bot vêm do motor; dinheiro e resultado vêm da api.
 */

import { W, H, R, RAIL, TACOS, FISICA, RELOGIO_TACADA, CACAPAS, LUCK } from '../engine/config.js';
import { criaPartida, assentoDaVez, iniciaTacada, avanca, concluiTacada, validaTacada, opcoesVisada, alvosLegais, precisaCacapa, castigoAtual, podeRecusar, recusar, estourouTempo, regraDe, REGRAS } from '../engine/match.js';
import { lancaRaio, criaMundo, tacar, passo, continua } from '../engine/physics.js';
import { colocacaoValida, ZONAS } from '../engine/rules/comum.js';
import { planejaBot } from '../engine/bot.js';
import { criaLuck, DOURADA } from '../engine/luck.js';
import { criaRng, sementeNova, aleatorio, inteiro } from '../engine/rng.js';
import { criaApi, armazemNavegador, FORMATOS, DEPOSITO_MIN, DEPOSITO_MAX } from '../services/api.js';
import { TEMA } from './theme.js';
import { desenhaMesa, desenhaGuia, desenhaTaco } from './render.js';
import { acordaSom, som, setMudo, estaMudo } from './sound.js';
import { SKINS, RARIDADE, acha, nivelDe, progresso, xpDaPartida } from './skins.js';
import { criaBolasFx, recarregaGlifos } from './ballfx.js';
import { icone, logoSvg, fichaSvg, corDaFicha } from './icons.js';

{
  const api = criaApi(armazemNavegador());
  const cat = api.catalogo();
  const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const moeda = (/** @type {number} */ c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const curta = (/** @type {number} */ c) => (c % 100 === 0 ? `R$ ${(c / 100).toLocaleString('pt-BR')}` : moeda(c));
  const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => Math.max(a, Math.min(b, v));
  const dorme = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));
  /** Cria elemento com texto seguro. @param {string} tag @param {Record<string,string>} [at] @param {(string|Node)[]} [filhos] */
  function el(tag, at = {}, filhos = []) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(at)) { if (k === 'class') e.className = v; else if (k === 'style') e.setAttribute('style', v); else e.setAttribute(k, v); }
    for (const f of filhos) e.append(f);
    return e;
  }
  const NOME_REGRA = { sinuca: 'Sinuca brasileira', '8ball': '8-ball', '9ball': '9-ball' };

  /** @type {{ regra:'sinuca'|'8ball'|'9ball', formato:'1v1'|'2v2'|'bot', vista:'jogar'|'luck'|'skins', skin:{bolas:string, mesas:string, tacos:string}, xp:number, liberaTudo:boolean, mudo:boolean, perfil:any }} */
  const L = { regra: 'sinuca', formato: '1v1', vista: 'jogar', skin: { bolas: 'resina', mesas: 'modo', tacos: 'madeira' }, xp: 0, liberaTudo: false, mudo: false, perfil: { saldo: 0, stats: { v: 0, d: 0, luckN: 0, luckPago: 0, luckGanho: 0 } } };
  try {
    const p = JSON.parse(localStorage.getItem('tacoDeOuro.lobby') ?? '{}');
    if (p.regra in REGRAS) L.regra = p.regra; if (p.formato in FORMATOS) L.formato = p.formato;
    if (p.skin) for (const t of /** @type {const} */ (['bolas', 'mesas', 'tacos'])) if (SKINS[t].some((x) => x.id === p.skin[t])) L.skin[t] = p.skin[t];
    if (Number.isFinite(p.xp)) L.xp = Math.max(0, p.xp); L.liberaTudo = !!p.liberaTudo; L.mudo = !!p.mudo;
  } catch { /* sem preferências */ }
  setMudo(L.mudo);
  const lembra = () => { try { localStorage.setItem('tacoDeOuro.lobby', JSON.stringify({ regra: L.regra, formato: L.formato, skin: L.skin, xp: L.xp, liberaTudo: L.liberaTudo, mudo: L.mudo })); } catch { /* ok */ } };

  // ===================== modal e avisos =====================
  /** @param {{titulo:string, texto?:string, grande?:string, selo?:string, xp?:string, corpo?:Node[], acoes?:[string, ()=>void, boolean?][]}} o */
  function modal(o) {
    const c = $('modalCard'); c.replaceChildren();
    c.append(el('h2', {}, [o.titulo]));
    if (o.grande) c.append(el('div', { class: 'grande' }, [o.grande]));
    if (o.selo || o.xp) c.append(el('div', {}, [o.selo ? el('span', { class: 'selo' }, [o.selo]) : '', o.xp ? el('span', { class: 'xpGanho' }, [o.xp]) : '']));
    if (o.texto) c.append(el('p', {}, [o.texto]));
    for (const n of o.corpo ?? []) c.append(n);
    if (o.acoes?.length) {
      const a = el('div', { class: 'acoes' });
      o.acoes.forEach(([rot, f, desab], i) => { const b = el('button', { class: i ? 'btn alt' : 'btn' }, [rot]); /** @type {HTMLButtonElement} */ (b).disabled = !!desab; b.onclick = () => { fechaModal(); f(); }; a.append(b); });
      c.append(a);
    }
    $('modal').hidden = false;
    /** @type {HTMLElement|null} */ (c.querySelector('button'))?.focus();
  }
  const fechaModal = () => { $('modal').hidden = true; };
  const erro = (/** @type {unknown} */ e) => modal({ titulo: 'Ops', texto: e instanceof Error ? e.message : String(e), acoes: [['Ok', () => {}]] });
  let toastT = 0;
  function toast(/** @type {string} */ t, ms = 2600) { const m = $('msg'); m.textContent = t; m.style.opacity = '1'; clearTimeout(toastT); toastT = setTimeout(() => { m.style.opacity = '0'; }, ms); }

  // ===================== carteira =====================
  async function atualizaPerfil() {
    L.perfil = await api.perfil();
    $('saldo').textContent = moeda(L.perfil.saldo);
    montaLobby();
  }

  function depositar() {
    let valor = 5000;
    const valores = el('div', { class: 'valores' });
    const inp = /** @type {HTMLInputElement} */ (el('input', { type: 'number', inputmode: 'decimal', min: String(DEPOSITO_MIN / 100), max: String(DEPOSITO_MAX / 100), step: '1', 'aria-label': 'Outro valor em reais', placeholder: 'Outro valor' }));
    const marca = () => valores.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(Number(/** @type {HTMLElement} */ (b).dataset.v) === valor)));
    for (const v of [1000, 2000, 5000, 10000, 20000, 50000]) {
      const b = el('button', { 'data-v': String(v) }, [curta(v)]);
      b.onclick = () => { valor = v; inp.value = ''; marca(); };
      valores.append(b);
    }
    inp.oninput = () => { valor = Math.round(Number(inp.value) * 100); marca(); };
    marca();
    modal({
      titulo: 'Depositar',
      corpo: [el('div', { class: 'aviso' }, ['Modo teste: nenhum pagamento real é feito.']), valores, el('label', { class: 'campo' }, ['R$', inp]), el('p', {}, [`Pix · mínimo ${curta(DEPOSITO_MIN)}, máximo ${curta(DEPOSITO_MAX)}`])],
      acoes: [['Gerar Pix', async () => {
        try { mostraPix(await api.criarDeposito({ valor })); } catch (e) { erro(e); }
      }], ['Cancelar', () => {}]],
    });
  }
  /** @param {{id:string, valor:number, copiaECola:string}} dep */
  function mostraPix(dep) {
    const copiar = el('button', { class: 'btn alt' }, ['Copiar código']);
    copiar.onclick = async () => { try { await navigator.clipboard.writeText(dep.copiaECola); copiar.textContent = 'Copiado'; } catch { copiar.textContent = 'Não deu para copiar'; } };
    modal({
      titulo: `Pix de ${curta(dep.valor)}`,
      corpo: [el('div', { class: 'aviso' }, ['Modo teste: o código abaixo é falso. Use "Simular pagamento".']), el('div', { class: 'pix' }, [dep.copiaECola]), el('div', { class: 'acoes', style: 'margin-bottom:14px' }, [copiar])],
      acoes: [['Simular pagamento', async () => {
        try { await api.confirmarDepositoTeste(dep.id); await atualizaPerfil(); modal({ titulo: 'Depósito confirmado', grande: `+${moeda(dep.valor)}`, texto: `Saldo: ${moeda(L.perfil.saldo)}`, acoes: [['Jogar', () => {}]] }); } catch (e) { erro(e); }
      }], ['Fechar', () => {}]],
    });
  }
  async function extrato() {
    const itens = await api.extrato();
    const ul = el('ul', { class: 'extrato' });
    if (!itens.length) ul.append(el('li', {}, ['Nenhuma movimentação ainda.']));
    for (const i of itens) {
      const quando = new Date(i.quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      ul.append(el('li', {}, [el('div', {}, [i.desc, el('small', {}, [`${quando} · saldo ${moeda(i.saldo)}`])]), el('span', { class: i.valor > 0 ? 'mais' : 'menos' }, [(i.valor > 0 ? '+' : '−') + moeda(Math.abs(i.valor))])]));
    }
    const s = L.perfil.stats;
    modal({ titulo: 'Extrato', texto: `Saldo ${moeda(L.perfil.saldo)} · ${s.v} vitórias, ${s.d} derrotas`, corpo: [ul], acoes: [['Fechar', () => {}], ['Depositar', depositar]] });
  }
  $('btDepositar').onclick = () => { acordaSom(); depositar(); };
  $('btExtrato').onclick = () => { extrato().catch(erro); };

  // ===================== skins e progresso =====================
  const nivelAtual = () => nivelDe(L.xp);
  const livre = (/** @type {{nivel:number}} */ it) => L.liberaTudo || it.nivel <= nivelAtual();
  /** Skin equipada; se ainda estiver bloqueada, a primeira da lista. @param {'bolas'|'mesas'|'tacos'} tipo */
  const skinDe = (tipo) => { const s = acha(tipo, L.skin[tipo]); return livre(s) ? s : SKINS[tipo][0]; };
  const tacoStats = () => /** @type {keyof typeof TACOS} */ (skinDe('tacos').stats);
  const aparencia = () => ({ skinBolas: skinDe('bolas').id, skinMesa: skinDe('mesas').id });
  /** Soma XP; devolve o novo nível se subiu. @param {number} n */
  function ganhaXp(n) { const antes = nivelAtual(); L.xp += n; lembra(); return nivelAtual() > antes ? nivelAtual() : 0; }
  /** Ícone SVG dentro de um span. @param {string} nome @param {number} [tam] */
  function ico(nome, tam = 20) { const s = el('span', { class: 'ic' }); s.innerHTML = icone(nome, tam); return s; }
  /** @param {string} html */
  function svg(html) { const s = el('span', { class: 'svg' }); s.innerHTML = html; return s; }

  function pintaTopo() {
    const pr = progresso(L.xp);
    $('nivelNum').textContent = String(pr.nivel);
    $('nivelAnel').style.setProperty('--p', String(clamp(pr.fracao, 0, 1)));
    $('btNivel').title = `Nível ${pr.nivel} · faltam ${pr.falta} XP`;
    $('btSom').innerHTML = icone(estaMudo() ? 'mudo' : 'som', 22); $('btSomJogo').innerHTML = $('btSom').innerHTML;
    $('btSom').setAttribute('aria-label', estaMudo() ? 'Som desligado' : 'Som ligado'); $('btSomJogo').setAttribute('aria-label', estaMudo() ? 'Som desligado' : 'Som ligado');
  }
  const alternaSom = () => { setMudo(!estaMudo()); L.mudo = estaMudo(); lembra(); pintaTopo(); acordaSom(); };
  $('btSom').onclick = alternaSom; $('btSomJogo').onclick = alternaSom;
  $('btNivel').onclick = () => {
    const pr = progresso(L.xp);
    modal({ titulo: `Nível ${pr.nivel}`, texto: `${pr.xp} XP. Faltam ${pr.falta} XP para o nível ${pr.nivel + 1}. Cada partida rende XP: vitória +40, derrota +15. O nível libera skins.`, acoes: [['Ver skins', () => vista('skins')], ['Fechar', () => {}]] });
  };

  // ===================== lobby =====================
  const fxPrevia = criaBolasFx();
  /** Desenha uma mesa pequena num canvas. @param {HTMLCanvasElement} cv @param {string} regra @param {import('../engine/physics.js').Bola[]} bolas @param {Record<string,any>} [extra] */
  function previa(cv, regra, bolas, extra = {}) {
    const r = cv.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.min(2, devicePixelRatio || 1), k = r.width * dpr / (W + 2 * RAIL);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
    c.setTransform(k, 0, 0, k, RAIL * k, RAIL * k);
    desenhaMesa(c, { regra, pano: TEMA.pano[/** @type {'sinuca'} */ (regra)], bolas, rot: 0, escala: k, fx: fxPrevia, ...aparencia(), ...extra });
  }
  const PREVIAS = Object.fromEntries(Object.keys(REGRAS).map((k) => [k, REGRAS[/** @type {'sinuca'} */ (k)].monta(criaRng(7)).bolas]));
  const LUCK_PREVIA = criaLuck(20260);

  // ---- mesa que joga sozinha: enfeita o lobby e mostra as bolas rolando ----
  /** @param {HTMLCanvasElement} cv @param {() => string} getRegra */
  function criaDemo(cv, getRegra) {
    const fx = criaBolasFx(), rng = criaRng(sementeNova());
    /** @type {{regra:string, mundo:import('../engine/physics.js').Mundo, fase:'pausa'|'mira'|'golpe'|'rola', t0:number, plano:null|{ang:number,forca:number,ex:number,ey:number}, acc:number, tacadas:number, puxada:number}} */
    const d = { regra: '', mundo: /** @type {any} */ (null), fase: 'pausa', t0: 0, plano: null, acc: 0, tacadas: 0, puxada: 0 };
    function novaMesa(/** @type {string} */ regra) {
      d.regra = regra; fx.reinicia();
      d.mundo = criaMundo(REGRAS[/** @type {'sinuca'} */ (regra)].monta(criaRng(sementeNova())).bolas.map((b) => ({ ...b })));
      d.tacadas = 0; d.fase = 'pausa'; d.t0 = performance.now() - 300; d.puxada = 0;
    }
    function planeja(/** @type {number} */ agora) {
      const c = d.mundo.bolas.find((b) => b.n === 0 && !b.fora), alvos = d.mundo.bolas.filter((b) => !b.fora && b.n !== 0);
      if (!c || alvos.length < 3 || d.tacadas > 7) return novaMesa(d.regra);
      alvos.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
      const alvo = d.tacadas === 0 ? alvos[0] : alvos[inteiro(rng, Math.min(3, alvos.length))];
      d.plano = { ang: Math.atan2(alvo.y - c.y, alvo.x - c.x) + (aleatorio(rng) - 0.5) * 0.05, forca: d.tacadas === 0 ? 0.9 : 0.4 + aleatorio(rng) * 0.4, ex: (aleatorio(rng) - 0.5) * 0.8, ey: (aleatorio(rng) - 0.5) * 1.2 };
      d.fase = 'mira'; d.t0 = agora; d.puxada = 0;
    }
    return {
      /** @param {number} agora @param {number} dt */
      tick(agora, dt) {
        const r = cv.getBoundingClientRect();
        if (document.hidden || !r.width || r.bottom < 0 || r.top > innerHeight) return;
        if (d.regra !== getRegra()) novaMesa(getRegra());
        const pl = d.plano;
        if (d.fase === 'pausa' && agora - d.t0 > 800) planeja(agora);
        else if (d.fase === 'mira' && pl) { const k = (agora - d.t0) / 1500; d.puxada = pl.forca * clamp((k - 0.3) / 0.55, 0, 1); if (k >= 1) { d.fase = 'golpe'; d.t0 = agora; } }
        else if (d.fase === 'golpe' && pl) {
          const k = clamp((agora - d.t0) / 110, 0, 1); d.puxada = pl.forca * (1 - k) - 0.045 * k;
          if (k >= 1) { tacar(d.mundo, { ang: pl.ang, forca: pl.forca, efeitoX: pl.ex, efeitoY: pl.ey }, TACOS.padrao); d.fase = 'rola'; d.acc = 0; d.puxada = 0; }
        } else if (d.fase === 'rola') {
          d.acc += Math.min(dt, 0.05);
          const n = Math.min(80, Math.floor(d.acc / FISICA.DT)); d.acc -= n * FISICA.DT;
          for (let i = 0; i < n && continua(d.mundo); i++) passo(d.mundo);
          fx.atualiza(d.mundo.bolas, n * FISICA.DT);
          if (!continua(d.mundo)) { d.fase = 'pausa'; d.t0 = agora; d.tacadas++; }
        }
        // desenho
        const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        const k = w / (W + 2 * RAIL), c = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
        c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
        c.setTransform(k, 0, 0, k, RAIL * k, RAIL * k);
        desenhaMesa(c, { regra: d.regra, pano: TEMA.pano[/** @type {'sinuca'} */ (d.regra)], bolas: d.mundo.bolas, rot: 0, escala: k, fx, ...aparencia() });
        const bc = d.mundo.bolas.find((b) => b.n === 0 && !b.fora);
        if (bc && pl && (d.fase === 'mira' || d.fase === 'golpe')) desenhaTaco(c, bc, pl.ang, d.puxada, skinDe('tacos').id);
      },
    };
  }
  const demos = [criaDemo($('demo'), () => L.regra), criaDemo($('skinPrevia'), () => '8ball')];

  // ---- navegação entre as três vistas ----
  const VISTAS = /** @type {const} */ ([['jogar', 'Jogar', 'vJogar'], ['luck', 'Luck Shot', 'vLuck'], ['skins', 'Skins', 'vSkins']]);
  function montaNav() {
    for (const id of ['navTopo', 'navBaixo']) {
      $(id).replaceChildren(...VISTAS.map(([k, rot]) => {
        const b = el('button', { 'data-v': k }, [ico(k, id === 'navBaixo' ? 24 : 20), el('span', {}, [rot])]);
        b.onclick = () => { acordaSom(); vista(k); };
        return b;
      }));
    }
  }
  /** @param {'jogar'|'luck'|'skins'} id */
  function vista(id) {
    L.vista = id;
    for (const [k, , v] of VISTAS) $(v).hidden = k !== id;
    document.querySelectorAll('#navTopo button, #navBaixo button').forEach((b) => { if (/** @type {HTMLElement} */ (b).dataset.v === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    scrollTo(0, 0);
    montaLobby();
  }
  $('rapido').onclick = () => { acordaSom(); jogar({ regra: L.regra, formato: 'bot', aposta: 0, nivel: 2 }); };

  function montaLobby() {
    pintaTopo();
    if (L.vista === 'skins') return montaSkins();
    if (L.vista === 'luck') return montaLuck();
    // modos de jogo
    const rg = $('regras');
    if (!rg.childElementCount) {
      for (const k of /** @type {const} */ (['sinuca', '8ball', '9ball'])) {
        const b = el('button', { class: 'regra', 'data-r': k }, [el('canvas', { 'aria-hidden': 'true' }), el('b', {}, [NOME_REGRA[k]]), el('span', {}, [REGRAS[k].resumo])]);
        b.onclick = () => { L.regra = k; lembra(); montaLobby(); };
        rg.append(b);
      }
    }
    rg.querySelectorAll('.regra').forEach((b) => b.setAttribute('aria-pressed', String(/** @type {HTMLElement} */ (b).dataset.r === L.regra)));
    rg.querySelectorAll('canvas').forEach((cv) => { const k = /** @type {HTMLElement} */ (cv.parentElement).dataset.r ?? 'sinuca'; previa(/** @type {HTMLCanvasElement} */ (cv), k, PREVIAS[k]); });
    $('rapidoInfo').textContent = `${NOME_REGRA[L.regra]} · contra o bot · grátis`;
    // formatos
    const ICONES_FORMATO = { '1v1': 'um', '2v2': 'dois', bot: 'bot' };
    $('formatos').replaceChildren(...Object.entries(FORMATOS).map(([k, f]) => {
      const b = el('button', { role: 'tab', 'aria-selected': String(k === L.formato) }, [ico(ICONES_FORMATO[/** @type {'bot'} */ (k)], 20), el('span', {}, [f.nome])]);
      b.onclick = () => { L.formato = /** @type {'1v1'} */ (k); lembra(); montaLobby(); };
      return b;
    }));
    $('formatoInfo').textContent = {
      '1v1': 'Você contra outro jogador. No beta, o adversário é um bot de teste até o modo online ficar pronto.',
      '2v2': 'Você e um parceiro contra dois. A vez alterna: você, rival, parceiro, rival. No beta, os outros três são bots de teste.',
      bot: 'Treino grátis contra o bot, em cinco níveis.',
    }[L.formato];
    // mesas
    const ms = $('mesas'); ms.replaceChildren();
    if (L.formato === 'bot') {
      const cores = [500, 1000, 2500, 5000, 10000];
      for (const n of cat.niveis) {
        const b = el('button', { class: 'mesa', style: `--c1:${corDaFicha(cores[n.nivel - 1])[0]}` }, [
          svg(fichaSvg(cores[n.nivel - 1], String(n.nivel), 62)),
          el('span', { class: 'mesaInfo' }, [el('b', {}, [n.nome]), el('small', {}, [`Nível ${n.nivel} de 5 · grátis`])]),
          el('span', { class: 'ir' }, ['Jogar']),
        ]);
        b.onclick = () => { acordaSom(); jogar({ regra: L.regra, formato: 'bot', aposta: 0, nivel: n.nivel }); };
        ms.append(b);
      }
    } else {
      for (const a of cat.apostas) {
        const falta = a > L.perfil.saldo;
        const b = el('button', { class: `mesa${falta ? ' falta' : ''}`, style: `--c1:${corDaFicha(a)[0]}` }, [
          svg(fichaSvg(a, a ? String(a / 100) : 'LIVRE', 62)),
          el('span', { class: 'mesaInfo' }, [
            el('b', {}, [a ? curta(a) : 'Grátis']),
            a ? el('small', {}, [L.formato === '2v2' ? 'Prêmio por jogador ' : 'Prêmio ', el('em', {}, [moeda(cat.premio(a))])]) : el('small', {}, ['Sem aposta, só diversão']),
          ]),
          el('span', { class: 'ir' }, [falta ? 'Depositar' : 'Jogar']),
        ]);
        b.onclick = () => { acordaSom(); if (falta) depositar(); else jogar({ regra: L.regra, formato: L.formato, aposta: a }); };
        ms.append(b);
      }
    }
    const tc = skinDe('tacos'), trocar = el('button', { class: 'btn alt' }, ['Trocar taco']);
    trocar.onclick = () => { skinAba = 'tacos'; vista('skins'); };
    $('tacoInfo').replaceChildren(`Taco: ${tc.nome}.`, ' Nas mesas pagas todos jogam com os mesmos atributos; só o visual muda.', trocar);
  }

  // ---- Luck Shot ----
  const corMult = (/** @type {number} */ m) => (m >= 10 ? '#ef476f' : m >= 5 ? '#b983ff' : m >= 3 ? '#4cc9f0' : '#2dd4a0');
  function montaLuck() {
    $('multsLista').replaceChildren(...[...new Set(LUCK.MULTIPLICADORES)].map((m) => el('span', { style: `--c:${corMult(m)}` }, [`x${String(m).replace('.', ',')}`])));
    $('fichas').replaceChildren(...cat.luck.map((v) => {
      const b = el('button', { 'aria-label': `Luck Shot de ${curta(v)}` });
      b.append(svg(fichaSvg(v, String(v / 100), 74)));
      b.onclick = () => { acordaSom(); if (v > L.perfil.saldo) depositar(); else jogarLuck(v); };
      return b;
    }));
    const s = L.perfil.stats;
    $('luckStats').replaceChildren(
      el('p', {}, [el('b', {}, [String(s.luckN)]), ' tacadas · pago ', el('b', {}, [moeda(s.luckPago)]), ' · ganho ', el('b', {}, [moeda(s.luckGanho)])]),
      el('p', {}, ['Retorno observado: ', el('b', {}, [s.luckPago ? `${(s.luckGanho / s.luckPago * 100).toFixed(1).replace('.', ',')}%` : '—'])]),
    );
    previa(/** @type {HTMLCanvasElement} */ ($('luckPrevia')), 'luck', criaMundo(LUCK_PREVIA.bolas.map((b) => ({ ...b }))).bolas, { mults: LUCK_PREVIA.mult });
  }

  // ---- Skins ----
  let skinAba = /** @type {'bolas'|'mesas'|'tacos'} */ ('bolas');
  function montaSkins() {
    const pr = progresso(L.xp);
    const fio = el('div', { class: 'fio', style: `--p:${clamp(pr.fracao, 0, 1)}` }, [el('i')]);
    $('xpBarra').replaceChildren(el('b', {}, [`Nível ${pr.nivel}`]), fio, el('span', {}, [`faltam ${pr.falta} XP`]));
    /** @type {HTMLInputElement} */ ($('liberaTudo')).checked = L.liberaTudo;
    $('liberaTudo').onchange = (e) => { L.liberaTudo = /** @type {HTMLInputElement} */ (e.target).checked; lembra(); montaSkins(); };
    $('skinAbas').replaceChildren(...[['bolas', 'Bolas'], ['mesas', 'Mesas'], ['tacos', 'Tacos']].map(([k, rot]) => {
      const b = el('button', { role: 'tab', 'aria-selected': String(k === skinAba) }, [rot]);
      b.onclick = () => { skinAba = /** @type {'bolas'} */ (k); montaSkins(); };
      return b;
    }));
    const lista = $('skinsLista'); lista.replaceChildren();
    for (const it of /** @type {any[]} */ (SKINS[skinAba])) {
      const aberta = livre(it), ativa = skinDe(skinAba).id === it.id;
      const cv = /** @type {HTMLCanvasElement} */ (el('canvas', { 'aria-hidden': 'true' }));
      const b = el('button', { class: `skin${aberta ? '' : ' preso'}`, 'aria-pressed': String(ativa), style: `--r:${RARIDADE[/** @type {'comum'} */ (it.raridade)].cor}` }, [cv, el('b', {}, [it.nome]), el('small', {}, [RARIDADE[/** @type {'comum'} */ (it.raridade)].nome])]);
      if (skinAba === 'tacos') { const st = TACOS[/** @type {'padrao'} */ (it.stats)]; b.append(el('span', { class: 'detalhe' }, [`força ${Math.round(st.forca * 100)} · efeito ${Math.round(st.efeito * 100)} · mira ${Math.round(st.mira * 100)}`])); }
      if (!aberta) { const t = el('span', { class: 'tranca' }, [ico('cadeado', 14), `Nível ${it.nivel}`]); b.append(t); }
      b.onclick = () => { if (!aberta) { toast(`Chega ao nível ${it.nivel} para liberar`, 2200); return; } L.skin[skinAba] = it.id; lembra(); montaSkins(); };
      lista.append(b);
      pintaSkin(cv, skinAba, it);
    }
  }
  /** Miniatura de cada skin. @param {HTMLCanvasElement} cv @param {'bolas'|'mesas'|'tacos'} tipo @param {any} it */
  function pintaSkin(cv, tipo, it) {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    if (!r.width) return;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
    if (tipo === 'bolas') {
      const px = Math.min(cv.height * 0.9, cv.width / 3.3), ns = [3, 12, 8];
      ns.forEach((n, i) => { const sp = fxPrevia.sprite(n, '8ball', it.id, px); c.drawImage(sp, cv.width / 2 + (i - 1) * px * 1.08 - px / 2, (cv.height - px) / 2, px, px); });
    } else if (tipo === 'mesas') {
      const k = cv.width / (W + 2 * RAIL);
      c.setTransform(k, 0, 0, k, RAIL * k, RAIL * k + (cv.height - cv.width * 576 / 1076) / 2);
      desenhaMesa(c, { regra: '8ball', pano: TEMA.pano['8ball'], bolas: [], rot: 0, escala: k, fx: fxPrevia, skinBolas: 'resina', skinMesa: it.id });
    } else {
      const k = cv.width / 470;
      c.setTransform(k, 0, 0, k, 8 * k, cv.height / 2);
      desenhaTaco(c, { x: 464, y: 0 }, 0, 0, it.id);
    }
  }

  // ===================== mesa: estado =====================
  /**
   * @type {null | {
   *  tipo:'partida'|'luck', m?:import('../engine/match.js').Partida, partidaId?:string, cfg?:any, aposta:number, premio:number,
   *  luck?:{id:string, est:ReturnType<typeof criaLuck>, entrada:number, pedido:Promise<any>|null, cacapa:number|null}, mundo:import('../engine/physics.js').Mundo,
   *  mira:{ang:number, forca:number, ex:number, ey:number}, cantada:number|null, sugerida:number|null, rolando:boolean, acc:number,
   *  relogio:number|null, bot:null|{a0:number, da:number, t0:number, t:import('../engine/match.js').Tacada}, pensando:boolean, rngBot:{s:number}, fim:boolean,
   *  fx:ReturnType<typeof criaBolasFx>, golpe:null|{t0:number, forca:number}
   * }}
   */
  let J = null;
  const cv = /** @type {HTMLCanvasElement} */ ($('cv'));
  const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
  let M = new DOMMatrix(), MI = new DOMMatrix(), rot = 0, esc = 1;

  function layout() {
    const r = $('wrap').getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const TW = W + 2 * RAIL + 8, TH = H + 2 * RAIL + 8, retrato = r.height > r.width * 1.05;
    rot = retrato ? Math.PI / 2 : 0;
    const s = retrato ? Math.min(r.width / TH, r.height / TW) : Math.min(r.width / TW, r.height / TH);
    M = new DOMMatrix().translate(r.width / 2, r.height / 2).rotate(retrato ? 90 : 0).scale(s).translate(-W / 2, -H / 2);
    MI = M.inverse(); esc = s * dpr;
    pintaForca(); pintaEfeito();
  }
  addEventListener('resize', () => { if (J) layout(); else montaLobby(); });
  document.fonts?.ready.then(() => { recarregaGlifos(); montaLobby(); });

  const branca = () => /** @type {import('../engine/physics.js').Bola} */ (J?.mundo.bolas.find((b) => b.n === 0));
  const assento = () => (J?.m ? J.m.assentos[assentoDaVez(J.m)] : null);
  /** O jogador deste aparelho pode mexer agora? */
  function podeAgir() {
    if (!J || J.rolando || J.fim || J.golpe) return false;
    if (J.tipo === 'luck') return !J.luck?.pedido;
    const m = /** @type {NonNullable<typeof J.m>} */ (J.m);
    return m.fase === 'mira' && assento()?.ctrl === 'local' && !J.bot && !J.pensando;
  }

  function mostraJogo() {
    $('lobby').hidden = true; $('navBaixo').hidden = true; document.querySelector('.topo')?.setAttribute('hidden', '');
    $('jogo').hidden = false; fechaModal();
    layout();
  }
  function voltaLobby() {
    J = null;
    $('jogo').hidden = true; $('busca').hidden = true; fechaModal();
    document.querySelector('.topo')?.removeAttribute('hidden');
    $('lobby').hidden = false; $('navBaixo').hidden = false;
    atualizaPerfil().catch(erro);
  }

  // ===================== partida =====================
  /** @param {{regra:'sinuca'|'8ball'|'9ball', formato:'1v1'|'2v2'|'bot', aposta:number, nivel?:number}} cfg */
  async function jogar(cfg) {
    $('buscaTit').textContent = cfg.formato === 'bot' ? 'Preparando a mesa…' : 'Procurando adversário…';
    $('buscaAssentos').replaceChildren();
    $('busca').hidden = false;
    let r;
    try { r = await api.entrarNaMesa({ ...cfg, taco: tacoStats() }); } catch (e) { $('busca').hidden = true; erro(e); return; }
    $('buscaTit').textContent = cfg.formato === '2v2' ? 'Times formados' : 'Mesa pronta';
    $('buscaAssentos').replaceChildren(...r.config.assentos.map((/** @type {any} */ a) => el('div', { class: `t${a.time}` }, [a.nome])));
    await dorme(900);
    $('busca').hidden = true;
    const m = criaPartida(r.config);
    J = { tipo: 'partida', m, partidaId: r.partidaId, cfg, aposta: r.aposta, premio: r.premio, mundo: m.mundo, mira: { ang: 0, forca: 0, ex: 0, ey: 0 }, cantada: null, sugerida: null, rolando: false, acc: 0, relogio: null, bot: null, pensando: false, rngBot: criaRng(sementeNova()), fim: false, fx: criaBolasFx(), golpe: null };
    mostraJogo();
    iniciaVez(true);
    atualizaPerfil().catch(() => {});
  }

  /** Começa a vez de quem joga agora. */
  function iniciaVez(primeira = false) {
    if (!J?.m) return;
    const m = J.m;
    J.mundo = m.mundo;
    J.mira.forca = 0; J.mira.ex = 0; J.mira.ey = 0; J.cantada = null;
    pintaEfeito(); pintaForca();
    const c = branca(), alvo = m.mundo.bolas.find((b) => !b.fora && b.n === (m.visada ?? alvosLegais(m)[0]));
    if (c && alvo) J.mira.ang = Math.atan2(alvo.y - c.y, alvo.x - c.x);
    const s = /** @type {import('../engine/match.js').Assento} */ (assento());
    hud(); visadas();
    if (s.ctrl === 'bot') { J.relogio = null; vezDoBot(); return; }
    J.relogio = performance.now() + RELOGIO_TACADA * 1000;
    const quem = J.m.ordem[J.m.time].length > 1 ? `${s.nome}, sua vez` : 'Sua vez';
    if (m.bolaNaMao) toast(`${primeira ? 'Saída. ' : ''}${quem}: bola na mão — arraste a branca (${ZONAS[m.bolaNaMao].nome})`, 4000);
    else if (precisaCacapa(m)) toast('Na 8: toque numa caçapa para cantar', 3500);
    else if (!primeira) toast(quem, 1500);
  }

  function vezDoBot() {
    if (!J?.m) return;
    const m = J.m, s = /** @type {import('../engine/match.js').Assento} */ (assento());
    J.pensando = true;
    toast(`${s.nome} está pensando…`, 1500);
    setTimeout(() => {
      if (!J || J.m !== m || m.fase !== 'mira') return;
      const t = planejaBot(m, s.nivel ?? 2, J.rngBot);
      const c = branca();
      if (t.branca && c) { c.x = t.branca.x; c.y = t.branca.y; }
      if (t.visada != null) m.visada = t.visada;
      if (t.cacapa != null) J.cantada = t.cacapa;
      J.pensando = false;
      const da = ((t.ang - J.mira.ang) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      J.bot = { a0: J.mira.ang, da, t0: performance.now(), t };
      visadas();
    }, 450);
  }

  /** Som das bolas e uma vibração curta quando uma bola cai. */
  const somEVibra = (/** @type {string} */ tipo, /** @type {number} */ f) => { som(tipo, f); if (tipo === 'cacapa' && !estaMudo()) navigator.vibrate?.(22); };

  /** @param {import('../engine/match.js').Tacada} t */
  function dispara(t) {
    if (!J?.m) return;
    try { iniciaTacada(J.m, t); } catch (e) { toast(e instanceof Error ? e.message : String(e)); return; }
    J.m.mundo.aoSom = somEVibra;
    J.relogio = null; J.golpe = { t0: performance.now(), forca: t.forca }; J.acc = 0; J.mira.forca = 0;
    visadas(); pintaForca();
  }

  function tacaHumano() {
    if (!J) return;
    if (J.tipo === 'luck') return tacaLuck();
    const m = /** @type {NonNullable<typeof J.m>} */ (J.m);
    /** @type {import('../engine/match.js').Tacada} */
    const t = { ang: J.mira.ang, forca: J.mira.forca, efeitoX: J.mira.ex, efeitoY: J.mira.ey };
    const c = branca();
    if (m.bolaNaMao && c) t.branca = { x: c.x, y: c.y };
    if (opcoesVisada(m)) t.visada = m.visada ?? undefined;
    if (precisaCacapa(m)) t.cacapa = J.cantada ?? J.sugerida ?? undefined;
    const e = validaTacada(m, t);
    if (e) { toast(e); return; }
    dispara(t);
  }

  /** @param {import('../engine/match.js').Resultado} res */
  function depoisDaTacada(res) {
    if (!J?.m) return;
    const m = J.m;
    const partes = [];
    if (res.falta) partes.push(`Falta: ${res.falta}`);
    partes.push(...res.msgs.filter((x) => !/^venceu|^encaçapou a bola|^fez três|^abandonou/.test(x)));
    if (m.fase === 'fim') { fimPartida(); return; }
    const s = /** @type {import('../engine/match.js').Assento} */ (assento());
    if (!res.continua || res.falta) partes.push(s.ctrl === 'local' ? 'sua vez' : `vez de ${s.nome}`);
    if (partes.length) toast(partes.join(' · '), 3200);
    iniciaVez();
  }

  async function fimPartida() {
    if (!J?.m || J.fim) return;
    J.fim = true;
    const m = J.m, ganhei = m.vencedor === 0, jogo = J;
    hud();
    modal({ titulo: 'Conferindo o resultado…', texto: 'O servidor está refazendo a partida a partir das tacadas.', corpo: [el('span', { class: 'carga' })] });
    let r;
    try { r = await api.finalizarPartida(/** @type {string} */ (jogo.partidaId), m.hist); } catch (e) { erro(e); return; }
    await atualizaPerfil();
    const ganho = xpDaPartida(ganhei, jogo.aposta), subiu = ganhaXp(ganho);
    const quem = m.assentos[m.ordem[/** @type {0|1} */ (m.vencedor)][0]];
    const placar = r.placar ? ` Placar ${r.placar[0]} × ${r.placar[1]}.` : '';
    const motivo = m.motivo.startsWith('venceu') ? '' : ` (${m.motivo})`;
    modal({
      titulo: ganhei ? 'Vitória!' : 'Derrota',
      grande: jogo.aposta ? (ganhei ? `+${moeda(r.premio)}` : `−${moeda(jogo.aposta)}`) : '',
      selo: `Conferido pelo servidor · ${m.hist.length} jogadas`, xp: `+${ganho} XP${subiu ? ` · nível ${subiu}!` : ''}`,
      texto: `${ganhei ? (m.ordem[0].length > 1 ? 'Seu time venceu' : 'Você venceu') : `${quem.nome.replace(' (bot de teste)', '')}${m.ordem[1].length > 1 ? ' e parceiro venceram' : ' venceu'}`}${motivo}.${placar}`,
      acoes: [[`Jogar de novo${jogo.aposta ? ` (${curta(jogo.aposta)})` : ''}`, () => jogar(jogo.cfg), jogo.aposta > L.perfil.saldo], ['Voltar ao lobby', voltaLobby]],
    });
  }

  // ===================== Luck Shot =====================
  /** @param {number} entrada */
  async function jogarLuck(entrada) {
    let r;
    try { r = await api.luckEntrar(entrada); } catch (e) { erro(e); return; }
    const est = criaLuck(r.seed);
    const mundo = criaMundo(est.bolas.map((b) => ({ ...b })));
    const [c, o] = mundo.bolas;
    J = { tipo: 'luck', luck: { id: r.luckId, est, entrada, pedido: null, cacapa: null }, aposta: entrada, premio: 0, mundo, mira: { ang: Math.atan2(o.y - c.y, o.x - c.x), forca: 0, ex: 0, ey: 0 }, cantada: null, sugerida: null, rolando: false, acc: 0, relogio: null, bot: null, pensando: false, rngBot: criaRng(1), fim: false, fx: criaBolasFx(), golpe: null };
    mostraJogo(); hud(); visadas();
    toast('Uma tacada: encaçape a dourada na caçapa de maior multiplicador', 4000);
    atualizaPerfil().catch(() => {});
  }
  function tacaLuck() {
    if (!J?.luck) return;
    const t = { ang: J.mira.ang, forca: J.mira.forca, efeitoX: J.mira.ex, efeitoY: J.mira.ey };
    if (t.forca <= 0.02) return;
    J.luck.pedido = api.luckTacar(J.luck.id, t);   // o servidor resolve; aqui só anima
    tacar(J.mundo, t, TACOS.padrao);
    J.mundo.aoSom = somEVibra;
    J.golpe = { t0: performance.now(), forca: t.forca }; J.acc = 0; J.mira.forca = 0; pintaForca();
  }
  async function fimLuck() {
    if (!J?.luck || J.fim) return;
    J.fim = true;
    const jogo = J, l = /** @type {NonNullable<typeof J.luck>} */ (J.luck);
    let r;
    try { r = await l.pedido; } catch (e) { erro(e); return; }
    l.cacapa = r.cacapa;
    await atualizaPerfil();
    const subiuL = ganhaXp(10);
    const txt = r.branca ? 'A branca caiu.' : r.mult ? `Caiu na caçapa x${String(r.mult).replace('.', ',')}!` : r.tocou ? 'A dourada ficou na mesa.' : 'A branca não tocou a dourada.';
    modal({
      titulo: r.premio ? 'Acertou!' : 'Não foi dessa vez', grande: r.premio ? `+${moeda(r.premio)}` : `−${moeda(l.entrada)}`, texto: txt, selo: 'Resolvido pelo servidor', xp: `+10 XP${subiuL ? ` · nível ${subiuL}!` : ''}`,
      acoes: [[`De novo (${curta(l.entrada)})`, () => jogarLuck(l.entrada), l.entrada > L.perfil.saldo], ['Voltar ao lobby', voltaLobby]],
    });
    void jogo;
  }

  // ===================== HUD =====================
  function hud() {
    if (!J) return;
    if (J.tipo === 'luck' && J.luck) {
      const l = J.luck;
      $('t0').replaceChildren(el('div', { class: 'nomes' }, [el('span', { class: 'vez' }, ['Você'])]), el('div', { class: 'info' }, [`saldo ${moeda(L.perfil.saldo)}`]));
      $('t0').className = 'time on';
      $('t1').replaceChildren(el('div', { class: 'nomes' }, ['Maior prêmio']), el('div', { class: 'info' }, [moeda(l.entrada * Math.max(...l.est.mult))]));
      $('t1').className = 'time dir';
      $('hRegra').textContent = 'Luck Shot'; $('hPremio').textContent = `Entrada ${curta(l.entrada)}`; $('relogio').textContent = '';
      return;
    }
    const m = /** @type {NonNullable<typeof J.m>} */ (J.m), pl = regraDe(m).placar(m), vez = assentoDaVez(m);
    for (const t of /** @type {const} */ ([0, 1])) {
      const box = $(`t${t}`);
      box.className = `time${t ? ' dir' : ''}${m.time === t && m.fase !== 'fim' ? ' on' : ''}`;
      const nomes = el('div', { class: 'nomes' }, m.ordem[t].map((i) => el('span', { class: i === vez && m.fase !== 'fim' ? 'vez' : '' }, [m.assentos[i].nome.replace(' (bot de teste)', ' · bot')])));
      const info = el('div', { class: 'info' }, [el('span', { class: 'pt' }, [pl[t].texto])]);
      for (const n of pl[t].bolas) info.append(bolaIcone(n, m.regra, 'bola ' + n));
      box.replaceChildren(nomes, info);
    }
    $('hRegra').textContent = `${NOME_REGRA[m.regra]} · ${FORMATOS[/** @type {'1v1'} */ (J.cfg.formato)].nome}`;
    $('hPremio').textContent = J.aposta ? `Prêmio ${moeda(J.premio)}` : 'Grátis';
  }

  /** Bolinha desenhada com a skin equipada (HUD e escolha da visada). */
  function bolaIcone(/** @type {number} */ n, /** @type {string} */ regra, /** @type {string} */ titulo) {
    const cv = fxPrevia.sprite(n, regra, skinDe('bolas').id, 44);
    cv.title = titulo; return cv;
  }

  /** Barra de bola visada (sinuca) e botão de passar a vez. */
  function visadas() {
    const box = $('visadas');
    if (!J?.m || J.m.regra !== 'sinuca' || J.m.fase !== 'mira' || J.rolando || J.fim) { box.hidden = true; return; }
    const m = J.m, ops = opcoesVisada(m) ?? [], local = assento()?.ctrl === 'local';
    const vez = Math.min(...ops);
    const filhos = [];
    const v = m.visada ?? vez;
    const castigo = castigoAtual(m);
    filhos.push(el('small', {}, [v === vez ? 'Bola da vez (livre)' : castigo ? `Bola ${v} · castigo ${castigo}` : `Bola ${v} (livre)`]));
    if (local) {
      for (const n of ops) {
        const bt = el('button', { class: 'bv', 'aria-pressed': String(n === v), 'aria-label': `Visar bola ${n}` }, [bolaIcone(n, 'sinuca', `bola ${n}`)]);
        bt.onclick = () => { if (!podeAgir()) return; m.visada = n; visadas(); };
        filhos.push(bt);
      }
      if (podeRecusar(m)) {
        const p = el('button', { class: 'btn alt passa' }, ['Passar a vez']);
        p.onclick = () => { if (!podeAgir()) return; recusar(m); toast('Você passou a vez'); iniciaVez(); };
        filhos.push(p);
      }
    }
    box.replaceChildren(...filhos);
    box.hidden = false;
  }

  // ===================== entrada =====================
  const pontoMesa = (/** @type {PointerEvent} */ e) => { const r = cv.getBoundingClientRect(); return MI.transformPoint(new DOMPoint(e.clientX - r.left, e.clientY - r.top)); };
  /** @type {null|'branca'|'mira'} */ let arrasto = null;
  cv.addEventListener('pointerdown', (e) => {
    acordaSom();
    if (!podeAgir()) return;
    cv.setPointerCapture(e.pointerId);
    const p = pontoMesa(e), c = branca();
    if (!c) return;
    const m = J?.m;
    if (m && precisaCacapa(m)) {
      const k = CACAPAS.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) < 48);
      if (k >= 0) { /** @type {NonNullable<typeof J>} */ (J).cantada = k; toast(`Caçapa cantada`, 1200); arrasto = null; return; }
    }
    arrasto = m?.bolaNaMao && Math.hypot(p.x - c.x, p.y - c.y) < R * 3.5 ? 'branca' : 'mira';
    move(p);
  });
  cv.addEventListener('pointermove', (e) => { if (arrasto && podeAgir()) move(pontoMesa(e)); });
  const solta = () => { arrasto = null; };
  cv.addEventListener('pointerup', solta); cv.addEventListener('pointercancel', solta);
  /** @param {DOMPoint} p */
  function move(p) {
    if (!J) return;
    const c = branca();
    if (!c) return;
    if (arrasto === 'branca' && J.m?.bolaNaMao) {
      const zona = J.m.bolaNaMao;
      const x = clamp(p.x, R, W - R), y = clamp(p.y, R, H - R);
      if (colocacaoValida(J.m.mundo.bolas, zona, x, y)) { c.x = x; c.y = y; }
    } else if (Math.hypot(p.x - c.x, p.y - c.y) > R) J.mira.ang = Math.atan2(p.y - c.y, p.x - c.x);
  }

  // força
  const fc = $('forca');
  /** @type {null|{v:number}} */ let fIni = null;
  const eixo = (/** @type {PointerEvent} */ e) => { const r = fc.getBoundingClientRect(), vert = r.height > r.width; return { v: vert ? e.clientY : e.clientX, len: (vert ? r.height : r.width) * 0.85 }; };
  fc.addEventListener('pointerdown', (e) => { acordaSom(); if (!podeAgir()) return; fc.setPointerCapture(e.pointerId); fIni = eixo(e); });
  fc.addEventListener('pointermove', (e) => { if (!fIni || !J || !podeAgir()) return; const q = eixo(e); J.mira.forca = clamp((q.v - fIni.v) / q.len, 0, 1); pintaForca(); });
  fc.addEventListener('pointerup', () => { if (!fIni) return; fIni = null; if (J && podeAgir() && J.mira.forca > 0.02) tacaHumano(); if (J) J.mira.forca = 0; pintaForca(); });
  fc.addEventListener('pointercancel', () => { fIni = null; if (J) J.mira.forca = 0; pintaForca(); });
  function pintaForca() {
    const f = $('fill'), p = `${(J ? J.mira.forca : 0) * 100}%`, deitada = fc.clientWidth > fc.clientHeight;
    f.style.height = deitada ? '' : p; f.style.width = deitada ? p : '';
    const pc = Math.round((J ? J.mira.forca : 0) * 100);
    $('forcaLbl').textContent = pc > 0 ? `${pc}%` : 'PUXE E SOLTE';
  }

  // efeito
  const ef = $('efeito');
  /** @param {PointerEvent} e */
  function poeEfeito(e) {
    if (!J || !podeAgir()) return;
    const r = ef.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2 - 8), y = (e.clientY - r.top - r.height / 2) / (r.height / 2 - 8);
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    J.mira.ex = x; J.mira.ey = -y; pintaEfeito();
  }
  let efArrasto = false;
  ef.addEventListener('pointerdown', (e) => { acordaSom(); ef.setPointerCapture(e.pointerId); efArrasto = true; poeEfeito(e); });
  ef.addEventListener('pointermove', (e) => { if (efArrasto) poeEfeito(e); });
  ef.addEventListener('pointerup', () => { efArrasto = false; });
  ef.addEventListener('dblclick', () => { if (J && podeAgir()) { J.mira.ex = 0; J.mira.ey = 0; pintaEfeito(); } });
  ef.addEventListener('keydown', (e) => {
    if (!J || !podeAgir()) return;
    const d = 0.1, k = e.key;
    if (k === 'ArrowUp') J.mira.ey += d; else if (k === 'ArrowDown') J.mira.ey -= d; else if (k === 'ArrowLeft') J.mira.ex -= d; else if (k === 'ArrowRight') J.mira.ex += d; else if (k === '0') { J.mira.ex = J.mira.ey = 0; } else return;
    e.preventDefault(); e.stopPropagation();
    const l = Math.hypot(J.mira.ex, J.mira.ey); if (l > 1) { J.mira.ex /= l; J.mira.ey /= l; }
    pintaEfeito();
  });
  function pintaEfeito() {
    const p = $('efeitoPonto'), ex = J ? J.mira.ex : 0, ey = J ? J.mira.ey : 0;
    const raio = ef.clientWidth / 2 - 8;
    p.style.left = `${ef.clientWidth / 2 + ex * raio}px`; p.style.top = `${ef.clientHeight / 2 - ey * raio}px`;
  }

  // ajuste fino
  let rep = 0;
  for (const [id, sinal] of /** @type {[string, number][]} */ ([['esq', -1], ['dir', 1]])) {
    const b = $(id);
    b.addEventListener('pointerdown', () => { if (!podeAgir()) return; let k = 0; const f = () => { if (J && podeAgir()) J.mira.ang += sinal * (k++ < 8 ? 0.0015 : 0.006); }; f(); clearInterval(rep); rep = setInterval(f, 40); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => clearInterval(rep));
  }
  addEventListener('keydown', (e) => {
    if (!J || !podeAgir() || e.target === ef) return;
    const d = e.shiftKey ? 0.0015 : 0.008;
    if (e.key === 'ArrowLeft') { J.mira.ang -= d; e.preventDefault(); }
    if (e.key === 'ArrowRight') { J.mira.ang += d; e.preventDefault(); }
  });

  $('sair').onclick = () => {
    if (!J || J.fim) return voltaLobby();
    if (J.tipo === 'luck') { if (J.luck?.pedido) return; modal({ titulo: 'Sair do Luck Shot?', texto: `A entrada de ${moeda(J.aposta)} já foi paga e não volta.`, acoes: [['Sair', voltaLobby], ['Continuar', () => {}]] }); return; }
    const jogo = J;
    modal({
      titulo: 'Sair da mesa?', texto: jogo.aposta ? `Sair conta como derrota: você perde a entrada de ${moeda(jogo.aposta)}.` : 'Sair conta como derrota.',
      acoes: [['Sair', async () => { jogo.fim = true; try { await api.abandonarPartida(/** @type {string} */ (jogo.partidaId), /** @type {NonNullable<typeof jogo.m>} */ (jogo.m).hist); } catch (e) { erro(e); } voltaLobby(); }], ['Continuar jogando', () => {}]],
    });
  };

  // ===================== laço =====================
  let ult = 0;
  const GOLPE_MS = 110;
  const turbo = { x: 1 };   // só para testes automatizados
  /** @param {number} t */
  function quadro(t) {
    const real = Math.min(0.05, (t - ult) / 1000 || 0.016), dt = real * turbo.x;
    ult = t;
    if (!J && !$('lobby').hidden) for (const d of demos) d.tick(t, real);
    if (J && !$('jogo').hidden) {
      // animação de mira do bot
      if (J.bot) {
        const b = J.bot, k = clamp((t - b.t0) / 900, 0, 1), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        J.mira.ang = b.a0 + b.da * Math.min(1, e * 1.4);
        J.mira.forca = k > 0.6 ? b.t.forca * (k - 0.6) / 0.4 : 0;
        if (k >= 1) { const tac = b.t; J.bot = null; dispara(tac); }
      }
      // o taco avança sobre a bola; só então a física começa
      if (J.golpe && clamp((t - J.golpe.t0) / GOLPE_MS, 0, 1) >= 1) { const f = J.golpe.forca; J.golpe = null; J.rolando = true; J.acc = 0; somEVibra('taco', f); }
      // física em passo fixo
      if (J.rolando) {
        J.acc += dt;
        let n = Math.floor(J.acc / FISICA.DT);
        J.acc -= n * FISICA.DT;
        n = Math.min(n, 80 * turbo.x);
        if (J.tipo === 'partida' && J.m) {
          if (!avanca(J.m, n)) { J.rolando = false; depoisDaTacada(concluiTacada(J.m)); }
        } else {
          for (let i = 0; i < n && continua(J.mundo); i++) passo(J.mundo);
          if (!continua(J.mundo)) { J.rolando = false; fimLuck(); }
        }
        J?.fx.atualiza(J.mundo.bolas, n * FISICA.DT);
      }
      // relógio
      if (J?.relogio && J.m && podeAgir()) {
        const resta = Math.max(0, (J.relogio - t) / 1000);
        const r = $('relogio'), txt = String(Math.ceil(resta));
        if (r.textContent !== txt) r.textContent = txt;
        r.style.setProperty('--p', String(resta / RELOGIO_TACADA)); r.classList.toggle('urgente', resta < 10);
        if (resta <= 0) { J.relogio = null; depoisDaTacada(estourouTempo(J.m)); }
      } else if ($('relogio').textContent) $('relogio').textContent = '';
      if (J) desenha();
    }
    requestAnimationFrame(quadro);
  }

  function desenha() {
    if (!J) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    const dpr = cv.width / ($('wrap').clientWidth || 1);
    ctx.setTransform(new DOMMatrix().scale(dpr).multiply(M));
    const m = J.m, luck = J.luck;
    const local = J.tipo === 'luck' ? !J.rolando && !J.fim && !J.golpe : podeAgir();
    const pano = TEMA.pano[/** @type {'luck'} */ (J.tipo === 'luck' ? 'luck' : /** @type {NonNullable<typeof m>} */ (m).regra)];
    const cantar = m && m.fase === 'mira' && precisaCacapa(m);
    desenhaMesa(ctx, {
      regra: luck ? 'luck' : /** @type {NonNullable<typeof m>} */ (m).regra, pano, bolas: J.mundo.bolas, rot, escala: esc, fx: J.fx, ...aparencia(),
      mults: luck?.est.mult, cacapaQuente: luck?.cacapa ?? undefined,
      cantada: cantar ? (J.cantada ?? J.sugerida) : null,
      zona: local && m?.bolaNaMao ? m.bolaNaMao : null,
      visada: m && m.regra === 'sinuca' && m.fase === 'mira' ? m.visada : null,
    });
    const c = branca();
    if (c && !c.fora && J.golpe) { const k = clamp((performance.now() - J.golpe.t0) / GOLPE_MS, 0, 1); desenhaTaco(ctx, c, J.mira.ang, J.golpe.forca * (1 - k) - 0.045 * k, skinDe('tacos').id); return; }
    if (!c || c.fora || J.rolando || J.fim) return;
    if (local) {
      if (m?.bolaNaMao) { ctx.strokeStyle = '#ffffffaa'; ctx.setLineDash([4, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c.x, c.y, R * 2.4, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
      const raio = lancaRaio(J.mundo.bolas, c.x, c.y, J.mira.ang, 0);
      const legais = m ? alvosLegais(m) : [DOURADA];
      const legal = !!raio.bola && (legais.includes(raio.bola.n) || !!m?.rs.saida);
      const taco = TACOS[m ? m.taco : 'padrao'];
      desenhaGuia(ctx, c, J.mira.ang, raio, legal, taco.mira);
      // caçapa sugerida para a cantada: a mais alinhada com a saída da bola-objeto
      J.sugerida = null;
      if (cantar && raio.bola) {
        const ex = c.x + Math.cos(J.mira.ang) * raio.t, ey = c.y + Math.sin(J.mira.ang) * raio.t;
        const nx = raio.bola.x - ex, ny = raio.bola.y - ey, nl = Math.hypot(nx, ny);
        let melhor = -2;
        CACAPAS.forEach((p, k) => { const px = p.x - raio.bola.x, py = p.y - raio.bola.y, d = (px * nx + py * ny) / (nl * Math.hypot(px, py)); if (d > melhor) { melhor = d; J && (J.sugerida = k); } });
      }
    }
    if (local || J.bot) desenhaTaco(ctx, c, J.mira.ang, J.mira.forca, skinDe('tacos').id);
  }

  // ===================== início =====================
  (async () => {
    try { await api.encerrarAbertas(); await atualizaPerfil(); } catch (e) { erro(e); }
    requestAnimationFrame(quadro);
    // @ts-ignore — gancho para testes automatizados
    window.__taco = { get J() { return J; }, get L() { return L; }, api, jogar, jogarLuck, voltaLobby, dispara, planejaBot, podeAgir, turbo, vista };
  })();
  // ícones e marca (SVG em código)
  $('logoMarca').innerHTML = logoSvg(36);
  $('icoMais').innerHTML = icone('mais', 20);
  $('icoRapido').innerHTML = icone('raio', 22);
  $('moedaIco').innerHTML = fichaSvg(100000, '$', 30);
  $('sair').innerHTML = icone('voltar', 22);
  $('esq').innerHTML = icone('esq', 22); $('dir').innerHTML = icone('dir', 22);
  montaNav();
  vista('jogar');
}
