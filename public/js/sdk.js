/*****************
    sdk.js
    Discord SDK初期化

    - クライアント（アプリケーション）IDはハードコードせず、/api/info から取得する。
      Botを差し替えるときは BOT_ID 環境変数（サーバー側）を変えるだけでよい。
    - sdk.ready()（フレーム接続確認、ユーザー認証は不要）が終わった時点ですぐ
      navigate('read-menu') して画面を開放する。
    - OAuth認証（authorize → token交換 → authenticate）はバックグラウンドで進め、
      完了/失敗を window.authReady で通知する。
      認証が必須な画面・操作側は `await window.authReady` して結果を待つ。
*****************/

// 認証完了を待ちたい処理から `await window.authReady` で参照する。
// 成功時は auth.user 相当のオブジェクトで resolve、失敗時は reject される。
let resolveAuthReady, rejectAuthReady;
window.authReady = new Promise((resolve, reject) => {
    resolveAuthReady = resolve;
    rejectAuthReady  = reject;
});
// 認証待ち画面（AUTH_GATESのスピナー）を失敗表示に切り替える。
// navigate.jsのshowAuthFailedGatesに委譲。未捕捉rejection警告も併せて防ぐ。
window.authReady.catch(() => {
    if (typeof showAuthFailedGates === 'function') showAuthFailedGates();
    window.ReadFeature?.renderStatus();
});

async function initSDK() {
    let sdk, clientId;
    try {
        const SDKClass = window.DiscordActivitySDK?.DiscordSDK;
        if (!SDKClass) throw new Error('Discord SDK not available');

        // クライアントIDはサーバーから取得する (ハードコード禁止)
        ({ clientId } = await Api.get('/api/info'));
        if (!clientId) throw new Error('clientId missing in /api/info response');

        sdk = new SDKClass(clientId);
        await Promise.race([
            sdk.ready(),
            new Promise((_, reject) => setTimeout(() => reject(new Error('ready timeout')), 10000)),
        ]);
    } catch (e) {
        console.error('[SDK] init failed:', e.message);
        navigate('read-menu');
        rejectAuthReady(e);
        return;
    }

    // ここまでで画面を開放 (OAuthは待たない)
    navigate('read-menu');
    authenticateInBackground(sdk, clientId);
}

async function authenticateInBackground(sdk, clientId) {
    const globalTimeout = setTimeout(() => {
        console.error('[SDK] auth timeout');
        rejectAuthReady(new Error('auth timeout'));
    }, 20000);

    try {
        const { code } = await sdk.commands.authorize({
            client_id: clientId,
            response_type: 'code',
            state: '',
            prompt: 'none',
            scope: ['identify', 'guilds'],
        });

        const tokenRes = await fetch('/api/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code }),
        });
        if (!tokenRes.ok) throw new Error('token ' + tokenRes.status);
        const { access_token } = await tokenRes.json();

        const auth = await sdk.commands.authenticate({ access_token });

        // トークンはAPI呼び出しで本人確認に使う (サーバー側がDiscordに問い合わせてユーザーを確定する)
        window.App.token     = access_token;
        window.App.userId    = auth.user.id;
        window.App.guildId   = sdk.guildId;
        window.App.channelId = sdk.channelId;

        // すでに認証必須画面を開いて待っている場合、その場でゲートを解除してデータを読み込む
        revealAuthGates();
        window.ReadFeature?.onEnter(window.App.screen);
        resolveAuthReady(auth);
    } catch (e) {
        console.error('[SDK] auth failed:', e.message);
        rejectAuthReady(e);
    } finally {
        clearTimeout(globalTimeout);
    }
}
