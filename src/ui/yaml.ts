/**
 * Converte o esquema exportado em YAML (data/bi-bridge-tech-docs.yaml do pacote).
 * Gerador manual, sem biblioteca, para não pesar no ui.html.
 */
export function jsonToYaml(obj: any, indent = 0): string {
    let yaml = "";
    const spaces = " ".repeat(indent);
    for (const key in obj) {
        const value = obj[key];
        if (Array.isArray(value)) {
            yaml += `${spaces}${key}:\n`;
            value.forEach(item => {
                yaml += `${spaces}  - ${jsonToYaml(item, indent + 4).trim()}\n`;
            });
        } else if (typeof value === "object" && value !== null) {
            yaml += `${spaces}${key}:\n${jsonToYaml(value, indent + 2)}`;
        } else {
            // Uma string JSON é um escalar YAML válido entre aspas duplas: escapa
            // barra invertida, aspas, quebras de linha e caracteres de controle.
            const safeValue = typeof value === "string" ? JSON.stringify(value) : value;
            yaml += `${spaces}${key}: ${safeValue}\n`;
        }
    }
    return yaml;
}
