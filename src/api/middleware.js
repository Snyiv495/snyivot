/*****************
    src/api/middleware.js
    Activity API の共通処理 (エラー処理・認証・ギルド確認)
*****************/

const TOKEN_TTL = 10 * 60 * 1000;   // トークン検証結果を使い回す時間
const TOKEN_CACHE_MAX = 1000;
const token_cache = new Map();      // access_token -> {user_id, expires}

// ステータスコード付きのエラー (メッセージはそのままクライアントに返る)
class HttpError extends Error{
    constructor(status, message){
        super(message);
        this.status = status;
    }
}

// 非同期ハンドラのラッパー
// HttpErrorはそのまま返し、想定外のエラーは内容をログに残して500にする
function route(handler){
    return async (req, res, next) => {
        try{
            await handler(req, res, next);
        }catch(e){
            if(e instanceof HttpError) return res.status(e.status).json({error : e.message});
            console.error(`[Activity] ${req.method} ${req.originalUrl.split("?")[0]} \n`, e);
            res.status(500).json({error : "サーバーエラーが発生しました"});
        }
    };
}

// アクセストークンからユーザーIDを取得 (無効なトークンならnull)
async function fetchUserId(token){
    const cache = token_cache.get(token);
    if(cache && cache.expires > Date.now()) return cache.user_id;

    const response = await fetch("https://discord.com/api/v10/users/@me", {headers : {Authorization : `Bearer ${token}`}});
    if(response.status === 401) return null;
    if(!response.ok) throw new Error(`middleware.js => fetchUserId() \n discord api status : ${response.status}`);
    const {id} = await response.json();

    // 期限切れを掃除し、それでも多ければ古いものから消す
    if(token_cache.size >= TOKEN_CACHE_MAX){
        for(const [key, value] of token_cache){
            if(value.expires <= Date.now()) token_cache.delete(key);
        }
    }
    if(token_cache.size >= TOKEN_CACHE_MAX) token_cache.delete(token_cache.keys().next().value);
    token_cache.set(token, {user_id : id, expires : Date.now() + TOKEN_TTL});

    return id;
}

// 認証
// Authorizationヘッダのトークンからリクエストしたユーザーを確定し、req.user_id に入れる
const authenticate = route(async (req, res, next) => {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1];
    if(!token) throw new HttpError(401, "認証情報がありません");

    const user_id = await fetchUserId(token);
    if(!user_id) throw new HttpError(401, "認証に失敗しました。再読み込みしてください");

    req.user_id = user_id;
    next();
});

// ギルド確認
// guildId (query か body) のギルドにBotが参加していて、req.user_id がそのメンバーであることを確認し、
// req.guild と req.member に入れる。authenticate の後に使う
function memberOfGuild(client){
    return route(async (req, res, next) => {
        const guild_id = req.query.guildId ?? req.body?.guildId;
        if(typeof guild_id !== "string" || !guild_id) throw new HttpError(400, "guildIdが指定されていません");

        const guild = await client.guilds.fetch(guild_id).catch(() => null);
        if(!guild) throw new HttpError(404, "ギルドが見つかりません");

        const member = await guild.members.fetch(req.user_id).catch(() => null);
        if(!member) throw new HttpError(403, "このギルドのメンバーではありません");

        req.guild = guild;
        req.member = member;
        next();
    });
}

module.exports = {
    HttpError : HttpError,
    route : route,
    authenticate : authenticate,
    memberOfGuild : memberOfGuild
};
