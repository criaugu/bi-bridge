# 📘 BI Bridge - Design to Data (v2.2)

> **O handoff definitivo entre o Design de Interface (Figma), Design Generativo (Google Stitch) e a Engenharia de Dados (Power BI, Tableau, Looker, Superset).**

O **BI Bridge** é um plugin de alto desempenho para Figma, desenvolvido em TypeScript, projetado para resolver o gap de comunicação entre Designers de Produto (UX/UI) e Engenheiros de Dados/BI. Ele atua como um acelerador de produtividade, guiando o utilizador desde a concepção do wireframe até à exportação de um *schema* semântico pronto para Inteligência Artificial.

---

## 🚀 Funcionalidades Principais (v2.2)

* 📐 **Smart Wireframe Builder:** Geração instantânea de dashboards para 7 ferramentas diferentes, com suporte nativo a Auto Layout (`Fill Container`), cabeçalhos e grades de gráficos.
* 🤖 **AI-Driven Briefing:** Integração direta com APIs de IA (OpenAI, Claude, Gemini, DeepSeek, Groq) para gerar briefings e documentação técnica a partir de arquivos de contexto.
* 📂 **Folder-Style Tab Navigation:** Nova navegação não-linear e animada através de abas estilo "pasta", permitindo acesso instantâneo a qualquer etapa do workflow (Briefing, Canvas, Tokens, Preview, Specs, Export).
* ✨ **Google Stitch & AI Pack:** Suporte dedicado ao Google Stitch (Design Generativo), incluindo um pack nativo de 10 prompts premium integrados para geração automática de interfaces visuais.
* 🎨 **Extração de Visual Tokens:** Captura automática de paletas HEX, tipografia, grids e variáveis, gerando temas nativos em JSON, TPS (Tableau) ou CSS.
* 💾 **Smart Autosave & Restore:** Sistema de persistência local que salva o progresso a cada 10 segundos e permite restaurar projetos via arquivo `schema.json`.
* 📦 **Handoff em 1-Clique:** Gera um pacote ZIP contendo o Gabarito (PNG), Temas, Script de Automação (Power Query) e documentação técnica em YAML e JSON.

---

## 🛠️ Arquitetura Técnica

O projeto segue uma arquitetura desacoplada para garantir performance e segurança no ambiente do Figma:

* **Core:** TypeScript + Figma Plugin API.
* **Build System:** Webpack configurado para gerar um `single-file build` (JS e CSS *inline* no `ui.html`).
* **UI Layer:** Interface reativa em HTML5/CSS3 com suporte a temas dinâmicos (Light/Dark), animações de transição suavizadas entre abas e internacionalização (i18n) em PT e EN.
* **Comunicação:** Protocolo de mensagens assíncronas (`postMessage`) bidirecional entre a *Main Thread* e a *UI Thread*.
* **Processamento:** Parsing de arquivos (CSV/JSON) e geração de ZIP (JSZip) realizados inteiramente no lado do cliente.

---

## 📦 Instalação e Desenvolvimento

Para rodar o projeto localmente:

1.  **Clone o repositório:**
    ```bash
    git clone https://github.com/ahaugusto/bi-bridge.git
    ```
2.  **Instale as dependências:**
    ```bash
    npm install
    ```
3.  **Inicie o ambiente de desenvolvimento:**
    ```bash
    npm run dev
    ```
4.  **No Figma:**
    * Vá em `Plugins` -> `Development` -> `Import plugin from manifest...`
    * Selecione o arquivo `manifest.json` na raiz do projeto.

---

## 📁 Estrutura do Projeto

* `src/code/`: Lógica de backend do plugin (acesso à API do Figma).
* `src/ui/`: Interface do utilizador, estilos e gerenciamento de estado da UI.
* `dist/`: Arquivos compilados para produção.
* `manifest.json`: Configurações de permissões e pontos de entrada do plugin.

---

## 📄 Licença

Este projeto está sob a licença **ISC**.

---
**Desenvolvido por CriAugu (Augusto Alves Brasil)**
*Transformando pixels em insights estratégicos.*
