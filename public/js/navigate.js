/*****************
    navigate.js
    画面遷移
*****************/

// 認証が必要な画面の gate/content ペア
const AUTH_GATES = {
    'read-start':    ['read-start-auth-gate', 'read-start-content'],
    'read-end':      ['read-end-auth-gate', 'read-end-content'],
    'read-dict-add': ['dict-add-auth-gate', 'dict-add-content'],
    'read-dict-del': ['dict-del-auth-gate', 'dict-del-content'],
    'read-user':     ['user-auth-gate',     'user-content'],
    'read-guild':    ['guild-auth-gate',     'guild-content'],
    'omikuji':       ['omikuji-auth-gate',  'omikuji-top-content'],
};

// 各画面がどのセクション（上部タブ）に属するかのマップ
const SCREEN_SECTION = {
    'read-menu':         'read',
    'read-start':        'read',
    'read-end':          'read',
    'read-dict-add':     'read',
    'read-dict-del':     'read',
    'read-user':         'read',
    'read-guild':        'read',
    'omikuji':           'omikuji',
    'omikuji-drawing':   'omikuji',
    'omikuji-result':    'omikuji',
    'faq':               'faq',
    'faq-detail':        'faq',
    'faq-answer':        'faq',
};

function navigate(screen) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const target = document.getElementById('screen-' + screen);
    if (!target) return;
    target.classList.add('active');

    if (AUTH_GATES[screen]) {
        const [gId, cId] = AUTH_GATES[screen];
        const authed = !!window.App?.userId;
        document.getElementById(gId).style.display = authed ? 'none' : 'flex';
        document.getElementById(cId).style.display = authed ? 'block' : 'none';
    }

    if (screen === 'read-user'  && window.App?.userId) window.ReadFeature.loadUserSetting();
    if (screen === 'read-guild' && window.App?.userId) window.ReadFeature.loadGuildSetting();
    if (screen === 'read-menu'  && window.ReadFeature) window.ReadFeature.loadStatus();
    if ((screen === 'read-start' || screen === 'read-end') && window.App?.userId && window.ReadFeature) window.ReadFeature.loadActionChannels();
    if (screen === 'read-dict-del' && window.App?.userId && window.ReadFeature) window.ReadFeature.loadDictList();

    // 上部タブ／左サイドバーの表示を現在の画面に同期させる
    const section = SCREEN_SECTION[screen] || 'read';
    document.querySelectorAll('.toptab').forEach(t =>
        t.classList.toggle('active', t.getAttribute('data-section') === section)
    );
    document.querySelectorAll('.sidebar-nav').forEach(n =>
        n.classList.toggle('active', n.getAttribute('data-sidebar-for') === section)
    );
    document.querySelectorAll('.sidebar-link[data-screen]').forEach(el =>
        el.classList.toggle('current', el.getAttribute('data-screen') === screen)
    );

    // モバイルではサイドバーを開いたままにしない
    closeSidebarDrawer();
}

function revealAuthGates() {
    Object.entries(AUTH_GATES).forEach(([screen, [gId, cId]]) => {
        const s = document.getElementById('screen-' + screen);
        if (s?.classList.contains('active')) {
            document.getElementById(gId).style.display = 'none';
            document.getElementById(cId).style.display = 'block';
        }
    });
}

// 認証待ちのまま失敗した場合、スピナーを「失敗しました」表示に切り替える。
// sdk.js側から呼ばれる（window.authReady の reject 時）。
function showAuthFailedGates() {
    Object.values(AUTH_GATES).forEach(([gId]) => {
        const gate = document.getElementById(gId);
        if (!gate || gate.style.display === 'none') return;
        gate.innerHTML = '<div class="auth-waiting"><span>⚠️ 認証に失敗しました。再読み込みしてください</span></div>';
    });
}
