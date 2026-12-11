#!/usr/bin/env node
/**
 * Empacota a sinuca num HTML único:  node sinuca/tools/bundle.js
 *   -> sinuca/dist/taco-de-ouro.html  (abre com duplo clique, roda no celular)
 *
 * Mesmas restrições do empacotador do Fortuna Real (tools/bundle.js): só
 * `import { a, b } from './x.js'`, `export const/function` e `export { }`.
 * Qualquer outra forma faz o empacotamento falhar com erro explícito.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(fileURLToPath(new URL('..', import.meta.url)));
const SRC = resolve(RAIZ, 'src');
const ENTRADA = resolve(SRC, 'ui/app.js');
const HTML = resolve(SRC, 'ui/index.html');
const CSS = resolve(SRC, 'ui/styles.css');
const FONTES = resolve(SRC, 'ui/fonts.css');
const SAIDA = resolve(RAIZ, 'dist/taco-de-ouro.html');

const PROIBIDO = [
  [/^\s*export\s+default\b/m, 'export default'], [/^\s*import\s+\*\s+as\b/m, 'import * as'],
  [/^\s*import\s+[A-Za-z_$]/m, 'import padrão'], [/\bimport\s*\(/, 'import() dinâmico'], [/^\s*export\s+\*/m, 'export *'],
];
const IMPORT_RE = /^import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"];?[ \t]*$/gm;
const EXPORT_LISTA_RE = /^export\s*\{([^}]*)\}\s*;?[ \t]*$/gm;
const EXPORT_DECL_RE = /^export\s+(const|let|function|class)\s+([A-Za-z_$][\w$]*)/gm;
const semComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const idDe = (abs) => relative(SRC, abs).split('\\').join('/');

const modulos = new Map();
async function carrega(caminho) {
  const id = idDe(caminho);
  if (modulos.has(id)) return;
  modulos.set(id, null);
  const original = await readFile(caminho, 'utf8');
  const insp = semComentarios(original);
  for (const [re, nome] of PROIBIDO) if (re.test(insp)) throw new Error(`${id}: ${nome} não é suportado`);
  const deps = [], exps = new Set();
  let code = original.replace(IMPORT_RE, (_t, nomes, esp) => {
    const alvo = resolve(dirname(caminho), esp);
    deps.push(alvo);
    const lista = nomes.split(',').map((n) => n.trim()).filter(Boolean);
    if (lista.some((n) => n.includes(' as '))) throw new Error(`${id}: import com "as" não é suportado`);
    return `const { ${lista.join(', ')} } = __mod(${JSON.stringify(idDe(alvo))});`;
  });
  code = code.replace(EXPORT_LISTA_RE, (_t, nomes) => { for (const n of nomes.split(',').map((x) => x.trim()).filter(Boolean)) exps.add(n); return ''; });
  code = code.replace(EXPORT_DECL_RE, (_t, palavra, nome) => { exps.add(nome); return `${palavra} ${nome}`; });
  if (/^\s*export\b/m.test(semComentarios(code))) throw new Error(`${id}: sobrou um export não reconhecido`);
  for (const d of deps) await carrega(d);
  modulos.set(id, { id, code, exps: [...exps] });
}

await carrega(ENTRADA);
const corpos = [...modulos.values()].map(({ id, code, exps }) => `__reg[${JSON.stringify(id)}] = () => {\n${code}\nreturn { ${exps.join(', ')} };\n};`).join('\n\n');
const script = `
// Gerado por sinuca/tools/bundle.js — não edite. Fonte em sinuca/src/.
const __reg = {}, __cache = new Map();
function __mod(id) { if (!__cache.has(id)) { const f = __reg[id]; if (!f) throw new Error('Módulo ausente: ' + id); __cache.set(id, f()); } return __cache.get(id); }
${corpos}
__mod(${JSON.stringify(idDe(ENTRADA))});
`.replace(/<\/script>/gi, '<\\/script>');

let html = await readFile(HTML, 'utf8');
const css = (await readFile(FONTES, 'utf8')) + '\n' + (await readFile(CSS, 'utf8'));
if (!html.includes('<link rel="stylesheet" href="./styles.css">')) throw new Error('index.html sem o link de styles.css');
if (!html.includes('<script type="module" src="./app.js"></script>')) throw new Error('index.html sem o script app.js');
if (!html.includes('<link rel="stylesheet" href="./fonts.css">')) throw new Error('index.html sem o link de fonts.css');
html = html.replace('<link rel="stylesheet" href="./fonts.css">\n', '').replace('<link rel="stylesheet" href="./styles.css">', () => `<style>\n${css}\n</style>`)
  .replace('<script type="module" src="./app.js"></script>', () => `<script type="module">${script}</script>`);
await mkdir(dirname(SAIDA), { recursive: true });
await writeFile(SAIDA, html);
console.log(`${modulos.size} módulos → dist/taco-de-ouro.html (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB)`);
