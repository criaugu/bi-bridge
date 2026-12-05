# 🛠 Contribuindo para o BI Bridge

Obrigado por seu interesse em aprimorar a ponte entre Design e Business Intelligence! Para manter a robustez da v1.0 Pro, solicitamos que siga estas diretrizes técnicas.

## ⚖️ Princípios de Engenharia

* 
**Offline First**: O plugin opera com `networkAccess: none`. Nenhuma contribuição deve introduzir dependências que exijam conectividade externa.


* 
**Performance de Varredura**: Como o plugin utiliza recursividade (`node.findAll()`) para ler a árvore do Figma, evite lógica pesada dentro do loop de extração para não causar travamentos na UI.


* 
**Modularidade**: Mantenha a separação entre a lógica de extração estrutural (`extractor.ts`) e a extração de tokens visuais (`theme.ts`).



## 📂 Estrutura de Pastas

Para contribuir, você deve conhecer os arquivos principais:

* 
`src/code/controller.ts`: Orquestrador da comunicação entre Figma e UI.


* 
`src/code/theme.ts`: Lógica específica para extração de cores, fontes e grids.


* 
`src/ui/main.ts`: Controle do fluxo do Wizard e internacionalização.



## 🚀 Fluxo de Desenvolvimento

1. **Ambiente**: Utilize o Node.js e instale as dependências com `npm install`.
2. 
**Build**: O projeto utiliza Webpack e TypeScript. Rode `npm run build` para gerar os arquivos em `dist/`.


3. 
**Testes**: Verifique se sua alteração não quebra o fluxo de 6 etapas do Wizard:


* Etapa 1: Identificação do Frame Raiz.


* Etapa 3: Sincronização de Tokens.


* Etapa 5: Captura de Data Specs.





## 🎨 Adicionando Novos Tokens

Se deseja extrair novas propriedades visuais (ex: variáveis de sistema), altere a função `extractDesignSystem()` em `theme.ts`. Certifique-se de que o novo dado seja incluído no modelo de dados consolidado para exportação.

## 📐 Padronização de Data Specs

Novos tipos de gráficos ou mapeamentos automáticos devem ser implementados no `extractor.ts`. Lembre-se que o nome do frame no Figma é a chave primária para o nome da medida no BI.
