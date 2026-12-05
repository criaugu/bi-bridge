// src/code/utils.ts

/**
 * Converte um objeto de cor do Figma (r, g, b entre 0 e 1) 
 * para uma string Hexadecimal (#RRGGBB).
 */
export function rgbToHex(color: any): string {
    if (!color) return "#FFFFFF";

    const toHex = (value: number) => {
        const hex = Math.round(value * 255).toString(16);
        return hex.length === 1 ? "0" + hex : hex;
    };

    return ("#" + toHex(color.r) + toHex(color.g) + toHex(color.b)).toUpperCase();
}