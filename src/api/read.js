/*****************
    src/api/read.js
    読み上げ機能 API (Activity用)

    処理の本体は src/features/read.js に任せ、ここでは認証・入力の検証・出力の整形だけを行う
    チャンネルへの通知は src/viewers/read.js の notify* を呼ぶ

    ※ 同名のファイルが他に3つある (src/features/read.js, src/viewers/read.js, public/js/features/read.js)
       共有・アップロード時は必ずこのパス (src/api/read.js) で区別すること
*****************/

const express = require('express');
const {ChannelType, PermissionFlagsBits} = require('discord.js');

const db = require('../core/db');
const read = require('../features/read');
const viewer = require('../viewers/read');
const {HttpError, route, authenticate, memberOfGuild} = require('./middleware');

// features.checkStart / checkEnd の不可理由 → ユーザー向けメッセージ
const START_ERRORS = {
    not_text_channel : "テキストチャンネルではありません",
    bot_not_member : "すにゃbotがそのチャンネルを見られません",
    not_in_voice : "ボイスチャンネルに入ってから操作してください",
    no_permission : "ボイスチャンネルに参加できません (権限不足か人数上限です)",
    already_reading : "すでにそのチャンネルを読み上げています"
};
const END_ERRORS = {
    not_reading : "そのチャンネルは読み上げ中ではありません",
    not_in_voice : "ボイスチャンネルに入ってから操作してください",
    other_voice : "読み上げ中のボイスチャンネルに参加してから操作してください"
};

// プロパティの取得
function getProperty(map, id){
    const property = map.get("read_property_json")?.find((element) => element.id === id);
    if(!property) throw new Error(`api/read.js => getProperty() \n not define property id : ${id}`);
    return property;
}

// チャンネル情報 (テキストチャット機能のあるボイスチャンネルも読み上げ対象にできる)
function channelInfo(channel){
    return {id : channel.id, name : channel.name, type : channel.type === ChannelType.GuildVoice ? "voice" : "text"};
}

// テキストチャンネル → ボイスチャンネルの順に、同じ種類の中ではギルド上の並び順にする
function sortChannels(channels){
    return channels.sort((a, b) => (a.type - b.type) || (a.rawPosition - b.rawPosition));
}

function getChannel(guild, channel_id){
    const channel = typeof channel_id === "string" ? guild.channels.cache.get(channel_id) : null;
    if(!channel) throw new HttpError(404, "チャンネルが見つかりません");
    return channel;
}

function getBot(guild){
    return guild.members.me ?? guild.members.fetchMe();
}

// 辞書やギルド設定の通知先 (Activityを起動したチャンネル)
// 画面から渡されたチャンネルのうち、本人が見られて、Botが発言できるものだけを使う (見られないチャンネルへ送らせない)
async function getNoticeChannel(req){
    const channel = typeof req.body.noticeChannelId === "string" ? req.guild.channels.cache.get(req.body.noticeChannelId) : null;
    if(!channel?.isTextBased()) return null;
    if(!channel.permissionsFor(req.member)?.has(PermissionFlagsBits.ViewChannel)) return null;
    if(!channel.permissionsFor(await getBot(req.guild))?.has(PermissionFlagsBits.SendMessages)) return null;
    return channel;
}

// 通知は付随する処理なので、失敗 (権限不足など) しても操作自体は成功として扱う
async function notify(label, task){
    try{
        await task();
    }catch(e){
        console.error(`[Activity] notify ${label} failed \n`, e);
    }
}

function asString(value){
    return typeof value === "string" ? value : null;
}

// features.setUser は空文字を「変更なし」、空白のみを「未設定に戻す」として扱う
// 画面で空欄にした入力を「未設定に戻す」として渡すため、空文字を空白に置き換える
function asClearable(value){
    const string = asString(value);
    return string === "" ? " " : string;
}

module.exports = function(client, map){
    const router = express.Router();
    const guild_route = [authenticate, memberOfGuild(client)];

    // ==============================
    // 設定値の範囲など (認証不要)
    // ==============================
    router.get('/read/property', route(async (req, res) => {
        res.json({
            voicevox : getProperty(map, "VOICEVOX"),
            dictionary : getProperty(map, "dictionary"),
            format : getProperty(map, "format")
        });
    }));

    // ==============================
    // 読み上げの状態・開始・終了
    // ==============================

    // 自分が参加しているボイスチャンネルと、そこで読み上げ中のテキストチャンネル
    router.get('/read/status', guild_route, route(async (req, res) => {
        const voice_channel = req.member.voice.channel;
        const text_channels = voice_channel
            ? sortChannels(req.guild.channels.cache.filter((channel) => map.get(`read_channel_${channel.id}`) === voice_channel.id)).map(channelInfo)
            : [];

        res.json({
            voiceChannel : voice_channel ? {id : voice_channel.id, name : voice_channel.name} : null,
            textChannels : text_channels
        });
    }));

    // 読み上げ対象に選べるチャンネル (Botが見られるもの)
    router.get('/read/channels', guild_route, route(async (req, res) => {
        const bot = await getBot(req.guild);
        const channels = req.guild.channels.cache.filter((channel) =>
            (channel.type === ChannelType.GuildText || channel.type === ChannelType.GuildVoice) &&
            channel.permissionsFor(bot)?.has(PermissionFlagsBits.ViewChannel)
        );

        res.json(sortChannels(channels).map(channelInfo));
    }));

    // 指定したチャンネルの読み上げを、自分が参加しているボイスチャンネルで開始
    router.post('/read/start', guild_route, route(async (req, res) => {
        const text_channel = getChannel(req.guild, req.body.channelId);
        const old_voice_channel_id = map.get(`read_channel_${text_channel.id}`);
        const new_voice_channel = req.member.voice.channel;

        const reason = read.checkStart(text_channel, old_voice_channel_id, new_voice_channel);
        if(reason) throw new HttpError(400, START_ERRORS[reason]);

        if(!await read.start(text_channel, old_voice_channel_id, new_voice_channel, map)){
            throw new HttpError(400, "読み上げを開始できませんでした");
        }
        await notify("start", () => viewer.notifyStart(text_channel, new_voice_channel, req.member.user, map));

        res.json({textChannel : channelInfo(text_channel)});
    }));

    // 指定したチャンネルの読み上げを終了 (他に読み上げ中のチャンネルがなければ切断される)
    router.post('/read/end', guild_route, route(async (req, res) => {
        const text_channel = getChannel(req.guild, req.body.channelId);
        const old_voice_channel_id = map.get(`read_channel_${text_channel.id}`);
        const new_voice_channel = req.member.voice.channel;

        const reason = read.checkEnd(old_voice_channel_id, new_voice_channel);
        if(reason) throw new HttpError(400, END_ERRORS[reason]);

        if(!await read.end(text_channel, old_voice_channel_id, new_voice_channel, map)){
            throw new HttpError(400, "読み上げを終了できませんでした");
        }
        await notify("end", () => viewer.notifyEnd(text_channel, new_voice_channel, req.member.user, map));

        res.json({success : true});
    }));

    // ==============================
    // 辞書
    // ==============================
    router.get('/read/dict', guild_route, route(async (req, res) => {
        const guild_db = await db.getGuildInfo(req.guild.id);
        res.json(read.getDict(guild_db));
    }));

    router.post('/read/dict/add', guild_route, route(async (req, res) => {
        const surface = asString(req.body.surface)?.trim();
        const kana = asString(req.body.kana)?.trim();
        if(!surface || !kana) throw new HttpError(400, "語句と読みを入力してください");

        // accent と priority は省略可 (NaNなら features 側で既定値になる)
        const accent = parseInt(req.body.accent, 10);
        const priority = parseInt(req.body.priority, 10);

        const guild_db = await db.getGuildInfo(req.guild.id);
        if(!await read.addDict(surface, kana, accent, priority, req.guild.id, guild_db, map)){
            const dictionary = getProperty(map, "dictionary");
            throw new HttpError(400, `語句は${dictionary.surface_max}文字以内、読みは${dictionary.pronunciation_max}文字以内で入力してください`);
        }

        const notice_channel = await getNoticeChannel(req);
        if(notice_channel) await notify("add dict", () => viewer.notifyAddDict(notice_channel, surface, kana, req.member.user, map));

        res.json({success : true});
    }));

    router.post('/read/dict/del', guild_route, route(async (req, res) => {
        const surface = asString(req.body.surface)?.trim();
        if(!surface) throw new HttpError(400, "語句を入力してください");

        const guild_db = await db.getGuildInfo(req.guild.id);
        if(!await read.delDict(surface, req.guild.id, guild_db, map)){
            throw new HttpError(404, `「${surface}」は辞書に登録されていません`);
        }

        const notice_channel = await getNoticeChannel(req);
        if(notice_channel) await notify("del dict", () => viewer.notifyDelDict(notice_channel, surface, req.member.user, map));

        res.json({success : true});
    }));

    // ==============================
    // ユーザー設定
    // ==============================

    // 現在有効な値 (個人 → ギルド → 既定値 の順で採用)
    router.get('/read/user', guild_route, route(async (req, res) => {
        const vv_property = getProperty(map, "VOICEVOX");
        const user_db = await db.getUserInfo(req.user_id);
        const guild_db = await db.getGuildInfo(req.guild.id);
        const pick = (db_key, property_key) => user_db[db_key] ?? guild_db[db_key] ?? vv_property[property_key];

        res.json({
            speakerUuid : pick("vv_speaker_uuid", "speaker_uuid"),
            styleId : pick("vv_style_id", "style_id"),
            pitch : pick("vv_pitch", "pitch"),
            intonation : pick("vv_intonation", "intonation"),
            username : user_db.read_username ?? "",
            honorific : user_db.read_honorific ?? "",
            overridden : guild_db.read_override ?? false     // trueの間、スピーカー・スタイル・ピッチ・抑揚はギルド設定が使われる
        });
    }));

    router.post('/read/user', guild_route, route(async (req, res) => {
        const body = req.body;
        const user_db = await db.getUserInfo(req.user_id);
        const guild_db = await db.getGuildInfo(req.guild.id);

        const ret = await read.setUser(asString(body.speakerUuid), body.styleId, body.pitch, body.intonation, asClearable(body.username), asClearable(body.honorific), req.user_id, user_db, guild_db, map);
        if(!ret) throw new HttpError(400, "スピーカーまたはスタイルが存在しません");

        res.json({success : true});
    }));

    // ==============================
    // ギルド設定
    // ==============================
    router.get('/read/guild', guild_route, route(async (req, res) => {
        const vv_property = getProperty(map, "VOICEVOX");
        const guild_db = await db.getGuildInfo(req.guild.id);
        const pick = (db_key, property_key) => guild_db[db_key] ?? vv_property[property_key];

        res.json({
            speakerUuid : pick("vv_speaker_uuid", "speaker_uuid"),
            styleId : pick("vv_style_id", "style_id"),
            speed : pick("vv_speed", "speed"),
            pitch : pick("vv_pitch", "pitch"),
            intonation : pick("vv_intonation", "intonation"),
            volume : pick("vv_volume", "volume"),
            override : guild_db.read_override ?? false
        });
    }));

    router.post('/read/guild', guild_route, route(async (req, res) => {
        const body = req.body;
        const guild_db = await db.getGuildInfo(req.guild.id);

        const ret = await read.setGuild(asString(body.speakerUuid), body.styleId, body.speed, body.pitch, body.intonation, body.volume, body.override, req.guild.id, guild_db, map);
        if(!ret) throw new HttpError(400, "スピーカーまたはスタイルが存在しません");

        const notice_channel = await getNoticeChannel(req);
        if(notice_channel) await notify("set guild", async () => viewer.notifySetGuild(notice_channel, await db.getGuildInfo(req.guild.id), req.member.user, map));

        res.json({success : true});
    }));

    return router;
};
