// Com "documentAccess": "dynamic-page" (manifest.json), o Figma lança erro em
// figma.variables.getVariableById e figma.getStyleById; só as versões ...Async funcionam.
// Antes da correção, variáveis sumiam e toda cor saía como "Custom", sem erro visível.
require("./carregar-ts.cjs");
const test = require("node:test");
const assert = require("node:assert/strict");

const modulo = process.env.THEME_TS || "../src/code/theme.ts";

function figmaFalso() {
    const proibido = (nome) => () => {
        throw new Error(`Cannot call ${nome} with documentAccess: dynamic-page. Use ${nome}Async instead.`);
    };
    return {
        mixed: Symbol("mixed"),
        currentPage: { selection: [] },
        getStyleById: proibido("getStyleById"),
        getStyleByIdAsync: async (id) => (id === "S:azul" ? { id, name: "Marca/Azul" } : null),
        variables: {
            getVariableById: proibido("getVariableById"),
            getVariableByIdAsync: async (id) =>
                id === "V:espaco" ? { name: "espaco/md", resolvedType: "FLOAT", valuesByMode: { m1: 16 } } : null,
        },
    };
}

test("extrai nomes de estilo e variáveis pelas APIs assíncronas", async () => {
    global.figma = figmaFalso();
    const { extractDesignSystem } = require(modulo);
    const frame = {
        id: "1:1", name: "Painel", type: "FRAME", width: 1280, height: 720, visible: true,
        fills: [], layoutMode: "VERTICAL", itemSpacing: 16,
        boundVariables: { itemSpacing: { type: "VARIABLE_ALIAS", id: "V:espaco" } },
        children: [{
            id: "1:2", name: "Card", type: "RECTANGLE", width: 100, height: 50, visible: true,
            fills: [{ type: "SOLID", color: { r: 0, g: 0, b: 1 }, opacity: 1, visible: true }],
            fillStyleId: "S:azul",
        }],
    };
    const tokens = await extractDesignSystem(frame);
    assert.deepEqual(tokens.colors, [{ hex: "#0000FF", opacity: 1, name: "Marca/Azul" }]);
    assert.deepEqual(tokens.variables, [{ name: "espaco/md", type: "FLOAT", key: "itemSpacing", value: 16 }]);
});
