/*****************
    fortune.js
    スニャイヴ
    2026/12/06
*****************/

module.exports = {
    exe: execute
}

const db = require('../core/db');
const gui = require('../core/gui');
const utils = require('../core/utils');
const fortune = require('../features/fortune');
const read = require('../features/read');

// おみくじ
async function omikuji(trigger, map){
    try{
        // ロード画面
        const roading = await utils.sendGUI(utils.getChannelObj(trigger), gui.create(map, "fortune_roading_omikuji"));
        
        // 情報の取得
        const user_id = utils.getUserId(trigger);
        const date = utils.getDate();
        const today = `${date.year}/${date.month}/${date.date}`;
        const is_interaction = utils.isInteraction(trigger);

        // おみくじの更新
        try{
            await fortune.updateOmikuji(user_id, map);
        }catch(e){
            await utils.sendGUI(trigger, gui.create(map, "fortune_error_omikuji",
                {
                    "{{__COMPONENTS__}}" : is_interaction ? "display" : "hide",
                }
            ));
            await roading.delete().catch(() => {});
            return;
        }

        // おみくじ送信
        const user_db = await db.getUserInfo(user_id);
        if(is_interaction) await utils.sendGUI(trigger, gui.create(map, "fortune"));
        await utils.sendGUI(roading, gui.create(map, "fortune_omikuji",
            {
                "{{__FORTUNE__}}" : user_db.omikuji.fortune,
                "{{__VV_ICON_BASE64__}}" : user_db.omikuji.style_icon,
                "{{__ADVICE__}}" : user_db.omikuji.advice,
                "{{__CREDIT__}}": `VOICEVOX:${user_db.omikuji.speaker_name}(${user_db.omikuji.style_name})`,
                "{{__ITEM__}}" : user_db.omikuji.item,
                "{{__LOVE__}}" : user_db.omikuji.love,
                "{{__INTERNET__}}" : user_db.omikuji.internet,
                "{{__OSHIKATU__}}" : user_db.omikuji.oshikatu,
                "{{__TRAP__}}" : user_db.omikuji.trap,
                "{{__QUEST__}}" : user_db.omikuji.quest,
                "{{__USERNAME__}}" : utils.getUserName(trigger),
                "{{__USER_ICON__}}" : utils.getUserObj(trigger).displayAvatarURL(),
                "{{__DATE__}}" : today,
                "{{__COLOR__}}" : user_db.omikuji.color
            }
        ));

        return;

    }catch(e){
        throw new Error(`fortune.js => omikuji() \n ${e}`);
    }
}

// キャラクターを設定
async function character(trigger, map){
    try{
        // 情報の取得
        const user_id = utils.getUserId(trigger);
        const guild_id = utils.getGuildId(trigger);
        const user_db = await db.getUserInfo(user_id);
        const guild_db = await db.getGuildInfo(guild_id);
        const result = user_db.omikuji ?? {};
        const time = utils.getDate(trigger);
        const today = `${time.year}/${time.month}/${time.date}`;

        // 今日のおみくじのデータを確認
        if(result.date !== today){
            await utils.sendGUI(trigger, gui.create(map, "fortune_nodata_character",));
            return;
        }

        // キャラクターの設定
        const ret = await read.setUser(result.speaker_uuid, result.style_id, null, null, null, null, user_id, user_db, guild_db, map);
        if(!ret) throw new Error(`fortune.js => character() \n read.setUser() failed : ${result.speaker_uuid} (${result.style_id})`);

        // ユーザー設定の通知
        const user_db_update = await db.getUserInfo(user_id);
        await utils.sendGUI(trigger, gui.create(map, "fortune_character",
            {
                "{{__SPEAKER_NAME__}}" : user_db_update.vv_speaker_name,
                "{{__STYLE_NAME__}}" : user_db_update.vv_style_name,
                "{{__CREDIT__}}": `VOICEVOX:${user_db_update.vv_speaker_name}`
            }
        ));
        
        return;
        
    }catch(e){
        throw new Error(`fortune.js => character() \n ${e}`);
    }
}

// おみくじコマンド実行
async function execute(trigger, map){
    try{
        const system_id = utils.getSystemId(trigger);

        // 延期の送信
        if(utils.isInteraction(trigger)){
            await utils.sendDefer(trigger);
        }

        // おみくじ
        if(system_id === "fortune_omikuji"){
            await omikuji(trigger, map);
            return;
        }

        // キャラクター設定
        if(system_id === "fortune_character"){
            await character(trigger, map);
            return;
        }

        // GUI送信
        await utils.sendGUI(trigger, gui.create(map, system_id));

        return;

    }catch(e){
        throw new Error(`fortune.js => execute() \n ${e}`);
    }
}