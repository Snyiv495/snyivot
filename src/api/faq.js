/*****************
    src/api/faq.js
    FAQ API (Activity用)

    ActivityのFAQの文章は assets/json/faq/faq.json にある (GUI用の assets/json/gui/faq.json とは別に管理している)
    編集後すぐ反映されるよう、毎回ファイルを読む (小さい静的ファイルなので負荷は問題にならない)
*****************/

const express = require('express');
const fs = require('fs/promises');
const path = require('path');

const {route} = require('./middleware');

const FAQ_PATH = path.join(__dirname, '../../assets/json/faq/faq.json');

module.exports = function(client, map){
    const router = express.Router();

    // 認証不要 (誰にでも見せてよい静的な内容)
    router.get('/faq', route(async (req, res) => {
        res.json(JSON.parse(await fs.readFile(FAQ_PATH, 'utf-8')));
    }));

    return router;
};
