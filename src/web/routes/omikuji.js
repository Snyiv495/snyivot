/*****************
    web/routes/omikuji.js
    おみくじ機能 API（Activity用）

    ※ おみくじの生成ロジック本体（運勢・スピーカー・Geminiでの文章生成など）は
       src/features/omikuji.js に切り出されており、スラッシュコマンド側と共通で使う。
       このファイルは「1日1回のキャッシュ判定」「DBへの保存」「HTTPレスポンス」という
       Activity固有の関心事だけを担当する。

       src/features/omikuji.js（スラッシュコマンド等から使う生成ロジック本体）と
       ファイル名が同じなので注意。アップロード・共有時は必ずこのパス
       （web/routes/omikuji.js）で区別すること。
*****************/

const express = require('express');
const omikuji = require('../../features/omikuji');
const utils   = require('../../core/utils');

module.exports = function (client, map) {
    const router = express.Router();

    router.post('/omikuji', async (req, res) => {
        const { userId } = req.body;
        if (!userId) return res.status(400).json({ error: "Missing userId" });
        try {
            const db = require('../../core/db');
            const user_info = await db.getUserInfo(userId);
            const cached = user_info.omikuji_result;

            // 今日の日付は、生成ロジック側（omikuji.make）が result.date に
            // 書き込むのと同じ utils.getDate() を使う。書式がずれると
            // 「同じ日なのにキャッシュがヒットしない」といった不具合の元になる。
            const date  = utils.getDate();
            const today = `${date.year}/${date.month}/${date.date}`;

            if (cached?.date === today) {
                return res.json({ cached: true, result: cached });
            }

            const result = await omikuji.make(map);

            user_info.omikuji_result = result;
            await db.setUserInfo(userId, user_info);

            res.json({ cached: false, result });
        } catch (e) {
            console.error(`[Activity] /api/omikuji: ${e.message}`);
            res.status(500).json({ error: e.message });
        }
    });

    return router;
};
