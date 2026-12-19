/*****************
    fortune.js
    スニャイヴ
    2026/12/05
*****************/

module.exports = {
    createOmikuji : createOmikuji,
    updateOmikuji : updateOmikuji
}

const db = require('../core/db');
const utils = require('../core/utils');
const gemini = require('../integrations/gemini');
const vv = require('../integrations/voicevox');

// おみくじ作成
async function createOmikuji(map){
    try{
        const result = {
            date : null,
            fortune : null,
            speaker_name : null,
            speaker_uuid : null,
            style_name : null,
            style_id : null,
            style_icon : null,
            color : null,
            item : null,
            love : null,
            internet : null,
            oshikatu : null,
            trap : null,
            quest : null,
            advice: null
        };
        
        // 最終更新日
        const date = utils.getDate();
        const today = `${date.year}/${date.month}/${date.date}`;
        result.date = today;

        // 運勢
        const fortune_random = Math.floor(Math.random() * 100);
        switch(true){
            case fortune_random === 0 : result.fortune = "TOP 1% USER !!!"; break;
            case fortune_random < 5 : result.fortune = "大吉"; break;
            case fortune_random < 20 : result.fortune = "中吉"; break;
            case fortune_random < 40 : result.fortune = "小吉"; break;
            case fortune_random < 60 : result.fortune = "末吉"; break;
            case fortune_random < 80 : result.fortune = "吉"; break;
            case fortune_random < 95 : result.fortune = "凶"; break;
            case fortune_random < 99 : result.fortune = "大凶"; break;
            case fortune_random === 99: result.fortune = "BOTTOM 1% USER..."; break;
            default : result.fortune = "Error"; break;
        }

        // スピーカー
        const vv_speakers = map.get("voicevox_speakers");
        const speaker_random = Math.floor(Math.random() * vv_speakers.length);
        result.speaker_name = vv_speakers[speaker_random].name;
        result.speaker_uuid = vv_speakers[speaker_random].speaker_uuid;

        // スタイル
        const style_random = Math.floor(Math.random() * vv_speakers[speaker_random].styles.length);
        result.style_name = vv_speakers[speaker_random].styles[style_random].name;
        result.style_id = vv_speakers[speaker_random].styles[style_random].id;

        // アイコン
        const vv_speaker_info = (await vv.getSpeakerInfo(result.speaker_uuid)).data;
        const vv_style_info = vv_speaker_info.style_infos.find(info => info.id === parseInt(result.style_id));
        result.style_icon = vv_style_info.icon;

        // カラー
        result.color = Math.random().toString(16).slice(-6);

        // プロンプトの取得
        for(const element of map.get("ai_property_json")){
            if(element.id === "fortune_omikuji" && element.support === "prompt"){
                try{
                    // レスポンスの取得
                    const schema_gemini = {
                        type : element.type,
                        properties : element.properties
                    }
                    const gemini_res = await gemini.exeJson(utils.replace(element.text, {"{{__FORTUNE__}}" : result.fortune}), schema_gemini);
                    const gemini_res_json = JSON.parse(gemini_res.candidates[0].content.parts[0].text);
                    result.item = gemini_res_json.item;
                    result.love = gemini_res_json.love;
                    result.internet = gemini_res_json.internet;
                    result.oshikatu = gemini_res_json.oshikatu;
                    result.trap = gemini_res_json.trap;
                    result.quest = gemini_res_json.quest;
                    result.advice = gemini_res_json.advice;
                }catch(e){
                    throw new Error(`fortune.js => createOmikuji() => gemini.exeJson()\n ${e}`);
                }
            }
        }

        return result;

    }catch(e){
        throw new Error(`fortune.js => createOmikuji() \n ${e}`);
    }
}

// おみくじ更新
async function updateOmikuji(user_id, map){
    try{
        // チェーンの取得
        const chain = map.get(`omikuji_chain_${user_id}`) ?? Promise.resolve();
        const chain_next = chain.then(async () => {

            // 情報の取得
            const user_db = await db.getUserInfo(user_id);

            // 日付の確認
            const date = utils.getDate();
            const today = `${date.year}/${date.month}/${date.date}`;
            if(user_db?.omikuji?.date === today) return;

            // おみくじの作成
            const omikuji = await createOmikuji(map);

            // データベースの更新
            const user_db_update = await db.getUserInfo(user_id);
            user_db_update.omikuji = omikuji;
            await db.setUserInfo(user_id, user_db_update);

            return;
        });

        map.set(`omikuji_chain_${user_id}`, chain_next.catch(() => {}));
        
        return await chain_next.catch((e) => {throw new Error(`chain_next.catch() \n ${e}`)});

    }catch(e){
        throw new Error(`fortune.js => updateOmikuji() \n ${e}`);
    }
}