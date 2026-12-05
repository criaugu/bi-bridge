// Permite que os testes (node:test) carreguem os arquivos .ts do plugin,
// transpilando com o TypeScript que já é dependência do projeto.
const fs = require("node:fs");
const ts = require("typescript");

require.extensions[".ts"] = function (module, filename) {
    const source = fs.readFileSync(filename, "utf8");
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019, esModuleInterop: true },
        fileName: filename,
    });
    module._compile(outputText, filename);
};
