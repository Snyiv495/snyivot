/*****************
    public/js/features/fortune.js
    運試し機能 (フロントエンド)

    ※ 同名のファイルが他に3つある (src/api/fortune.js, src/features/fortune.js, src/viewers/fortune.js)
       共有・アップロード時は必ずこのパス (public/js/features/fortune.js) で区別すること
*****************/

window.FortuneFeature = (() => {

    // 運勢ごとの文字色 (style.css の配色トークンに合わせている)
    const FORTUNE_COLORS = {
        'TOP 1% USER !!!':   '#9C3B26', // --accent
        '大吉':              '#9C3B26', // --accent
        '中吉':              '#A6725D', // --accent3
        '小吉':              '#3F6B45', // --success
        '末吉':              '#96742A', // --warn
        '吉':                '#5B584A', // --text2
        '凶':                '#8D8874', // --text3
        '大凶':              '#782C1B', // --danger
        'BOTTOM 1% USER...': '#782C1B', // --danger
    };
    const DEFAULT_COLOR = '#26251F';    // --text

    // 結果の文字をそのまま表示する項目 (結果のキー → 要素ID)
    const TEXT_FIELDS = ['fortune', 'item', 'love', 'internet', 'oshikatu', 'trap', 'quest', 'advice'];

    const $ = (id) => document.getElementById(id);

    let drawing = false;

    // ---- 結果の表示 ----

    function showOmikuji(result) {
        TEXT_FIELDS.forEach(key => { $(`omikuji-${key}`).textContent = result[key] ?? '？'; });
        $('omikuji-date').textContent = result.date ?? '';

        // おすすめキャラクター (コマンド版の埋め込みと表記を揃える: "VOICEVOX:名前(スタイル)")
        $('omikuji-speaker').textContent = result.style_name
            ? `VOICEVOX:${result.speaker_name ?? '？'}(${result.style_name})`
            : (result.speaker_name ?? '？');

        const icon = $('omikuji-speaker-icon');
        if (result.style_icon) {
            icon.src = 'data:image/png;base64,' + result.style_icon;
            icon.style.display = 'inline-block';
        } else {
            icon.style.display = 'none';
        }

        $('omikuji-fortune').style.color = FORTUNE_COLORS[result.fortune] ?? DEFAULT_COLOR;

        // カード上部のラインは、日替わりのラッキーカラー (文字では表示しない)
        const lucky = /^[0-9a-f]{6}$/i.test(result.color) ? result.color : '9c3b26';
        $('omikuji-result-card').style.setProperty('--omikuji-color', '#' + lucky);

        navigate('fortune-omikuji-result');
    }

    // ---- 操作 ----

    async function drawOmikuji() {
        if (drawing) return;
        if (!window.App.token) { showToast('認証が完了していません', 'error'); return; }

        drawing = true;
        navigate('fortune-omikuji-drawing');
        try {
            showOmikuji(await Api.post('/api/fortune/omikuji'));
        } catch (e) {
            navigate('fortune-omikuji');
            showToast(`おみくじに失敗しました: ${e.message}`, 'error');
        } finally {
            drawing = false;
        }
    }

    return {
        init() {
            $('omikuji-draw-btn').addEventListener('click', drawOmikuji);
        },
    };
})();
