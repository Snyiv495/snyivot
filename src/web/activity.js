/*****************
    activity.js
    すにゃBot Activity

    Expressアプリの初期化と、機能ごとに分割したルーター（web/routes/*.js）の登録のみを行う。
    各エンドポイントの実装は web/routes 以下の各ファイルを参照。
*****************/

const path = require('path');
const cors = require('cors');
const express = require('express');

const app = express();
const port = process.env.PORT || 3000;

app.use((req, res, next) => {
    res.setHeader("Content-Security-Policy", [
        "default-src 'self' https://*.discordsays.com https://*.trycloudflare.com",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.discordsays.com https://*.trycloudflare.com",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: https://*.discordsays.com https://*.trycloudflare.com",
        "media-src 'self' data: blob: https://*.discordsays.com https://*.trycloudflare.com",
        "connect-src 'self' https://discord.com https://*.discord.com https://discordapp.com wss://gateway.discord.gg https://*.discordsays.com https://*.trycloudflare.com",
        "frame-ancestors https://discord.com https://*.discord.com"
    ].join("; "));
    next();
});
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../../public')));

// 機能ごとのルーター（すべて /api 配下にマウント）
const routeFactories = [
    require('./routes/core'),      // /api/info
    require('./routes/auth'),      // /api/token
    require('./routes/speakers'),  // /api/speakers, /api/style-info, /api/voice-sample
    require('./routes/read'),      // 読み上げ機能一式
    require('./routes/omikuji'),   // おみくじ機能
];

module.exports = {
    register(client, map) {
        routeFactories.forEach(factory => {
            app.use('/api', factory(client, map));
        });

        app.listen(port);
    }
};
