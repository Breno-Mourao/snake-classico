#!/usr/bin/env node
/**
 * @file Build de produção, sem dependências: gera um único HTML com CSS e
 * JavaScript embutidos e minificados.
 *
 *   dist/index.html     página completa (GitHub Pages ou qualquer host estático)
 *   dist/artifact.html  mesmo conteúdo sem <html>/<head>/<body>, para
 *                       publicar como Artifact no claude.ai (o host
 *                       acrescenta o esqueleto do documento)
 *
 * Por que um arquivo só: o navegador baixa a página inteira numa única
 * requisição, sem a cascata main.js → imports → imports dos imports.
 *
 * Como o bundle funciona: cada módulo vira uma função isolada que devolve
 * seus exports, e os imports viram desestruturações desses objetos. Os
 * módulos são emitidos em ordem de dependência. Suporta o subconjunto de
 * ES modules usado no projeto:
 *   import { a, b as c } from './x.js';
 *   export const|let|function|class nome ...
 * Qualquer outra forma interrompe o build com uma mensagem clara.
 *
 * A minificação é conservadora: remove comentários e espaços sem nunca
 * tocar em strings, templates ou quebras de linha (ASI continua igual).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const ENTRY_HTML = join(ROOT, 'index.html');
const STYLESHEET_TAG = /<link rel="stylesheet" href="css\/styles\.css">/;
const SCRIPT_TAG = /<script type="module" src="js\/main\.js"><\/script>/;

/* ------------------------------------------------------------------ */
/* Bundle de módulos                                                  */
/* ------------------------------------------------------------------ */

const IMPORT_RE = /^import\s*\{([^}]*)\}\s*from\s*'(\.{1,2}\/[^']+)';?[ \t]*$/gm;
const EXPORT_RE = /^export\s+(const|let|function|class)\s+([\w$]+)/gm;

/** Lê um módulo e extrai imports e exports. */
async function parseModule(file) {
  const source = await readFile(file, 'utf8');
  const imports = [];
  let code = source.replace(IMPORT_RE, (_, names, spec) => {
    imports.push({ file: resolve(dirname(file), spec), names });
    return '';
  });
  const exports = [];
  code = code.replace(EXPORT_RE, (_, kind, name) => {
    exports.push(name);
    return `${kind} ${name}`;
  });
  const leftover = code.match(/^\s*(import|export)\b.*$/m);
  if (leftover) throw new Error(`${relative(ROOT, file)}: forma de import/export não suportada: "${leftover[0].trim()}"`);
  return { file, code, imports, exports };
}

/** Nome da variável que guarda os exports de um módulo. */
const moduleVar = (file) => '$' + relative(ROOT, file).replace(/\W/g, '_');

/** Monta o bundle a partir do módulo de entrada. */
async function bundle(entry) {
  const ordered = [];
  const state = new Map(); // file → 'visiting' | 'done'

  async function visit(file) {
    if (state.get(file) === 'done') return;
    if (state.get(file) === 'visiting') throw new Error(`import circular envolvendo ${relative(ROOT, file)}`);
    state.set(file, 'visiting');
    const mod = await parseModule(file);
    for (const dep of mod.imports) await visit(dep.file);
    state.set(file, 'done');
    ordered.push(mod);
  }
  await visit(entry);

  const parts = ordered.map((mod) => {
    const bindings = mod.imports.map(({ file, names }) => {
      const list = names.split(',').map((n) => n.trim()).filter(Boolean)
        .map((n) => n.replace(/^([\w$]+)\s+as\s+([\w$]+)$/, '$1: $2'));
      return `const { ${list.join(', ')} } = ${moduleVar(file)};`;
    }).join('\n');
    return `const ${moduleVar(mod.file)} = (() => {\n${bindings}\n${mod.code}\nreturn { ${mod.exports.join(', ')} };\n})();`;
  });
  return `(() => {\n'use strict';\n${parts.join('\n')}\n})();\n`;
}

/* ------------------------------------------------------------------ */
/* Minificação                                                        */
/* ------------------------------------------------------------------ */

/**
 * Percorre o código separando trechos "de código" de strings, templates e
 * comentários. Os comentários são descartados; strings e templates passam
 * intactos; os trechos de código vão para `squeeze`.
 *
 * @param {string} src
 * @param {{templates: boolean, lineComments: boolean, squeeze: (code: string) => string}} lang
 */
function minify(src, lang) {
  let out = '', code = '', i = 0;
  const braceStack = []; // profundidade de { } dentro de cada ${ } de template
  const flush = () => { out += lang.squeeze(code); code = ''; };

  /**
   * Copia o texto de um template literal a partir de i, até a crase final
   * ou até um `${` (nesse caso o código da expressão segue no laço principal).
   * @param {string} s  começo já lido ('`' no início do template, '}' ao voltar de um ${ })
   */
  const readTemplate = (s) => {
    while (i < src.length) {
      const ch = src[i++];
      s += ch;
      if (ch === '\\') s += src[i++];
      else if (ch === '`') return s;
      else if (ch === '$' && src[i] === '{') { s += src[i++]; braceStack.push(0); return s; }
    }
    throw new Error('template sem fechamento');
  };

  while (i < src.length) {
    const ch = src[i], next = src[i + 1];
    if (ch === '/' && next === '*') {
      const end = src.indexOf('*/', i + 2);
      if (end < 0) throw new Error('comentário sem fechamento');
      i = end + 2;
      code += ' ';
    } else if (lang.lineComments && ch === '/' && next === '/') {
      while (i < src.length && src[i] !== '\n') i++;
    } else if (ch === '"' || ch === "'") {
      flush();
      let s = ch;
      i++;
      while (i < src.length && src[i] !== ch) {
        if (src[i] === '\\') s += src[i++];
        if (src[i] === '\n') throw new Error('quebra de linha dentro de string');
        s += src[i++];
      }
      out += s + ch;
      i++;
    } else if (lang.templates && ch === '`') {
      flush();
      i++;
      out += readTemplate('`');
    } else if (lang.templates && braceStack.length && (ch === '{' || ch === '}')) {
      // chaves dentro de ${ }: a que fecha o ${ volta para o template
      if (ch === '{') { braceStack[braceStack.length - 1]++; code += ch; i++; }
      else if (braceStack[braceStack.length - 1] > 0) { braceStack[braceStack.length - 1]--; code += ch; i++; }
      else { flush(); braceStack.pop(); i++; out += readTemplate('}'); }
    } else {
      if (lang.lineComments && ch === '/' && /[=(,:![&|?{};]/.test(code.trimEnd().slice(-1))) {
        throw new Error('regex literal não suportada pelo build (use new RegExp)');
      }
      code += ch;
      i++;
    }
  }
  flush();
  return out.trim() + '\n';
}

/** JS: une espaços, mantém quebras de linha e tira espaços junto a pontuação segura. */
const squeezeJs = (code) => code
  .replace(/[ \t]*\n\s*/g, '\n')
  .replace(/[ \t]+/g, ' ')
  .replace(/ ?([{}()[\];,:=<>?!&|]) ?/g, '$1');

/** CSS: espaços viram um só e somem junto de { } ; , e depois de ":". */
const squeezeCss = (code) => code
  .replace(/\s+/g, ' ')
  .replace(/ ?([{};,]) ?/g, '$1')
  .replace(/: /g, ':')
  .replace(/;}/g, '}');

const minifyJs = (src) => minify(src, { templates: true, lineComments: true, squeeze: squeezeJs });
const minifyCss = (src) => minify(src, { templates: false, lineComments: false, squeeze: squeezeCss });

/** HTML: tira comentários, indentação e linhas vazias. */
const minifyHtml = (html) => html
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/^\s+/gm, '')
  .replace(/\n{2,}/g, '\n');

/* ------------------------------------------------------------------ */
/* Saída                                                              */
/* ------------------------------------------------------------------ */

/** Versão para Artifact: só o conteúdo de <head> e <body>. */
function toArtifact(html) {
  const head = html.match(/<head>([\s\S]*?)<\/head>/)[1]
    .replace(/<meta charset="utf-8">\n?/, '')
    .replace(/<meta name="viewport"[^>]*>\n?/, '')
    .replace('</title>', '</title>\n<meta name="claude:viewport-fit-sides" content="cover">');
  const body = html.match(/<body>([\s\S]*?)<\/body>/)[1];
  return head.trim() + '\n' + body.trim() + '\n';
}

const kb = (bytes) => (bytes / 1024).toFixed(1).padStart(6) + ' KB';

async function main() {
  const t0 = performance.now();
  const [html, css, js] = await Promise.all([
    readFile(ENTRY_HTML, 'utf8'),
    readFile(join(ROOT, 'css/styles.css'), 'utf8'),
    bundle(join(ROOT, 'js/main.js'))
  ]);
  if (!STYLESHEET_TAG.test(html) || !SCRIPT_TAG.test(html)) {
    throw new Error('index.html precisa das tags de css/styles.css e js/main.js');
  }

  const minJs = minifyJs(js);
  // rede de segurança: compila (sem executar) o JS gerado; erro aqui = bug no build
  try {
    new Function(minJs);
  } catch (err) {
    throw new Error(`o JavaScript minificado ficou inválido (${err.message})`);
  }

  const style = `<style>${minifyCss(css).trim()}</style>`;
  const script = `<script>${minJs.replace(/<\/script/gi, '<\\/script').trim()}</script>`;
  // funções de substituição: o código minificado pode conter "$&", "$1"...
  const page = minifyHtml(html).replace(STYLESHEET_TAG, () => style).replace(SCRIPT_TAG, () => script);

  await mkdir(DIST, { recursive: true });
  await writeFile(join(DIST, 'index.html'), page);
  await writeFile(join(DIST, 'artifact.html'), toArtifact(page));

  const sourceBytes = Buffer.byteLength(html) + Buffer.byteLength(css) + Buffer.byteLength(js);
  const pageBytes = Buffer.byteLength(page);
  console.log(`código-fonte  ${kb(sourceBytes)}`);
  console.log(`dist/index.html ${kb(pageBytes)}  (gzip ${kb(gzipSync(page).length).trim()})`);
  console.log(`pronto em ${Math.round(performance.now() - t0)} ms`);
}

main().catch((err) => {
  console.error('Falha no build:', err.message);
  process.exitCode = 1;
});
