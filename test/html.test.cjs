require("./carregar-ts.cjs");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { escapeHtml } = require("../src/ui/html.ts");

test("escapeHtml neutraliza marcação e aspas", () => {
    assert.equal(escapeHtml('<img src=x onerror="alert(1)">'), "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    assert.equal(escapeHtml(`Vendas "2026" & 'meta'`), "Vendas &quot;2026&quot; &amp; &#39;meta&#39;");
    assert.equal(escapeHtml(undefined), "");
    assert.equal(escapeHtml(42), "42");
});

test("nenhum valor vindo de fora entra cru no HTML do main.ts", () => {
    // Nomes de camadas, estilos, respostas de IA e arquivos restaurados já cortaram texto
    // ou abriram brecha para script na UI: precisam passar por escapeHtml.
    const main = fs.readFileSync(path.join(__dirname, "../src/ui/main.ts"), "utf8");
    const crus = ["${s.name}", "${typeof perguntaText", "${typeof respostaText", "${visualName}", "${dax}", "${col}", "${f.name}",
        "${c.name}", "${f.family}", "${f.style}", "${v.name}", "${v.key}", "${a.name}"];
    main.split("\n").forEach((linha, i) => {
        if (!linha.includes("<")) return; // só linhas que montam HTML (markdown e textContent ficam de fora)
        for (const cru of crus) {
            assert.ok(!linha.includes(cru),
                `src/ui/main.ts:${i + 1} interpola ${cru} sem escapeHtml. Use escapeHtml(...).`);
        }
    });
});
