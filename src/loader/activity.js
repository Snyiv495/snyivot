/******************
    activity.js
    スニャイヴ
    2026/12/06
******************/

module.exports = {
    exe : execute
};

const path = require("path");
const cors = require("cors");
const express = require("express");

const app = express();
const api_port = process.env.API_PORT;
const root_dir = path.join(__dirname, "../../");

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
app.use(express.static(path.join(root_dir, "public")));

// Activityの登録
async function execute(client, map){
    try{
        const api_modules = [
            require("../api/core"),
            require("../api/auth"),
            require("../api/speakers"),
            require("../api/read"),
            require("../api/fortune"),
            require("../api/faq")
        ]

        api_modules.forEach(module => {
            app.use("/api", module(client, map));
        });

        app.listen(api_port);

        return;

    }catch(e){
        throw new Error(`activity.js => execute() \n ${e}`);
    }
}
