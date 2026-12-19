/*****************
    main.js
    起動・イベント登録
*****************/

// token : Discord OAuthのアクセストークン (APIの呼び出しに付ける)  screen : 表示中の画面
window.App = { userId: null, guildId: null, channelId: null, token: null, screen: null };

// ---- グローバルユーティリティ ----

function showToast(msg, type = 'success') {
    const c = document.getElementById('toast-container');
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    const dot = document.createElement('div');
    dot.className = 'tdot';
    t.append(dot, msg);
    c.appendChild(t);
    setTimeout(() => t.remove(), 3200);
}

// ヘッダーレス化により不要だが互換性のため残置
function setStatus(state, label) {}

// userId等の認証情報が必要な操作をラップする。
// 未認証ならトースト表示のうえ window.authReady を待ってから実行する
// （embedded起動直後などにユーザーが即座に操作した場合の保険）。
function requireAuth(fn) {
    return async (...args) => {
        if (window.App.userId) return fn(...args);
        if (!window.authReady) return fn(...args); // テストモード等、authReady自体が無ければそのまま実行
        showToast('認証を待っています…', 'success');
        try {
            await window.authReady;
        } catch (e) {
            showToast('認証に失敗しました。再読み込みしてください', 'error');
            return;
        }
        return fn(...args);
    };
}

async function withBtn(btnId, label, fn) {
    const btn = document.getElementById(btnId);
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = label;
    try { await fn(); } finally { btn.disabled = false; btn.textContent = orig; }
}

// ---- サイドバー（モバイルではドロワー化） ----

function openSidebarDrawer() {
    document.getElementById('app-sidebar')?.classList.add('open');
    document.getElementById('sidebar-backdrop')?.classList.add('open');
}
function closeSidebarDrawer() {
    document.getElementById('app-sidebar')?.classList.remove('open');
    document.getElementById('sidebar-backdrop')?.classList.remove('open');
}
function initSidebar() {
    const sidebar  = document.getElementById('app-sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    document.getElementById('sidebar-toggle-btn')?.addEventListener('click', () => {
        sidebar?.classList.contains('open') ? closeSidebarDrawer() : openSidebarDrawer();
    });
    backdrop?.addEventListener('click', closeSidebarDrawer);
    // data-action / data-faq-category はnavigate()を経由しないため、ここで個別に閉じる (FAQのカテゴリは後から追加されるので、ここで一括して受ける)
    sidebar?.addEventListener('click', (e) => {
        if (e.target.closest('[data-action], [data-faq-category]')) closeSidebarDrawer();
    });
}

// ---- タブ ----

function initTabs() {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.getAttribute('data-tab');
            btn.closest('.tab-bar').querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            btn.closest('.screen').querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
            btn.closest('.screen').querySelector('#tab-' + tabId)?.classList.add('active');
        });
    });
}

// ---- 起動 ----

async function main() {
    initTabs();
    initSidebar();

    await window.ReadFeature.init();
    window.FortuneFeature.init();
    window.FaqFeature.init();

    const isEmbedded = new URLSearchParams(window.location.search).has('frame_id');
    if (isEmbedded) {
        await initSDK();
    } else {
        // テストモード: ダミーユーザーIDで認証ゲートを開放
        window.App.userId  = 'test-user';
        window.App.guildId = 'test-guild';
        navigate('read-menu');
        revealAuthGates();
    }

    // ---- 画面遷移 ----
    document.querySelectorAll('[data-screen]').forEach(el =>
        el.addEventListener('click', () => {
            if (el.classList.contains('menu-card-disabled')) return;
            navigate(el.getAttribute('data-screen'));
        })
    );
}

main();
