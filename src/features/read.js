/*****************
    read.js
    スニャイヴ
    2026/12/02
*****************/

module.exports = {
    format : format,
    audioQuery : audioQuery,
    synthesis : synthesis,
    playback : playback,
    checkStart : checkStart,
    checkEnd : checkEnd,
    start : start,
    end : end,
    getDict : getDict,
    addDict : addDict,
    delDict : delDict,
    setUser : setUser,
    setGuild : setGuild,
    disconnect : disconnect,
    reconnect : reconnect
}

const {ChannelType, PermissionFlagsBits} = require('discord.js');
const {createAudioPlayer, createAudioResource, AudioPlayerStatus, StreamType} = require('@discordjs/voice');
const {Readable} = require("stream");

const db = require('../core/db');
const utils = require('../core/utils');
const vc = require('../core/vc');
const vv = require('../integrations/voicevox');

// テキスト整形
function format(text, channel_id, user_id, username, honorific, timestamp, map){
    try{
        // プロパティの取得
        let format_property = null;
        for(const element of map.get("read_property_json")){
            if(element.id === "format"){
                format_property = element;
                break;
            }
        }
        if(!format_property) throw new Error(`read.js => format() \n not define property id : format`);

        // 置換
        text = text.replace(/(https?|ftp)(:\/\/[\w\/:%#\$&\?\(\)~\.=\+\-]+)/g, "URL省略");  //URL
        text = text.replace(/```([\s\S]+?)```/g, "");                                       //コートブロック
        text = text.replace(/~~([\s\S]+?)~~/g, "");                                         //打消し線
        text = text.replace(/\|\|([\s\S]+?)\|\|/g, "、");                                   //スポイラー
        text = text.replace(/:([\s\S]+?):/g, "$1");                                         //絵文字
        text = text.replace(/www+/g, "www");                                                //芝
        text = text.replace(/～/g, "ー");                                                   //チルダ
        text = text.trim();

        // ユーザー名を結合
        const prev_info = map.get(`read_previous_info_${channel_id}`);
        const read_name = (!prev_info || prev_info.user_id !== user_id || timestamp-(prev_info.timestamp ?? 0) > format_property.split_time);
        if(read_name) text = `${username}${honorific ?? format_property.honorific}${text}`;

        // 文字数制限
        const max = format_property.max;
        const omit = format_property.omit;
        if(text.length > max+omit.length) text = `${text.substring(0, max)}${omit}`;

        // ログの保存
        map.set(`read_previous_info_${channel_id}`,
            {
                user_id: user_id,
                timestamp: timestamp
            }
        );

        return text;

    }catch(e){
        throw new Error(`read.js => format() \n ${e}`);
    };
}

// 音声クエリ
async function audioQuery(text, guild_id, user_db, guild_db, map){
    try{
        // チェーンの取得
        const chain = map.get("vv_chain_dictionary") ?? Promise.resolve();
        const chain_next = chain.then(async () => {

            // プロパティの取得
            let vv_property = null;
            for(const element of map.get("read_property_json")){
                if(element.id === "VOICEVOX"){
                    vv_property = element;
                    break;
                }
            }
            if(!vv_property) throw new Error(`read.js => audioQuery() \n not define property id : VOICEVOX`);

            // 辞書の置換
            if(map.get("vv_dictionary_id") !== guild_id){
                await vv.postImportUserDict(guild_db.vv_dict ?? {});
                map.set("vv_dictionary_id", guild_id);
            }

            // パラメータの置換
            if(guild_db.read_override){
                user_db.vv_style_id = null;
                user_db.vv_pitch = null;
                user_db.vv_intonation = null;
            }

            // クエリ作成
            const query = await vv.postAudioQuery(text, user_db.vv_style_id ?? guild_db.vv_style_id ?? vv_property.style_id);
            query.data.pitchScale = user_db.vv_pitch ?? guild_db.vv_pitch ?? vv_property.pitch;
            query.data.intonationScale = user_db.vv_intonation ?? guild_db.vv_intonation ?? vv_property.intonation;
            query.data.speedScale = guild_db.vv_speed ?? vv_property.speed;
            query.data.volumeScale = guild_db.vv_volume ?? vv_property.volume;

            return query;
        });

        // チェーンの更新
        map.set("vv_chain_dictionary", chain_next.catch(() => {}));
        
        return await chain_next.catch((e) => {throw new Error(`read.js => audioQuery() => chain_next.catch() \n ${e}`)});

    }catch(e){
        throw new Error(`read.js => audioQuery() \n ${e}`);
    }
}

// 音声合成
async function synthesis(query, guild_id, user_db, guild_db, map){
    try{
        // チェーンの取得
        const chain = map.get(`vv_chain_${guild_id}`) ?? Promise.resolve();
        const chain_next = chain.then(async () => {
            
            // プロパティの取得
            let vv_property = null;
            for(const element of map.get("read_property_json")){
                if(element.id === "VOICEVOX"){
                    vv_property = element;
                    break;
                }
            }
            if(!vv_property) throw new Error(`read.js => synthesis() \n not define property id : VOICEVOX`);

            // 音声合成
            const wav = (await vv.postSynthesis(query, user_db.vv_style_id ?? guild_db.vv_style_id ?? vv_property.style_id))?.data ?? null;

            return wav;
        });

        map.set(`vv_chain_${guild_id}`, chain_next.catch(() => {}));
        
        return await chain_next.catch((e) => {throw new Error(`read.js => synthesis() => chain_next.catch() \n ${e}`)});

    }catch(e){
        throw new Error(`read.js => synthesis() \n ${e}`);
    }
}

// 再生
function playback(read_channel_id, map){
    try{
        // 再生プレイヤーの取得
        const player = map.get(`read_subscribe_${read_channel_id}`)?.player;
        if(!player) return;
        if(player.state.status !== AudioPlayerStatus.Idle) return;

        // 再生キューの取得
        const queue = map.get(`read_queue_${read_channel_id}`) ?? [];
        const wav = queue.shift();
        if(!wav) return;
        map.set(`read_queue_${read_channel_id}`, queue);

        // 再生
        const stream = new Readable();
        stream.push(wav);
        stream.push(null);
        player.play(createAudioResource(stream, {inputType: StreamType.Arbitrary}));

        return;

    }catch(e){
        throw new Error(`read.js => playback() \n ${e}`);
    }
}

// 読み上げ開始要件の確認
function checkStart(text_channel, old_voice_channel_id, new_voice_channel){
    if(!(text_channel.type === ChannelType.GuildText || text_channel.type === ChannelType.GuildVoice)) return "not_text_channel";
    if(text_channel.type === ChannelType.GuildText && !text_channel.members.find((member) => member.id === process.env.BOT_ID)) return "bot_not_member";
    if(!new_voice_channel) return "not_in_voice";
    if(!(new_voice_channel.joinable && new_voice_channel.speakable)) return "no_permission";
    if(old_voice_channel_id && old_voice_channel_id === new_voice_channel.id) return "already_reading";
    return null;
}

// 読み上げ終了要件の確認
function checkEnd(old_voice_channel_id, new_voice_channel){
    if(!old_voice_channel_id) return "not_reading";
    if(!new_voice_channel) return "not_in_voice";
    if(old_voice_channel_id !== new_voice_channel.id) return "other_voice";
    return null;
}

// 読み上げ開始
async function start(text_channel, old_voice_channel_id, new_voice_channel, map){
    try{
        // 読み上げ開始要件の確認
        if(checkStart(text_channel, old_voice_channel_id, new_voice_channel)) return false;

        // VC接続
        if(!map.get(`read_subscribe_${new_voice_channel.id}`)){
            const connect_voice_channel = await vc.connect(new_voice_channel);
            const player = createAudioPlayer();
            player.on(AudioPlayerStatus.Idle, () => playback(new_voice_channel.id, map));
            map.set(`read_subscribe_${new_voice_channel.id}`, connect_voice_channel.subscribe(player));
        }

        // 読み上げチャンネルの追加
        map.set(`read_channel_${text_channel.id}`, new_voice_channel.id);

        return true;

    }catch(e){
        throw new Error(`read.js => start() \n ${e}`);
    }
}

// 読み上げ終了
async function end(text_channel, old_voice_channel_id, new_voice_channel, map){
    try{
        // 読み上げ終了要件の確認
        if(checkEnd(old_voice_channel_id, new_voice_channel)) return false;

        // 読み上げチャンネルの削除
        map.delete(`read_channel_${text_channel.id}`);

        // 読み上げを行っているチャンネルがなくなったら切断
        const guild = utils.getGuildObj(text_channel);
        const other_channel = guild.channels.cache.find((channel) => map.get(`read_channel_${channel.id}`));
        if(!other_channel){
            map.get(`read_subscribe_${old_voice_channel_id}`)?.connection?.destroy();
            map.delete(`read_subscribe_${old_voice_channel_id}`);
            map.delete(`read_queue_${old_voice_channel_id}`);
            map.delete(`vv_chain_${guild.id}`);
        }
        
        return true;

    }catch(e){
        throw new Error(`read.js => end() \n ${e}`);
    }
}

// 辞書取得
function getDict(guild_db){
    try{
        const dictionary = Object.values(guild_db.vv_dict ?? {}).map((entry) =>({surface : entry.surface, pronunciation : entry.pronunciation})).sort((a, b) => a.surface.localeCompare(b.surface, "ja"));
        
        return dictionary;

    }catch(e){
        throw new Error(`read.js => getDict() \n ${e}`);
    }
}

// 辞書追加
async function addDict(surface, pronunciation, accent, priority, guild_id, guild_db, map){
    try{
        const dictionary = guild_db.vv_dict ?? {};

        // プロパティの取得
        let dictionary_property = null;
        for(const element of map.get("read_property_json")){
            if(element.id === "dictionary"){
                dictionary_property = element;
                break;
            }
        }
        if(!dictionary_property) throw new Error(`read.js => addDict() \n not define property id : dictionary`);

        // 辞書追加要件の確認
        if(surface.length > dictionary_property.surface_max) return false;
        if(pronunciation.length > dictionary_property.pronunciation_max) return false;

        // チェーンの取得
        const chain = map.get("vv_chain_dictionary") ?? Promise.resolve();
        const chain_next = chain.then(async () => {
            
            // 辞書の置換
            if(map.get("vv_dictionary_id") !== guild_id){
                await vv.postImportUserDict(dictionary);
                map.set("vv_dictionary_id", guild_id);
            }

            // 整形
            const query = await vv.postAudioQuery(pronunciation, 0);
            surface = surface.replace(/[A-Za-z0-9]/g, str => String.fromCharCode(str.charCodeAt(0)+0xFEE0));
            pronunciation = query.data.kana.replace(/[^ァ-ヴー]/g, "");
            accent = !Number.isNaN(accent) ? Math.min(Math.max(accent, dictionary_property.accent_min), query.data.accent_phrases[0].moras.length-1) : dictionary_property.accent_min;
            priority = !Number.isNaN(priority) ? Math.min(Math.max(priority, dictionary_property.priority_min), dictionary_property.priority_max) : dictionary_property.priority_max;

            // 辞書検索
            let uuid_exist = null;
            for(const [uuid, entry] of Object.entries(dictionary)){
                if(entry.surface === surface){
                    uuid_exist = uuid;
                    break;
                }
            }

            // 辞書のアップデート
            if(uuid_exist) await vv.putUserDictWord(uuid_exist, surface, pronunciation, accent, priority);
            if(!uuid_exist) await vv.postUserDictWord(surface, pronunciation, accent, priority);
            guild_db.vv_dict = (await vv.getUserDict()).data;

            return;
        });

        // チェーンの更新
        map.set("vv_chain_dictionary", chain_next.catch(() => {}));
        await chain_next.catch((e) => {throw new Error(`read.js => addDict() => chain_next.catch() \n ${e}`)});
        
        // サーバー情報の保存
        await db.setGuildInfo(guild_id, guild_db);

        return true;

    }catch(e){
        throw new Error(`read.js => addDict() \n ${e}`);
    }
}

// 辞書削除
async function delDict(surface, guild_id, guild_db, map){
    try{
        const dictionary = guild_db.vv_dict ?? {};
        surface = surface.trim().replace(/[A-Za-z0-9]/g, str => String.fromCharCode(str.charCodeAt(0)+0xFEE0));
        
        // 辞書削除要件の確認
        let uuid_exist = null;
        for(const [uuid, entry] of Object.entries(dictionary)){
            if(entry.surface === surface){
                uuid_exist = uuid;
                break;
            }
        }
        if(!uuid_exist) return false;

        // チェーンの取得
        const chain = map.get("vv_chain_dictionary") ?? Promise.resolve();
        const chain_next = chain.then(async () => {
            
            // 辞書の置換
            if(map.get("vv_dictionary_id") !== guild_id){
                await vv.postImportUserDict(dictionary);
                map.set("vv_dictionary_id", guild_id);
            }
            
            // 単語の削除
            await vv.deleteUserDictWord(uuid_exist);

            // 更新された辞書の取得
            guild_db.vv_dict = (await vv.getUserDict()).data;

            return;
        });

        map.set("vv_chain_dictionary", chain_next.catch(() => {}));
        await chain_next.catch((e) => {throw new Error(`read.js => delDict() => chain_next.catch() \n ${e}`)});

        // サーバー情報の保存
        await db.setGuildInfo(guild_id, guild_db);

        return true;

    }catch(e){
        throw new Error(`read.js => delDict() \n ${e}`);
    }
}

// ユーザー設定
async function setUser(speaker_uuid, style_id, pitch, intonation, username, honorific, user_id, user_db, guild_db, map){
    try{
        const vv_speakers = map.get("voicevox_speakers");

        // プロパティの取得
        let vv_property = null;
        for(const element of map.get("read_property_json")){
            if(element.id === "VOICEVOX"){
                vv_property = element;
                break;
            }
        }
        if(!vv_property) throw new Error(`read.js => setUser() \n not define property id : VOICEVOX`);

        // スピーカー設定
        let vv_speaker_uuid = user_db.vv_speaker_uuid ?? guild_db.vv_speaker_uuid ?? vv_property.speaker_uuid;
        let vv_speaker_info = vv_speakers.find(speaker => speaker.speaker_uuid === vv_speaker_uuid);
        if(speaker_uuid){
            vv_speaker_info = vv_speakers.find(speaker => speaker.speaker_uuid === speaker_uuid);
            if(!vv_speaker_info) return false;
        }

        // スタイル設定
        let vv_style_id = user_db.vv_style_id ?? guild_db.vv_style_id ?? vv_property.style_id;
        let vv_style_info = vv_speaker_info.styles.find(style => style.id === vv_style_id) ?? vv_speaker_info.styles[0];
        if(style_id != null){
            vv_style_info = vv_speaker_info.styles.find(style => style.id === parseInt(style_id));
            if(!vv_style_info) return false;
        }
        
        // ピッチ設定
        let vv_pitch = user_db.vv_pitch ?? guild_db.vv_pitch ?? vv_property.pitch;
        if(!Number.isNaN(parseFloat(pitch))){
            vv_pitch = parseFloat(pitch);
            vv_pitch = Math.min(Math.max(vv_pitch, vv_property.pitch_min), vv_property.pitch_max);
        }
        
        // イントネーション設定
        let vv_intonation = user_db.vv_intonation ?? guild_db.vv_intonation ?? vv_property.intonation;
        if(!Number.isNaN(parseFloat(intonation))){
            vv_intonation = parseFloat(intonation);
            vv_intonation = Math.min(Math.max(vv_intonation, vv_property.intonation_min), vv_property.intonation_max);
        }
        
        // ユーザ名設定
        let read_username = user_db.read_username ?? undefined;
        if(username){
            read_username = username.trim();
            if(read_username === "") read_username = undefined;
        }
        
        // 敬称設定
        let read_honorific = user_db.read_honorific ?? undefined;
        if(honorific){
            read_honorific = honorific.trim();
            if(read_honorific === "") read_honorific = undefined;
        }
        
        // 設定の保存
        user_db.vv_speaker_name = vv_speaker_info.name;
        user_db.vv_speaker_uuid = vv_speaker_info.speaker_uuid;
        user_db.vv_style_name = vv_style_info.name;
        user_db.vv_style_id = vv_style_info.id;
        user_db.vv_pitch = vv_pitch;
        user_db.vv_intonation = vv_intonation;
        user_db.read_username = read_username;
        user_db.read_honorific = read_honorific;
        await db.setUserInfo(user_id, user_db);
        
        return true;

    }catch(e){
        throw new Error(`read.js => setUser() \n ${e}`);
    }
}

// ギルド設定
async function setGuild(speaker_uuid, style_id, speed, pitch, intonation, volume, override, guild_id, guild_db, map){
    try{
        const vv_speakers = map.get("voicevox_speakers");

        // プロパティの取得
        let vv_property = null;
        for(const element of map.get("read_property_json")){
            if(element.id === "VOICEVOX"){
                vv_property = element;
                break;
            }
        }
        if(!vv_property) throw new Error(`read.js => setGuild() \n not define property id : VOICEVOX`);

        // スピーカー設定
        let vv_speaker_uuid = guild_db.vv_speaker_uuid ?? vv_property.speaker_uuid;
        let vv_speaker_info = vv_speakers.find(speaker => speaker.speaker_uuid === vv_speaker_uuid);
        if(speaker_uuid){
            vv_speaker_info = vv_speakers.find(speaker => speaker.speaker_uuid === speaker_uuid);
            if(!vv_speaker_info) return false;
        }

        // スタイル設定
        let vv_style_id = guild_db.vv_style_id ?? vv_property.style_id;
        let vv_style_info = vv_speaker_info.styles.find(style => style.id === vv_style_id) ?? vv_speaker_info.styles[0];;
        if(style_id != null){
            vv_style_info = vv_speaker_info.styles.find(style => style.id === parseInt(style_id));
            if(!vv_style_info) return false;
        }

        // スピード設定
        let vv_speed = guild_db.vv_speed ?? vv_property.speed;
        if(!Number.isNaN(parseFloat(speed))){
            vv_speed = parseFloat(speed);
            vv_speed = Math.min(Math.max(vv_speed, vv_property.speed_min), vv_property.speed_max);
        }

        // ピッチ設定
        let vv_pitch = guild_db.vv_pitch ?? vv_property.pitch;
        if(!Number.isNaN(parseFloat(pitch))){
            vv_pitch = parseFloat(pitch);
            vv_pitch = Math.min(Math.max(vv_pitch, vv_property.pitch_min), vv_property.pitch_max);
        }

        // イントネーション設定
        let vv_intonation = guild_db.vv_intonation ?? vv_property.intonation;
        if(!Number.isNaN(parseFloat(intonation))){
            vv_intonation = parseFloat(intonation);
            vv_intonation = Math.min(Math.max(vv_intonation, vv_property.intonation_min), vv_property.intonation_max);
        }

        // ボリューム設定
        let vv_volume = guild_db.vv_volume ?? vv_property.volume;
        if(!Number.isNaN(parseFloat(volume))){
            vv_volume = parseFloat(volume);
            vv_volume = Math.min(Math.max(vv_volume, vv_property.volume_min), vv_property.volume_max);
        }

        // オーバーライド設定
        let read_override = guild_db.read_override ?? undefined;
        if(override != null){
            const normalized = String(override).trim().toLowerCase();
            read_override = {true : true, false : false }[normalized] ?? read_override;
        }

        // 設定の保存
        guild_db.vv_speaker_name = vv_speaker_info.name;
        guild_db.vv_speaker_uuid = vv_speaker_info.speaker_uuid;
        guild_db.vv_style_name = vv_style_info.name;
        guild_db.vv_style_id = vv_style_info.id;
        guild_db.vv_speed = vv_speed;
        guild_db.vv_pitch = vv_pitch;
        guild_db.vv_intonation = vv_intonation;
        guild_db.vv_volume = vv_volume;
        guild_db.read_override = read_override;
        await db.setGuildInfo(guild_id, guild_db);
        
        return true;

    }catch(e){
        throw new Error(`read.js => setGuild() \n ${e}`);
    }
}

// 接続切断
async function disconnect(voice_channel, map){
    try{
        // ギルドの取得
        const guild = utils.getGuildObj(voice_channel);

        // 残っている読み上げを解決
        map.set(`vv_chain_${guild.id}`, Promise.resolve());

        // 連携しているテキストチャンネルをすべて破棄
        const text_channels = guild.channels.cache.filter((channel) => map.get(`read_channel_${channel.id}`));
        text_channels.forEach((channel) => map.delete(`read_channel_${channel.id}`));

        // 接続の再破棄
        map.get(`read_subscribe_${voice_channel.id}`)?.connection?.destroy();
        map.delete(`read_subscribe_${voice_channel.id}`);
        map.delete(`read_queue_${voice_channel.id}`);

        return text_channels;
        
    }catch(e){
        throw new Error(`read.js => disconnect() \n ${e}`);
    }
}

// 再接続
async function reconnect(old_voice_channel, new_voice_channel, map){
    try{
        // ギルドの取得
        const guild = utils.getGuildObj(old_voice_channel);

        // 残っている読み上げを解決
        map.set(`vv_chain_${guild.id}`, Promise.resolve());

        // 移動先権限の確認
        const permission = new_voice_channel.permissionsFor(guild.members.me);
        if(!permission.has(PermissionFlagsBits.Connect) || !permission.has(PermissionFlagsBits.Speak)){
            return false;
        }

        // 連携しているテキストチャンネルをすべて更新
        const text_channels = guild.channels.cache.filter((channel) => map.get(`read_channel_${channel.id}`));
        text_channels.forEach((channel) => map.set(`read_channel_${channel.id}`, new_voice_channel.id));

        // 接続の更新
        const connect_voice_channel = await vc.connect(new_voice_channel);
        const player = createAudioPlayer();
        player.on(AudioPlayerStatus.Idle, () => playback(new_voice_channel.id, map));
        map.set(`read_subscribe_${new_voice_channel.id}`, connect_voice_channel.subscribe(player));
        map.delete(`read_subscribe_${old_voice_channel.id}`);

        // キューの引継ぎ
        const queue = map.get(`read_queue_${old_voice_channel.id}`);
        if(queue) map.set(`read_queue_${new_voice_channel.id}`, queue);
        map.delete(`read_queue_${old_voice_channel.id}`);

        return text_channels;

    }catch(e){
        throw new Error(`read.js => reconnect() \n ${e}`);
    }
}