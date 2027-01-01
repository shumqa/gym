/* node scripts/build-standalone.cjs after installing development dependencies */
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const modules = new Map();

// Traverse only modules reachable from the entry point. Relative paths in
// require calls become stable module identifiers rooted at this project.
function visit(id) {
  if (modules.has(id)) return;
  if (!id.startsWith('js/')) throw new Error('Unsupported script path: ' + id);
  const compiled = ts.transpileModule(read(id), {
    fileName: id, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, removeComments: true }
  });
  if (compiled.diagnostics.length) throw new Error(id + ': ' + compiled.diagnostics[0].messageText);
  modules.set(id, '');
  const source = compiled.outputText.replace(/require\("(\.[^"]+)"\)/g, (_, file) => {
    const child = path.posix.join(path.posix.dirname(id), file);
    visit(child);
    return 'require(' + JSON.stringify(child) + ')';
  });
  modules.set(id, JSON.stringify(id) + ':function(require,exports){\n' + source + '\n}');
}
visit('js/app.js');
const script = `(function() {
  const modules = {${Array.from(modules.values()).join(',\n')}};
  const cache = Object.create(null);
  function require(id) {
    if (!cache[id]) { cache[id] = {}; modules[id](require, cache[id]); }
    return cache[id];
  }
  require('js/app.js');
})();`;

function uri(file) {
  const mime = { '.png':'image/png', '.svg':'image/svg+xml', '.webp':'image/webp', '.woff2':'font/woff2' }[path.extname(file)];
  if (!mime) throw new Error('Unknown asset ' + file);
  return 'data:' + mime + ';base64,' + fs.readFileSync(path.join(root, 'assets', file)).toString('base64');
}
const css = [];
const licenses = ['lucide', 'manrope', 'oswald'].map(name => read('assets/' + name + '-LICENSE.txt')).join('\n');
const html = read('index.html')
  .replace(/\s*<link rel="(?:manifest|preload)"[^>]*>/g, '')
  .replace(/href="\.\/assets\/([^"]+)"/g, (_, file) => 'href="' + uri(file) + '"')
  .replace(/\s*<link rel="stylesheet" href="\.\/(css\/[^"]+)">/g, (_, file) => {
    css.push(read(file).replace(/url\(\.\.\/assets\/([^)]+)\)/g, (_, asset) => 'url(' + uri(asset) + ')'));
    return '';
  })
  .replace(/\s*if \(location\.protocol[^\n]+/, '')
  .replace('</head>', () => '<style>\n' + css.join('\n') + '\n</style>\n</head>')
  .replace('<script type="module" src="./js/app.js"></script>', () => '<script>\n' +
    script.replace(/<\/script/gi, '<\\/script') + '\n</script>\n<!--\n' + licenses.replace(/--/g, '- -') + '\n-->');
fs.writeFileSync(path.join(root, 'gym-log-standalone.html'), html);
console.log('GYM LOG · ' + modules.size + ' modules, ' + css.length + ' stylesheets, ' + Buffer.byteLength(html) + ' bytes');
require('./build-worker.cjs');
