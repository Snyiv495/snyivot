/*****************
    omikuji.js
    スニャイヴ
    2026/08/16
*****************/

module.exports = {
    exe: execute
}

const db = require('../core/db');
const gui = require('../core/gui');
const utils = require('../core/utils');
const gemini = require('../integrations/gemini');
const omikuji = require('../features/omikuji');

// おみくじの取得
async function draw(trigger, map){
    try{
        // ロード画面
        const roading = await utils.sendGUI(utils.getChannelObj(trigger), gui.create(map, "omikuji_draw_roading"));

        // 情報の取得
        const user_info = await db.getUserInfo(utils.getUserId(trigger));
        const date = utils.getDate();
        const today = `${date.year}/${date.month}/${date.date}`;

        // おみくじの作成
        if(user_info?.omikuji_result?.date != today){
            try{
                user_info.omikuji_result = await omikuji.make(map);
            }catch(e){
                await utils.sendGUI(trigger, gui.create(map, "omikuji_draw_error"));
                throw new Error(`omikuji.make() \n ${e}`);
            }
            await db.setUserInfo(utils.getUserId(trigger), user_info);
        }

        // おみくじ送信
        if(utils.isInteraction(trigger)) await utils.sendGUI(trigger, gui.create(map, "omikuji"));
        await utils.sendGUI(roading, gui.create(map, "omikuji_draw",
            {
                "{{__FORTUNE__}}" : user_info.omikuji_result.fortune,
                "{{__VV_ICON_BASE64__}}" : user_info.omikuji_result.style_icon,
                "{{__ADVICE__}}" : user_info.omikuji_result.advice,
                "{{__CREDIT__}}": `VOICEVOX:${user_info.omikuji_result.speaker_name}(${user_info.omikuji_result.style_name})`,
                "{{__ITEM__}}" : user_info.omikuji_result.item,
                "{{__LOVE__}}" : user_info.omikuji_result.love,
                "{{__INTERNET__}}" : user_info.omikuji_result.internet,
                "{{__OSHIKATU__}}" : user_info.omikuji_result.oshikatu,
                "{{__TRAP__}}" : user_info.omikuji_result.trap,
                "{{__QUEST__}}" : user_info.omikuji_result.quest,
                "{{__USERNAME__}}" : utils.getUserName(trigger),
                "{{__USER_ICON__}}" : utils.getUserObj(trigger).displayAvatarURL(),
                "{{__DATE__}}" : today,
                "{{__COLOR__}}" : user_info.omikuji_result.color
            }
        ));

        return;

    }catch(e){
        throw new Error(`omikuji.js => draw() \n ${e}`);
    }
}

// キャラクターを設定
async function setCharacter(trigger, map){
    try{
        const system_id = utils.getSystemId(trigger);
        const user_info = await db.getUserInfo(utils.getUserId(trigger));
        const result = user_info.omikuji_result ?? {};

        const time = utils.getDate(trigger);
        const today = `${time.year}/${time.month}/${time.date}`;

        // 今日のおみくじのデータを確認
        if(result.date !== today){
            await utils.sendGUI(trigger, gui.create(map, "omikuji_nodata"));
            return;
        }

        // キャラクターの設定
        // readをfeatureに分離するときに改修すること！
        trigger.commandName = null;
        trigger.values = [];
        trigger.values[0] = "read_set_user";
        trigger.customId = `read_set_user_speaker@${result.speaker_uuid}`;
        await require('./read').exe(trigger, map);
        return;
        
    }catch(e){
        throw new Error(`omikuji.js => setCharacter() \n ${e}`);
    }
}

// おみくじコマンド実行
async function execute(trigger, map){
    try{
        const system_id = utils.getSystemId(trigger);

        // 延期の送信
        if(utils.isInteraction(trigger) && !system_id.includes("modal")){
            await utils.sendDefer(trigger);
        }

        // おみくじの取得
        if(system_id === "omikuji_draw"){
            await draw(trigger, map);
            return;
        }

        // スピーカー設定
        if(system_id === "omikuji_set_character"){
            await setCharacter(trigger, map);
            return;
        }

        // GUI送信
        await utils.sendGUI(trigger, gui.create(map, system_id));

        return;

    }catch(e){
        throw new Error(`omikuji.js => execute() \n ${e}`);
    }

    throw new Error(`omikuji.js => execute() \n not define system id : ${utils.getSystemId(trigger)}`);

}