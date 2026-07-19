/*****************
    web/routes/core.js
    共通・ヘルスチェック系 API
*****************/

const express = require('express');

module.exports = function (client, map) {
    const router = express.Router();

    router.get('/info', (req, res) => {
        res.json({ botName: process.env.BOT_NAME || "すにゃBot", status: "online" });
    });

    return router;
};
