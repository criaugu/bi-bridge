/**
 * Script Power Query que acompanha o pacote de handoff (automation/Data-Import-Script.txt).
 *
 * Os campos expandidos precisam ser os mesmos que a UI grava em cada item de `specs`
 * (ver finishAndExport em src/ui/main.ts); um nome que não existe vira coluna vazia
 * no Power BI, sem erro. Há teste para isso em test/powerquery.test.cjs.
 */
export const POWER_QUERY_COLUMNS: Array<{ field: string; label: string }> = [
    { field: "measure", label: "Medida (KPI)" },
    { field: "type", label: "Visual Sugerido" },
    { field: "dax", label: "Regra de Negócio" },
];

export function buildPowerQueryScript(): string {
    const fields = POWER_QUERY_COLUMNS.map(c => `"${c.field}"`).join(", ");
    const labels = POWER_QUERY_COLUMNS.map(c => `"${c.label}"`).join(", ");
    const types = POWER_QUERY_COLUMNS.map(c => `{"${c.label}", type text}`).join(", ");
    return [
        `let`,
        `    CaminhoDoArquivo = "C:\\Caminho\\Para\\bi-bridge-mcp-schema.json",`,
        `    Fonte = Json.Document(File.Contents(CaminhoDoArquivo)),`,
        `    specs = Fonte[specs],`,
        `    #"Convertido em Tabela" = Table.FromList(specs, Splitter.SplitByNothing(), null, null, ExtraValues.Error),`,
        `    #"Expandido Column1" = Table.ExpandRecordColumn(#"Convertido em Tabela", "Column1", {${fields}}, {${labels}}),`,
        `    #"Tipo Alterado" = Table.TransformColumnTypes(#"Expandido Column1",{${types}})`,
        `in`,
        `    #"Tipo Alterado"`,
    ].join("\n");
}
