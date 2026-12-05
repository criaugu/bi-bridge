// O script Power Query do pacote expande campos de cada spec. Se um campo não existe
// no que a UI exporta, o Power BI cria a coluna vazia sem avisar.
require("./carregar-ts.cjs");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { buildPowerQueryScript } = require("../src/code/powerquery.ts");

function camposExpandidos(script) {
    const m = script.match(/Table\.ExpandRecordColumn\([^,]+,\s*"Column1",\s*\{([^}]*)\}/);
    assert.ok(m, "ExpandRecordColumn não encontrado no script");
    return m[1].split(",").map(s => s.trim().replace(/^"|"$/g, ""));
}

function camposDaSpecExportada() {
    // Chaves do objeto que finishAndExport (src/ui/main.ts) devolve para cada spec.
    const main = fs.readFileSync(path.join(__dirname, "../src/ui/main.ts"), "utf8");
    const inicio = main.indexOf("function finishAndExport");
    const bloco = main.slice(inicio, main.indexOf("});", main.indexOf("return {", inicio)));
    const retorno = bloco.slice(bloco.indexOf("return {"));
    return [...retorno.matchAll(/^\s+(\w+):/gm)].map(m => m[1]);
}

test("cada campo do script Power Query existe nas specs exportadas", () => {
    const exportados = camposDaSpecExportada();
    assert.ok(exportados.includes("measure"), `leitura das chaves falhou: ${exportados}`);
    for (const campo of camposExpandidos(buildPowerQueryScript())) {
        assert.ok(exportados.includes(campo),
            `src/code/powerquery.ts: o campo "${campo}" não existe nas specs de finishAndExport (src/ui/main.ts). ` +
            `Campos disponíveis: ${exportados.join(", ")}`);
    }
});

module.exports = { camposExpandidos, camposDaSpecExportada };
