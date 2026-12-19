/*****************
    src/api/fortune.js
    運試し機能 API (Activity用)

    処理の本体は src/features/fortune.js の updateOmikuji() に任せ、ここでは認証とレスポンスだけを行う
    (1日1回の判定・生成・DBへの保存は features 側。CUI/GUI と同じ処理を通る)

    ※ 同名のファイルが他に3つある (src/features/fortune.js, src/viewers/fortune.js, public/js/features/fortune.js)
       共有・アップロード時は必ずこのパス (src/api/fortune.js) で区別すること
*****************/

const express = require('express');

const db = require('../core/db');
const fortune = require('../features/fortune');
const {route, authenticate} = require('./middleware');

module.exports = function(client, map){
    const router = express.Router();

    // 今日のおみくじを引く (すでに引いていれば、保存済みの結果をそのまま返す)
    router.post('/fortune/omikuji', authenticate, route(async (req, res) => {
        await fortune.updateOmikuji(req.user_id, map);

        const user_db = await db.getUserInfo(req.user_id);
        res.json(user_db.omikuji);
    }));

    return router;
};
