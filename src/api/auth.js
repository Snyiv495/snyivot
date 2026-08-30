/*****************
    web/routes/auth.js
    Discord OAuth2 認証系 API
*****************/

const express = require('express');
const fetch = require('node-fetch');

module.exports = function (client, map) {
    const router = express.Router();

    // OAuth2トークン交換
    router.post('/token', async (req, res) => {
        const { code } = req.body;
        if (!code) return res.status(400).json({ error: "Missing code" });
        try {
            const response = await fetch("https://discord.com/api/oauth2/token", {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({
                    client_id: process.env.BOT_ID,
                    client_secret: process.env.BOT_SECRET,
                    grant_type: "authorization_code",
                    code,
                }),
            });
            if (!response.ok) {
                const errText = await response.text();
                console.error(`[Activity] /api/token: ${errText}`);
                return res.status(response.status).json({ error: errText });
            }
            const { access_token } = await response.json();
            res.json({ access_token });
        } catch (e) {
            console.error(`[Activity] /api/token: ${e.message}`);
            res.status(500).json({ error: e.message });
        }
    });

    return router;
};
