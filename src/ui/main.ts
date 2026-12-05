/* ============================================================
   BI BRIDGE – UI MAIN CONTROLLER
   ------------------------------------------------------------
   Este ficheiro gere toda a interface de utilizador (UI), 
   internacionalização, navegação de etapas e a comunicação 
   com o motor principal (controller.ts) do Figma.
============================================================ */

import './styles.css';
import { translations, Language } from "./i18n";
import JSZip from "jszip";
import { jsonToYaml } from "./yaml";
import { escapeHtml } from "./html";

/* ============================================================
   1. ESTADO GLOBAL
============================================================ */
let currentLanguage: Language = "pt";
let currentStep = 0;
const totalSteps = 6;

// Guarda as colunas extraídas do ficheiro CSV (Dicionário de Dados)
let dataDictionary: string[] = [];


/* ============================================================
   2. INTERNACIONALIZAÇÃO (i18n)
============================================================ */

/**
 * Aplica as traduções a todos os elementos HTML com atributos data-i18n.
 * Também atualiza os botões de idioma e notifica o backend do Figma.
 */
function applyTranslations(lang: Language) {
    currentLanguage = lang;
    const dict = translations[lang];

    // Traduz texto interno das tags
    document.querySelectorAll("[data-i18n]").forEach((el) => {
        const key = el.getAttribute("data-i18n");
        if (key && dict[key]) el.textContent = dict[key];
    });

    // Traduz placeholders (inputs/textareas)
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
        const key = el.getAttribute("data-i18n-placeholder");
        if (key && dict[key]) (el as HTMLInputElement).placeholder = dict[key];
    });

    // Traduz tooltips (titles)
    document.querySelectorAll("[data-i18n-title]").forEach((el) => {
        const key = el.getAttribute("data-i18n-title");
        if (key && dict[key]) (el as HTMLElement).title = dict[key];
    });

    // Atualiza estado visual dos botões de idioma
    document.querySelectorAll('.lang-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll(`#btn-${lang}`).forEach(btn => btn.classList.add('active'));

    // Atualiza traduções dinâmicas (injetadas via JS) e backend
    sendToFigma("SET_LANGUAGE", { language: lang });
    renderSuggestionChips();
}

/** Inicializa o idioma padrão */
function initLanguage() {
    applyTranslations("pt");
}

/** Helper rápido para obter uma string traduzida no código JS */
function t(key: string): string {
    return translations[currentLanguage][key] || key;
}


/* ============================================================
   3. GESTÃO DE TEMA E UI
============================================================ */

/** Atualiza o ícone do botão de tema (🌙 / ☀️) */
function updateThemeIcon(theme: string) {
    const btn = document.getElementById("theme-toggle-btn");
    if (btn) btn.textContent = theme === "dark" ? "🌙" : "☀️";
}

/** Alterna tema com efeito de flash e persiste a preferência */
function toggleTheme() {
    const htmlElement = document.documentElement;
    const current = htmlElement.getAttribute("data-theme") || "dark";
    const next = current === "dark" ? "light" : "dark";

    // Efeito de flash no body
    document.body.classList.remove("theme-switching");
    void document.body.offsetWidth; // força reflow para reiniciar a animação
    document.body.classList.add("theme-switching");
    document.body.addEventListener("animationend", () => {
        document.body.classList.remove("theme-switching");
    }, { once: true });

    htmlElement.setAttribute("data-theme", next);
    updateThemeIcon(next);
    try { localStorage.setItem("bibridge_theme", next); } catch (e) { console.warn("Erro ao salvar tema."); }
}

/** Carrega o tema guardado na última sessão */
function initTheme() {
    try {
        const savedTheme = localStorage.getItem("bibridge_theme") || "dark";
        document.documentElement.setAttribute("data-theme", savedTheme);
        updateThemeIcon(savedTheme);
    } catch (e) {
        document.documentElement.setAttribute("data-theme", "dark");
        updateThemeIcon("dark");
    }
}

/** Controla a visibilidade do modal de FAQ */
function toggleModal(show: boolean) {
    const modal = document.getElementById("modal-guides");
    if (modal) modal.style.display = show ? "flex" : "none";
}


/* ============================================================
   4. NAVEGAÇÃO ENTRE ETAPAS
============================================================ */

/** Navega para uma aba específica (0 a 6) */
function goToStep(step: number) {
    currentStep = step;

    // Controla visibilidade do ecrã de introdução vs conteúdo principal
    const introScreen = document.getElementById("step-0");
    if (introScreen) introScreen.style.display = step === 0 ? "flex" : "none";
    const appContainer = document.getElementById("app-content");
    if (appContainer) appContainer.style.display = step === 0 ? "none" : "flex";

    // Oculta todas as etapas e mostra apenas a selecionada
    document.querySelectorAll(".step-content").forEach((el) => {
        (el as HTMLElement).style.display = "none";
        el.classList.remove("active");
    });

    const targetStep = document.getElementById(`step-${step}`);
    if (targetStep) {
        targetStep.classList.add("active");
        (targetStep as HTMLElement).style.display = "flex";
    }

    // Atualiza a aba ativa
    document.querySelectorAll(".tab-btn").forEach((el) => el.classList.remove("active"));
    document.getElementById(`tab-${step}`)?.classList.add("active");
    updateFooterButtons();
}

/** Alterna entre o botão "Próximo" e "Gerar Handoff" na última aba */
function updateFooterButtons() {
    const nextBtn = document.getElementById("btn-next") as HTMLButtonElement;
    const finishBtn = document.getElementById("btn-finish") as HTMLButtonElement;
    if (nextBtn && finishBtn) {
        if (currentStep === totalSteps) {
            nextBtn.style.display = "none";
            finishBtn.style.display = "inline-block";
        } else {
            nextBtn.style.display = "inline-block";
            finishBtn.style.display = "none";
        }
    }
}

function goNext() { if (currentStep < totalSteps) goToStep(currentStep + 1); }
function goBack() { if (currentStep > 1) goToStep(currentStep - 1); }
function resetPlugin() {
    (window as any).toggleResetModal(true);
}


/* ============================================================
   5. LÓGICA DE DADOS E FUNCIONALIDADES ESPECÍFICAS
============================================================ */

/** Lê o ficheiro CSV inserido pelo utilizador e guarda as colunas na memória */
function handleCSVUpload(event: any) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
        const text = e.target?.result as string;
        if (!text) return;

        const lines = text.split('\n');
        dataDictionary = lines
            .map(line => line.split(',')[0].trim())
            .filter(val => val !== "" && val.toLowerCase() !== "coluna");

        const successMsg = document.getElementById("csv-success-msg");
        const countSpan = document.getElementById("csv-count");
        if (successMsg && countSpan) {
            countSpan.textContent = dataDictionary.length.toString();
            successMsg.style.display = "block";
        }
    };
    reader.readAsText(file);
}

/** Adiciona um novo campo de pergunta/resposta dinâmico na Etapa 1 */
function addBriefingItem(perguntaText = "", respostaText = "") {
    const list = document.getElementById("briefing-list");
    const nav = document.getElementById("nav-briefing") as HTMLSelectElement;
    if (!list) return;

    const count = list.querySelectorAll('.briefing-card').length + 1;
    const cardId = `briefing-item-${Date.now()}`; // ID Único para âncora

    const card = document.createElement("div");
    card.className = "briefing-card";
    card.id = cardId;

    card.innerHTML = `
        <button class="remove-btn-corner" onclick="window.removeCard('${cardId}', 'nav-briefing')">×</button>
        <div style="font-weight:bold; color:var(--text); font-size:12px; margin-bottom:12px; border-bottom: 1px solid var(--border); padding-bottom: 6px;">
            <span style="color:var(--primary)">#${count}</span> ${t("briefing.item")}
        </div>
        <label style="font-size:10px; color:var(--primary); font-weight:800; margin-bottom:4px; display:block; text-transform:uppercase;">${t("briefing.label.question")}</label>
        <input type="text" class="briefing-q" placeholder="${t("briefing.label.question")}" value="${escapeHtml(typeof perguntaText === 'string' ? perguntaText : '')}">
        <label style="font-size:10px; color:var(--primary); font-weight:800; margin-top:10px; margin-bottom:4px; display:block; text-transform:uppercase;">${t("briefing.label.answer")}</label>
        <textarea class="briefing-a" placeholder="...">${escapeHtml(typeof respostaText === 'string' ? respostaText : '')}</textarea>
    `;
    list.appendChild(card);

    // Adiciona ao Dropdown de Navegação
    if (nav) {
        nav.style.display = "block";
        const opt = document.createElement("option");
        opt.value = cardId;
        opt.id = `opt-${cardId}`;
        opt.textContent = `#${count} - ${perguntaText || t("briefing.item")}`;
        nav.appendChild(opt);
    }

    // Auto-scroll
    setTimeout(() => {
        const el = document.getElementById(cardId);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const originalBg = el.style.backgroundColor;
            el.style.backgroundColor = "rgba(59, 130, 246, 0.2)";
            setTimeout(() => { el.style.backgroundColor = originalBg; }, 800);
        }
    }, 50);
}

/** Renderiza os "Chips" com sugestões de perguntas na Etapa 1 */
function renderSuggestionChips() {
    const container = document.getElementById("suggestion-chips");
    if (!container) return;
    container.innerHTML = "";
    const suggestions = [t("briefing.sug1"), t("briefing.sug2"), t("briefing.sug3"), t("briefing.sug4"), t("briefing.sug5"), t("briefing.sug6")];
    container.style.cssText = "display:flex; flex-wrap:wrap; gap:8px; margin-bottom:15px;";

    suggestions.forEach(text => {
        const btn = document.createElement("button");
        btn.textContent = "+ " + text;
        btn.style.cssText = "background:var(--card); border:1px solid var(--border); color:var(--text-muted); padding:6px 12px; border-radius:16px; font-size:11px; cursor:pointer;";
        btn.onclick = () => addBriefingItem(text);
        container.appendChild(btn);
    });
}


/* ============================================================
   6. COMUNICAÇÃO COM O FIGMA (FRONTEND -> BACKEND)
============================================================ */

/** Envia uma mensagem estruturada para o controller.ts */
function sendToFigma(type: string, payload?: any) {
    parent.postMessage({ pluginMessage: { type, payload } }, "*");
}

// Funções acionadas pelos botões na UI
function identifyFrame() { sendToFigma("IDENTIFY_FRAME"); }
function syncDesignSystem() { sendToFigma("SYNC_TOKENS"); }
function updatePreview() { sendToFigma("UPDATE_PREVIEW"); }
function captureSpecs() { sendToFigma("CAPTURE_SPECS"); }

/** Gera o Briefing automaticamente usando uma IA Externa */
async function generateBriefingWithAI() {
    const provider = (document.getElementById("global-ai-provider") as HTMLSelectElement).value;
    const apiKey = (document.getElementById("global-ai-api-key") as HTMLInputElement).value.trim();
    const promptText = (document.getElementById("ai-prompt") as HTMLTextAreaElement).value.trim();
    const fileInput = document.getElementById("ai-context-file") as HTMLInputElement;
    const statusEl = document.getElementById("ai-status");
    const btn = document.getElementById("btn-generate-ai") as HTMLButtonElement;
    const customUrl = (document.getElementById("global-ai-custom-url") as HTMLInputElement)?.value.trim();

    if (!apiKey) {
        if (statusEl) {
            statusEl.textContent = "⚠️ Insira a Chave de API.";
            statusEl.style.display = "block";
            statusEl.style.color = "#ef4444";
        }
        return;
    }
    if (provider === "other" && !customUrl) {
        if (statusEl) {
            statusEl.textContent = "⚠️ Insira a URL do endpoint customizado.";
            statusEl.style.display = "block";
            statusEl.style.color = "#ef4444";
        }
        return;
    }

    const fileCount = (fileInput.files && fileInput.files.length > 0) ? fileInput.files.length : 0;
    if (statusEl) {
        statusEl.textContent = fileCount > 0
            ? `⏳ Lendo ${fileCount} arquivo(s) e gerando briefing...`
            : `⏳ Processando instrução e gerando briefing...`;
        statusEl.style.display = "block";
        statusEl.style.color = "var(--primary)";
    }
    btn.disabled = true;

    try {
        const safeApiKey = apiKey.replace(/[^\x20-\x7E]/g, "").trim();
        if (!safeApiKey) throw new Error("A chave de API contém apenas caracteres inválidos.");

        const textParts: string[] = [];
        const imageContexts: { mimeType: string, base64: string }[] = [];
        let totalChars = 0;
        const MAX_CHARS = 100000;

        for (let i = 0; i < fileInput.files!.length; i++) {
            const file = fileInput.files![i];
            const parsed = await extractFileContent(file);

            if (parsed.type === "image") {
                imageContexts.push({ mimeType: parsed.mimeType!, base64: parsed.content });
            } else {
                if (totalChars >= MAX_CHARS) continue;
                const remaining = MAX_CHARS - totalChars;
                const chunk = parsed.content.length > remaining ? parsed.content.substring(0, remaining) + "\n... [TRUNCADO MAX CHARS]" : parsed.content;
                textParts.push(`--- Arquivo Contextual ${i + 1}: ${file.name} ---\n${chunk}`);
                totalChars += chunk.length;
            }
        }

        const contextText = textParts.join("\n\n");

        const SYSTEM_PROMPT =
            `Você é um assistente especialista em análise de documentos para dashboards de BI. ` +
            `REGRA ABSOLUTA: responda APENAS com um array JSON válido, sem texto extra, sem markdown, sem code fences. ` +
            `O JSON deve ser um array de objetos. ` +
            `Formato obrigatório: [{"pergunta":"...","resposta":"..."}]`;

        const userMessage = contextText
            ? `${promptText}\n\n=== CONTEXTO DOS DOCUMENTOS (INCLUINDO IMAGENS SE HOUVER) ===\n${contextText}`
            : promptText;

        const rawResponse = await askAIGlobal(provider, apiKey, SYSTEM_PROMPT, userMessage, imageContexts, customUrl);
        const generatedItems = parseAIResponse(rawResponse);

        if (generatedItems && generatedItems.length > 0) {
            generatedItems.forEach((item: any) => {
                if (item.pergunta) addBriefingItem(item.pergunta, item.resposta || "");
            });
            if (statusEl) {
                statusEl.textContent = "✅ Briefing gerado com sucesso!";
                statusEl.style.color = "#10b981";
                setTimeout(() => { statusEl.style.display = "none"; }, 5000);
            }
        } else {
            throw new Error("Formato de resposta JSON inválido retornado pela IA.");
        }

    } catch (err: any) {
        console.error(err);
        if (statusEl) {
            statusEl.textContent = `❌ ${err.message || "Falha ao gerar o briefing"}`;
            statusEl.style.color = "#ef4444";
        }
    } finally {
        btn.disabled = false;
    }
}

/** Restaura provedor e API key GLOBAL da última sessão */
function loadAISettings() {
    try {
        const savedKey = localStorage.getItem("bibridge_ai_key") || "";
        const savedProvider = localStorage.getItem("bibridge_ai_provider") || "";
        const keyEl = document.getElementById("global-ai-api-key") as HTMLInputElement;
        const providerEl = document.getElementById("global-ai-provider") as HTMLSelectElement;
        if (keyEl && savedKey) keyEl.value = savedKey;
        if (providerEl && savedProvider) {
            providerEl.value = savedProvider;
            (window as any).onGlobalAIProviderChange();
        }
    } catch (_) { }
}
/**
 * Parser robusto de resposta IA.
 * Suporta: JSON puro, arrays dentro de texto, code fences (```json ... ```),
 * objetos com a array aninhada e qualquer mistura razoável.
 */
function parseAIResponse(text: string): { pergunta: string, resposta: string }[] {
    if (!text || typeof text !== "string") return [];

    // 1. Remove markdown code fences: ```json ... ``` ou ``` ... ```
    let cleaned = text
        .replace(/```(?:json|javascript|js)?\s*/gi, "")
        .replace(/```\s*/g, "")
        .trim();

    // 2. Tenta extrair um array JSON diretamente
    const arrayMatch = cleaned.match(/\[[\s\S]*\]/);
    if (arrayMatch) {
        try {
            const parsed = JSON.parse(arrayMatch[0]);
            if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        } catch (_) { /* tenta próxima estratégia */ }
    }

    // 3. Tenta parse do texto completo como JSON
    try {
        const parsed = JSON.parse(cleaned);
        if (Array.isArray(parsed)) return parsed;
        // Objeto com array aninhada (ex: { perguntas: [...] })
        const nested = Object.values(parsed).find(Array.isArray) as any[];
        if (nested) return nested;
    } catch (_) { /* tenta próxima estratégia */ }

    // 4. Tenta extrair pares pergunta/resposta de texto livre (fallback criativo)
    const items: { pergunta: string, resposta: string }[] = [];
    const pairRegex = /"pergunta"\s*:\s*"([^"]+)"[\s\S]*?"resposta"\s*:\s*"([^"]*)"/g;
    let m;
    while ((m = pairRegex.exec(cleaned)) !== null) {
        items.push({ pergunta: m[1], resposta: m[2] });
    }
    if (items.length > 0) return items;

    console.warn("[BI Bridge] parseAIResponse: nenhum formato reconhecível. Raw:", text.substring(0, 500));
    return [];
}

/** Envia a ferramenta e formato escolhidos para criar o Canvas no Figma */
function generateCanvas() {
    const toolSelect = document.getElementById("canvas-tool") as HTMLSelectElement;
    const formatSelect = document.getElementById("canvas-format") as HTMLSelectElement;
    const themeSelect = document.getElementById("canvas-theme") as HTMLSelectElement;
    const headerCheck = document.getElementById("canvas-header") as HTMLInputElement;
    const filtersCheck = document.getElementById("canvas-filters") as HTMLInputElement;
    const chartSelect = document.getElementById("canvas-charts") as HTMLSelectElement;

    sendToFigma("GENERATE_CANVAS", {
        tool: toolSelect ? toolSelect.value : "powerbi",
        format: formatSelect ? formatSelect.value : "desktop",
        theme: themeSelect ? themeSelect.value : "dark",
        includeHeader: headerCheck ? headerCheck.checked : true,
        includeFilters: filtersCheck ? filtersCheck.checked : true,
        chartCount: chartSelect ? parseInt(chartSelect.value) : 5
    });
}

/** Consolida todos os dados preenchidos no plugin e solicita a geração do pacote ao backend */
function finishAndExport() {
    // 1. Coleta dados do Briefing
    const briefings = Array.from(document.querySelectorAll(".briefing-card")).map(card => ({
        pergunta: (card.querySelector(".briefing-q") as HTMLInputElement).value,
        resposta: (card.querySelector(".briefing-a") as HTMLTextAreaElement).value
    }));

    // 2. Coleta dados das Data Specs
    const specs = Array.from(document.querySelectorAll(".spec-item")).map(card => {
        const colSelect = card.querySelector(".spec-column") as HTMLSelectElement;
        const daxText = card.querySelector(".spec-dax") as HTMLTextAreaElement;

        const col = colSelect ? colSelect.value : "";
        const dax = daxText ? daxText.value : "";

        let combinedLogic = "";
        if (col && dax) combinedLogic = `[Coluna: ${col}] ${dax}`;
        else if (col) combinedLogic = `[Coluna: ${col}]`;
        else combinedLogic = dax;

        return {
            id: card.getAttribute("data-id"),
            name: card.getAttribute("data-name"),
            measure: (card.querySelector(".spec-measure") as HTMLInputElement)?.value || "",
            type: (card.querySelector(".spec-type") as HTMLSelectElement)?.value || "",
            objective: (card.querySelector(".spec-objective") as HTMLSelectElement)?.value || "",
            aggregation: (card.querySelector(".spec-aggr") as HTMLSelectElement)?.value || "",
            unit: (card.querySelector(".spec-unit") as HTMLSelectElement)?.value || "",
            periodicity: (card.querySelector(".spec-period") as HTMLSelectElement)?.value || "",
            dax: combinedLogic
        };
    });

    // 3. Coleta opções de contexto
    const includeSemantic = (document.getElementById("mcp-semantic") as HTMLInputElement)?.checked || false;
    const includeAutomation = (document.getElementById("include-automation-script") as HTMLInputElement)?.checked || false;
    const obs = (document.getElementById("global-obs") as HTMLTextAreaElement).value;

    // 4. Export Themes
    const themeFormatSelect = document.getElementById("export-theme-format") as HTMLSelectElement;
    const themeFormat = themeFormatSelect ? themeFormatSelect.value : "powerbi";

    const mcpSchema = {
        metadata: {
            project_name: "BI Bridge Export",
            export_date: new Date().toISOString(),
            generator: "BI Bridge v2.2"
        },
        briefing: briefings,
        data_specs: specs,
        observations: obs
    };

    // 5. Documentação técnica em YAML
    const yamlContent = jsonToYaml(mcpSchema);

    // Projeto exportado: apaga o autosave guardado no Figma.
    sendToFigma("CLEAR_AUTOSAVE");

    // 6. Envia o payload final consolidado para gerar o ZIP (unificado para não haver conflito)
    sendToFigma("FINISH_EXPORT", {
        themeFormat: themeFormat,
        specs: specs,
        briefings: briefings,
        yamlSchema: yamlContent,
        observations: obs,
        includeSemantic: includeSemantic,
        includeAutomation: includeAutomation
    });
}

/* ============================================================
   7. RECEÇÃO DE MENSAGENS (BACKEND -> FRONTEND)
============================================================ */

window.onmessage = async (event) => {
    const message = event.data.pluginMessage;
    if (!message) return;

    switch (message.type) {

        // --- SUCESSOS DE PREPARAÇÃO ---
        case "FRAME_IDENTIFIED": {
            const status = document.getElementById("frame-status");
            if (status) {
                if (message.payload?.name) {
                    status.textContent = `✅ ${t("setup.status.frame")} ${message.payload.name}`;
                    status.style.color = "#10B981";
                } else {
                    status.textContent = t("setup.status.no_frame");
                    status.style.color = "#F59E0B";
                }
            }
            break;
        }

        case "PREVIEW_UPDATED": {
            const img = document.getElementById("layout-preview-img") as HTMLImageElement;
            const noPreviewText = document.getElementById("no-preview-text");
            if (img && message.payload?.image) {
                img.src = message.payload.image;
                img.style.display = "block";
                if (noPreviewText) noPreviewText.style.display = "none";
            }
            break;
        }
        // --- RESTAURA O AUTOSAVE AO ABRIR O PLUGIN ---
        case "RESTORE_AUTOSAVE": {
            const schema = message.payload;

            if (schema.briefing && schema.briefing.length > 0) {
                schema.briefing.forEach((b: any) => addBriefingItem(b.pergunta, b.resposta));
            }

            if (schema.specs && schema.specs.length > 0) {
                // Finge que o payload é a resposta do Figma para recriar as specs
                const fakePayload = schema.specs.map((s: any) => ({
                    name: s.name || s.measureName,
                    width: 100, height: 100 // Tamanho genérico só pra renderizar
                }));

                // Manda renderizar a lista
                window.postMessage({ pluginMessage: { type: "SPECS_CAPTURED", payload: fakePayload } }, "*");

                // Um leve delay para dar tempo do HTML renderizar e nós preenchermos os valores salvos
                setTimeout(() => {
                    const cards = document.querySelectorAll('#specs-list-container .spec-card');
                    cards.forEach((card, index) => {
                        if (schema.specs[index]) {
                            const measureInput = card.querySelector('.spec-measure') as HTMLInputElement;
                            const typeSelect = card.querySelector('.spec-type') as HTMLSelectElement;
                            const daxArea = card.querySelector('.spec-dax') as HTMLTextAreaElement;
                            const objSelect = card.querySelector('.spec-objective') as HTMLSelectElement;
                            const aggSelect = card.querySelector('.spec-aggr') as HTMLSelectElement;
                            const unitSelect = card.querySelector('.spec-unit') as HTMLSelectElement;
                            const periodSelect = card.querySelector('.spec-period') as HTMLSelectElement;

                            if (measureInput) measureInput.value = schema.specs[index].measureName || schema.specs[index].measure || "";
                            if (typeSelect) typeSelect.value = schema.specs[index].visualType || schema.specs[index].type || "";
                            if (daxArea) daxArea.value = schema.specs[index].comments || schema.specs[index].dax || "";
                            if (objSelect) objSelect.value = schema.specs[index].objective || "";
                            if (aggSelect) aggSelect.value = schema.specs[index].aggregation || "";
                            if (unitSelect) unitSelect.value = schema.specs[index].unit || "";
                            if (periodSelect) periodSelect.value = schema.specs[index].periodicity || "";

                            // Marca como restaurado
                            const titleTag = card.querySelector('span[style*="color:var(--primary)"]');
                            if (titleTag) {
                                titleTag.innerHTML = `#${index + 1} (Autosaved)`;
                                (titleTag as HTMLElement).style.color = "var(--success)";
                                (card as HTMLElement).style.borderLeftColor = "var(--success)";
                            }
                        }
                    });
                }, 100);
            }
            break;
        }

        // --- ALERTAS DE INTERFACE (ERROS) ---
        case "TOKENS_ERROR": {
            const container = document.getElementById("tokens-container");
            if (!container) break;
            const msg = message.payload === "NO_FRAME" ? t("tokens.error.no_frame") : t("notify.tokens.error");
            container.innerHTML = `<div style="background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.3); padding: 12px; border-radius: 6px; margin-top: 15px; text-align: center; color: #F59E0B; font-size: 11px; font-weight: 600;">${msg}</div>`;
            break;
        }

        case "PREVIEW_ERROR": {
            const noPreviewText = document.getElementById("no-preview-text");
            const img = document.getElementById("layout-preview-img") as HTMLImageElement;
            if (img) img.style.display = "none";
            if (noPreviewText) {
                noPreviewText.style.display = "block";
                noPreviewText.innerHTML = `<div style="background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.3); padding: 12px; border-radius: 6px; text-align: center; color: #F59E0B; font-size: 11px; font-weight: 600; width: 100%; box-sizing: border-box;">${t("preview.error.no_frame")}</div>`;
            }
            break;
        }

        case "SPECS_ERROR": {
            const container = document.getElementById("specs-list-container");
            if (!container) break;
            container.innerHTML = `<div style="background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.3); padding: 12px; border-radius: 6px; margin-top: 15px; text-align: center; color: #F59E0B; font-size: 11px; font-weight: 600;">${t("dataspec.error.no_selection")}</div>`;
            break;
        }

        // --- RENDERIZAÇÃO DE TOKENS VISUAIS ---
        case "TOKENS_SYNCED": {
            const container = document.getElementById("tokens-container");
            if (!container) break;
            container.innerHTML = "";
            const tk = message.payload;
            let html = "";

            if (tk.viewport && tk.viewport.width) {
                const vp = tk.viewport;
                const vpHtml = `<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px;">
                        <div style="${tokenBox()}"><div style="${tokenLabel()}">${t("export.file.readme.vp.width")}</div><div style="${tokenValue()}">${vp.width}px</div></div>
                        <div style="${tokenBox()}"><div style="${tokenLabel()}">${t("export.file.readme.vp.height")}</div><div style="${tokenValue()}">${vp.height}px</div></div>
                        <div style="${tokenBox()}"><div style="${tokenLabel()}">${t("export.file.readme.vp.ratio")}</div><div style="${tokenValue()}">${vp.aspectRatio}</div></div>
                    </div>`;
                html += createAccordion(t("export.file.readme.viewport"), vpHtml);
            }
            if (tk.colors?.length) {
                const cHtml = `<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                        ${tk.colors.map((c: any) => `<div style="${tokenBox('row')}"><div style="width:28px; height:28px; border-radius:5px; background:${c.hex}; border:1px solid var(--border); flex-shrink:0;"></div><div><div style="${tokenValue()}">${c.hex}</div><div style="${tokenLabel()}">${escapeHtml(c.name)} · ${Math.round(c.opacity * 100)}%</div></div></div>`).join('')}
                    </div>`;
                html += createAccordion(t("export.file.readme.colors"), cHtml, tk.colors.length);
            }
            if (tk.fonts?.length) {
                const fHtml = tk.fonts.map((f: any) => `<div style="${tokenBox()}; margin-bottom:6px;"><div style="font-family:'${escapeHtml(f.family)}', sans-serif; font-size:${Math.min(f.size || 14, 22)}px; font-weight:${f.style?.toLowerCase().includes('bold') ? '700' : '400'}; color:var(--text); margin-bottom:4px; line-height:1.2;">Aa</div><div style="${tokenValue()}">${escapeHtml(f.family)} ${escapeHtml(f.style)}</div><div style="${tokenLabel()}">${f.size}px · LH: ${f.lineHeight}${f.letterSpacing && f.letterSpacing !== '0' ? ` · LS: ${f.letterSpacing}` : ''}</div></div>`).join('');
                html += createAccordion(t("export.file.readme.fonts"), fHtml, tk.fonts.length);
            }
            if (tk.grids?.length) {
                const gHtml = tk.grids.map((g: any) => `<div style="${tokenBox()}; margin-bottom:6px;"><div style="${tokenValue()}">${g.type} · ${g.count} ${t("export.file.readme.grd.cols")}</div><div style="${tokenLabel()}">${t("export.file.readme.grd.gutter")}: ${g.gutter} · ${t("export.file.readme.grd.margin")}: ${g.margin}${g.color ? ` · ${g.color}` : ''}</div></div>`).join('');
                html += createAccordion(t("export.file.readme.grids"), gHtml, tk.grids.length);
            }
            if (tk.effects?.length) {
                const eHtml = tk.effects.map((e: any) => `<div style="${tokenBox()}; margin-bottom:6px;"><div style="${tokenValue()}">${formatEffectType(e.type)}</div><div style="${tokenLabel()}">${e.value}</div></div>`).join('');
                html += createAccordion(t("export.file.readme.effects"), eHtml, tk.effects.length);
            }
            if (tk.borders?.length) {
                const bHtml = `<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                        ${tk.borders.map((b: any) => `<div style="${tokenBox('row')}"><div style="width:28px; height:28px; border-radius:5px; border:${b.weight}px solid ${b.color}; flex-shrink:0;"></div><div><div style="${tokenValue()}">${b.color}</div><div style="${tokenLabel()}">${b.weight}px · ${b.style}</div></div></div>`).join('')}
                    </div>`;
                html += createAccordion(t("export.file.readme.borders"), bHtml, tk.borders.length);
            }
            if (tk.radii?.length) {
                const rHtml = `<div style="display:flex; flex-wrap:wrap; gap:8px;">
                        ${tk.radii.map((r: number) => `<div style="display:flex; flex-direction:column; align-items:center; gap:6px;"><div style="width:36px; height:36px; border-radius:${r}px; border:2px solid var(--primary); background:var(--card);"></div><span style="${tokenLabel()}">${r}px</span></div>`).join('')}
                    </div>`;
                html += createAccordion(t("export.file.readme.radius"), rHtml, tk.radii.length);
            }
            if (tk.spacing?.length) {
                const sHtml = `<div style="display:flex; flex-wrap:wrap; gap:8px; align-items:flex-end;">
                        ${tk.spacing.map((s: number) => `<div style="display:flex; flex-direction:column; align-items:center; gap:4px;"><div style="width:${Math.min(s, 60)}px; height:12px; background:var(--primary); border-radius:2px; min-width:4px;"></div><span style="${tokenLabel()}">${s}px</span></div>`).join('')}
                    </div>`;
                html += createAccordion(t("export.file.readme.spacing"), sHtml, tk.spacing.length);
            }
            if (tk.variables?.length) {
                const vHtml = tk.variables.map((v: any) => `<div style="${tokenBox()}; margin-bottom:5px;"><div style="${tokenValue()}">${escapeHtml(v.name)}</div><div style="${tokenLabel()}">${v.type}${v.key ? ` · ${escapeHtml(v.key)}` : ''}${v.value !== null && v.value !== undefined ? ` · ${escapeHtml(JSON.stringify(v.value))}` : ''}</div></div>`).join('');
                html += createAccordion(t("tokens.extra.variables"), vHtml, tk.variables.length);
            }
            if (tk.assets?.length) {
                const aHtml = tk.assets.map((a: any) => `<div style="${tokenBox('row')}; margin-bottom:5px;"><span style="font-size:16px;">${a.type === 'COMPONENT' ? '🧩' : '🖼️'}</span><div><div style="${tokenValue()}">${escapeHtml(a.name)}</div><div style="${tokenLabel()}">${a.type}</div></div></div>`).join('');
                html += createAccordion(t("tokens.extra.assets"), aHtml, tk.assets.length);
            }

            if (!html) html = `<div style="color:var(--text-muted); font-size:12px; text-align:center; padding:20px;">${t("tokens.empty")}</div>`;
            container.innerHTML = html;
            break;
        }

        // --- RENDERIZAÇÃO DAS DATA SPECS (GRÁFICOS) ---
        case "SPECS_CAPTURED": {
            const container = document.getElementById("specs-list-container");
            if (!container) break;

            // Lista Universal de Visuais (Agnóstico BI Tools - Extensa)
            const universalVisuals = [
                // 🔢 Indicadores & Texto
                { id: "kpi_card", label: "KPI / Big Number (Cartão Simples)" },
                { id: "multi_card", label: "Multi-row Card (Cartão Múltiplo)" },
                { id: "gauge_bullet", label: "Gauge / Bullet (Medidor de Meta)" },

                // 📊 Barras & Colunas (Comparações)
                { id: "bar", label: "Bar Chart (Barras Horizontais)" },
                { id: "stacked_bar", label: "Stacked Bar (Barras Empilhadas)" },
                { id: "column", label: "Column Chart (Colunas Verticais)" },
                { id: "stacked_column", label: "Stacked Column (Colunas Empilhadas)" },
                { id: "waterfall", label: "Waterfall (Cascata)" },

                // 📈 Linhas & Tendências
                { id: "line", label: "Line Chart (Gráfico de Linhas)" },
                { id: "area", label: "Area Chart (Gráfico de Área)" },
                { id: "sparkline", label: "Sparkline (Minigráfico de Tendência)" },

                // 🍕 Proporções
                { id: "pie_donut", label: "Pie / Donut (Pizza ou Rosca)" },
                { id: "treemap", label: "Treemap (Mapa de Árvore)" },
                { id: "funnel", label: "Funnel (Funil de Conversão)" },

                // 🔬 Distribuição & Correlação
                { id: "scatter_bubble", label: "Scatter / Bubble (Dispersão ou Bolhas)" },
                { id: "heatmap", label: "Heatmap (Mapa de Calor)" },
                { id: "histogram", label: "Histogram (Histograma)" },
                { id: "boxplot", label: "Boxplot (Diagrama de Caixa)" },
                { id: "radar", label: "Radar / Spider (Gráfico de Radar)" },

                // 🗺️ Mapas
                { id: "map_geo", label: "Geo Map / Choropleth (Mapa Geográfico Preenchido)" },
                { id: "map_bubble", label: "Bubble Map (Mapa com Bolhas)" },

                // 🧮 Tabelas
                { id: "table", label: "Table / Data Grid (Tabela Simples)" },
                { id: "matrix_pivot", label: "Matrix / Pivot (Tabela Dinâmica)" },

                // 🎛️ Filtros & Controles
                { id: "filter_dropdown", label: "Filter / Dropdown (Filtro de Lista)" },
                { id: "filter_date", label: "Date Picker (Filtro de Data/Calendário)" },
                { id: "filter_slider", label: "Slider (Controle Deslizante de Range)" },
                { id: "search_box", label: "Search Box (Caixa de Pesquisa de Texto)" },

                // 🚀 Avançados / Especiais
                { id: "sankey", label: "Sankey Diagram (Diagrama de Fluxo)" },
                { id: "wordcloud", label: "Word Cloud (Nuvem de Palavras)" },
                { id: "gantt", label: "Gantt Chart (Gráfico de Cronograma)" },
                { id: "custom_visual", label: "Custom Visual (D3.js / Python / R / HTML)" }
            ];

            // Continua a numeração dos cards que já existem
            const startIndex = container.querySelectorAll('.spec-item').length + 1;
            let htmlContent = "";
            let navOptionsHtml = "";
            const nav = document.getElementById("nav-specs") as HTMLSelectElement;

            let firstNewCardId = "";

            message.payload.forEach((s: any, index: number) => {
                const currentNum = startIndex + index;
                const cardId = `spec-item-${Date.now()}-${index}`; // ID Único

                if (index === 0) firstNewCardId = cardId;

                let columnSelectHtml = "";

                if (dataDictionary.length > 0) {
                    const layerNameLower = s.name.toLowerCase();
                    const bestMatch = dataDictionary.find(col => {
                        const colLower = col.toLowerCase();
                        if (colLower.length < 3) return false;
                        return layerNameLower.includes(colLower) || colLower.includes(layerNameLower);
                    });

                    const options = dataDictionary.map(col => {
                        const isSelected = (col === bestMatch) ? 'selected="selected"' : '';
                        return `<option value="${escapeHtml(col)}" ${isSelected}>${escapeHtml(col)}</option>`;
                    }).join('');

                    columnSelectHtml = `
                        <label style="font-size:10px; color:var(--text-muted); font-weight:bold; text-transform:uppercase;">${t("dataspec.label.column")}</label>
                        <select class="spec-column" style="width: 100%; background: var(--bg); border: 1px solid var(--border); color: var(--text); padding: 8px; border-radius: 4px; font-size: 12px; margin-bottom: 10px;">
                            <option value="">${t("dataspec.select.column")}</option>
                            ${options}
                        </select>
                    `;
                }

                const objectiveOptions = `
                    <option value="">Selecione o Objetivo</option>
                    <option value="evolution">Evolução (Sugestão: Gráfico de Linhas/Área)</option>
                    <option value="comparison">Comparação (Sugestão: Barras/Colunas)</option>
                    <option value="distribution">Distribuição (Sugestão: Dispersão/Histograma)</option>
                    <option value="composition">Composição (Sugestão: Cascata/Pizza)</option>
                `;

                const aggrOptions = `
                    <option value="none">Selecione/Não Aplicável</option>
                    <option value="sum">Soma (Sum)</option>
                    <option value="avg">Média (Average)</option>
                    <option value="count">Contagem (Count)</option>
                    <option value="distinct">Contagem Distinta</option>
                    <option value="min">Mínimo (Min)</option>
                    <option value="max">Máximo (Max)</option>
                `;

                const unitOptions = `
                    <option value="none">Sem Unidade Específica</option>
                    <option value="currency">Moeda (Currency)</option>
                    <option value="percent">Percentual (%)</option>
                    <option value="integer">Inteiro (Integer)</option>
                    <option value="decimal">Decimal</option>
                `;

                const periodOptions = `
                    <option value="none">Selecione / Não Aplicável</option>
                    <option value="daily">Diário</option>
                    <option value="monthly">Mensal</option>
                    <option value="ytd">Year-to-Date (YTD)</option>
                `;

                htmlContent += `
                <div id="${cardId}" class="spec-card spec-item" data-name="${escapeHtml(s.name)}" style="background:var(--card); border-left:3px solid var(--primary); padding:15px; border-radius:6px; margin-bottom:15px; position:relative;">
                    <button class="remove-btn-corner" onclick="window.removeCard('${cardId}', 'nav-specs')">×</button>
                    <div style="font-weight:bold; color:var(--text); font-size:13px; margin-bottom:2px;">
                        <span style="color:var(--primary)">#${currentNum}</span> ${escapeHtml(s.name)}
                    </div>
                    <div style="font-size:10px; color:var(--text-muted); margin-bottom:12px;">
                        ${t("dataspec.label.dimension")} ${Math.round(s.width)}×${Math.round(s.height)}px
                    </div>
                    
                    <label style="font-size:10px; color:var(--text-muted); font-weight:bold; text-transform:uppercase;">Medida / KPI</label>
                    <input type="text" class="spec-measure" value="${escapeHtml(s.name)}" style="width: 100%; background: var(--bg); border: 1px solid var(--border); color: var(--text); padding: 8px; border-radius: 4px; font-size: 12px; margin-bottom: 10px;">
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px;">
                        <div>
                            <label style="font-size:10px; color:var(--text-muted); font-weight:bold; text-transform:uppercase;">${t("dataspec.label.visual")}</label>
                            <select class="spec-type" style="width: 100%; background: var(--bg); border: 1px solid var(--border); color: var(--text); padding: 8px; border-radius: 4px; font-size: 12px;">
                                <option value="">${t("dataspec.select.visual")}</option>
                                ${universalVisuals.map(v => `<option value="${v.id}">${v.label}</option>`).join('')}
                            </select>
                        </div>
                        <div>
                            <label style="font-size:10px; color:var(--text-muted); font-weight:bold; text-transform:uppercase;">Objetivo Analítico</label>
                            <select class="spec-objective" style="width: 100%; background: var(--bg); border: 1px solid var(--border); color: var(--text); padding: 8px; border-radius: 4px; font-size: 12px;">
                                ${objectiveOptions}
                            </select>
                        </div>
                        <div>
                            <label style="font-size:10px; color:var(--text-muted); font-weight:bold; text-transform:uppercase;">Tipo de Agregação</label>
                            <select class="spec-aggr" style="width: 100%; background: var(--bg); border: 1px solid var(--border); color: var(--text); padding: 8px; border-radius: 4px; font-size: 12px;">
                                ${aggrOptions}
                            </select>
                        </div>
                        <div>
                            <label style="font-size:10px; color:var(--text-muted); font-weight:bold; text-transform:uppercase;">Unidade de Medida</label>
                            <select class="spec-unit" style="width: 100%; background: var(--bg); border: 1px solid var(--border); color: var(--text); padding: 8px; border-radius: 4px; font-size: 12px;">
                                ${unitOptions}
                            </select>
                        </div>
                        <div style="grid-column: span 2;">
                            <label style="font-size:10px; color:var(--text-muted); font-weight:bold; text-transform:uppercase;">Periodicidade / Granularidade</label>
                            <select class="spec-period" style="width: 100%; background: var(--bg); border: 1px solid var(--border); color: var(--text); padding: 8px; border-radius: 4px; font-size: 12px;">
                                ${periodOptions}
                            </select>
                        </div>
                    </div>

                    ${columnSelectHtml}

                    <label style="font-size:10px; color:var(--text-muted); font-weight:bold; text-transform:uppercase;">${t("dataspec.label.logic")}</label>
                    <textarea class="spec-dax" style="width: 100%; background: var(--bg); border: 1px solid var(--border); color: var(--text); padding: 8px; border-radius: 4px; font-size: 12px; min-height: 36px;"></textarea>
                </div>`;

                // Adiciona ao Dropdown de Navegação
                navOptionsHtml += `<option id="opt-${cardId}" value="${cardId}">#${currentNum} - ${escapeHtml(s.name)}</option>`;
            });

            container.insertAdjacentHTML('beforeend', htmlContent);
            if (nav && navOptionsHtml) {
                nav.insertAdjacentHTML('beforeend', navOptionsHtml);
                nav.style.display = "block";
            }

            // Rola até o primeiro card novo
            if (firstNewCardId) {
                setTimeout(() => {
                    const el = document.getElementById(firstNewCardId);
                    if (el) {
                        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        const originalBg = el.style.backgroundColor;
                        el.style.backgroundColor = "rgba(59, 130, 246, 0.2)";
                        setTimeout(() => { el.style.backgroundColor = originalBg; }, 800);
                    }
                }, 50);
            }
            break;
        }

        // --- GERAÇÃO DO ZIP FINAL E README DINÂMICO ---
        case "EXPORT_READY": {
            try {
                const zip = new JSZip();
                const p = message.payload;
                const fn = p.schema.metadata.frameName.replace(/\s+/g, '_');

                // 1. Embala Imagem, Tema e Scripts
                if (p.image) zip.file("1_Gabarito_Layout.png", p.image.split(',')[1], { base64: true });
                zip.file(p.theme.filename, typeof p.theme.content === 'string' ? p.theme.content : JSON.stringify(p.theme.content, null, 2));

                // Salva o JSON original (Cérebro do projeto)
                zip.file("data/bi-bridge-mcp-schema.json", JSON.stringify(p.schema, null, 4));

                if (p.yamlSchema) {
                    zip.file("data/bi-bridge-tech-docs.yaml", p.yamlSchema);
                }

                if (p.automation) zip.file("automation/Data-Import-Script.txt", p.automation);

                // 2. CONSTRÓI O README.MD DINÂMICO
                const tk = p.schema.designTokens;
                const sp = p.schema.specs;
                const br = p.schema.briefing;

                let md = `# ${t("export.file.readme.title")}\n\n`;
                md += `**${t("export.file.readme.generated")}:** ${new Date().toLocaleDateString()} | **${t("export.file.readme.by")}**\n`;
                md += `**Frame:** ${p.schema.metadata.frameName}\n\n`;
                md += `---\n\n`;

                md += `## 📂 Estrutura do Pacote\n`;
                md += `- \`data/bi-bridge-mcp-schema.json\`: Arquivo de sistema (use para restaurar o projeto no plugin ou para Agentes de IA).\n`;
                md += `- \`data/bi-bridge-tech-docs.yaml\`: Documentação técnica limpa para Engenharia de Dados (dbt, Airflow, Git).\n`;
                md += `- \`${p.theme.filename}\`: Tema nativo para sua ferramenta de BI.\n`;
                md += `- \`1_Gabarito_Layout.png\`: Referência visual em alta resolução.\n\n`;
                md += `---\n\n`;

                // Instruções
                md += `## ${t("export.file.readme.howto.title")}\n\n`;
                md += `### ${t("export.file.readme.howto.1.title")}\n${t("export.file.readme.howto.1.body")}\n\n`;
                md += `### ${t("export.file.readme.howto.2.title")}\n${t("export.file.readme.howto.2.body")}\n\n`;
                md += `### ${t("export.file.readme.howto.3.title")}\n${t("export.file.readme.howto.3.body")}\n\n`;
                md += `### ${t("export.file.readme.howto.5.title")}\n${t("export.file.readme.howto.5.body")}\n\n`;
                md += `${t("export.file.readme.howto.5.prompt")}\n\n`;
                md += `---\n\n`;

                // Briefing
                if (br && br.length > 0) {
                    md += `## 📋 ${t("export.file.readme.briefing")}\n\n`;
                    br.forEach((b: any) => {
                        md += `**Q: ${b.pergunta}**\n> A: ${b.resposta || t("export.file.readme.unfilled")}\n\n`;
                    });
                    md += `---\n\n`;
                }

                // Tokens Visuais
                md += `## 🎨 Design Tokens\n\n`;
                if (tk.colors?.length) {
                    md += `### ${t("export.file.readme.colors")}\n`;
                    tk.colors.forEach((c: any) => {
                        md += `- **${c.name || 'Cor'}**: \`${c.hex}\` (Opacidade: ${Math.round(c.opacity * 100)}%)\n`;
                    });
                    md += `\n`;
                }
                if (tk.fonts?.length) {
                    md += `### ${t("export.file.readme.fonts")}\n`;
                    tk.fonts.forEach((f: any) => {
                        md += `- **${f.family}** ${f.style} - Tamanho: ${f.size}px, Line-height: ${f.lineHeight}\n`;
                    });
                    md += `\n`;
                }
                md += `---\n\n`;

                // Data Specs
                if (sp && sp.length > 0) {
                    md += `## 📊 ${t("export.file.readme.specs")}\n\n`;
                    md += `| Medida/KPI | Visual | Objetivo | Agregação | Unidade | Periocidade | Lógica de Negócio |\n`;
                    md += `|---|---|---|---|---|---|---|\n`;
                    sp.forEach((s: any) => {
                        const daxClean = s.dax ? s.dax.replace(/\n/g, ' ') : '-';
                        md += `| **${s.measure || '-'}** | ${s.type || '-'} | ${s.objective || '-'} | ${s.aggregation || '-'} | ${s.unit || '-'} | ${s.periodicity || '-'} | \`${daxClean}\` |\n`;
                    });
                    md += `\n`;
                }

                if (p.observations) {
                    md += `---\n\n## Observações Adicionais\n${p.observations}\n\n`;
                }

                md += `---\n*${t("export.file.readme.footer")}*`;

                zip.file("README.md", md);

                // 3. Dispara o download automático do ZIP
                zip.generateAsync({ type: "blob" }).then((content) => {
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(content);
                    a.download = `BI_Bridge_${fn}_v2.2.zip`;
                    a.click();
                });
            } catch (err) { console.error("Erro ao gerar ZIP:", err); }
            break;
        }
    }
};

/* ============================================================
   8. HELPERS DE ESTILIZAÇÃO E CONVERSÃO
============================================================ */

function tokenBox(direction = "column"): string {
    return `display:flex; flex-direction:${direction}; gap:${direction === 'row' ? '10px' : '3px'}; background:var(--bg); border:1px solid var(--border); border-radius:6px; padding:10px; align-items:${direction === 'row' ? 'center' : 'flex-start'};`;
}
function tokenLabel(): string {
    return `font-size:9px; color:var(--text-muted); text-transform:uppercase; letter-spacing:.5px;`;
}
function tokenValue(): string {
    return `font-size:11px; color:var(--text); font-weight:600; font-family:monospace;`;
}

function createAccordion(title: string, content: string, count?: number): string {
    const badge = count !== undefined ? `<span style="background:var(--primary); color:white; font-size:9px; padding:2px 7px; border-radius:10px; margin-left:8px;">${count}</span>` : "";
    return `
        <details style="margin-bottom:8px; border:1px solid var(--border); border-radius:6px; overflow:hidden;">
            <summary style="background:var(--card); padding:11px 14px; color:var(--text); font-weight:700; font-size:11px; cursor:pointer; display:flex; align-items:center; text-transform:uppercase; letter-spacing:.5px;">
                ${title}${badge}
            </summary>
            <div style="padding:14px; background:var(--bg); border-top:1px solid var(--border);">
                ${content}
            </div>
        </details>`;
}

function formatEffectType(type: string): string {
    const map: Record<string, string> = { "DROP_SHADOW": "Sombra Externa", "INNER_SHADOW": "Sombra Interna", "LAYER_BLUR": "Blur de Camada", "BACKGROUND_BLUR": "Blur de Fundo" };
    return map[type] || type;
}
/* ============================================================
   AUTOSAVE (CACHE LOCAL)
============================================================ */
function triggerAutosave() {
    // 1. Coleta o Briefing atual
    const briefing: any[] = [];
    document.querySelectorAll('#briefing-list .briefing-card').forEach(card => {
        const q = (card.querySelector('.briefing-q') as HTMLInputElement)?.value || "";
        const a = (card.querySelector('.briefing-a') as HTMLTextAreaElement)?.value || "";
        if (q || a) briefing.push({ pergunta: q, resposta: a });
    });

    // 2. Coleta as Specs atuais
    const specs: any[] = [];
    document.querySelectorAll('#specs-list-container .spec-card').forEach(card => {
        const originalName = card.getAttribute("data-name") || "";
        const measure = (card.querySelector('.spec-measure') as HTMLInputElement)?.value || "";
        const type = (card.querySelector('.spec-type') as HTMLSelectElement)?.value || "";
        const dax = (card.querySelector('.spec-dax') as HTMLTextAreaElement)?.value || "";
        if (measure || type || dax) {
            specs.push({ measureName: measure, visualType: type, comments: dax, name: originalName });
        }
    });

    // Só salva se houver algo preenchido
    if (briefing.length > 0 || specs.length > 0) {
        sendToFigma("SAVE_AUTOSAVE", { briefing, specs });
    }
}

// Inicia o loop silencioso (Roda a cada 10 segundos)
setInterval(triggerAutosave, 10000);

/* ============================================================
   9. INICIALIZAÇÃO & EXPOSIÇÃO GLOBAL
============================================================ */

document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    initLanguage();
    renderSuggestionChips();
    goToStep(0);

    // Lógica da área de Drag & Drop para o arquivo de contexto da IA
    const dropzone = document.getElementById('ai-dropzone');
    const fileInput = document.getElementById('ai-context-file') as HTMLInputElement;
    const dropLabel = document.getElementById('ai-dropzone-label');
    if (dropzone && fileInput && dropLabel) {
        dropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropzone.style.borderColor = 'var(--primary)';
            dropzone.style.background = 'rgba(59,130,246,0.07)';
        });
        dropzone.addEventListener('dragleave', () => {
            dropzone.style.borderColor = 'var(--border)';
            dropzone.style.background = '';
        });
        dropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropzone.style.borderColor = 'var(--border)';
            dropzone.style.background = '';
            const files = (e as DragEvent).dataTransfer?.files;
            if (files && files.length > 0) {
                // Transfere os arquivos para o input oculto
                const dt = new DataTransfer();
                for (let i = 0; i < files.length; i++) {
                    dt.items.add(files[i]);
                }
                fileInput.files = dt.files;

                // Dispara o evento change para que o handleAIContextChange atualize a UI
                const eventChange = new Event('change', { bubbles: true });
                fileInput.dispatchEvent(eventChange);
            }
        });
    }

    // Lógica da área de Drag & Drop para o arquivo de contexto da IA - STEP 2
    const dropzone2 = document.getElementById('ai-dropzone-step2');
    const fileInput2 = document.getElementById('ai-context-file-step2') as HTMLInputElement;
    if (dropzone2 && fileInput2) {
        dropzone2.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropzone2.style.borderColor = 'var(--primary)';
            dropzone2.style.background = 'rgba(59,130,246,0.07)';
        });
        dropzone2.addEventListener('dragleave', () => {
            dropzone2.style.borderColor = 'var(--border)';
            dropzone2.style.background = '';
        });
        dropzone2.addEventListener('drop', (e) => {
            e.preventDefault();
            dropzone2.style.borderColor = 'var(--border)';
            dropzone2.style.background = '';
            const files = (e as DragEvent).dataTransfer?.files;
            if (files && files.length > 0) {
                const dt = new DataTransfer();
                for (let i = 0; i < files.length; i++) {
                    dt.items.add(files[i]);
                }
                fileInput2.files = dt.files;
                fileInput2.dispatchEvent(new Event('change', { bubbles: true }));
            }
        });
    }

    // Lógica do Botão Voltar ao Topo
    const scrollContainer = document.querySelector('.content-scroll');
    const backToTopBtn = document.getElementById('back-to-top');
    if (scrollContainer && backToTopBtn) {
        scrollContainer.addEventListener('scroll', () => {
            if (scrollContainer.scrollTop > 150) {
                backToTopBtn.style.display = 'block';
            } else {
                backToTopBtn.style.display = 'none';
            }
        });
    }
});

/* ============================================================
   FUNÇÃO DE IMPORTAÇÃO (LOAD STATE VIA JSON)
============================================================ */
(window as any).restoreProject = (event: any) => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const schema = JSON.parse(e.target?.result as string);

            // Validação simples
            if (!schema.metadata || !schema.metadata.generator.includes("BI Bridge")) {
                throw new Error("Invalid schema");
            }

            // 1. Limpa tudo e restaura Briefing
            const briefingList = document.getElementById("briefing-list");
            const navBriefing = document.getElementById("nav-briefing") as HTMLSelectElement;
            if (briefingList) briefingList.innerHTML = "";
            if (navBriefing) {
                navBriefing.innerHTML = `<option value="" data-i18n="common.navigate"></option>`;
                navBriefing.style.display = "none";
            }

            if (schema.briefing && schema.briefing.length > 0) {
                // Usa a função atualizada que aceita a resposta!
                schema.briefing.forEach((b: any) => addBriefingItem(b.pergunta, b.resposta));
            }

            // 2. Limpa tudo e restaura Data Specs
            const specsContainer = document.getElementById("specs-list-container");
            const navSpecs = document.getElementById("nav-specs") as HTMLSelectElement;
            if (specsContainer) specsContainer.innerHTML = "";
            if (navSpecs) {
                navSpecs.innerHTML = `<option value="" data-i18n="common.navigate"></option>`;
                navSpecs.style.display = "none";
            }

            if (schema.specs && schema.specs.length > 0) {
                const universalVisuals = [
                    { id: "kpi_card", label: "KPI / Big Number (Cartão Simples)" }, { id: "multi_card", label: "Multi-row Card" }, { id: "gauge_bullet", label: "Gauge / Bullet" }, { id: "bar", label: "Bar Chart" }, { id: "stacked_bar", label: "Stacked Bar" }, { id: "column", label: "Column Chart" }, { id: "stacked_column", label: "Stacked Column" }, { id: "waterfall", label: "Waterfall" }, { id: "line", label: "Line Chart" }, { id: "area", label: "Area Chart" }, { id: "sparkline", label: "Sparkline" }, { id: "pie_donut", label: "Pie / Donut" }, { id: "treemap", label: "Treemap" }, { id: "funnel", label: "Funnel" }, { id: "scatter_bubble", label: "Scatter / Bubble" }, { id: "heatmap", label: "Heatmap" }, { id: "histogram", label: "Histogram" }, { id: "boxplot", label: "Boxplot" }, { id: "radar", label: "Radar" }, { id: "map_geo", label: "Geo Map" }, { id: "map_bubble", label: "Bubble Map" }, { id: "table", label: "Table" }, { id: "matrix_pivot", label: "Matrix / Pivot" }, { id: "filter_dropdown", label: "Filter / Dropdown" }, { id: "filter_date", label: "Date Picker" }, { id: "filter_slider", label: "Slider" }, { id: "search_box", label: "Search Box" }, { id: "sankey", label: "Sankey" }, { id: "wordcloud", label: "Word Cloud" }, { id: "gantt", label: "Gantt" }, { id: "custom_visual", label: "Custom Visual" }
                ];

                let htmlContent = "";
                let navOptionsHtml = "";

                schema.specs.forEach((s: any, index: number) => {
                    const currentNum = index + 1;
                    const cardId = `spec-item-restored-${Date.now()}-${index}`;
                    const visualName = s.measureName || s.measure || s.name || `Visual ${currentNum}`;
                    const dax = s.comments || s.dax || "";
                    const type = s.visualType || s.type || "";

                    const visualOptions = universalVisuals.map(v => `<option value="${v.id}" ${type === v.id ? 'selected' : ''}>${v.label}</option>`).join('');

                    htmlContent += `
                    <div id="${cardId}" class="spec-card spec-item" data-name="${escapeHtml(visualName)}" style="background:var(--card); border-left:3px solid var(--success); padding:15px; border-radius:6px; margin-bottom:15px; position:relative;">
                        <button class="remove-btn-corner" onclick="window.removeCard('${cardId}', 'nav-specs')">×</button>
                        <div style="font-weight:bold; color:var(--text); font-size:13px; margin-bottom:2px;">
                            <span style="color:var(--success)">#${currentNum} (Restaurado)</span>
                        </div>
                        
                        <label style="font-size:10px; color:var(--text-muted); font-weight:bold; text-transform:uppercase;">${t("dataspec.label.measure")}</label>
                        <input type="text" class="spec-measure" value="${escapeHtml(visualName)}" style="width: 100%; background: var(--bg); border: 1px solid var(--border); color: var(--text); padding: 8px; border-radius: 4px; font-size: 12px; margin-bottom: 10px;">
                        
                        <label style="font-size:10px; color:var(--text-muted); font-weight:bold; text-transform:uppercase;">${t("dataspec.label.visual")}</label>
                        <select class="spec-type" style="width: 100%; background: var(--bg); border: 1px solid var(--border); color: var(--text); padding: 8px; border-radius: 4px; font-size: 12px; margin-bottom: 10px;">
                            <option value="">${t("dataspec.select.visual")}</option>
                            ${visualOptions}
                        </select>

                        <label style="font-size:10px; color:var(--text-muted); font-weight:bold; text-transform:uppercase;">${t("dataspec.label.logic")}</label>
                        <textarea class="spec-dax" style="width: 100%; background: var(--bg); border: 1px solid var(--border); color: var(--text); padding: 8px; border-radius: 4px; font-size: 12px; min-height: 36px;">${escapeHtml(dax)}</textarea>
                    </div>`;

                    navOptionsHtml += `<option id="opt-${cardId}" value="${cardId}">#${currentNum} - ${escapeHtml(visualName)}</option>`;
                });

                specsContainer.insertAdjacentHTML('beforeend', htmlContent);
                if (navSpecs && navOptionsHtml) {
                    navSpecs.insertAdjacentHTML('beforeend', navOptionsHtml);
                    navSpecs.style.display = "block";
                }
            }

            // Sucesso! Avisa e manda pra Etapa 1
            parent.postMessage({ pluginMessage: { type: 'NOTIFY', message: "✅ Projeto carregado com sucesso!" } }, '*');
            goToStep(1);

        } catch (error) {
            parent.postMessage({ pluginMessage: { type: 'NOTIFY', message: "❌ Arquivo inválido. Selecione o schema.json do BI Bridge.", error: true } }, '*');
        }
    };
    reader.readAsText(file);
    event.target.value = ""; // Reseta o input de arquivo
};

(window as any).scrollToTop = () => {
    document.querySelector('.content-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
};
(window as any).removeCard = (cardId: string, navId: string) => {
    // Apaga o Card da interface
    const card = document.getElementById(cardId);
    if (card) card.remove();

    // Apaga a opção do Navegador (Select)
    const opt = document.getElementById(`opt-${cardId}`);
    if (opt) opt.remove();

    // Esconde o Navegador se a lista ficar vazia
    const nav = document.getElementById(navId) as HTMLSelectElement;
    if (nav && nav.options.length <= 1) nav.style.display = "none";
};

(window as any).scrollToItem = (selectObj: HTMLSelectElement) => {
    if (!selectObj.value) return;
    const el = document.getElementById(selectObj.value);
    if (el) {
        // Rola até ao meio da tela suavemente
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });

        // Efeito extra: dá uma piscada azul suave no card pra o utilizador ver onde parou
        const originalBg = el.style.backgroundColor;
        el.style.backgroundColor = "rgba(59, 130, 246, 0.2)";
        setTimeout(() => { el.style.backgroundColor = originalBg; }, 800);
    }
    selectObj.value = ""; // Reseta o seletor
};
// Mostra ou esconde o Modal de Reset
(window as any).toggleResetModal = (show: boolean) => {
    const modal = document.getElementById("modal-reset");
    if (modal) modal.style.display = show ? "flex" : "none";
};

// Esta é a função que realmente apaga tudo (chamada pelo botão vermelho do modal)
(window as any).executeReset = () => {
    sendToFigma("CLEAR_AUTOSAVE"); // Limpa o banco de dados

    // Limpa todas as listas da interface
    const briefingList = document.getElementById("briefing-list");
    const specsContainer = document.getElementById("specs-list-container");
    const tokensContainer = document.getElementById("tokens-container");

    if (briefingList) briefingList.innerHTML = "";
    if (specsContainer) specsContainer.innerHTML = "";
    if (tokensContainer) tokensContainer.innerHTML = "";

    // Esconde os navegadores de âncora
    const navB = document.getElementById("nav-briefing");
    const navS = document.getElementById("nav-specs");
    if (navB) navB.style.display = "none";
    if (navS) navS.style.display = "none";

    // Esconde o modal e volta para a tela inicial
    (window as any).toggleResetModal(false);
    goToStep(0);
};

(window as any).toggleTheme = toggleTheme;
(window as any).goToStep = goToStep;
(window as any).resetPlugin = resetPlugin;
(window as any).goNext = goNext;
(window as any).goBack = goBack;
(window as any).toggleModal = toggleModal;
(window as any).applyTranslations = applyTranslations;
(window as any).addBriefingItem = addBriefingItem;
(window as any).finishAndExport = finishAndExport;
(window as any).identifyFrame = identifyFrame;
(window as any).syncDesignSystem = syncDesignSystem;
(window as any).updatePreview = updatePreview;
(window as any).handleCSVUpload = handleCSVUpload;
(window as any).captureSpecs = captureSpecs;
(window as any).generateCanvas = generateCanvas;
(window as any).generateBriefingWithAI = generateBriefingWithAI;
(window as any).handleAIContextChange = (event: any) => {
    const fileInput = event.target;
    const dropLabel = document.getElementById('ai-dropzone-label');
    const fileListContainer = document.getElementById('ai-context-file-list');

    if (fileInput.files && fileInput.files.length > 0 && dropLabel && fileListContainer) {
        const count = fileInput.files.length;
        dropLabel.textContent = `✅ ${count} arquivo(s) selecionado(s)`;
        dropLabel.style.color = 'var(--success)';

        fileListContainer.innerHTML = '';
        Array.from(fileInput.files).forEach((f: any, index: number) => {
            const sizeKB = (f.size / 1024).toFixed(1);
            const item = document.createElement('div');
            item.style.cssText = "font-size: 10px; color: var(--text); background: var(--bg); padding: 6px 10px; border-radius: 4px; border: 1px solid var(--border); display: flex; align-items: center; gap: 8px;";
            item.innerHTML = `<span>📄</span> <span style="flex:1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 500;">${escapeHtml(f.name)}</span> <span style="color: var(--text-muted); font-size: 9px;">${sizeKB} KB</span>
            <button onclick="window.removeAIFile(${index})" title="Remover" style="background: none; border: none; color: var(--text-muted); cursor: pointer; font-size: 14px; padding: 0 4px; line-height: 1; transition: color 0.1s;" onmouseover="this.style.color='#ef4444'" onmouseout="this.style.color='var(--text-muted)'">×</button>`;
            fileListContainer.appendChild(item);
        });
    } else if (dropLabel && fileListContainer) {
        dropLabel.textContent = "Selecionar arquivos de contexto";
        dropLabel.style.color = "var(--text-muted)";
        fileListContainer.innerHTML = '';
    }
};

(window as any).removeAIFile = (index: number) => {
    const fileInput = document.getElementById('ai-context-file') as HTMLInputElement;
    if (fileInput && fileInput.files) {
        const dt = new DataTransfer();
        for (let i = 0; i < fileInput.files.length; i++) {
            if (i !== index) {
                dt.items.add(fileInput.files[i]);
            }
        }
        fileInput.files = dt.files;
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
};

// Restaura configurações de IA da última sessão ao abrir o plugin
loadAISettings();


// --- HELPER DE IA PARA O STEP 2 ---
async function throwApiErrorGlobal(res: Response, providerName: string) {
    let detail = `HTTP ${res.status}`;
    try {
        const errData = await res.json();
        if (errData?.error?.message) detail = errData.error.message;
        else if (errData?.error?.type) detail = `${errData.error.type}: ${errData.error.message || ''}`;
        else if (errData?.error?.status) detail = `${errData.error.status}: ${errData.error.message || ''}`;
    } catch (_) { /* */ }
    throw new Error(`❌ ${providerName} (${res.status}): ${detail}`);
}

async function resolveLatestModelGlobal(prov: string, safeApiKey: string): Promise<string> {
    const fallbacks: Record<string, string> = {
        "openai": "gpt-4o-mini", "openai-gpt4o": "gpt-4o",
        "anthropic": "claude-3-haiku-20240307", "anthropic-sonnet": "claude-3-5-sonnet-20241022",
        "gemini": "gemini-2.0-flash", "deepseek": "deepseek-chat",
        "mistral": "mistral-small-latest", "groq": "llama-3.1-8b-instant",
    };
    try {
        if (prov === "groq") {
            const r = await fetch("https://api.groq.com/openai/v1/models", { headers: { "Authorization": `Bearer ${safeApiKey}` } });
            if (r.ok) {
                const d = await r.json();
                const llama = (d.data as any[]).map(m => m.id as string).filter(id => /^llama/i.test(id) && !id.includes("tool")).sort().reverse()[0];
                if (llama) return llama;
            }
        }
        if (prov === "gemini") {
            const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${safeApiKey}`);
            if (r.ok) {
                const d = await r.json();
                const flash = (d.models as any[]).map(m => (m.name as string).replace("models/", "")).filter(id => id.includes("flash") && !id.includes("lite") && !id.includes("thinking") && !id.includes("preview")).sort().reverse()[0];
                if (flash) return flash;
            }
        }
        if (prov === "anthropic") return "claude-3-haiku-latest";
        if (prov === "anthropic-sonnet") return "claude-3-5-sonnet-latest";
    } catch (_) { }
    return fallbacks[prov] ?? "default";
}

async function askAIGlobal(provider: string, apiKey: string, systemPrompt: string, userMessage: string, images: { mimeType: string, base64: string }[] = [], customUrl?: string): Promise<string> {
    const safeApiKey = apiKey.replace(/[^\x20-\x7E]/g, "").trim();

    if (provider === "openai" || provider === "openai-gpt4o" || provider === "groq" || provider === "deepseek" || provider === "mistral") {
        const model = await resolveLatestModelGlobal(provider, safeApiKey);
        let contentPayload: any = userMessage;

        if (images.length > 0) {
            contentPayload = [{ type: "text", text: userMessage }];
            images.forEach(img => {
                contentPayload.push({
                    type: "image_url",
                    image_url: { url: `data:${img.mimeType};base64,${img.base64}` }
                });
            });
        }

        const mapRes: any = { "deepseek": "https://api.deepseek.com/chat/completions", "mistral": "https://api.mistral.ai/v1/chat/completions", "groq": "https://api.groq.com/openai/v1/chat/completions", "openai": "https://api.openai.com/v1/chat/completions", "openai-gpt4o": "https://api.openai.com/v1/chat/completions" };
        const endpoint = mapRes[provider];

        const res = await fetch(endpoint, {
            method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${safeApiKey}` },
            body: JSON.stringify({ model, messages: [{ role: "system", content: systemPrompt }, { role: "user", content: contentPayload }], response_format: provider === "groq" || provider.includes("openai") ? { type: "json_object" } : undefined, temperature: 0.7 })
        });
        if (!res.ok) await throwApiErrorGlobal(res, provider);
        return (await res.json()).choices[0].message.content;
    } else if (provider === "anthropic" || provider === "anthropic-sonnet") {
        const model = await resolveLatestModelGlobal(provider, safeApiKey);
        let contentPayload: any = userMessage;

        if (images.length > 0) {
            contentPayload = [];
            images.forEach(img => {
                contentPayload.push({
                    type: "image",
                    source: { type: "base64", media_type: img.mimeType, data: img.base64 }
                });
            });
            contentPayload.push({ type: "text", text: userMessage });
        }

        const res = await fetch("https://api.anthropic.com/v1/messages", {
            method: "POST", headers: { "Content-Type": "application/json", "x-api-key": safeApiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
            body: JSON.stringify({ model, max_tokens: 2000, system: systemPrompt, messages: [{ role: "user", content: contentPayload }] })
        });
        if (!res.ok) await throwApiErrorGlobal(res, "Anthropic");
        return (await res.json()).content[0].text;
    } else if (provider === "gemini") {
        const model = await resolveLatestModelGlobal(provider, safeApiKey);
        const partsPayload: any[] = [];

        images.forEach(img => {
            partsPayload.push({
                inlineData: { mimeType: img.mimeType, data: img.base64 }
            });
        });
        partsPayload.push({ text: userMessage });

        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${safeApiKey}`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ system_instruction: { parts: [{ text: systemPrompt }] }, contents: [{ parts: partsPayload }], generationConfig: { response_mime_type: "application/json" } })
        });
        if (!res.ok) await throwApiErrorGlobal(res, "Gemini");
        return (await res.json()).candidates[0].content.parts[0].text;
    } else if (provider === "other" && customUrl) {
        const res = await fetch(customUrl, {
            method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${safeApiKey}` },
            body: JSON.stringify({ model: "default", messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userMessage }] })
        });
        if (!res.ok) await throwApiErrorGlobal(res, "Endpoint customizado");
        return (await res.json()).choices?.[0]?.message?.content || "";
    }
    return "";
}

function parseCanvasAIResponse(text: string): any {
    if (!text) return null;
    let cleaned = text.replace(/```(?:json|javascript|js)?\s*/gi, "").replace(/```\s*/g, "").trim();
    try { return JSON.parse(cleaned); } catch (_) {
        const match = cleaned.match(/\{[\s\S]*\}/);
        if (match) { try { return JSON.parse(match[0]); } catch (e) { } }
    }
    return null;
}

// LER ARQUIVOS COMPRESSOS OU IMAGENS (JSZIP E BASES64)
async function extractFileContent(file: File): Promise<{ type: "text" | "image", content: string, mimeType?: string }> {
    return new Promise(async (resolve, reject) => {
        try {
            const ext = file.name.split('.').pop()?.toLowerCase();

            if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext || '')) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    const result = e.target?.result as string;
                    const base64 = result.split(',')[1];
                    resolve({ type: "image", content: base64, mimeType: file.type || `image/${ext}` });
                };
                reader.onerror = (e) => reject(e);
                reader.readAsDataURL(file);
                return;
            }

            if (ext === 'pbix' || ext === 'twbx') {
                const arrayBuffer = await file.arrayBuffer();
                const zip = await JSZip.loadAsync(arrayBuffer);

                if (ext === 'pbix') {
                    const layoutFile = zip.file("Report/Layout");
                    if (layoutFile) {
                        const uint8array = await layoutFile.async("uint8array");
                        const decoder = new TextDecoder("utf-16le");
                        let text = decoder.decode(uint8array);
                        text = text.replace(/\0/g, '');
                        resolve({ type: "text", content: text });
                        return;
                    }
                } else if (ext === 'twbx') {
                    const files = Object.keys(zip.files);
                    const twbName = files.find(f => f.endsWith('.twb'));
                    if (twbName) {
                        const content = await zip.file(twbName)?.async("string");
                        if (content) {
                            resolve({ type: "text", content });
                            return;
                        }
                    }
                }
            }

            const reader = new FileReader();
            reader.onload = (e) => resolve({ type: "text", content: e.target?.result as string });
            reader.onerror = (e) => reject(e);
            reader.readAsText(file);
        } catch (e) {
            console.error(`Erro ao extrair ${file.name}:`, e);
            reject(e);
        }
    });
}

(window as any).onGlobalAIProviderChange = () => {
    const provEl = document.getElementById("global-ai-provider") as HTMLSelectElement;
    const urlWrap = document.getElementById("global-ai-custom-url-wrap");
    const helpEl = document.getElementById("ai-help-text");

    if (urlWrap) {
        urlWrap.style.display = provEl.value === 'other' ? 'block' : 'none';
    }

    if (helpEl) {
        let text = "";
        switch (provEl.value) {
            case "gemini": text = "Acesse <b>Google AI Studio</b> (<a href='https://aistudio.google.com/app/apikey' target='_blank' style='color:var(--primary)'>clique aqui</a>), faça login e crie uma API Key gratuita."; break;
            case "openai":
            case "openai-gpt4o": text = "Acesse a <b>OpenAI Platform</b> (<a href='https://platform.openai.com/api-keys' target='_blank' style='color:var(--primary)'>clique aqui</a>), crie uma API Key na sua conta. Exige créditos na plataforma."; break;
            case "anthropic":
            case "anthropic-sonnet": text = "Acesse o <b>Anthropic Console</b> (<a href='https://console.anthropic.com/settings/keys' target='_blank' style='color:var(--primary)'>clique aqui</a>) e crie uma API Key. Exige créditos na plataforma."; break;
            case "groq": text = "Acesse a <b>Groq Console</b> (<a href='https://console.groq.com/keys' target='_blank' style='color:var(--primary)'>clique aqui</a>) e gere uma chave rápida e gratuita suportando Llama 3."; break;
            case "deepseek": text = "Crie uma chave de API na <b>DeepSeek Platform</b> (<a href='https://platform.deepseek.com/' target='_blank' style='color:var(--primary)'>clique aqui</a>)."; break;
            case "mistral": text = "Crie uma chave na <b>Mistral Platform</b> (<a href='https://console.mistral.ai/api-keys/' target='_blank' style='color:var(--primary)'>clique aqui</a>)."; break;
            case "other": text = "Use endpoints baseados na API da OpenAI. Cole a URL no campo acima (ex: http://localhost:11434/v1/chat/completions para Ollama)."; break;
        }
        helpEl.innerHTML = text;
    }
};

(window as any).handleAIContextChangeStep2 = (event: any) => {
    const fileInput = event.target;
    const dropLabel = document.getElementById('ai-dropzone-label-step2');
    const fileListContainer = document.getElementById('ai-context-file-list-step2');

    if (fileInput.files && fileInput.files.length > 0 && dropLabel && fileListContainer) {
        const count = fileInput.files.length;
        dropLabel.textContent = `✅ ${count} template(s) selecionado(s)`;
        dropLabel.style.color = 'var(--success)';

        fileListContainer.innerHTML = '';
        Array.from(fileInput.files).forEach((f: any, index: number) => {
            const sizeKB = (f.size / 1024).toFixed(1);
            const item = document.createElement('div');
            item.style.cssText = "font-size: 10px; color: var(--text); background: var(--bg); padding: 6px 10px; border-radius: 4px; border: 1px solid var(--border); display: flex; align-items: center; gap: 8px;";
            item.innerHTML = `<span>📊</span> <span style="flex:1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 500;">${escapeHtml(f.name)}</span> <span style="color: var(--text-muted); font-size: 9px;">${sizeKB} KB</span>
            <button onclick="window.removeAIFileStep2(${index})" title="Remover" style="background: none; border: none; color: var(--text-muted); cursor: pointer; font-size: 14px; padding: 0 4px; line-height: 1; transition: color 0.1s;" onmouseover="this.style.color='#ef4444'" onmouseout="this.style.color='var(--text-muted)'">×</button>`;
            fileListContainer.appendChild(item);
        });
    } else if (dropLabel && fileListContainer) {
        dropLabel.textContent = "Solte seus templates aqui (.pbix, .twb, .json, etc)";
        dropLabel.style.color = "var(--text-muted)";
        fileListContainer.innerHTML = '';
    }
};

(window as any).removeAIFileStep2 = (index: number) => {
    const fileInput = document.getElementById('ai-context-file-step2') as HTMLInputElement;
    if (fileInput && fileInput.files) {
        const dt = new DataTransfer();
        for (let i = 0; i < fileInput.files.length; i++) {
            if (i !== index) { dt.items.add(fileInput.files[i]); }
        }
        fileInput.files = dt.files;
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
};

(window as any).generateCanvasWithAI = generateCanvasWithAI;

async function generateCanvasWithAI() {
    const provider = (document.getElementById("global-ai-provider") as HTMLSelectElement).value;
    const apiKey = (document.getElementById("global-ai-api-key") as HTMLInputElement).value.trim();
    const fileInput = document.getElementById("ai-context-file-step2") as HTMLInputElement;
    const statusEl = document.getElementById("ai-status-step2");
    const btn = document.getElementById("btn-generate-ai-step2") as HTMLButtonElement;
    const customUrl = (document.getElementById("global-ai-custom-url") as HTMLInputElement)?.value.trim();

    if (!apiKey) {
        if (statusEl) {
            statusEl.textContent = "⚠️ Insira a Chave de API globale.";
            statusEl.style.display = "block";
            statusEl.style.color = "#ef4444";
        }
        return;
    }

    const fileCount = (fileInput.files && fileInput.files.length > 0) ? fileInput.files.length : 0;
    if (fileCount === 0) {
        if (statusEl) {
            statusEl.textContent = "⚠️ Selecione pelo menos um arquivo de template ou JSON.";
            statusEl.style.display = "block";
            statusEl.style.color = "#ef4444";
        }
        return;
    }

    if (statusEl) {
        statusEl.textContent = `⏳ Lendo ${fileCount} arquivo(s) e gerando Dashboard...`;
        statusEl.style.display = "block";
        statusEl.style.color = "var(--primary)";
    }
    btn.disabled = true;

    try {
        const textParts: string[] = [];
        const imageContexts: { mimeType: string, base64: string }[] = [];
        let totalChars = 0;
        const MAX_CHARS = 100000;

        for (let i = 0; i < fileInput.files!.length; i++) {
            const file = fileInput.files![i];
            const parsed = await extractFileContent(file);

            if (parsed.type === "image") {
                imageContexts.push({ mimeType: parsed.mimeType!, base64: parsed.content });
            } else {
                if (totalChars >= MAX_CHARS) continue;
                const remaining = MAX_CHARS - totalChars;
                const chunk = parsed.content.length > remaining ? parsed.content.substring(0, remaining) + "\n... [TRUNCADO MAX CHARS]" : parsed.content;
                textParts.push(`--- Arquivo Template ${i + 1}: ${file.name} ---\n${chunk}`);
                totalChars += chunk.length;
            }
        }

        const contextText = textParts.join("\n\n");

        const SYSTEM_PROMPT =
            `You are an expert BI/UX analyst. Analyze the provided files (Power BI .pbix metadata, Tableau .twb, JSON, or images) and produce a COMPLETE dashboard wireframe schema as JSON.

ABSOLUTE RULE: Respond ONLY with valid JSON — no markdown, no explanations, no code fences.

The JSON must follow exactly this structure:
{
  "title": "Dashboard Name",
  "subtitle": "Optional subtitle or date range",
  "theme": "light",
  "layout": "sidebar" | "top-filters" | "none",
  "filters": [
    { "label": "Filter Name", "type": "dropdown" | "date" | "toggle" }
  ],
  "kpis": [
    { "label": "Metric Name", "value": "Placeholder value", "trend": "up" | "down" | "neutral", "delta": "+12.3%" }
  ],
  "rows": [
    {
      "height": 280,
      "items": [
        { "title": "Chart Title", "type": "bar" | "line" | "pie" | "donut" | "area" | "scatter" | "table" | "card" | "map", "flex": 2 }
      ]
    }
  ]
}

INSTRUCTIONS:
- Identify the dashboard TITLE from the file content, image, or filename.
- Identify all KPI/metric cards shown (numbers, % changes, totals).
- Identify all filter controls (dropdowns, date pickers) visible in the layout.
- Map every chart/visual to its corresponding row, guessing chart TYPE from context.
- "flex" represents relative column width (1 = small, 2 = medium, 3 = wide).
- Output at least 2 rows of charts, even if you must infer from context.
- If filters exist on the left sidebar, set layout to "sidebar"; if at top bar, set "top-filters"; otherwise "none".`;

        const userMessage = `Analyze everything carefully: images showing the dashboard layout, plus any file metadata (JSON, .pbix, .twbx). Reconstruct the COMPLETE dashboard schema according to the spec.\n\nFile context:\n${contextText}\n\nReturn ONLY the JSON object.`;


        const rawResponse = await askAIGlobal(provider, apiKey, SYSTEM_PROMPT, userMessage, imageContexts, customUrl);
        const parsed = parseCanvasAIResponse(rawResponse);

        if (!parsed || !parsed.rows) {
            throw new Error("Formato de resposta JSON inválido retornado pela IA.");
        }

        sendToFigma('GENERATE_AI_CANVAS', parsed);

        if (statusEl) {
            statusEl.textContent = "✅ Comando de geração enviado ao Figma!";
            statusEl.style.color = "#10b981";
            setTimeout(() => { statusEl.style.display = "none"; }, 5000);
        }

        // Limpar arquivos após gerar
        fileInput.value = "";
        const dt = new DataTransfer();
        fileInput.files = dt.files;
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));

    } catch (err: any) {
        console.error(err);
        if (statusEl) {
            statusEl.textContent = `❌ ${err.message || "Falha ao gerar o Canvas"}`;
            statusEl.style.color = "#ef4444";
        }
    } finally {
        btn.disabled = false;
    }
}

(window as any).toggleAI = (isChecked: boolean) => {
    const acc1 = document.getElementById("ai-generator-accordion");
    const acc2 = document.getElementById("ai-generator-accordion-step2");
    if (acc1) acc1.style.display = isChecked ? "block" : "none";
    if (acc2) acc2.style.display = isChecked ? "block" : "none";

    // Se habilitou mas não tem API key, abre as configs
    if (isChecked) {
        const keyEl = document.getElementById("global-ai-api-key") as HTMLInputElement;
        if (!keyEl || !keyEl.value) {
            (window as any).openAIModal();
        }
    }
};

(window as any).openAIModal = () => {
    const m = document.getElementById("ai-settings-modal");
    if (m) {
        m.style.display = "flex";
        (window as any).onGlobalAIProviderChange();
    }
};

(window as any).closeAIModal = () => {
    const m = document.getElementById("ai-settings-modal");
    if (m) m.style.display = "none";
};

(window as any).saveAIConfig = () => {
    const provEl = document.getElementById("global-ai-provider") as HTMLSelectElement;
    const keyEl = document.getElementById("global-ai-api-key") as HTMLInputElement;

    try {
        localStorage.setItem("bibridge_ai_provider", provEl.value);
        localStorage.setItem("bibridge_ai_key", keyEl.value);
    } catch (_) { }

    const m = document.getElementById("ai-settings-modal");
    if (m) m.style.display = "none";

    // Mostra aviso de sucesso
    parent.postMessage({ pluginMessage: { type: 'NOTIFY', message: "✅ Configurações de IA da BI Bridge salvas no dispositivo." } }, '*');
};

/** Gera e baixa um arquivo .txt com os 10 Prompts para o Google Stitch */
(window as any).downloadStitchPrompts = () => {
    const promptsText = `=====================================================
🎨 BI BRIDGE x GOOGLE STITCH — 10 PROMPTS PARA DASHBOARDS
=====================================================
Cole cada prompt abaixo diretamente na caixa de texto do Google Stitch
(stitch.withgoogle.com) para gerar dashboards visuais completos com IA.
Depois de gerado, importe o resultado no Figma e rode o BI Bridge! 🚀
=====================================================

PROMPT 1 — Dashboard Executivo de Vendas
Create a desktop web dashboard for an executive sales team. Include a dark sidebar with navigation icons, a top bar with the company logo and a date range filter. Show 4 KPI cards at the top (Total Revenue, New Clients, Conversion Rate, Average Ticket). Below, display a large bar chart showing monthly revenue and a donut chart for revenue by product category. Use a dark navy blue color scheme with gold accent colors.

PROMPT 2 — Painel de Marketing e Funil de Conversão
Design a marketing analytics dashboard with a light theme. Show a funnel visualization with stages: Impressions, Clicks, Leads, Opportunities, Sales. Include a line chart showing campaign performance over time, a table with top performing channels (SEO, Paid, Social, Email), and 3 KPI cards: Cost per Lead, ROI, and Total Conversions. Add filter controls for date range and campaign at the top.

PROMPT 3 — Dashboard financeiro com gráficos comparativos
Create a financial dashboard for a CFO. Use a clean, white background with blue accent colors. Include a top section with KPI cards: Net Revenue, Operating Costs, EBITDA, Net Margin %. Add a grouped bar chart comparing budget vs actual by month, a waterfall chart showing the P&L breakdown, and a table with variance analysis. Include a left sidebar with department filters.

PROMPT 4 — Painel de RH e Gestão de Pessoas
Design an HR analytics dashboard with a modern purple and white color palette. Include KPI cards for: Headcount, Turnover Rate, Average Salary, Open Positions. Show a bar chart for headcount by department, a line chart for turnover trend by month, a heatmap for employee satisfaction scores by team, and a pie chart for employee seniority distribution. Add filter chips at the top for department and period.

PROMPT 5 — Supply Chain e Logística
Create a supply chain operations dashboard with a dark theme using teal and amber accents. Show KPI cards for: Orders Shipped, On-Time Delivery Rate, Stock Level, Pending Orders. Include a map visualization showing delivery routes or regional performance, a stacked area chart for inventory levels over time, a table with supplier performance metrics, and status badges for order health (On Track, At Risk, Delayed).

PROMPT 6 — Dashboard de SaaS / Produto Digital
Design a SaaS product analytics dashboard inspired by tools like Mixpanel or Amplitude. Light background with purple gradients. Show user metrics: Daily Active Users (DAU), Monthly Active Users (MAU), Churned Users, New Signups. Include a cohort retention grid (heatmap style), a line chart for DAU/MAU trend, a funnel for the onboarding flow, and a bar chart for feature adoption by segment.

PROMPT 7 — Painel de Operações em Tempo Real
Create a real-time operations monitoring dashboard with a dark background. Show status indicators (green/amber/red) for critical services. Include a large area chart showing transactions per minute, a horizontal bar chart of response times by endpoint, a table with recent alerts/incidents, and KPI cards showing: Uptime %, Error Rate, Avg Response Time, Requests/min. Add auto-refresh indicator at top right.

PROMPT 8 — Retail e E-commerce
Design an e-commerce performance dashboard with a clean white and orange color scheme. Show KPI cards: Gross Revenue, Units Sold, Cart Abandonment Rate, Average Order Value. Include a line chart for daily revenue trend, a treemap for best-selling product categories, a table for top 10 products by revenue, and a heatmap for sales by hour of day and day of week. Add a geo map showing sales by region.

PROMPT 9 — Dashboard de Saúde / Healthcare
Create a healthcare analytics dashboard for hospital administrators with a clean blue and white theme. Show KPI cards: Patients Admitted, Bed Occupancy Rate, Average Length of Stay, Staff on Duty. Include a line chart for daily admissions trend, a donut chart for diagnosis categories, a table with department performance metrics (ER, ICU, Surgery), and a bar chart comparing planned vs actual procedures by week.

PROMPT 10 — Dashboard Analítico Multicamadas com Drill-down
Design an advanced multi-layer analytics dashboard for a data analyst. Include a top navigation with tabs (Overview, Sales, Operations, Finance). On the Overview tab: show a grid of 6 customizable KPI cards, a large combo chart (bar + line), a geographic heatmap, and a data table with sortable columns and row-level conditional formatting. Use a professional dark theme with subtle glassmorphism cards and a collapsible left sidebar for filters.

=====================================================
💡 DICA: Após gerar no Stitch, exporte para Figma e rode o BI Bridge
   para extrair os tokens de design e gerar o schema de dados completo.
   Acesse: stitch.withgoogle.com
=====================================================`;

    // Cria o Blob e baixa usando tag A temporária
    const blob = new Blob([promptsText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement("a");
    a.href = url;
    a.download = "10_Prompts_Google_Stitch_Dashboards.txt";
    document.body.appendChild(a);
    a.click();
    
    setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        // Alerta visual de sucesso na UI
        const statusEl = document.getElementById("download-status");
        if(statusEl) {
            statusEl.style.display = "block";
            setTimeout(() => { statusEl.style.display = "none"; }, 3000);
        }
    }, 100);
};
