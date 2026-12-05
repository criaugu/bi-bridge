const HtmlWebpackPlugin = require('html-webpack-plugin');
const HtmlInlineScriptPlugin = require('html-inline-script-webpack-plugin');
const path = require('path');

module.exports = (env, argv) => ({
    mode: argv.mode === 'production' ? 'production' : 'development',
    devtool: argv.mode === 'production' ? false : 'inline-source-map',

    // Ponto de entrada: Onde começam seus arquivos
    entry: {
        code: './src/code/index.ts', // Backend
        ui: './src/ui/main.ts',      // Frontend
    },

    module: {
        rules: [
            // Regra para arquivos TypeScript (.ts)
            {
                test: /\.ts$/,
                use: 'ts-loader',
                exclude: /node_modules/
            },
            // Regra para arquivos CSS
            {
                test: /\.css$/,
                use: ['style-loader', 'css-loader']
            },
        ],
    },

    // Resolve extensões automaticamente (não precisa escrever .ts no import)
    resolve: { extensions: ['.ts', '.js'] },

    output: {
        filename: '[name].js',
        path: path.resolve(__dirname, 'dist'), // Joga tudo na pasta dist/
        clean: true,
    },

    plugins: [
        // Gera o ui.html final injetando o CSS e o JS automaticamente
        new HtmlWebpackPlugin({
            template: './src/ui/index.html',
            filename: 'ui.html',
            chunks: ['ui'],
            inject: 'body',
        }),
        // Coloca o script JS dentro do HTML (requisito do Figma)
        new HtmlInlineScriptPlugin(),
    ],
});