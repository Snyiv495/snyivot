/*****************
    web/routes/omikuji.js
    おみくじ機能 API
*****************/

const express = require('express');

module.exports = function (client, map) {
    const router = express.Router();

    router.post('/omikuji', async (req, res) => {
        const { userId } = req.body;
        if (!userId) return res.status(400).json({ error: "Missing userId" });
        try {
            const db        = require('../../core/db');
            const gemini    = require('../../integrations/gemini');
            const user_info = await db.getUserInfo(userId);
            const result = user_info.omikuji_result ?? {
                date: null, fortune: null,
                speaker_name: null, speaker_uuid: null,
                color: null, item: null, dinner: null, quest: null, advice: null,
            };
            const now   = new Date();
            const today = `${now.getFullYear()}/${String(now.getMonth()+1).padStart(2,'0')}/${String(now.getDate()).padStart(2,'0')}`;
            if (result.date === today) return res.json({ cached: true, result });

            const r = Math.floor(Math.random() * 100);
            switch (true) {
                case r === 0:   result.fortune = "TOP 1% USER !!!";   break;
                case r < 5:     result.fortune = "大吉";              break;
                case r < 20:    result.fortune = "中吉";              break;
                case r < 40:    result.fortune = "小吉";              break;
                case r < 60:    result.fortune = "末吉";              break;
                case r < 80:    result.fortune = "吉";                break;
                case r < 95:    result.fortune = "凶";                break;
                case r < 99:    result.fortune = "大凶";              break;
                case r === 99:  result.fortune = "BOTTOM 1% USER..."; break;
                default:        result.fortune = "Error";             break;
            }
            const speakers = map.get("voicevox_speakers") ?? [];
            if (speakers.length > 0) {
                const sp = speakers[Math.floor(Math.random() * speakers.length)];
                result.speaker_name = sp.name;
                result.speaker_uuid = sp.speaker_uuid;
            }
            result.color = Math.random().toString(16).slice(-6);

            const ai_property_json = map.get("ai_property_json") ?? [];
            const prompt_entry = ai_property_json.find(e => e.id === "omikuji_draw" && e.support === "prompt");
            if (!prompt_entry) return res.status(503).json({ error: "おみくじのプロンプト設定が見つかりません" });

            const promptText = prompt_entry.text.replace("{{__FORTUNE__}}", result.fortune);
            const gemini_res = await gemini.exeJson(promptText, prompt_entry, map);
            const parsed     = JSON.parse(gemini_res.candidates[0].content.parts[0].text);
            result.item   = parsed.item;
            result.dinner = parsed.dinner;
            result.quest  = parsed.quest;
            result.advice = parsed.advice;
            result.date   = today;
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
