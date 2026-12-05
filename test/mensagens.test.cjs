// Contrato entre a interface (src/ui/main.ts) e o lado Figma (src/code/controller.ts):
// toda mensagem que a UI manda precisa de um "case" no controller, senão é ignorada em silêncio.
// E todo id que o main.ts procura com getElementById precisa existir no index.html.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ler = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

function tiposEnviadosPelaUI(main) {
    const tipos = new Set();
    for (const m of main.matchAll(/sendToFigma\(\s*["'](\w+)["']/g)) tipos.add(m[1]);
    for (const m of main.matchAll(/parent\.postMessage\(\s*\{\s*pluginMessage:\s*\{\s*type:\s*["'](\w+)["']/g)) tipos.add(m[1]);
    return tipos;
}

function tiposTratadosNoController(controller) {
    return new Set([...controller.matchAll(/case\s+["'](\w+)["']\s*:/g)].map(m => m[1]));
}

function linhaDe(texto, trecho) {
    return texto.slice(0, texto.indexOf(trecho)).split("\n").length;
}

test("toda mensagem enviada pela UI é tratada no controller", () => {
    const main = ler("src/ui/main.ts");
    const tratados = tiposTratadosNoController(ler("src/code/controller.ts"));
    for (const tipo of tiposEnviadosPelaUI(main)) {
        assert.ok(tratados.has(tipo),
            `src/ui/main.ts:${linhaDe(main, tipo)} envia "${tipo}", mas src/code/controller.ts não tem "case \\"${tipo}\\"" em handleMessage.`);
    }
});

test("todo id usado com getElementById no main.ts existe no index.html", () => {
    const main = ler("src/ui/main.ts");
    const html = ler("src/ui/index.html");
    for (const m of main.matchAll(/getElementById\(\s*["']([\w-]+)["']\s*\)/g)) {
        assert.ok(html.includes(`id="${m[1]}"`),
            `src/ui/main.ts:${linhaDe(main, m[0])} procura o id "${m[1]}", que não existe em src/ui/index.html.`);
    }
});

module.exports = { tiposEnviadosPelaUI, tiposTratadosNoController };
