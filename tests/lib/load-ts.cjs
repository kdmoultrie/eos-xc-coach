// Loads the app's TypeScript modules in Node for tests, using the project's own TypeScript
// (no extra dependency). Relative imports resolve to .ts/.tsx files.
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

const options = {
  module: ts.ModuleKind.CommonJS,
  target: ts.ScriptTarget.ES2022,
  jsx: ts.JsxEmit.ReactJSX,
  esModuleInterop: true,
};
for (const ext of ['.ts', '.tsx']) {
  Module._extensions[ext] = (module, filename) => {
    const out = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: options,
      fileName: filename,
    });
    module._compile(out.outputText, filename);
  };
}
module.exports = { options };
