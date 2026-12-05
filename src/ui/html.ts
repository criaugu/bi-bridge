/**
 * Escapa texto antes de entrar em innerHTML ou num atributo entre aspas.
 * Nomes de camadas, estilos, respostas de IA e arquivos .json restaurados vêm de fora:
 * sem escapar, uma aspa corta o valor do campo e um "<img onerror>" roda script na UI,
 * onde fica a chave de API guardada.
 */
export function escapeHtml(value: unknown): string {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
