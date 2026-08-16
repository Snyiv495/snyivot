/*****************
    web/routes/read.js
    読み上げ機能 API（バックエンド）

    ※ public/js/features/read.js（フロントエンドのwindow.ReadFeature）と
       ファイル名が同じなので注意。アップロード・共有時は必ずこのパス
       （web/routes/read.js）で区別すること。
*****************/

const express = require('express');
const { ChannelType, PermissionsBitField } = require('discord.js');
const { createAudioPlayer } = require('@discordjs/voice');
const vc = require('../../core/vc');

// ================================================================
// 共通ヘルパー
// ================================================================

// 非同期ルートハンドラをtry/catchで包む共通ラッパー。
// 各ルートは「失敗したら500＋ログ」を自前で書かなくてよくなる。
function asyncRoute(label, handler) {
    return async (req, res) => {
        try {
            await handler(req, res);
        } catch (e) {
            console.error(`[Activity] ${label}: ${e.message}`);
            res.status(500).json({ error: e.message });
        }
    };
}

// ギルドを取得し、無ければ404を返してnullを返す（呼び出し側は `if (!guild) return;`）
async function fetchGuildOr404(client, res, guildId) {
    const guild = await client.guilds.fetch(guildId);
    if (!guild) { res.status(404).json({ error: "Guild not found" }); return null; }
    return guild;
}

// 指定ユーザーが現在参加しているボイスチャンネルを取得（未参加ならnull）
async function fetchUserVoiceChannel(guild, userId) {
    const member = await guild.members.fetch(userId);
    return member?.voice?.channel ?? null;
}

// 半角英数字を全角に変換（VOICEVOXユーザー辞書のsurfaceは全角登録の運用のため）
function toFullWidth(str) {
    return str.replace(/[A-Za-z0-9]/g, s => String.fromCharCode(s.charCodeAt(0) + 0xFEE0));
}

// 辞書オブジェクト（uuid -> {surface, ...}）からsurface一致のuuidを探す
function findWordUuidBySurface(dictionary, surface) {
    for (const [uuid, entry] of Object.entries(dictionary)) {
        if (entry.surface === surface) return uuid;
    }
    return null;
}

module.exports = function (client, map) {
    const router = express.Router();

    // ユーザー設定取得
    router.get('/user-setting', asyncRoute('/api/user-setting', async (req, res) => {
        const { userId } = req.query;
        if (!userId) return res.status(400).json({ error: "Missing userId" });
        const db = require('../../core/db');
        const u = await db.getUserInfo(userId);
        res.json({
            vv_uuid:       u.vv_uuid       ?? null,
            vv_id:         u.vv_id         ?? null,
            vv_pitch:      u.vv_pitch      ?? null,
            vv_intonation: u.vv_intonation ?? null,
            username:      u.username      ?? null,
        });
    }));

    // サーバー設定取得
    router.get('/guild-setting', asyncRoute('/api/guild-setting', async (req, res) => {
        const { guildId } = req.query;
        if (!guildId) return res.status(400).json({ error: "Missing guildId" });
        const db = require('../../core/db');
        const g = await db.getGuildInfo(guildId);
        res.json({
            vv_uuid:       g.vv_uuid       ?? null,
            vv_id:         g.vv_id         ?? null,
            vv_speed:      g.vv_speed      ?? null,
            vv_pitch:      g.vv_pitch      ?? null,
            vv_intonation: g.vv_intonation ?? null,
            vv_volume:     g.vv_volume     ?? null,
            read_override: g.read_override ?? false,
        });
    }));

    // 読み上げ状態取得
    // userId のいるVCに紐づいた読み上げ対象チャンネルを「すべて」返す
    router.get('/read-status', asyncRoute('/api/read-status', async (req, res) => {
        const { userId, guildId } = req.query;
        if (!userId || !guildId) return res.status(400).json({ error: "Missing params" });

        const guild = await fetchGuildOr404(client, res, guildId);
        if (!guild) return;

        const voiceChannel = await fetchUserVoiceChannel(guild, userId);
        if (!voiceChannel) return res.json({ active: false, reason: "not-in-vc" });

        const textChannels = guild.channels.cache
            .filter(ch => map.get(`read_channel_${ch.id}`) === voiceChannel.id)
            .map(ch => ({
                id: ch.id,
                name: ch.name,
                type: ch.type === ChannelType.GuildVoice ? "voice" : "text",
            }));

        res.json({
            active: textChannels.length > 0,
            voiceChannelId: voiceChannel.id,
            voiceChannelName: voiceChannel.name,
            textChannels,
        });
    }));

    // 読み上げ開始の対象に選べるチャンネル一覧
    // テキストチャンネルに加えて、テキストチャット機能を持つボイスチャンネルも対象に含める。
    // 注意: VoiceChannel/StageChannelの`.members`は「現在そのVCに接続しているメンバー」を返す
    // discord.js特有の仕様のため、Botが今いるVCしか候補に出てこない不具合があった。
    // ここではpermissionsFor()でBotが閲覧・接続できるかどうかを見る（実際に接続中かは問わない）。
    router.get('/text-channels', asyncRoute('/api/text-channels', async (req, res) => {
        const { guildId } = req.query;
        if (!guildId) return res.status(400).json({ error: "Missing guildId" });

        const guild = await fetchGuildOr404(client, res, guildId);
        if (!guild) return;

        const botMember = guild.members.me ?? await guild.members.fetch(client.user.id).catch(() => null);
        if (!botMember) return res.status(500).json({ error: "Bot member not found in guild" });

        const channels = guild.channels.cache
            .filter(ch => {
                if (ch.type !== ChannelType.GuildText && ch.type !== ChannelType.GuildVoice) return false;
                const perms = ch.permissionsFor(botMember);
                if (!perms || !perms.has(PermissionsBitField.Flags.ViewChannel)) return false;
                if (ch.type === ChannelType.GuildVoice) return perms.has(PermissionsBitField.Flags.Connect);
                return true;
            })
            .map(ch => ({
                id: ch.id,
                name: ch.name,
                type: ch.type === ChannelType.GuildVoice ? "voice" : "text",
            }));

        res.json(channels);
    }));

    // 読み上げ開始
    // userId がいるVCを自動検出し、そのVCで読み上げを開始する
    router.post('/read-start', asyncRoute('/api/read-start', async (req, res) => {
        const { userId, guildId, channelId } = req.body;
        if (!userId || !guildId) return res.status(400).json({ error: "Missing params" });

        const guild = await fetchGuildOr404(client, res, guildId);
        if (!guild) return;

        const voiceChannel = await fetchUserVoiceChannel(guild, userId);
        if (!voiceChannel) return res.status(400).json({ error: "VC未参加: ボイスチャンネルに入ってから操作してください" });
        if (!voiceChannel.joinable || !voiceChannel.speakable) return res.status(400).json({ error: "VCに参加できません（権限不足）" });

        // テキストチャンネルを決定（channelIdが指定されていればそれ、なければVCと同じ）
        let textChannel;
        if (channelId) {
            textChannel = await guild.channels.fetch(channelId).catch(() => null);
        }
        if (!textChannel) {
            // ギルドのテキストチャンネルのうちBotが参加しているものを探す
            textChannel = guild.channels.cache.find(ch =>
                ch.type === ChannelType.GuildText &&
                ch.members?.has(process.env.BOT_ID)
            ) ?? null;
        }
        if (!textChannel) return res.status(400).json({ error: "読み上げ対象のテキストチャンネルが見つかりません" });

        // すでに同VCで読み上げ中なら弾く
        const oldVcId = map.get(`read_channel_${textChannel.id}`);
        if (oldVcId && oldVcId === voiceChannel.id) {
            return res.status(400).json({ error: "すでにそのチャンネルで読み上げ中です" });
        }

        // VC接続
        const connection = await vc.connect(voiceChannel);
        map.set(`read_subscribe_${voiceChannel.id}`, connection.subscribe(createAudioPlayer()));
        map.set(`read_channel_${textChannel.id}`, voiceChannel.id);

        res.json({ success: true, textChannelName: textChannel.name, voiceChannelName: voiceChannel.name });
    }));

    // 読み上げ終了
    // userId がいるVCに紐づいた読み上げを終了する。
    // channelId を指定した場合はそのチャンネルのみ終了し、他のチャンネルが同VCで
    // 読み上げ中であれば接続は維持する。未指定の場合は従来どおりVC全体を終了する。
    router.post('/read-end', asyncRoute('/api/read-end', async (req, res) => {
        const { userId, guildId, channelId } = req.body;
        if (!userId || !guildId) return res.status(400).json({ error: "Missing params" });

        const guild = await fetchGuildOr404(client, res, guildId);
        if (!guild) return;

        const voiceChannel = await fetchUserVoiceChannel(guild, userId);
        if (!voiceChannel) return res.status(400).json({ error: "VC未参加: ボイスチャンネルに入ってから操作してください" });

        // そのVCに紐づいた読み上げチャンネルを探す
        const allTextChannels = guild.channels.cache.filter(ch => map.get(`read_channel_${ch.id}`) === voiceChannel.id);
        if (allTextChannels.size === 0) return res.status(400).json({ error: "このVCで読み上げ中のチャンネルが見つかりません" });

        // channelId指定があればそのチャンネルのみ、なければ全チャンネルが対象
        const targets = channelId ? allTextChannels.filter(ch => ch.id === channelId) : allTextChannels;
        if (targets.size === 0) return res.status(400).json({ error: "指定されたチャンネルは読み上げ中ではありません" });

        const remainingAfter = allTextChannels.size - targets.size;

        // チェーンを完了させてから切断
        const vv_chain = map.get(`vv_chain_${guildId}`) ?? Promise.resolve();
        await vv_chain.catch(() => {});

        if (remainingAfter <= 0) {
            // 対象を終了すると誰もいなくなる場合のみVC接続ごと切断する
            map.get(`read_subscribe_${voiceChannel.id}`)?.connection?.destroy();
            map.delete(`read_subscribe_${voiceChannel.id}`);
        }
        targets.forEach(ch => map.delete(`read_channel_${ch.id}`));

        res.json({ success: true });
    }));

    // 辞書一覧取得
    router.get('/dict-list', asyncRoute('/api/dict-list', async (req, res) => {
        const { guildId } = req.query;
        if (!guildId) return res.status(400).json({ error: "Missing guildId" });
        const db = require('../../core/db');
        const guild_info = await db.getGuildInfo(guildId);
        const dictionary = guild_info.vv_dict ?? {};
        const words = Object.entries(dictionary)
            .map(([uuid, entry]) => ({ uuid, surface: entry.surface, pronunciation: entry.pronunciation }))
            .sort((a, b) => a.surface.localeCompare(b.surface, 'ja'));
        res.json(words);
    }));

    // 辞書追加
    router.post('/dict-add', asyncRoute('/api/dict-add', async (req, res) => {
        const { userId, guildId, surface, kana } = req.body;
        if (!userId || !guildId || !surface || !kana) return res.status(400).json({ error: "Missing params" });

        const db = require('../../core/db');
        const vv = require('../../integrations/voicevox');
        const guild_info = await db.getGuildInfo(guildId);

        // 辞書の同期
        if (map.get("vv_dictionary_id") !== guildId) {
            await vv.postImportUserDict(guild_info.vv_dict ?? {});
            map.set("vv_dictionary_id", guildId);
        }

        // カナ変換
        const audio_query = await vv.postAudioQuery(kana, 0);
        const surfaceFullWidth = toFullWidth(surface);
        const pronunciation = audio_query.data.kana.replace(/[^ァ-ヴー]/g, "");
        const accent = 0;
        const priority = 10;

        // 既存単語チェック
        const dictionary = guild_info.vv_dict ?? {};
        const uuid_exist = findWordUuidBySurface(dictionary, surfaceFullWidth);

        if (uuid_exist) await vv.putUserDictWord(uuid_exist, surfaceFullWidth, pronunciation, accent, priority);
        else await vv.postUserDictWord(surfaceFullWidth, pronunciation, accent, priority);

        guild_info.vv_dict = (await vv.getUserDict()).data;
        await db.setGuildInfo(guildId, guild_info);
        map.set("vv_dictionary_id", null); // 次回再読み込みを促す

        res.json({ success: true, surface: surfaceFullWidth, pronunciation });
    }));

    // 辞書削除
    router.post('/dict-del', asyncRoute('/api/dict-del', async (req, res) => {
        const { userId, guildId, surface } = req.body;
        if (!userId || !guildId || !surface) return res.status(400).json({ error: "Missing params" });

        const db = require('../../core/db');
        const vv = require('../../integrations/voicevox');
        const guild_info = await db.getGuildInfo(guildId);

        const surfaceFullWidth = toFullWidth(surface.trim());
        const dictionary = guild_info.vv_dict ?? {};
        const uuid_exist = findWordUuidBySurface(dictionary, surfaceFullWidth);
        if (!uuid_exist) return res.status(404).json({ error: `「${surfaceFullWidth}」は辞書に登録されていません` });

        if (map.get("vv_dictionary_id") !== guildId) {
            await vv.postImportUserDict(dictionary);
            map.set("vv_dictionary_id", guildId);
        }
        await vv.deleteUserDictWord(uuid_exist);
        guild_info.vv_dict = (await vv.getUserDict()).data;
        await db.setGuildInfo(guildId, guild_info);
        map.set("vv_dictionary_id", null);

        res.json({ success: true, surface: surfaceFullWidth });
    }));

    // スピーカー設定保存（ユーザー）
    router.post('/save-setting', asyncRoute('/api/save-setting', async (req, res) => {
        const { userId, speakerUuid, styleId } = req.body;
        if (!userId || !speakerUuid) return res.status(400).json({ error: "Missing params" });

        const speakers = map.get("voicevox_speakers");
        if (!speakers) return res.status(503).json({ error: "Speakers not yet loaded" });
        const speaker = speakers.find(s => s.speaker_uuid === speakerUuid);
        if (!speaker) return res.status(400).json({ error: "Speaker not found" });
        const db = require('../../core/db');
        const u = await db.getUserInfo(userId);
        u.vv_uuid = speakerUuid;
        u.vv_id = styleId ?? speaker.styles?.[0]?.id ?? u.vv_id;
        await db.setUserInfo(userId, u);
        res.json({ success: true, vv_id: u.vv_id });
    }));

    // パラメーター保存（ユーザー）
    router.post('/save-param', asyncRoute('/api/save-param', async (req, res) => {
        const { userId, pitch, intonation, username } = req.body;
        if (!userId) return res.status(400).json({ error: "Missing userId" });

        const db = require('../../core/db');
        const u = await db.getUserInfo(userId);
        if (pitch      !== undefined) u.vv_pitch      = pitch;
        if (intonation !== undefined) u.vv_intonation = intonation;
        if (username   !== undefined) u.username      = username;
        await db.setUserInfo(userId, u);
        res.json({ success: true });
    }));

    // サーバー設定保存（スピーカー＋全パラメータ）
    router.post('/save-guild-setting', asyncRoute('/api/save-guild-setting', async (req, res) => {
        const { userId, guildId, speakerUuid, styleId, speed, pitch, intonation, volume, override } = req.body;
        if (!userId || !guildId) return res.status(400).json({ error: "Missing params" });

        const speakers = map.get("voicevox_speakers");
        if (!speakers) return res.status(503).json({ error: "Speakers not yet loaded" });
        const db = require('../../core/db');
        const g = await db.getGuildInfo(guildId);

        if (speakerUuid) {
            const speaker = speakers.find(s => s.speaker_uuid === speakerUuid);
            if (!speaker) return res.status(400).json({ error: "Speaker not found" });
            g.vv_uuid = speakerUuid;
            g.vv_id = styleId ?? speaker.styles?.[0]?.id ?? g.vv_id;
        }
        if (speed      !== undefined) g.vv_speed      = speed;
        if (pitch      !== undefined) g.vv_pitch      = pitch;
        if (intonation !== undefined) g.vv_intonation = intonation;
        if (volume     !== undefined) g.vv_volume     = volume;
        if (override   !== undefined) g.read_override = override;

        await db.setGuildInfo(guildId, g);
        res.json({ success: true });
    }));

    return router;
};
