import { rgbToHex } from './utils';

/**
 * Interface para retorno organizado dos Tokens (Expandida v2.3 Pro)
 */
export interface DesignSystemData {
    colors: Array<{ hex: string; opacity: number; name: string }>;
    fonts: Array<{ family: string; style: string; size: number | string; lineHeight: string }>;
    grids: Array<{ type: string; count: string | number; gutter: string; margin: string; raw: any }>;
    effects: Array<{ type: string; value: string }>;
    radii: number[];
    borders: Array<{ weight: number; color: string; style: string }>;
    viewport: { width: number; height: number; aspectRatio: string };
    variables: Array<{ name: string; value: any; type: string; key: string }>;
    assets: Array<{ name: string; type: string; id: string }>;
    hierarchy: any;
    spacing: number[];
}

/**
 * Função Principal: Extrai o Design System
 * @param targetNode Nó opcional para análise (evita erro de seleção vazia)
 *
 * Assíncrona porque o manifest usa `documentAccess: "dynamic-page"`: nesse modo
 * `figma.variables.getVariableById` e `figma.getStyleById` lançam erro, e só as
 * versões `...Async` funcionam. A varredura continua síncrona; os nomes de
 * variáveis e estilos são resolvidos depois, de uma vez.
 */
export async function extractDesignSystem(targetNode?: SceneNode): Promise<DesignSystemData> {
    const nodesToAnalyze = targetNode ? [targetNode] : figma.currentPage.selection;

    if (nodesToAnalyze.length === 0) {
        return {
            colors: [], fonts: [], grids: [], effects: [], radii: [],
            borders: [], spacing: [],
            viewport: { width: 0, height: 0, aspectRatio: "0:0" },
            variables: [], assets: [], hierarchy: {}
        };
    }

    // ── Mapas e Sets para unicidade ──────────────────────────────────────────
    const colorsMap = new Map<string, any>();
    const fontsMap = new Map<string, any>();
    const gridsMap = new Map<string, any>();
    const effectsMap = new Map<string, any>();
    const bordersMap = new Map<string, any>();
    const radiiSet = new Set<number>();
    const spacingSet = new Set<number>();
    const variablesMap = new Map<string, any>(); // usa map p/ evitar duplicatas
    const pendingVariables = new Map<string, string>(); // id da variável -> propriedade ligada
    const pendingStyleIds = new Map<string, string>(); // chave da cor -> id do estilo de preenchimento
    const assetsList: any[] = [];

    // ── Contador de segurança para não travar o WASM ─────────────────────────
    let nodeCount = 0;
    const MAX_NODES = 2000;

    // ========================================================================
    // 1. VIEWPORT
    // ========================================================================
    const mainNode = nodesToAnalyze[0];
    const viewport = {
        width: Math.round(mainNode.width),
        height: Math.round(mainNode.height),
        aspectRatio: `${Math.round(mainNode.width)}:${Math.round(mainNode.height)}`
    };

    // ========================================================================
    // 2. HIERARQUIA SEMÂNTICA (até 4 níveis, 15 filhos por nível)
    // ========================================================================
    function getHierarchy(node: SceneNode, depth = 0): any {
        if (depth > 4) return { name: "...", type: "LIMIT" };
        const data: any = { name: node.name, type: node.type };
        if ('children' in node) {
            data.children = (node as any).children
                .slice(0, 15)
                .map((c: SceneNode) => getHierarchy(c, depth + 1));
        }
        return data;
    }

    // ========================================================================
    // 3. TRAVERSE PRINCIPAL
    // ========================================================================
    function traverse(node: any, depth = 0) {
        if (nodeCount++ > MAX_NODES) return;
        if (depth > 15) return;
        if (node.visible === false) return;

        // Pula nós vetoriais pesados — não há tokens úteis neles
        if (
            node.type === "VECTOR" ||
            node.type === "BOOLEAN_OPERATION" ||
            node.type === "STAR" ||
            node.type === "LINE"
        ) return;

        // ── 3a. FIGMA VARIABLES ──────────────────────────────────────────────
        try {
            if ('boundVariables' in node && node.boundVariables) {
                const bounds: any = node.boundVariables;
                for (const [key, variable] of Object.entries(bounds)) {
                    if (!variable) continue;
                    const entries = Array.isArray(variable) ? variable : [variable];
                    for (const entry of entries) {
                        const varId = (entry as any)?.id;
                        if (!varId || typeof varId !== 'string') continue;
                        if (!pendingVariables.has(varId)) pendingVariables.set(varId, key);
                    }
                }
            }
        } catch (_) { /* variável inválida — ignora */ }

        // ── 3b. ASSETS (Imagens e Instâncias de Componente) ──────────────────
        try {
            if (node.type === "INSTANCE") {
                assetsList.push({ name: node.name, type: "COMPONENT", id: node.id });
            } else if (
                node.type === "RECTANGLE" &&
                Array.isArray(node.fills) &&
                node.fills !== figma.mixed &&
                node.fills.some((f: any) => f.type === "IMAGE")
            ) {
                assetsList.push({ name: node.name, type: "IMAGE", id: node.id });
            }
        } catch (_) { }

        // ── 3c. CORES (SOLID FILLS) ──────────────────────────────────────────
        try {
            if ('fills' in node && Array.isArray(node.fills) && node.fills !== figma.mixed) {
                for (const paint of node.fills as any[]) {
                    if (paint.type !== 'SOLID' || paint.visible === false) continue;
                    const hex = rgbToHex(paint.color);
                    const opacity = typeof paint.opacity === 'number' ? paint.opacity : 1;
                    const mapKey = `${hex}-${Math.round(opacity * 100)}`;
                    if (!colorsMap.has(mapKey)) {
                        if (typeof node.fillStyleId === 'string' && node.fillStyleId) {
                            pendingStyleIds.set(mapKey, node.fillStyleId);
                        }
                        colorsMap.set(mapKey, {
                            hex,
                            opacity: Number(opacity.toFixed(2)),
                            name: "Custom"
                        });
                    }
                }
            }
        } catch (_) { }

        // ── 3d. TIPOGRAFIA ───────────────────────────────────────────────────
        try {
            if (node.type === "TEXT" && node.fontName !== figma.mixed) {
                const f = node.fontName as FontName;
                const size = node.fontSize !== figma.mixed
                    ? Math.round(node.fontSize as number)
                    : 0;
                let lh = "Auto";
                if (node.lineHeight && (node.lineHeight as any).unit !== 'AUTO') {
                    const lhVal = Math.round((node.lineHeight as any).value);
                    const lhUnit = (node.lineHeight as any).unit === 'PERCENT' ? '%' : 'px';
                    lh = `${lhVal}${lhUnit}`;
                }
                let letterSpacing = "0";
                if (node.letterSpacing && (node.letterSpacing as any).unit !== 'NATURAL') {
                    letterSpacing = `${Math.round((node.letterSpacing as any).value)}${(node.letterSpacing as any).unit === 'PERCENT' ? '%' : 'px'
                        }`;
                }
                const mapKey = `${f.family}-${f.style}-${size}`;
                if (!fontsMap.has(mapKey)) {
                    fontsMap.set(mapKey, {
                        family: f.family,
                        style: f.style,
                        size,
                        lineHeight: lh,
                        letterSpacing
                    });
                }
            }
        } catch (_) { }

        // ── 3e. GRIDS & LAYOUT ───────────────────────────────────────────────
        try {
            if ('layoutGrids' in node && Array.isArray(node.layoutGrids)) {
                for (const grid of node.layoutGrids as any[]) {
                    const typeLabel = grid.pattern === 'COLUMNS' ? 'Colunas'
                        : grid.pattern === 'ROWS' ? 'Linhas'
                            : 'Grid';
                    const mapKey = `${typeLabel}-${grid.count}-${grid.gutterSize}`;
                    if (!gridsMap.has(mapKey)) {
                        gridsMap.set(mapKey, {
                            type: typeLabel,
                            count: grid.count === Infinity ? 'Auto' : grid.count,
                            gutter: `${grid.gutterSize}px`,
                            margin: `${grid.offset}px`,
                            color: grid.color ? rgbToHex(grid.color) : null,
                            raw: grid
                        });
                    }
                }
            }
        } catch (_) { }

        // ── 3g. BORDER RADIUS ────────────────────────────────────────────────
        try {
            if (
                'cornerRadius' in node &&
                node.cornerRadius !== figma.mixed &&
                typeof node.cornerRadius === 'number' &&
                node.cornerRadius > 0
            ) {
                radiiSet.add(Math.round(node.cornerRadius));
            }
            // Raios individuais por canto
            const corners = ['topLeftRadius', 'topRightRadius', 'bottomLeftRadius', 'bottomRightRadius'];
            for (const corner of corners) {
                if (corner in node && typeof node[corner] === 'number' && node[corner] > 0) {
                    radiiSet.add(Math.round(node[corner]));
                }
            }
        } catch (_) { }

        // ── 3i. SPACING (gaps de auto-layout) ────────────────────────────────
        try {
            if (node.layoutMode && node.layoutMode !== "NONE") {
                if (typeof node.itemSpacing === 'number' && node.itemSpacing > 0) {
                    spacingSet.add(Math.round(node.itemSpacing));
                }
                const paddings = ['paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight'];
                for (const p of paddings) {
                    if (typeof node[p] === 'number' && node[p] > 0) {
                        spacingSet.add(Math.round(node[p]));
                    }
                }
            }
        } catch (_) { }

        // ── Recursividade ────────────────────────────────────────────────────
        if ('children' in node) {
            for (const child of node.children) {
                traverse(child, depth + 1);
            }
        }
    }

    // Executa varredura
    for (const node of nodesToAnalyze) {
        traverse(node as any);
    }

    // ── Resolve variáveis e nomes de estilo (APIs assíncronas) ─────────────────
    for (const [varId, key] of pendingVariables) {
        try {
            const figmaVar = await figma.variables.getVariableByIdAsync(varId);
            if (figmaVar) {
                variablesMap.set(varId, {
                    name: figmaVar.name,
                    type: figmaVar.resolvedType,
                    key,
                    value: figmaVar.valuesByMode
                        ? Object.values(figmaVar.valuesByMode)[0]
                        : null
                });
            }
        } catch (_) { /* variável inválida ou de biblioteca inacessível — ignora */ }
    }
    for (const [mapKey, styleId] of pendingStyleIds) {
        try {
            const style = await figma.getStyleByIdAsync(styleId);
            if (style?.name) colorsMap.get(mapKey).name = style.name;
        } catch (_) { /* estilo inacessível — mantém "Custom" */ }
    }

    // ── Hierarquia com proteção ───────────────────────────────────────────────
    let hierarchy: any = {};
    try {
        hierarchy = getHierarchy(nodesToAnalyze[0]);
    } catch (_) { }

    return {
        colors: Array.from(colorsMap.values()).slice(0, 10), // Limitado à paleta principal (Top 10)
        fonts: Array.from(fontsMap.values()).sort((a, b) =>
            (typeof b.size === 'number' ? b.size : 0) -
            (typeof a.size === 'number' ? a.size : 0)),
        grids: Array.from(gridsMap.values()),
        effects: Array.from(effectsMap.values()),
        radii: Array.from(radiiSet).filter(r => r > 0 && r < 500).sort((a, b) => a - b),
        spacing: Array.from(spacingSet).filter(s => s > 0 && s <= 80).sort((a, b) => a - b),
        borders: Array.from(bordersMap.values()),
        viewport,
        variables: Array.from(variablesMap.values()),
        assets: assetsList,
        hierarchy
    };
}