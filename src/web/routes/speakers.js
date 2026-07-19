/*****************
    web/routes/speakers.js
    VOICEVOXスピーカー情報系 API
    （読み上げ・おみくじ両機能から参照される共通データ）
*****************/

const express = require('express');

module.exports = function (client, map) {
    const router = express.Router();

    router.get('/speakers', (req, res) => {
        const speakers = map.get("voicevox_speakers");
        if (!speakers) return res.status(503).json({ error: "Speakers not yet loaded" });
        res.json(speakers);
    });

    // スタイル情報取得（icon のみ返す）
    router.get('/style-info', async (req, res) => {
        const { speakerUuid, styleId } = req.query;
        if (!speakerUuid || !styleId) return res.status(400).json({ error: "Missing params" });
        try {
            const vv = require('../../integrations/voicevox');
            const speakers = map.get("voicevox_speakers");
            if (!speakers) return res.status(503).json({ error: "Speakers not yet loaded" });
            const speaker = speakers.find(s => s.speaker_uuid === speakerUuid);
            if (!speaker) return res.status(404).json({ error: "Speaker not found" });
            const style = speaker.styles.find(s => String(s.id) === String(styleId));
            if (!style) return res.status(404).json({ error: "Style not found" });

            const info = await vv.getSpeakerInfo(speakerUuid);
            const style_info = info?.data?.style_infos?.find(si => String(si.id) === String(styleId));

            res.json({
                name: `${speaker.name}（${style.name}）`,
                icon: style_info?.icon ?? null,
            });
        } catch (e) {
            console.error(`[Activity] /api/style-info: ${e.message}`);
            res.status(500).json({ error: e.message });
        }
    });

    // サンプル音声（speaker_infoのvoice_samplesをバイナリで返す）
    router.get('/voice-sample', async (req, res) => {
        const { speakerUuid, styleId } = req.query;
        if (!styleId) return res.status(400).json({ error: "Missing styleId" });
        try {
            const vv = require('../../integrations/voicevox');

            // speakerUuidがある場合はspeaker_infoから既存サンプルを取得
            if (speakerUuid) {
                const info = await vv.getSpeakerInfo(speakerUuid);
                const style_info = info?.data?.style_infos?.find(si => String(si.id) === String(styleId));
                const sample = style_info?.voice_samples?.[0] ?? null;
                if (sample && typeof sample === 'string') {
                    const buf = Buffer.from(sample, 'base64');
                    res.set('Content-Type', 'audio/wav');
                    return res.send(buf);
                }
            }

            // フォールバック: VOICEVOXで合成
            const query = await vv.postAudioQuery('こんにちは、よろしくお願いします。', Number(styleId));
            if (!query?.data) throw new Error('audioQuery failed');
            const wav = await vv.postSynthesis(query, Number(styleId));
            if (!wav?.data) throw new Error('synthesis failed');
            res.set('Content-Type', 'audio/wav');
            res.send(Buffer.isBuffer(wav.data) ? wav.data : Buffer.from(wav.data));
        } catch (e) {
            console.error(`[Activity] /api/voice-sample: ${e.message}`);
            res.status(500).json({ error: e.message });
        }
    });

    return router;
};
