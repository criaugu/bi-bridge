import { handleMessage } from './controller';

declare const figma: any;
declare const __html__: string; // Variável injetada pelo bundler

// Inicializa UI
figma.showUI(__html__, { width: 400, height: 740, themeColors: false });

// Redireciona mensagens
figma.ui.onmessage = (msg: any) => {
    handleMessage(msg);
};