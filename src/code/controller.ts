/* ============================================================
   BI BRIDGE – MAIN THREAD CONTROLLER
   ------------------------------------------------------------
   Responsável por: Orquestração de ações e comunicação UI
============================================================ */

import { translations, Language } from "../ui/i18n";
import { extractDesignSystem } from "./theme";
import { buildPowerQueryScript } from "./powerquery";

/* ============================================================
   GLOBAL STATE
============================================================ */
let currentLanguage: Language = "pt";
let rootFrame: FrameNode | null = null;

/* ============================================================
   INITIALIZATION
============================================================ */
async function initialize() {
    const savedLang = await figma.clientStorage.getAsync("bibridge_lang");
    if (savedLang === "pt" || savedLang === "en") {
        currentLanguage = savedLang as Language;
    }
    figma.ui.postMessage({
        type: "INIT_LANGUAGE",
        payload: { language: currentLanguage }
    });

    const autosave = await figma.clientStorage.getAsync("bibridge_autosave");
    if (autosave) {
        figma.ui.postMessage({ type: "RESTORE_AUTOSAVE", payload: autosave });
    }
}

/* ============================================================
   MESSAGE HANDLER
============================================================ */
export async function handleMessage(msg: any) {
    switch (msg.type) {
        case "SET_LANGUAGE":
            if (msg.payload?.language === "pt" || msg.payload?.language === "en") {
                currentLanguage = msg.payload.language;
                await figma.clientStorage.setAsync("bibridge_lang", currentLanguage);
            }
            break;
        case "SAVE_AUTOSAVE":
            await figma.clientStorage.setAsync("bibridge_autosave", msg.payload);
            break;

        case "CLEAR_AUTOSAVE":
            await figma.clientStorage.deleteAsync("bibridge_autosave");
            break;
        case "IDENTIFY_FRAME":
            identifyRootFrame();
            break;
        case "SYNC_TOKENS":
            await syncTokens();
            break;
        case "UPDATE_PREVIEW":
            updatePreview();
            break;
        case "CAPTURE_SPECS":
            captureSpecs();
            break;
        case "GENERATE_CANVAS":
            await generateCanvas(msg.payload);
            break;
        case "GENERATE_AI_CANVAS":
            await generateAICanvas(msg.payload);
            break;
        case "FINISH_EXPORT":
            await generateExport(msg.payload);
            break;
        case "NOTIFY":
            if (typeof msg.message === "string") {
                figma.notify(msg.message, { error: msg.error === true });
            }
            break;
    }
}

/* ============================================================
   IDENTIFY ROOT FRAME
============================================================ */
function identifyRootFrame() {
    const selection = figma.currentPage.selection;
    if (!selection.length || selection[0].type !== "FRAME") {
        figma.ui.postMessage({ type: "FRAME_IDENTIFIED", payload: { name: null } });
        return;
    }
    rootFrame = selection[0] as FrameNode;
    figma.ui.postMessage({ type: "FRAME_IDENTIFIED", payload: { name: rootFrame.name } });
}

/* ============================================================
   GENERATE CANVAS (WIREFRAME & AUTO LAYOUT FIX)
============================================================ */
async function generateCanvas(payload: { tool: string, format: string, theme: string, includeHeader: boolean, includeFilters: boolean, chartCount: number }) {
    const t = (key: string) => translations[currentLanguage][key] || key;

    // 1. Carregar Fonte Padrão do Figma para os textos
    await figma.loadFontAsync({ family: "Inter", style: "Regular" });
    await figma.loadFontAsync({ family: "Inter", style: "Bold" });

    const frame = figma.createFrame();
    let w = 1280; let h = 720; let margin = 24; let toolName = "Power BI";
    const isMobile = payload.format === "mobile";

    switch (payload.tool) {
        case "powerbi": toolName = "Power BI"; w = isMobile ? 360 : 1280; h = isMobile ? 740 : 720; break;
        case "tableau": toolName = "Tableau"; w = isMobile ? 375 : 1366; h = isMobile ? 812 : 768; break;
        case "looker": toolName = "Looker Studio"; w = isMobile ? 360 : 1366; h = isMobile ? 740 : 768; break;
        case "qlik": toolName = "Qlik Sense"; w = isMobile ? 390 : 1920; h = isMobile ? 844 : 1080; break;
        case "superset": toolName = "Apache Superset"; w = isMobile ? 390 : 1920; h = isMobile ? 844 : 1080; break;
        case "metabase": toolName = "Metabase"; w = isMobile ? 375 : 1366; h = isMobile ? 812 : 768; break;
        case "custom": toolName = "Web / Chart.js"; w = isMobile ? 390 : 1920; h = isMobile ? 844 : 1080; break;
        default: toolName = "Dashboard"; w = isMobile ? 375 : 1366; h = isMobile ? 812 : 768; break;
    }

    margin = isMobile ? 16 : 24;
    frame.name = `BI Bridge - ${toolName} (${isMobile ? 'Mobile' : 'Desktop'})`;
    frame.resize(w, h);

    // 🟢 PALETA DE CORES DINÂMICA (Claro vs Escuro)
    const c = payload.theme === 'light' ? {
        bg: { r: 248 / 255, g: 250 / 255, b: 252 / 255 },       // #F8FAFC
        card: { r: 255 / 255, g: 255 / 255, b: 255 / 255 },     // #FFFFFF
        border: { r: 226 / 255, g: 232 / 255, b: 240 / 255 },   // #E2E8F0
        text: { r: 15 / 255, g: 23 / 255, b: 42 / 255 },        // #0F172A
        muted: { r: 100 / 255, g: 116 / 255, b: 139 / 255 }     // #64748B
    } : {
        bg: { r: 11 / 255, g: 17 / 255, b: 32 / 255 },          // #0B1120
        card: { r: 30 / 255, g: 41 / 255, b: 59 / 255 },        // #1E293B
        border: { r: 51 / 255, g: 65 / 255, b: 85 / 255 },      // #334155
        text: { r: 255 / 255, g: 255 / 255, b: 255 / 255 },     // #FFFFFF
        muted: { r: 148 / 255, g: 163 / 255, b: 184 / 255 }     // #94A3B8
    };

    frame.fills = [{ type: 'SOLID', color: c.bg }];

    // 🟢 AUTO LAYOUT DO CANVAS PRINCIPAL (Eixos Forçados)
    frame.layoutMode = "VERTICAL";
    frame.primaryAxisSizingMode = "FIXED"; // Trava a Altura do Canvas
    frame.counterAxisSizingMode = "FIXED"; // Trava a Largura do Canvas
    frame.paddingTop = margin; frame.paddingRight = margin; frame.paddingBottom = margin; frame.paddingLeft = margin;
    frame.itemSpacing = 16;

    // 🟢 CABEÇALHO
    if (payload.includeHeader) {
        const header = figma.createFrame();
        header.name = "Header";
        header.layoutMode = "HORIZONTAL";
        header.primaryAxisAlignItems = "SPACE_BETWEEN";
        header.counterAxisAlignItems = "CENTER";
        header.primaryAxisSizingMode = "FIXED"; // Width Fill Container
        header.counterAxisSizingMode = "AUTO";  // Height Hug Content
        header.layoutAlign = "STRETCH";
        header.layoutGrow = 0;
        header.fills = [];
        header.minHeight = 60;

        const logo = figma.createRectangle();
        logo.name = "Logo Placeholder";
        logo.resize(120, 40);
        logo.fills = [{ type: 'SOLID', color: { r: 59 / 255, g: 130 / 255, b: 246 / 255 }, opacity: 0.1 }];
        logo.strokes = [{ type: 'SOLID', color: { r: 59 / 255, g: 130 / 255, b: 246 / 255 } }];
        logo.dashPattern = [4, 4];
        header.appendChild(logo);

        const titleGroup = figma.createFrame();
        titleGroup.name = "Titles";
        titleGroup.layoutMode = "VERTICAL";
        titleGroup.primaryAxisSizingMode = "AUTO";
        titleGroup.counterAxisSizingMode = "FIXED";
        titleGroup.layoutAlign = "CENTER";
        titleGroup.layoutGrow = 1;
        titleGroup.fills = [];
        titleGroup.paddingLeft = 16;
        titleGroup.paddingRight = 16;

        const title = figma.createText();
        title.fontName = { family: "Inter", style: "Bold" };
        title.characters = t("canvas.gen.title");
        title.fontSize = 24;
        title.fills = [{ type: 'SOLID', color: c.text }];

        const subtitle = figma.createText();
        subtitle.fontName = { family: "Inter", style: "Regular" };
        subtitle.characters = t("canvas.gen.subtitle");
        subtitle.fontSize = 14;
        subtitle.fills = [{ type: 'SOLID', color: c.muted }];

        titleGroup.appendChild(title);
        titleGroup.appendChild(subtitle);
        header.appendChild(titleGroup);

        const dateText = figma.createText();
        dateText.fontName = { family: "Inter", style: "Regular" };
        dateText.characters = t("canvas.gen.date");
        dateText.fontSize = 12;
        dateText.fills = [{ type: 'SOLID', color: c.muted }];
        header.appendChild(dateText);

        frame.appendChild(header);
    }

    // 🟢 BARRA DE FILTROS
    if (payload.includeFilters) {
        const filterRow = figma.createFrame();
        filterRow.name = "Filters Bar";
        filterRow.layoutMode = "HORIZONTAL";
        filterRow.layoutAlign = "STRETCH"; // Preenche a largura do canvas
        filterRow.primaryAxisSizingMode = "FIXED";
        filterRow.counterAxisSizingMode = "AUTO"; // Abraça a altura do filtro
        filterRow.itemSpacing = 12;
        filterRow.fills = [];

        // Vamos gerar 4 filtros padrão
        for (let i = 1; i <= 4; i++) {
            const filterCard = figma.createFrame();
            filterCard.name = `${t("canvas.gen.filter")} ${i}`;
            filterCard.layoutMode = "HORIZONTAL";
            filterCard.layoutGrow = 1; // Divide o espaço da linha igualmente
            filterCard.primaryAxisSizingMode = "FIXED";
            filterCard.counterAxisSizingMode = "FIXED";
            filterCard.resize(100, 36); // Altura padrão de dropdown (36px)
            filterCard.cornerRadius = 6;
            filterCard.fills = [{ type: 'SOLID', color: c.card }];
            filterCard.strokes = [{ type: 'SOLID', color: c.border }];

            // Organização interna do Filtro (Texto à esquerda, seta à direita)
            filterCard.primaryAxisAlignItems = "SPACE_BETWEEN";
            filterCard.counterAxisAlignItems = "CENTER";
            filterCard.paddingLeft = 12;
            filterCard.paddingRight = 12;

            const filterText = figma.createText();
            filterText.fontName = { family: "Inter", style: "Regular" };
            filterText.characters = `${t("canvas.gen.filter")} ${i}`;
            filterText.fontSize = 12;
            filterText.fills = [{ type: 'SOLID', color: c.text }];

            // Setinha do Dropdown simulada
            const chevron = figma.createText();
            chevron.fontName = { family: "Inter", style: "Regular" };
            chevron.characters = "▼";
            chevron.fontSize = 9;
            chevron.fills = [{ type: 'SOLID', color: c.muted }];

            filterCard.appendChild(filterText);
            filterCard.appendChild(chevron);
            filterRow.appendChild(filterCard);
        }
        frame.appendChild(filterRow);
    }

    // 🟢 CORPO DO DASHBOARD E CARTÕES (FILL CONTAINER FORÇADO)
    if (payload.chartCount > 0) {
        const body = figma.createFrame();
        body.name = "Dashboard Body";
        body.layoutMode = "VERTICAL";
        body.primaryAxisSizingMode = "FIXED"; // Força Height Fill Container
        body.counterAxisSizingMode = "FIXED"; // Força Width Fill Container
        body.layoutAlign = "STRETCH";
        body.layoutGrow = 1;
        body.itemSpacing = 12;
        body.fills = [];

        const createChartCard = (name: string) => {
            const card = figma.createFrame();
            card.name = name;
            card.layoutMode = "VERTICAL";
            card.primaryAxisSizingMode = "FIXED"; // Força Height Fill Container
            card.counterAxisSizingMode = "FIXED"; // Força Width Fill Container
            card.layoutAlign = "STRETCH";
            card.layoutGrow = 1;
            card.fills = [{ type: 'SOLID', color: c.card }];
            card.cornerRadius = 8;
            card.strokes = [{ type: 'SOLID', color: c.border }];
            return card;
        };

        const createRow = () => {
            const row = figma.createFrame();
            row.name = "Row";
            row.layoutMode = "HORIZONTAL";
            row.primaryAxisSizingMode = "FIXED"; // Força Width Fill Container
            row.counterAxisSizingMode = "FIXED"; // Força Height Fill Container
            row.layoutAlign = "STRETCH";
            row.layoutGrow = 1;
            row.itemSpacing = 12;
            row.fills = [];
            return row;
        };

        const count = payload.chartCount;

        if (count === 1) {
            body.appendChild(createChartCard(t("canvas.gen.mainChart")));
        } else if (count === 2) {
            const row = createRow();
            row.appendChild(createChartCard(`${t("canvas.gen.chart")} 1`));
            row.appendChild(createChartCard(`${t("canvas.gen.chart")} 2`));
            body.appendChild(row);
        } else if (count === 3) {
            const row = createRow();
            row.appendChild(createChartCard(`KPI 1`));
            row.appendChild(createChartCard(`KPI 2`));
            row.appendChild(createChartCard(`KPI 3`));
            body.appendChild(row);
        } else if (count === 4) {
            const row1 = createRow();
            row1.appendChild(createChartCard(`${t("canvas.gen.chart")} 1`));
            row1.appendChild(createChartCard(`${t("canvas.gen.chart")} 2`));
            const row2 = createRow();
            row2.appendChild(createChartCard(`${t("canvas.gen.chart")} 3`));
            row2.appendChild(createChartCard(`${t("canvas.gen.chart")} 4`));
            body.appendChild(row1);
            body.appendChild(row2);
        } else if (count === 5) {
            const rowTop = createRow();
            rowTop.appendChild(createChartCard(`KPI 1`));
            rowTop.appendChild(createChartCard(`KPI 2`));
            rowTop.appendChild(createChartCard(`KPI 3`));

            const rowBottom = createRow();
            // Correção Figma: Não podemos usar layoutGrow = 2. Mantemos em 1 para dividirem o espaço igualmente.
            rowBottom.appendChild(createChartCard(`${t("canvas.gen.detailed")} 1`));
            rowBottom.appendChild(createChartCard(`${t("canvas.gen.detailed")} 2`));

            body.appendChild(rowTop);
            body.appendChild(rowBottom);
        }

        frame.appendChild(body);
    }

    figma.currentPage.appendChild(frame);
    figma.viewport.scrollAndZoomIntoView([frame]);
    rootFrame = frame;
    figma.currentPage.selection = [frame];

    figma.ui.postMessage({ type: "FRAME_IDENTIFIED", payload: { name: frame.name } });
    figma.notify(translations[currentLanguage]["notify.canvas.success"] || "✨ Base gerada com sucesso!");
}

/* ============================================================
   GENERATE CANVAS WITH AI SCHEMA
============================================================ */
async function generateAICanvas(schema: any) {
    await figma.loadFontAsync({ family: "Inter", style: "Regular" });
    await figma.loadFontAsync({ family: "Inter", style: "Bold" });

    // ── Colors ────────────────────────────────────────────────────────────
    const isDark = schema.theme === "dark";
    const c = isDark ? {
        bg: { r: 11 / 255, g: 17 / 255, b: 32 / 255 },
        card: { r: 30 / 255, g: 41 / 255, b: 59 / 255 },
        border: { r: 51 / 255, g: 65 / 255, b: 85 / 255 },
        text: { r: 248 / 255, g: 250 / 255, b: 252 / 255 },
        muted: { r: 148 / 255, g: 163 / 255, b: 184 / 255 },
        accent: { r: 99 / 255, g: 102 / 255, b: 241 / 255 },
        up: { r: 34 / 255, g: 197 / 255, b: 94 / 255 },
        down: { r: 239 / 255, g: 68 / 255, b: 68 / 255 },
        sidebar: { r: 15 / 255, g: 23 / 255, b: 42 / 255 }
    } : {
        bg: { r: 248 / 255, g: 250 / 255, b: 252 / 255 },
        card: { r: 255 / 255, g: 255 / 255, b: 255 / 255 },
        border: { r: 226 / 255, g: 232 / 255, b: 240 / 255 },
        text: { r: 15 / 255, g: 23 / 255, b: 42 / 255 },
        muted: { r: 100 / 255, g: 116 / 255, b: 139 / 255 },
        accent: { r: 99 / 255, g: 102 / 255, b: 241 / 255 },
        up: { r: 22 / 255, g: 163 / 255, b: 74 / 255 },
        down: { r: 220 / 255, g: 38 / 255, b: 38 / 255 },
        sidebar: { r: 241 / 255, g: 245 / 255, b: 249 / 255 }
    };

    const CHART_ICONS: Record<string, string> = {
        bar: "▊▊▊", line: "╱╱╱", pie: "◔", donut: "◎",
        area: "⌇⌇⌇", scatter: "···", table: "≡≡", card: "☐", map: "⬡⬡⬡", default: "□"
    };

    // ── Text helper ────────────────────────────────────────────────────────
    function txt(chars: string, size: number, bold: boolean, color: RGB): TextNode {
        const t = figma.createText();
        t.fontName = { family: "Inter", style: bold ? "Bold" : "Regular" };
        // O esquema vem de uma IA: um campo ausente não pode derrubar a geração.
        t.characters = String(chars ?? "");
        t.fontSize = size;
        t.fills = [{ type: "SOLID", color }];
        return t;
    }

    // ── Pre-calculate pixel dimensions ─────────────────────────────────────
    const W = 1366, H = 768, PAD = 24, GAP = 16;
    const filters: any[] = schema.filters || [];
    const layout = schema.layout || "none";
    const kpis: any[] = schema.kpis || [];
    const rows: any[] = schema.rows || [];

    const HEADER_H = 52;
    const FILTER_BAR_H = (layout === "top-filters" && filters.length > 0) ? 44 : 0;
    const filterBarGap = FILTER_BAR_H > 0 ? GAP : 0;
    const KPI_H = kpis.length > 0 ? 100 : 0;
    const kpiGap = KPI_H > 0 ? GAP : 0;
    const SIDEBAR_W = (layout === "sidebar" && filters.length > 0) ? 180 : 0;
    const sidebarGap = SIDEBAR_W > 0 ? GAP : 0;

    const innerW = W - 2 * PAD;
    const innerH = H - 2 * PAD;
    const bodyH = innerH - HEADER_H - GAP - FILTER_BAR_H - filterBarGap;
    const contentW = innerW - SIDEBAR_W - sidebarGap;
    const chartsH = bodyH - KPI_H - kpiGap;
    const rowCount = rows.length || 1;
    const rowH = Math.max(80, Math.floor((chartsH - (rowCount - 1) * GAP) / rowCount));

    // ── Root frame ─────────────────────────────────────────────────────────
    const frame = figma.createFrame();
    frame.name = `BI Bridge - ${schema.title || "AI Canvas"}`;
    frame.resize(W, H);
    frame.fills = [{ type: "SOLID", color: c.bg }];
    frame.layoutMode = "NONE";   // absolute positioning – avoids all auto-layout sizing conflicts

    let cursorY = PAD;

    // ── Header ─────────────────────────────────────────────────────────────
    const header = figma.createFrame();
    header.name = "Header";
    header.resize(innerW, HEADER_H);
    header.x = PAD; header.y = cursorY;
    header.fills = [];
    header.strokes = [{ type: "SOLID", color: c.border }];
    header.strokeWeight = 1;
    header.layoutMode = "HORIZONTAL";
    header.primaryAxisAlignItems = "SPACE_BETWEEN";
    header.counterAxisAlignItems = "CENTER";
    header.primaryAxisSizingMode = "FIXED";
    header.counterAxisSizingMode = "FIXED";
    header.paddingLeft = 0; header.paddingRight = 0;

    const titleBlock = figma.createFrame();
    titleBlock.name = "Title Block";
    titleBlock.layoutMode = "VERTICAL";
    titleBlock.primaryAxisSizingMode = "AUTO";
    titleBlock.counterAxisSizingMode = "AUTO";
    titleBlock.layoutGrow = 1;
    titleBlock.fills = [];
    titleBlock.itemSpacing = 2;
    titleBlock.appendChild(txt(schema.title || "Dashboard", 18, true, c.text));
    if (schema.subtitle) titleBlock.appendChild(txt(schema.subtitle, 11, false, c.muted));
    header.appendChild(titleBlock);
    header.appendChild(txt("Last Updated: —", 11, false, c.muted));
    frame.appendChild(header);
    cursorY += HEADER_H + GAP;

    // ── Top Filter Bar ─────────────────────────────────────────────────────
    if (FILTER_BAR_H > 0) {
        const fb = figma.createFrame();
        fb.name = "Filters Bar";
        fb.resize(innerW, FILTER_BAR_H);
        fb.x = PAD; fb.y = cursorY;
        fb.layoutMode = "HORIZONTAL";
        fb.primaryAxisSizingMode = "FIXED";
        fb.counterAxisSizingMode = "FIXED";
        fb.counterAxisAlignItems = "CENTER";
        fb.itemSpacing = 10;
        fb.paddingLeft = 12; fb.paddingRight = 12;
        fb.fills = [{ type: "SOLID", color: c.card }];
        fb.cornerRadius = 8;
        fb.strokes = [{ type: "SOLID", color: c.border }];
        fb.strokeWeight = 1;
        for (const f of filters) {
            const pill = figma.createFrame();
            pill.layoutMode = "HORIZONTAL";
            pill.primaryAxisSizingMode = "AUTO";
            pill.counterAxisSizingMode = "AUTO";
            pill.counterAxisAlignItems = "CENTER";
            pill.paddingTop = 5; pill.paddingBottom = 5;
            pill.paddingLeft = 10; pill.paddingRight = 10;
            pill.itemSpacing = 5;
            pill.fills = [{ type: "SOLID", color: c.bg }];
            pill.cornerRadius = 6;
            pill.strokes = [{ type: "SOLID", color: c.border }];
            pill.strokeWeight = 1;
            pill.appendChild(txt(f.label, 11, false, c.text));
            pill.appendChild(txt("▾", 10, false, c.muted));
            fb.appendChild(pill);
        }
        frame.appendChild(fb);
        cursorY += FILTER_BAR_H + GAP;
    }

    // ── Sidebar ─────────────────────────────────────────────────────────────
    let contentX = PAD;
    if (SIDEBAR_W > 0) {
        const sidebar = figma.createFrame();
        sidebar.name = "Sidebar Filters";
        sidebar.resize(SIDEBAR_W, bodyH);
        sidebar.x = PAD; sidebar.y = cursorY;
        sidebar.layoutMode = "VERTICAL";
        sidebar.primaryAxisSizingMode = "FIXED";
        sidebar.counterAxisSizingMode = "FIXED";
        sidebar.paddingTop = 16; sidebar.paddingLeft = 12;
        sidebar.paddingRight = 12; sidebar.paddingBottom = 16;
        sidebar.itemSpacing = 14;
        sidebar.fills = [{ type: "SOLID", color: c.sidebar }];
        sidebar.cornerRadius = 10;
        sidebar.strokes = [{ type: "SOLID", color: c.border }];
        sidebar.strokeWeight = 1;
        sidebar.appendChild(txt("Filters", 11, true, c.muted));
        for (const f of filters) {
            const grp = figma.createFrame();
            grp.name = f.label;
            grp.layoutMode = "VERTICAL";
            grp.primaryAxisSizingMode = "AUTO";
            grp.counterAxisSizingMode = "FIXED";
            grp.layoutAlign = "STRETCH";
            grp.itemSpacing = 4;
            grp.fills = [];
            grp.appendChild(txt(f.label, 9, true, c.muted));
            const inp = figma.createFrame();
            inp.name = "Input";
            inp.layoutMode = "HORIZONTAL";
            inp.primaryAxisSizingMode = "FIXED";
            inp.counterAxisSizingMode = "AUTO";
            inp.layoutAlign = "STRETCH";
            inp.primaryAxisAlignItems = "SPACE_BETWEEN";
            inp.counterAxisAlignItems = "CENTER";
            inp.paddingTop = 5; inp.paddingBottom = 5;
            inp.paddingLeft = 8; inp.paddingRight = 8;
            inp.fills = [{ type: "SOLID", color: c.card }];
            inp.cornerRadius = 5;
            inp.strokes = [{ type: "SOLID", color: c.border }];
            inp.strokeWeight = 1;
            inp.appendChild(txt("All", 11, false, c.text));
            inp.appendChild(txt("▾", 10, false, c.muted));
            grp.appendChild(inp);
            sidebar.appendChild(grp);
        }
        frame.appendChild(sidebar);
        contentX = PAD + SIDEBAR_W + GAP;
    }

    // ── KPI Row ─────────────────────────────────────────────────────────────
    let contentCursorY = cursorY;
    if (kpis.length > 0) {
        const kpiW = kpis.length > 0 ? Math.floor((contentW - (kpis.length - 1) * GAP) / kpis.length) : contentW;
        let kpiX = contentX;
        for (const kpi of kpis) {
            const card = figma.createFrame();
            card.name = `KPI – ${kpi.label}`;
            card.resize(kpiW, KPI_H);
            card.x = kpiX; card.y = contentCursorY;
            card.layoutMode = "VERTICAL";
            card.primaryAxisSizingMode = "FIXED";
            card.counterAxisSizingMode = "FIXED";
            card.primaryAxisAlignItems = "CENTER";
            card.counterAxisAlignItems = "MIN";
            card.paddingTop = 16; card.paddingBottom = 16;
            card.paddingLeft = 16; card.paddingRight = 16;
            card.itemSpacing = 4;
            card.fills = [{ type: "SOLID", color: c.card }];
            card.cornerRadius = 10;
            card.strokes = [{ type: "SOLID", color: c.border }];
            card.strokeWeight = 1;
            card.appendChild(txt(kpi.label, 10, false, c.muted));
            card.appendChild(txt(kpi.value || "—", 22, true, c.text));
            if (kpi.delta) {
                const col = kpi.trend === "up" ? c.up : kpi.trend === "down" ? c.down : c.muted;
                const arrow = kpi.trend === "up" ? "↑ " : kpi.trend === "down" ? "↓ " : "→ ";
                card.appendChild(txt(arrow + kpi.delta, 10, false, col));
            }
            frame.appendChild(card);
            kpiX += kpiW + GAP;
        }
        contentCursorY += KPI_H + GAP;
    }

    // ── Chart Rows ─────────────────────────────────────────────────────────
    for (let ri = 0; ri < rows.length; ri++) {
        const rowDef = rows[ri];
        const items: any[] = rowDef.items || [];
        if (items.length === 0) continue;

        const totalFlex = items.reduce((s: number, it: any) => s + (it.flex || 1), 0);
        let chartX = contentX;

        for (const item of items) {
            const flex = item.flex || 1;
            const cardW = Math.floor((contentW * flex / totalFlex) - GAP + (GAP / items.length));
            const chartType = (item.type || "bar").toLowerCase();

            const card = figma.createFrame();
            card.name = item.title || "Chart";
            card.resize(cardW, rowH);
            card.x = chartX; card.y = contentCursorY;
            card.layoutMode = "VERTICAL";
            card.primaryAxisSizingMode = "FIXED";
            card.counterAxisSizingMode = "FIXED";
            card.paddingTop = 12; card.paddingBottom = 12;
            card.paddingLeft = 12; card.paddingRight = 12;
            card.itemSpacing = 8;
            card.fills = [{ type: "SOLID", color: c.card }];
            card.cornerRadius = 10;
            card.strokes = [{ type: "SOLID", color: c.border }];
            card.strokeWeight = 1;

            // Card header
            const ch = figma.createFrame();
            ch.name = "Card Header";
            ch.layoutMode = "HORIZONTAL";
            ch.primaryAxisSizingMode = "FIXED";
            ch.counterAxisSizingMode = "AUTO";
            ch.primaryAxisAlignItems = "SPACE_BETWEEN";
            ch.counterAxisAlignItems = "CENTER";
            ch.layoutAlign = "STRETCH";
            ch.resize(cardW - 24, 24);
            ch.fills = [];
            ch.appendChild(txt(item.title || "Chart", 11, true, c.text));

            const badge = figma.createFrame();
            badge.layoutMode = "HORIZONTAL";
            badge.primaryAxisSizingMode = "AUTO";
            badge.counterAxisSizingMode = "AUTO";
            badge.paddingTop = 2; badge.paddingBottom = 2;
            badge.paddingLeft = 7; badge.paddingRight = 7;
            badge.fills = [{ type: "SOLID", color: c.accent, opacity: 0.12 }];
            badge.cornerRadius = 20;
            badge.appendChild(txt(chartType, 9, false, c.accent));
            ch.appendChild(badge);
            card.appendChild(ch);

            // Placeholder
            const ph = figma.createFrame();
            ph.name = "Chart Area";
            ph.resize(cardW - 24, rowH - 24 - 8 - 24);  // cardW minus padding, rowH minus padding+header
            ph.layoutMode = "VERTICAL";
            ph.primaryAxisSizingMode = "FIXED";
            ph.counterAxisSizingMode = "FIXED";
            ph.primaryAxisAlignItems = "CENTER";
            ph.counterAxisAlignItems = "CENTER";
            ph.layoutAlign = "STRETCH";
            ph.fills = [{ type: "SOLID", color: c.bg }];
            ph.cornerRadius = 6;
            ph.strokes = [{ type: "SOLID", color: c.border }];
            ph.strokeWeight = 1;
            ph.dashPattern = [5, 3];
            ph.itemSpacing = 6;
            ph.appendChild(txt(CHART_ICONS[chartType] || CHART_ICONS.default, 32, false, c.muted));
            ph.appendChild(txt(item.title || "Visualization", 10, false, c.muted));
            card.appendChild(ph);

            frame.appendChild(card);
            chartX += cardW + GAP;
        }
        contentCursorY += rowH + GAP;
    }

    figma.currentPage.appendChild(frame);
    figma.viewport.scrollAndZoomIntoView([frame]);
    rootFrame = frame;
    figma.currentPage.selection = [frame];
    figma.ui.postMessage({ type: "FRAME_IDENTIFIED", payload: { name: frame.name } });

    figma.notify("✨ Canvas AI gerado com sucesso!");
}

/* ============================================================
   SYNC TOKENS (CHAMADA REAL)
============================================================ */
/** O frame guardado pode ter sido apagado no Figma; ler outra propriedade de um nó removido lança erro. */
function liveRootFrame(): FrameNode | null {
    if (rootFrame && rootFrame.removed) rootFrame = null;
    return rootFrame;
}

async function syncTokens() {
    if (!liveRootFrame()) {
        figma.ui.postMessage({ type: "TOKENS_ERROR", payload: "NO_FRAME" });
        return;
    }
    try {
        const tokens = await extractDesignSystem(rootFrame);
        const cleanTokens = JSON.parse(JSON.stringify(tokens));
        figma.ui.postMessage({ type: "TOKENS_SYNCED", payload: cleanTokens });
        figma.notify(translations[currentLanguage]["notify.tokens.success"] || "✅ Tokens coletados com sucesso!");
    } catch (error) {
        console.error("Erro na extração:", error);
        figma.ui.postMessage({ type: "TOKENS_ERROR", payload: "EXTRACTION_ERROR" });
    }
}

/* ============================================================
   UPDATE PREVIEW
============================================================ */
async function updatePreview() {
    if (!liveRootFrame()) {
        figma.ui.postMessage({ type: "PREVIEW_ERROR", payload: "NO_FRAME" });
        return;
    }
    try {
        const bytes = await rootFrame.exportAsync({ format: "PNG" });
        const base64 = figma.base64Encode(bytes);
        figma.ui.postMessage({ type: "PREVIEW_UPDATED", payload: { image: `data:image/png;base64,${base64}` } });
        figma.notify(translations[currentLanguage]["notify.preview.success"] || "✅ Preview capturado com sucesso!");
    } catch (error) {
        console.error("Erro no Preview:", error);
        figma.ui.postMessage({ type: "PREVIEW_ERROR", payload: "EXTRACTION_ERROR" });
    }
}

/* ============================================================
   CAPTURE SPECS
============================================================ */
function captureSpecs() {
    const selection = figma.currentPage.selection;
    if (selection.length === 0) {
        figma.ui.postMessage({ type: "SPECS_ERROR", payload: "NO_SELECTION" });
        return;
    }
    const specs = selection.map((node) => ({
        name: node.name,
        width: node.width,
        height: node.height
    }));
    figma.ui.postMessage({ type: "SPECS_CAPTURED", payload: specs });
}

/* ============================================================
   EXPORT GENERATOR
============================================================ */
async function generateExport(payload: any) {
    try {
        await buildExport(payload);
    } catch (error) {
        console.error("Erro na exportação:", error);
        figma.notify(translations[currentLanguage]["notify.export.error"] || "❌ Não foi possível gerar o pacote.", { error: true });
    }
}

async function buildExport(payload: any) {
    liveRootFrame();
    const designData = await extractDesignSystem(rootFrame as SceneNode);
    let screenshot = "";
    if (rootFrame) {
        const bytes = await rootFrame.exportAsync({ format: "PNG", constraint: { type: "SCALE", value: 2 } });
        screenshot = `data:image/png;base64,${figma.base64Encode(bytes)}`;
    }
    const mcpSchema = {
        metadata: { version: "2.0", generator: "BI Bridge v2.2", timestamp: new Date().toISOString(), frameName: rootFrame?.name || "Dashboard" },
        designTokens: designData, specs: payload.specs || [], briefing: payload.briefings || []
    };
    const powerQueryScript = payload.includeAutomation === false ? "" : buildPowerQueryScript();

    // Tema conforme a ferramenta escolhida na aba Exportar
    const colors = designData.colors.map((c: any) => c.hex);
    let themeContent = "";
    let themeFilename = "";

    switch (payload.themeFormat) {
        case "tableau":
            themeFilename = `2_Tema_Tableau.tps`;
            themeContent = `<?xml version='1.0'?>\n<workbook>\n  <preferences>\n    <color-palette name="BI Bridge Palette" type="regular">\n${colors.map((c: string) => `      <color>${c}</color>`).join('\n')}\n    </color-palette>\n  </preferences>\n</workbook>`;
            break;

        case "css":
            themeFilename = `2_Tema_Web_Variables.css`;
            themeContent = `:root {\n${colors.map((c: string, i: number) => `  --bi-color-${i + 1}: ${c};`).join('\n')}\n}`;
            break;

        case "json":
            themeFilename = `2_Tema_Generico.json`;
            themeContent = JSON.stringify({ paletteName: "BI Bridge Palette", colors: colors }, null, 2);
            break;

        case "powerbi":
            const primaryFont = designData.fonts.length > 0 ? designData.fonts[0].family : "Segoe UI";
            themeFilename = `2_Tema_PowerBI.json`;
            themeContent = JSON.stringify({
                name: `BI Bridge - ${rootFrame?.name || "Theme"}`,
                dataColors: colors,
                visualStyles: { "*": { "*": { "*": [{ fontFamily: primaryFont, fontSize: 10 }] } } }
            }, null, 2);
            break;

        default:
            themeFilename = `2_Tema_Design_Tokens.json`;
            themeContent = JSON.stringify({ colors: colors }, null, 2);
            break;
    }

    figma.ui.postMessage({
        type: "EXPORT_READY",
        payload: {
            schema: mcpSchema,
            yamlSchema: payload.yamlSchema,
            theme: { filename: themeFilename, content: themeContent },
            automation: powerQueryScript,
            image: screenshot,
            observations: payload.observations || ""
        }
    });
}
