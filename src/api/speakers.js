/*****************
    src/api/speakers.js
    VOICEVOXのスピーカー情報 API (読み上げ・おみくじ共通)
*****************/

const express = require('express');

const vv = require('../integrations/voicevox');
const {HttpError, route} = require('./middleware');

// スタイルごとのアイコンとサンプル音声
// VOICEVOXへの問い合わせが重いので、スピーカー単位で一度取得したものを使い回す
const style_info_cache = new Map();     // speaker_uuid -> Promise<{style_id : {icon, sample}}>

function getStyleInfos(speaker_uuid){
    if(!style_info_cache.has(speaker_uuid)){
        const promise = vv.getSpeakerInfo(speaker_uuid).then((response) => Object.fromEntries(
            response.data.style_infos.map((info) => [info.id, {icon : info.icon ?? null, sample : info.voice_samples?.[0] ?? null}])
        ));
        style_info_cache.set(speaker_uuid, promise);
        promise.catch(() => style_info_cache.delete(speaker_uuid));     // 失敗は使い回さない
    }

    return style_info_cache.get(speaker_uuid);
}

// 音声の送信 (エラー応答にキャッシュ設定が付かないよう、送る直前に設定する)
function sendWav(res, buffer){
    res.set('Cache-Control', 'public, max-age=86400').type('audio/wav').send(buffer);
}

module.exports = function(client, map){
    const router = express.Router();

    function getSpeakers(){
        const speakers = map.get("voicevox_speakers");
        if(!speakers) throw new HttpError(503, "スピーカー情報をまだ読み込んでいません");
        return speakers;
    }

    // スピーカー一覧
    router.get('/speakers', route(async (req, res) => {
        res.json(getSpeakers());
    }));

    // スタイルの表示名とアイコン
    router.get('/style-info', route(async (req, res) => {
        const {speakerUuid, styleId} = req.query;
        if(!speakerUuid || !styleId) throw new HttpError(400, "speakerUuidとstyleIdが必要です");

        const speaker = getSpeakers().find((speaker) => speaker.speaker_uuid === speakerUuid);
        const style = speaker?.styles.find((style) => String(style.id) === String(styleId));
        if(!style) throw new HttpError(404, "スピーカーまたはスタイルが見つかりません");

        const style_infos = await getStyleInfos(speaker.speaker_uuid);
        res.json({name : `${speaker.name}（${style.name}）`, icon : style_infos[style.id]?.icon ?? null});
    }));

    // サンプル音声 (VOICEVOXが用意しているものがなければ定型文を合成する)
    router.get('/voice-sample', route(async (req, res) => {
        const {speakerUuid, styleId} = req.query;
        if(!styleId) throw new HttpError(400, "styleIdが必要です");

        if(speakerUuid){
            const speaker = getSpeakers().find((speaker) => speaker.speaker_uuid === speakerUuid);
            if(!speaker) throw new HttpError(404, "スピーカーが見つかりません");

            const sample = (await getStyleInfos(speaker.speaker_uuid))[styleId]?.sample;
            if(sample){
                sendWav(res, Buffer.from(sample, 'base64'));
                return;
            }
        }

        const style_id = Number(styleId);
        if(!Number.isInteger(style_id)) throw new HttpError(400, "styleIdが不正です");

        const query = await vv.postAudioQuery('こんにちは、よろしくお願いします。', style_id);
        const wav = await vv.postSynthesis(query, style_id);
        sendWav(res, Buffer.from(wav.data));
    }));

    return router;
};
