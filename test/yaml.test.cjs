// O YAML do pacote precisa ser lido por qualquer parser e devolver os mesmos textos
// que a pessoa digitou (barras invertidas, aspas, quebras de linha).
require("./carregar-ts.cjs");
const test = require("node:test");
const assert = require("node:assert/strict");
const yaml = require("js-yaml");
const { jsonToYaml } = require("../src/ui/yaml.ts");

test("textos com barra invertida, aspas e várias linhas sobrevivem ao YAML", () => {
    const schema = {
        metadata: { project_name: "BI Bridge Export", generator: "BI Bridge v2.2" },
        briefing: [
            { pergunta: 'Qual a fonte "oficial"?', resposta: "Pasta \\servidor\dados\vendas.csv" },
            { pergunta: "Regras", resposta: "Linha 1\nLinha 2\n\tcom tab" },
        ],
        data_specs: [{ id: null, name: "Receita", measure: "Receita Líquida", dax: "DIVIDE([A]; [B])" }],
        observations: "",
    };
    assert.deepEqual(yaml.load(jsonToYaml(schema)), schema);
});
