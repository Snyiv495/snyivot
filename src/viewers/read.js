/*****************
    read.js
    スニャイヴ
    2026/12/02
*****************/

module.exports = {
    notifyStart : notifyStart,
    notifyEnd : notifyEnd,
    notifyAddDict : notifyAddDict,
    notifyDictDel : notifyDictDel,
    notifySetGuild : notifySetGuild,
    exe : execute,
    autoComplete : autoComplete,
    voiceState : voiceState
}

const db = require('../core/db');
const gui = require('../core/gui');
const utils = require('../core/utils');
const vv = require('../integrations/voicevox');
const read = require('../features/read');

const discord_menu_max = 25;

// 再生
async function playback(message, map){
    try{
        // 情報の取得
        const user_id = utils.getUserId(message);
        const guild_id = utils.getGuildId(message);
        const channel_id = utils.getChannelId(message);
        const user_db = await db.getUserInfo(user_id);
        const guild_db = await db.getGuildInfo(guild_id);
        const read_channel_id = map.get(`read_channel_${channel_id}`);
        const username = user_db.read_username ?? utils.getUserName(message);

        // テキスト整形
        const text = read.format(message.cleanContent, channel_id, user_id, username, user_db.read_honorific, message.createdTimestamp, map);
        if(!text) return;

        // 音声クエリ
        const query = await read.audioQuery(text, guild_id, user_db, guild_db, map);
        if(!query) return;
        
        // 音声合成
        const wav = await read.synthesis(query, guild_id, user_db, guild_db, map);
        if(!wav) return;

        // 再生キューに追加
        const queue = map.get(`read_queue_${read_channel_id}`) ?? [];
        queue.push(wav);
        map.set(`read_queue_${read_channel_id}`, queue);

        // 再生
        read.playback(read_channel_id, map);

        return;
        
    }catch(e){
        throw new Error(`read.js => playback() \n ${e}`);
    }
}

// 読み上げ開始通知
async function notifyStart(text_channel, voice_channel, user, map){
    try{
        await utils.sendGUI(text_channel, gui.create(map, "read_start",
            {
                "{{__TEXT_CHANNEL__}}" : text_channel,
                "{{__VOICE_CHANNEL__}}" : voice_channel,
                "{{__REQUEST_USER_NAME__}}" : user.displayName ?? user.username,
                "{{__REQUEST_USER_ICON__}}" : user.avatarURL()
            }
        ));

        return;

    }catch(e){
        throw new Error(`read.js => notifyStart() \n ${e}`);
    }
}

// 読み上げ終了通知
async function notifyEnd(text_channel, voice_channel, user, map){
    try{
        await utils.sendGUI(text_channel, gui.create(map, "read_end",
            {
                "{{__TEXT_CHANNEL__}}" : text_channel,
                "{{__VOICE_CHANNEL__}}" : voice_channel,
                "{{__REQUEST_USER_NAME__}}" : user.displayName ?? user.username,
                "{{__REQUEST_USER_ICON__}}" : user.avatarURL()
            }
        ));

        return;

    }catch(e){
        throw new Error(`read.js => notifyEnd() \n ${e}`);
    }
}

// 辞書追加通知
async function notifyAddDict(text_channel, surface, pronunciation, user, map){
    try{
        await utils.sendGUI(text_channel, gui.create(map, "read_dict_add",
            {
                "{{__WORD__}}" : surface,
                "{{__KANA__}}" : pronunciation,
                "{{__REQUEST_USER_NAME__}}" : user.displayName ?? user.username,
                "{{__REQUEST_USER_ICON__}}" : user.avatarURL()
            }
        ));

        return;

    }catch(e){
        throw new Error(`read.js => notifyAddDict() \n ${e}`);
    }
}

// 辞書削除通知
async function notifyDictDel(text_channel, surface, user, map){
    try{
        await utils.sendGUI(text_channel, gui.create(map, "read_dict_del",
            {
                "{{__WORD__}}" : surface,
                "{{__REQUEST_USER_NAME__}}" : user.displayName ?? user.username,
                "{{__REQUEST_USER_ICON__}}" : user.avatarURL()
            }
        ));

        return;

    }catch(e){
        throw new Error(`read.js => notifyDictDel() \n ${e}`);
    }
}

// ギルド設定通知
async function notifySetGuild(text_channel, guild_db, user, map){
    try{
        await utils.sendGUI(text_channel, gui.create(map, "read_set_guild",
            {
                "{{__SPEAKER__}}" : guild_db.vv_speaker_name,
                "{{__STYLE__}}" : guild_db.vv_style_name,
                "{{__SPEED__}}" : guild_db.vv_speed,
                "{{__PITCH__}}" : guild_db.vv_pitch,
                "{{__INTONATION__}}" : guild_db.vv_intonation,
                "{{__VOLUME__}}" : guild_db.vv_volume,
                "{{__OVERRIDE__}}" : guild_db.read_override ? "する" : "しない",
                "{{__CREDIT__}}" : `VOICEVOX:${guild_db.vv_speaker_name}`,
                "{{__REQUEST_USER_NAME__}}" : user.displayName ?? user.username,
                "{{__REQUEST_USER_ICON__}}" : user.avatarURL()
            }
        ));

        return;

    }catch(e){
        throw new Error(`read.js => notifySetGuild() \n ${e}`);
    }
}

// 読み上げ開始
async function start(trigger, map){
    try{
        // 情報の取得
        const text_channel = utils.getChannelObj(trigger);
        const old_voice_channel_id = map.get(`read_channel_${text_channel.id}`);
        const new_voice_channel = trigger?.member?.voice?.channel ?? null;
        const is_interaction = utils.isInteraction(trigger);
        
        // 読み上げ開始
        const ret = await read.start(text_channel, old_voice_channel_id, new_voice_channel, map);

        // 失敗の通知
        if(!ret){
            await utils.sendGUI(trigger, gui.create(map, "read_error_start",
                {
                    "{{__COMPONENTS__}}" : is_interaction ? "display" : "hide",
                    "{{__TEXT_CHANNEL__}}" : text_channel ?? "テキストチャンネル",
                    "{{__VOICE_CHANNEL__}}" : new_voice_channel ?? "ボイスチャンネル",
                }
            ));

            return;
        }

        // 開始の通知
        if(is_interaction) await utils.sendGUI(trigger, gui.create(map, "read"));
        await notifyStart(text_channel, new_voice_channel, utils.getUserObj(trigger), map);

        return;

    }catch(e){
        throw new Error(`read.js => start() \n ${e}`);
    }
}

// 読み上げ終了
async function end(trigger, map){
    try{
        // 情報の取得
        const text_channel = utils.getChannelObj(trigger);
        const old_voice_channel_id = map.get(`read_channel_${text_channel.id}`);
        const new_voice_channel = trigger?.member?.voice?.channel ?? null;
        const is_interaction = utils.isInteraction(trigger);

        // 読み上げ終了
        const ret = await read.end(text_channel, old_voice_channel_id, new_voice_channel, map);

        // 失敗の通知
        if(!ret){
            await utils.sendGUI(trigger, gui.create(map, "read_error_end",
                {
                    "{{__COMPONENTS__}}" : is_interaction ? "display" : "hide",
                    "{{__TEXT_CHANNEL__}}" : text_channel ?? "テキストチャンネル",
                    "{{__VOICE_CHANNEL__}}" : new_voice_channel ?? "ボイスチャンネル"
                }
            ));

            return;
        }
        
        // 終了の通知
        if(is_interaction) await utils.sendGUI(trigger, gui.create(map, "read"));
        await notifyEnd(text_channel, new_voice_channel, utils.getUserObj(trigger), map);
        
        return;

    }catch(e){
        throw new Error(`read.js => end() \n ${e}`);
    }
}

// 辞書確認
async function checkDict(trigger, map){
    try{
        // 情報の取得
        const guild_id = utils.getGuildId(trigger);
        const guild_db = await db.getGuildInfo(guild_id);

        // 辞書取得
        const dictionary = read.getDict(guild_db);
        const dict_csv = ["語句,カナ", ...dictionary.map((entry) => `"${entry.surface.replace(/"/g, '""')}","${entry.pronunciation.replace(/"/g, '""')}"`)].join("\n") + "\n";

        // 辞書の送信
        await utils.sendGUI(trigger, gui.create(map, "read_dict_check",
            {
                "{{__COMPONENTS__}}" : utils.isInteraction(trigger) ? "display" : "hide",
                "{{__CSV_NAME__}}" : `${utils.getGuildName(trigger)}_dictionary.csv`,
                "{{__CSV_BASE64__}}" : Buffer.from(dict_csv, "utf-8").toString("base64"),
            }
        ));

        return;

    }catch(e){
        throw new Error(`read.js => checkDict() \n ${e}`);
    }
}

// 辞書追加
async function addDict(trigger, map){
    try{
        // 情報の取得
        const guild_id = utils.getGuildId(trigger);
        const guild_db = await db.getGuildInfo(guild_id);
        const input_word = utils.getArgValue(trigger, "word");
        const input_kana = utils.getArgValue(trigger, "kana");
        const input_accent = utils.getArgValue(trigger, "accent");
        const input_priority = utils.getArgValue(trigger, "priority");
        const surface = input_word.trim();
        const pronunciation = input_kana.trim();
        const accent = input_accent ? parseInt(input_accent) : NaN;
        const priority = input_priority ? parseInt(input_priority) : NaN;
        const is_interaction = utils.isInteraction(trigger);

        // 辞書追加
        const ret = await read.addDict(surface, pronunciation, accent, priority, guild_id, guild_db, map);

        // 失敗の通知
        if(!ret){
            await utils.sendGUI(trigger, gui.create(map, "read_error_dict_add",
                {
                    "{{__COMPONENTS__}}" : is_interaction ? "display" : "hide"
                }
            ));

            return;
        }
        
        // 辞書追加の通知
        if(is_interaction) await utils.sendGUI(trigger, gui.create(map, "read"));
        await notifyAddDict(utils.getChannelObj(trigger), surface, pronunciation, utils.getUserObj(trigger), map);
        
        return;

    }catch(e){
        throw new Error(`read.js => addDict() \n ${e}`);
    }
}

// 辞書削除
async function delDict(trigger, map){
    try{
        // 情報の取得
        const guild_id = utils.getGuildId(trigger);
        const guild_db = await db.getGuildInfo(guild_id);
        const input_word = utils.getArgValue(trigger, "word");
        const surface = input_word.trim();
        const is_interaction = utils.isInteraction(trigger);
                
        // 辞書削除
        const ret = await read.delDict(input_word, guild_id, guild_db, map);

        // 失敗の通知
        if(!ret){
            await utils.sendGUI(trigger, gui.create(map, "read_error_dict_del",
                {
                    "{{__COMPONENTS__}}" : is_interaction ? "display" : "hide"
                }
            ));

            return;
        }

        // 辞書削除の通知
        if(is_interaction) await utils.sendGUI(trigger, gui.create(map, "read"));
        await notifyDictDel(utils.getChannelObj(trigger), surface, utils.getUserObj(trigger), map);

        return;

    }catch(e){
        throw new Error(`read.js => delDict() \n ${e}`);
    }
}

// ユーザー設定
async function setUser(interaction, map){
    try{
        // 情報の取得
        const user_id = utils.getUserId(interaction);
        const guild_id = utils.getGuildId(interaction);
        const user_db = await db.getUserInfo(user_id);
        const guild_db = await db.getGuildInfo(guild_id);
        
        const input_speaker_uuid = utils.getArgValue(interaction, "speaker");
        const input_style_id = utils.getArgValue(interaction, "style");
        const input_pitch = utils.getArgValue(interaction, "pitch");
        const input_intonation = utils.getArgValue(interaction, "intonation");
        const input_username = utils.getArgValue(interaction, "username");
        const input_honorific = utils.getArgValue(interaction, "honorific");

        // ユーザー設定
        const ret = await read.setUser(input_speaker_uuid, input_style_id, input_pitch, input_intonation, input_username, input_honorific, user_id, user_db, guild_db, map);
        
        // 失敗の通知
        if(!ret){
            await utils.sendGUI(interaction, gui.create(map, "read_error_set_user",
                {
                    "{{__CHARACTER__}}" : `${input_speaker_uuid} (${input_style_id})`
                }
            ));

            return;
        }

        // ユーザー設定の通知
        const user_db_update = await db.getUserInfo(user_id);
        await utils.sendGUI(interaction, gui.create(map, "read_set_user",
            {
                "{{__SPEAKER_NAME__}}" : user_db_update.vv_speaker_name,
                "{{__STYLE_NAME__}}" : user_db_update.vv_style_name,
                "{{__PITCH__}}" : user_db_update.vv_pitch,
                "{{__INTONATION__}}" : user_db_update.vv_intonation,
                "{{__USERNAME__}}" : user_db_update.read_username ?? "未設定",
                "{{__HONORIFIC__}}" : user_db_update.read_honorific ?? "未設定",
                "{{__CREDIT__}}": `VOICEVOX:${user_db_update.vv_speaker_name}`
            }
        ));
        
        return;

    }catch(e){
        throw new Error(`read.js => setUser() \n ${e}`);
    }
}

// ギルド設定
async function setGuild(interaction, map){
    try{
        // 情報の取得
        const guild_id = utils.getGuildId(interaction);
        const guild_db = await db.getGuildInfo(guild_id);

        const input_speaker_uuid = utils.getArgValue(interaction, "speaker");
        const input_style_id = utils.getArgValue(interaction, "style");
        const input_speed = utils.getArgValue(interaction, "speed");
        const input_pitch = utils.getArgValue(interaction, "pitch");
        const input_intonation = utils.getArgValue(interaction, "intonation");
        const input_volume = utils.getArgValue(interaction, "volume");
        const input_override = utils.getArgValue(interaction, "override");

        // ギルド設定
        const ret = await read.setGuild(input_speaker_uuid, input_style_id, input_speed, input_pitch, input_intonation, input_volume, input_override, guild_id, guild_db, map);
        
        // 失敗の通知
        if(!ret){
            await utils.sendGUI(interaction, gui.create(map, "read_error_set_guild",
                {
                    "{{__CHARACTER__}}" : `${input_speaker_uuid} (${input_style_id})`
                }
            ));

            return;
        }

        // ギルド設定の通知
        const guild_db_update = await db.getGuildInfo(guild_id);
        await utils.sendGUI(interaction, gui.create(map, "read_select_set_guild",));
        await notifySetGuild(utils.getChannelObj(interaction), guild_db_update, utils.getUserObj(interaction), map);
        
        return;
        
    }catch(e){
        throw new Error(`read.js => setGuild() \n ${e}`);
    }
}

// ユーザー設定ページネーション
async function userPagination(interaction, map){
    try{
        // 情報の取得
        const user_id = utils.getUserId(interaction);
        const guild_id = utils.getGuildId(interaction);
        const user_db = await db.getUserInfo(user_id);
        const guild_db = await db.getGuildInfo(guild_id);
        const vv_speakers = map.get("voicevox_speakers");

        let vv_property = null;
        for(const element of map.get("read_property_json")){
            if(element.id === "VOICEVOX"){
                vv_property = element;
                break;
            }
        }
        if(!vv_property) throw new Error(`read.js => userPagination() \n not define property id : VOICEVOX`);

        // 現在のキャラクター
        const speaker_uuid = interaction?.values?.[0]?.split("@")[1]?.split("_")[0] ?? user_db.vv_speaker_uuid ?? guild_db.vv_speaker_uuid ?? vv_property.speaker_uuid;
        const speaker_idx = vv_speakers.findIndex(speaker => speaker.speaker_uuid===speaker_uuid);
        const speaker_name = vv_speakers[speaker_idx].name;
        const styles = vv_speakers[speaker_idx].styles;
        const style_id = interaction?.values?.[0].split("@")[1]?.split("_")[1] ?? user_db.vv_style_id ?? guild_db.vv_style_id ?? styles[0].id;
        const style_idx = styles.findIndex(style => (style.id===parseInt(style_id)));
        const style_name = styles[style_idx].name;

        // スピーカー選択肢のページ計算
        const speaker_menu_max_page = Math.ceil(vv_speakers.length/(discord_menu_max-2));
        const speaker_menu_now_page = Math.ceil((speaker_idx+1)/(discord_menu_max-2));
        const speaker_menu_prev_page = speaker_menu_now_page>1 ? speaker_menu_now_page-1 : speaker_menu_max_page;
        const speaker_menu_next_page = speaker_menu_now_page<speaker_menu_max_page ? speaker_menu_now_page+1 : 1;

        // スタイル選択肢のページ計算
        const style_menu_max_page = Math.ceil(styles.length/(discord_menu_max-2));
        const style_menu_now_page = Math.ceil((style_idx+1)/(discord_menu_max-2));
        const style_menu_prev_page = style_menu_now_page>1 ? style_menu_now_page-1 : style_menu_max_page;
        const style_menu_next_page = style_menu_now_page<style_menu_max_page ? style_menu_now_page+1 : 1;

        // ページの先頭スピーカー
        const prev_page_top_speaker_idx = (speaker_menu_prev_page-1)*(discord_menu_max-2);
        const next_page_top_speaker_idx = (speaker_menu_next_page-1)*(discord_menu_max-2);
        const prev_page_top_speaker_uuid = vv_speakers.at(prev_page_top_speaker_idx).speaker_uuid
        const next_page_top_speaker_uuid = vv_speakers.at(next_page_top_speaker_idx).speaker_uuid

        // ページの先頭スタイル
        const prev_page_top_style_idx = (style_menu_prev_page-1)*(discord_menu_max-2);
        const next_page_top_style_idx = (style_menu_next_page-1)*(discord_menu_max-2);
        const prev_page_top_style_id = styles.at(prev_page_top_style_idx).id
        const next_page_top_style_id = styles.at(next_page_top_style_idx).id

        // 情報の取得
        const speaker_info = (await vv.getSpeakerInfo(speaker_uuid)).data;
        const style_info = speaker_info.style_infos.find(info => info.id === parseInt(style_id));

        // メニューの更新
        const ext_map = new Map([["gui_json", [JSON.parse(JSON.stringify(map.get("gui_json").find(gui => gui.id==="read_pagination_user")))]]]);

        // 前ページ遷移スピーカーメニュー
        ext_map.get("gui_json")[0].menus[0].options.push(
            {
                "label" : "前のページへ",
                "value" : `read_pagination_user_prev@${prev_page_top_speaker_uuid}_${vv_speakers[prev_page_top_speaker_idx].styles[0].id}`,
                "description" : `${speaker_menu_prev_page}/${speaker_menu_max_page}`,
                "emoji" : "🔼"
            }
        );

        // 前ページ遷移スタイルメニュー
        ext_map.get("gui_json")[0].menus[1].options.push(
            {
                "label" : "前のページへ",
                "value" : `read_pagination_user_prev@${speaker_uuid}_${prev_page_top_style_id}`,
                "description" : `${style_menu_prev_page}/${style_menu_max_page}`,
                "emoji" : "🔼"
            }
        );

        // スピーカー選択メニュー
        for(let i=((speaker_menu_now_page-1)*(discord_menu_max-2)); i<vv_speakers.length && i<((speaker_menu_now_page-1)*(discord_menu_max-2)+(discord_menu_max-2)); i++){
            ext_map.get("gui_json")[0].menus[0].options.push(
                {
                    "label" : vv_speakers[i].name,
                    "value" : `read_pagination_user@${vv_speakers[i].speaker_uuid}_${vv_speakers[i].styles[0].id}`,
                    "description" : (i===speaker_idx) ? "▶選択中" : "▶",
                    "emoji" : (i === speaker_idx) ? "🟡" : "⚫"
                }
            )
        }

        // スタイル選択メニュー
        for(let i=((style_menu_now_page-1)*(discord_menu_max-2)); i<styles.length && i<((style_menu_now_page-1)*(discord_menu_max-2)+(discord_menu_max-2)); i++){
            ext_map.get("gui_json")[0].menus[1].options.push(
                {
                    "label" : styles[i].name,
                    "value" : `read_pagination_user@${speaker_uuid}_${styles[i].id}`,
                    "description" : (i===style_idx) ? "▶選択中" : "▶",
                    "emoji" : (i === style_idx) ? "🟡" : "⚫"
                }
            )
        }

        // 次ページ遷移スピーカーメニュー
        ext_map.get("gui_json")[0].menus[0].options.push(
            {
                "label" : "次のページへ",
                "value" : `read_pagination_user_next@${next_page_top_speaker_uuid}_${vv_speakers[next_page_top_speaker_idx].styles[0].id}`,
                "description" : `${speaker_menu_next_page}/${speaker_menu_max_page}`,
                "emoji" : "🔽"
            }
        );

        // 次ページ遷移スタイルメニュー
        ext_map.get("gui_json")[0].menus[1].options.push(
            {
                "label" : "次のページへ",
                "value" : `read_pagination_user_next@${speaker_uuid}_${next_page_top_style_id}`,
                "description" : `${style_menu_next_page}/${style_menu_max_page}`,
                "emoji" : "🔽"
            }
        );

        // スピーカーページの送信
        await utils.sendGUI(interaction, gui.create(ext_map, "read_pagination_user",
            {
                "{{__SPEAKER_NAME__}}" : speaker_name,
                "{{__STYLE_NAME__}}" : style_name,
                "{{__POLICY_URL__}}" : speaker_info.policy.match(/(https?:\/\/[\w\-\.\/\?\,\#\:\u3000-\u30FE\u4E00-\u9FA0\uFF01-\uFFE3]+)/)[0],
                "{{__ICON_NAME__}}" : `icon.jpg`,
                "{{__ICON_BASE64__}}" : style_info.icon,
                "{{__VOICE_SAMPLE_NAME__}}" : `${speaker_name}(${style_name})のサンプル音声.mp3`,
                "{{__VOICE_SAMPLE_BASE64__}}" : style_info.voice_samples[0],
                "{{__SPEAKER_UUID__}}" : speaker_uuid,
                "{{__STYLE_ID__}}" : style_id
            }
        ));
        ext_map.clear();
        
        return;

    }catch(e){
        throw new Error(`read.js => userPagination() \n ${e}`);
    }
}

// ギルド設定ページネーション
async function guildPagination(interaction, map){
    try{
        // 情報の取得
        const guild_id = utils.getGuildId(interaction);
        const guild_db = await db.getGuildInfo(guild_id);
        const vv_speakers = map.get("voicevox_speakers");

        let vv_property = null;
        for(const element of map.get("read_property_json")){
            if(element.id === "VOICEVOX"){
                vv_property = element;
                break;
            }
        }
        if(!vv_property) throw new Error(`read.js => guildPagination() \n not define property id : VOICEVOX`);

        // 現在のキャラクター
        const speaker_uuid = interaction?.values?.[0]?.split("@")[1]?.split("_")[0] ?? guild_db.vv_speaker_uuid ?? vv_property.speaker_uuid;
        const speaker_idx = vv_speakers.findIndex(speaker => speaker.speaker_uuid===speaker_uuid);
        const speaker_name = vv_speakers[speaker_idx].name;
        const styles = vv_speakers[speaker_idx].styles;
        const style_id = interaction?.values?.[0].split("@")[1]?.split("_")[1] ?? guild_db.vv_style_id ?? styles[0].id;
        const style_idx = styles.findIndex(style => (style.id===parseInt(style_id)));
        const style_name = styles[style_idx].name;

        // スピーカー選択肢のページ計算
        const speaker_menu_max_page = Math.ceil(vv_speakers.length/(discord_menu_max-2));
        const speaker_menu_now_page = Math.ceil((speaker_idx+1)/(discord_menu_max-2));
        const speaker_menu_prev_page = speaker_menu_now_page>1 ? speaker_menu_now_page-1 : speaker_menu_max_page;
        const speaker_menu_next_page = speaker_menu_now_page<speaker_menu_max_page ? speaker_menu_now_page+1 : 1;

        // スタイル選択肢のページ計算
        const style_menu_max_page = Math.ceil(styles.length/(discord_menu_max-2));
        const style_menu_now_page = Math.ceil((style_idx+1)/(discord_menu_max-2));
        const style_menu_prev_page = style_menu_now_page>1 ? style_menu_now_page-1 : style_menu_max_page;
        const style_menu_next_page = style_menu_now_page<style_menu_max_page ? style_menu_now_page+1 : 1;

        // ページの先頭スピーカー
        const prev_page_top_speaker_idx = (speaker_menu_prev_page-1)*(discord_menu_max-2);
        const next_page_top_speaker_idx = (speaker_menu_next_page-1)*(discord_menu_max-2);
        const prev_page_top_speaker_uuid = vv_speakers.at(prev_page_top_speaker_idx).speaker_uuid
        const next_page_top_speaker_uuid = vv_speakers.at(next_page_top_speaker_idx).speaker_uuid

        // ページの先頭スタイル
        const prev_page_top_style_idx = (style_menu_prev_page-1)*(discord_menu_max-2);
        const next_page_top_style_idx = (style_menu_next_page-1)*(discord_menu_max-2);
        const prev_page_top_style_id = styles.at(prev_page_top_style_idx).id
        const next_page_top_style_id = styles.at(next_page_top_style_idx).id

        // 情報の取得
        const speaker_info = (await vv.getSpeakerInfo(speaker_uuid)).data;
        const style_info = speaker_info.style_infos.find(info => info.id === parseInt(style_id));

        // メニューの更新
        const ext_map = new Map([["gui_json", [JSON.parse(JSON.stringify(map.get("gui_json").find(gui => gui.id==="read_pagination_guild")))]]]);

        // 前ページ遷移スピーカーメニュー
        ext_map.get("gui_json")[0].menus[0].options.push(
            {
                "label" : "前のページへ",
                "value" : `read_pagination_guild_prev@${prev_page_top_speaker_uuid}_${vv_speakers[prev_page_top_speaker_idx].styles[0].id}`,
                "description" : `${speaker_menu_prev_page}/${speaker_menu_max_page}`,
                "emoji" : "🔼"
            }
        );

        // 前ページ遷移スタイルメニュー
        ext_map.get("gui_json")[0].menus[1].options.push(
            {
                "label" : "前のページへ",
                "value" : `read_pagination_guild_prev@${speaker_uuid}_${prev_page_top_style_id}`,
                "description" : `${style_menu_prev_page}/${style_menu_max_page}`,
                "emoji" : "🔼"
            }
        );

        // スピーカー選択メニュー
        for(let i=((speaker_menu_now_page-1)*(discord_menu_max-2)); i<vv_speakers.length && i<((speaker_menu_now_page-1)*(discord_menu_max-2)+(discord_menu_max-2)); i++){
            ext_map.get("gui_json")[0].menus[0].options.push(
                {
                    "label" : vv_speakers[i].name,
                    "value" : `read_pagination_guild@${vv_speakers[i].speaker_uuid}_${vv_speakers[i].styles[0].id}`,
                    "description" : (i===speaker_idx) ? "▶選択中" : "▶",
                    "emoji" : (i === speaker_idx) ? "🟡" : "⚫"
                }
            )
        }

        // スタイル選択メニュー
        for(let i=((style_menu_now_page-1)*(discord_menu_max-2)); i<styles.length && i<((style_menu_now_page-1)*(discord_menu_max-2)+(discord_menu_max-2)); i++){
            ext_map.get("gui_json")[0].menus[1].options.push(
                {
                    "label" : styles[i].name,
                    "value" : `read_pagination_guild@${speaker_uuid}_${styles[i].id}`,
                    "description" : (i===style_idx) ? "▶選択中" : "▶",
                    "emoji" : (i === style_idx) ? "🟡" : "⚫"
                }
            )
        }

        // 次ページ遷移スピーカーメニュー
        ext_map.get("gui_json")[0].menus[0].options.push(
            {
                "label" : "次のページへ",
                "value" : `read_pagination_guild_next@${next_page_top_speaker_uuid}_${vv_speakers[next_page_top_speaker_idx].styles[0].id}`,
                "description" : `${speaker_menu_next_page}/${speaker_menu_max_page}`,
                "emoji" : "🔽"
            }
        );

        // 次ページ遷移スタイルメニュー
        ext_map.get("gui_json")[0].menus[1].options.push(
            {
                "label" : "次のページへ",
                "value" : `read_pagination_guild_next@${speaker_uuid}_${next_page_top_style_id}`,
                "description" : `${style_menu_next_page}/${style_menu_max_page}`,
                "emoji" : "🔽"
            }
        );

        // スピーカーページの送信
        await utils.sendGUI(interaction, gui.create(ext_map, "read_pagination_guild",
            {
                "{{__SPEAKER_NAME__}}" : speaker_name,
                "{{__STYLE_NAME__}}" : style_name,
                "{{__POLICY_URL__}}" : speaker_info.policy.match(/(https?:\/\/[\w\-\.\/\?\,\#\:\u3000-\u30FE\u4E00-\u9FA0\uFF01-\uFFE3]+)/)[0],
                "{{__ICON_NAME__}}" : `icon.jpg`,
                "{{__ICON_BASE64__}}" : style_info.icon,
                "{{__VOICE_SAMPLE_NAME__}}" : `${speaker_name}(${style_name})のサンプル音声.mp3`,
                "{{__VOICE_SAMPLE_BASE64__}}" : style_info.voice_samples[0],
                "{{__SPEAKER_UUID__}}" : speaker_uuid,
                "{{__STYLE_ID__}}" : style_id
            }
        ));
        ext_map.clear();
        
        return;

    }catch(e){
        throw new Error(`read.js => guildPagination() \n ${e}`);
    }
}

// スピーカー選択肢のセット
async function setChoicesSpeaker(interaction, map){
    try{
        const vv_speakers = map.get("voicevox_speakers");
        const focus_opt = interaction.options.getFocused(true);

        // 一致するspeakerの取得
        const choices = vv_speakers?.filter(speaker => speaker.name.includes(focus_opt.value)) ?? [];

        // 一致するspeakerがない場合はランダムを追加
        if(!choices.length) choices.push({name : "ランダム", speaker_uuid : `${vv_speakers[Math.floor(Math.random()*vv_speakers.length)].speaker_uuid}`});

        // 選択肢の表示
        await interaction.respond((choices.slice(0, discord_menu_max)).map(choice => ({name : choice.name, value : choice.speaker_uuid})));

        return;

    }catch(e){
        throw new Error(`read.js => setChoicesSpeaker() \n ${e}`);
    }
}

// スタイル選択肢のセット
async function setChoicesStyle(interaction, map){
    try{
        const vv_speakers = map.get("voicevox_speakers");
        const focus_opt = interaction.options.getFocused(true);

        const system_id = utils.getSystemId(interaction);
        const user_db = await db.getUserInfo(utils.getUserId(interaction));
        const guild_db = await db.getGuildInfo(utils.getGuildId(interaction));

        // 既定スピーカーの取得
        let default_speaker = interaction.options.getString("speaker") ?? null;
        if(!default_speaker && system_id === "read_set_user") default_speaker = user_db.vv_speaker_uuid ?? null;
        if(!default_speaker && system_id === "read_set_guild") default_speaker = guild_db.vv_speaker_uuid ?? null;

        // 一致するstyleの取得
        const focus_speaker_info = vv_speakers.find(speaker => speaker.speaker_uuid === default_speaker);
        const choices = focus_speaker_info?.styles?.filter(style => style.name.includes(focus_opt.value)) ?? [];

        // 一致するstyleがない場合はランダムを追加
        if(!choices?.length) choices.push({name : "ランダム", id : focus_speaker_info.styles[Math.floor(Math.random()*focus_speaker_info.styles.length)].id});

        // 選択肢の表示
        await interaction.respond((choices.slice(0, discord_menu_max)).map(choice => ({name : choice.name, value : `${choice.id}`})));

        return;

    }catch(e){
        throw new Error(`read.js => setChoicesStyle() \n ${e}`);
    }
}

// 読み上げ自動終了
async function autoEnd(old_state, new_state, map){
    try{
        // 変更前情報が存在しない場合は終了
        if(!old_state) return;

        // 接続切断
        const text_channels = await read.disconnect(old_state.channel, map);

        // 読み上げ自動終了の通知
        await utils.sendGUI(text_channels.at(0), gui.create(map, utils.getSystemId(old_state),
            {
                "{{__OLD_VOICE_CHANNEL__}}" : old_state.channel
            }
        ));

        return;
        
    }catch(e){
        throw new Error(`read.js => autoEnd() \n ${e}`);
    }
}

// 読み上げキック
async function manualKick(old_state, new_state, map){
    try{
        // 変更前情報が存在しない場合は終了
        if(!old_state) return;

        // 接続切断
        const text_channels = await read.disconnect(old_state.channel, map);

        // 読み上げキックの通知
        await utils.sendGUI(text_channels.at(0), gui.create(map, utils.getSystemId(old_state),
            {
                "{{__OLD_VOICE_CHANNEL__}}" : old_state.channel
            }
        ));

        return;

    }catch(e){
        throw new Error(`read.js => manualKick() \n ${e}`);
    }
}

// 読み上げ移動
async function manualMove(old_state, new_state, map){
    try{
        // 変更前後情報が存在しない場合は終了
        if(!old_state || !new_state) return;

        // 再接続
        const text_channels = await read.reconnect(old_state.channel, new_state.channel, map);

        // 権限不足でキック
        if(!text_channels){
            await manualKick(old_state, new_state, map);
            return;
        }

        // 読み上げ移動の通知
        await utils.sendGUI(text_channels.at(0), gui.create(map, utils.getSystemId(old_state),
            {
                "{{__OLD_VOICE_CHANNEL__}}" : old_state.channel,
                "{{__NEW_VOICE_CHANNEL__}}" : new_state.channel
            }
        ));

        return;

    }catch(e){
        throw new Error(`read.js => manualMove() \n ${e}`);
    }
}

// 読み上げコマンド実行
async function execute(trigger, map){
    try{
        const system_id = utils.getSystemId(trigger);

        // モーダルの送信
        if(system_id.startsWith("read_modal")){
            await utils.sendModal(trigger, gui.create(map, system_id));
            await utils.sendGUI(trigger, gui.create(map, "read"));
            return;
        }

        // 延期の送信
        if(utils.isInteraction(trigger)){
            await utils.sendDefer(trigger);
        }

        // 読み上げ
        if(system_id === "read_playback"){
            await playback(trigger, map);
            return;
        }

        // 開始コマンド
        if(system_id === "read_start"){
            await start(trigger, map);
            return;
        }

        // 終了コマンド
        if(system_id === "read_end"){
            await end(trigger, map);
            return;
        }

        // 辞書確認コマンド
        if(system_id === "read_dict_check"){
            await checkDict(trigger, map);
            return;
        }

        // 辞書追加コマンド
        if(system_id === "read_dict_add"){
            await addDict(trigger, map);
            return;
        }
        
        // 辞書削除コマンド
        if(system_id === "read_dict_del"){
            await delDict(trigger, map);
            return;
        }

        // ユーザー設定コマンド
        if(system_id.startsWith("read_set_user")){
            await setUser(trigger, map);
            return;
        }

        // ギルド設定コマンド
        if(system_id.startsWith("read_set_guild")){
            await setGuild(trigger, map);
            return;
        }
        
        // ユーザー設定ページネーション
        if(system_id.startsWith("read_pagination_user")){
            await userPagination(trigger, map);
            return;
        }

        // ギルド設定ページネーション
        if(system_id.startsWith("read_pagination_guild")){
            await guildPagination(trigger, map);
            return;
        }

        // GUI送信
        await utils.sendGUI(trigger, gui.create(map, system_id));

        return;
    }catch(e){
        throw new Error(`read.js => execute() \n ${e}`);
    }
}

// コマンドの補助
async function autoComplete(interaction, map){
    try{
        const focus_opt = interaction.options.getFocused(true);

        // speakerオプションの補助
        if(focus_opt.name === "speaker"){
            await setChoicesSpeaker(interaction, map);
            return;
        }

        // styleオプションの補助
        if(focus_opt.name === "style"){
            await setChoicesStyle(interaction, map);
            return;
        }
    }catch(e){
        throw new Error(`read.js => autoComplete() \n ${e}`);
    }

    throw new Error(`read.js => autoComplete() \n not define option`);
}

// ボイスチャンネルの監視
async function voiceState(old_state, new_state, map){
    try{
        const system_id = utils.getSystemId(old_state);

        // 読み上げ自動終了
        if(system_id === "read_voice_auto_end"){
            await autoEnd(old_state, new_state, map);
            return;
        }

        // 読み上げキック終了
        if(system_id === "read_voice_manual_kick"){
            await manualKick(old_state, new_state, map);
            return;
        }

        // 読み上げ移動変更
        if(system_id === "read_voice_manual_move"){
            await manualMove(old_state, new_state, map);
            return;
        }

    }catch(e){
        throw new Error(`read.js => voiceState() \n ${e}`);
    }
    
    throw new Error(`read.js => voiceState() \n not define system id : ${utils.getSystemId(old_state)}`);
}