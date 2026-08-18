/*****************
    public/js/features/omikuji.js
    おみくじ機能（フロントエンド）

    ※ src/features/omikuji.js（生成ロジック本体）・web/routes/omikuji.js（Activity API）と
       ファイル名が同じなので注意。アップロード・共有時は必ずこのパス
       （public/js/features/omikuji.js）で区別すること。
*****************/

window.OmikujiFeature = {

    async draw() {
        const { userId } = window.App ?? {};
        if (!userId) { showToast('認証が完了していません', 'error'); return; }

        // アニメーション画面へ
        navigate('omikuji-drawing');

        try {
            const res  = await fetch('/api/omikuji', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            this.showResult(data.result, data.cached);
        } catch (e) {
            navigate('omikuji');
            showToast('おみくじに失敗しました: ' + e.message, 'error');
        }
    },

    showResult(result, cached) {
        // 結果を各要素にセット
        document.getElementById('omikuji-fortune').textContent  = result.fortune  ?? '？';
        document.getElementById('omikuji-item').textContent     = result.item     ?? '？';
        document.getElementById('omikuji-love').textContent     = result.love     ?? '？';
        document.getElementById('omikuji-internet').textContent = result.internet ?? '？';
        document.getElementById('omikuji-oshikatu').textContent = result.oshikatu ?? '？';
        document.getElementById('omikuji-trap').textContent     = result.trap     ?? '？';
        document.getElementById('omikuji-quest').textContent    = result.quest    ?? '？';
        document.getElementById('omikuji-advice').textContent   = result.advice   ?? '？';
        document.getElementById('omikuji-date').textContent     = result.date     ?? '';

        // おすすめキャラクター（コマンド版の埋め込みと表記を揃える: "VOICEVOX:名前(スタイル)"）
        const speakerLabel = result.style_name
            ? `VOICEVOX:${result.speaker_name ?? '？'}(${result.style_name})`
            : (result.speaker_name ?? '？');
        document.getElementById('omikuji-speaker').textContent = speakerLabel;

        const iconEl = document.getElementById('omikuji-speaker-icon');
        if (result.style_icon) {
            iconEl.src = 'data:image/png;base64,' + result.style_icon;
            iconEl.style.display = 'inline-block';
        } else {
            iconEl.style.display = 'none';
        }

        // ラッキーカラー（本日の運勢とは別に、日替わりでランダムに決まる色）。
        // テキストやスウォッチでは明示せず、カード上部ラインの色として表現する。
        const hex = (result.color ?? '9c3b26').replace(/^#/, '');

        // 再表示バナー（カード外）
        document.getElementById('omikuji-cached-note').style.display = cached ? 'flex' : 'none';

        // 運勢ランクによって文字色を変える（配色は style.css の朱色系トークンに合わせている）
        const fortuneEl = document.getElementById('omikuji-fortune');
        const colorMap  = {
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
        fortuneEl.style.color = colorMap[result.fortune] ?? '#26251F'; // --text

        // アクセントカラー（カード上部ラインに、日替わりのラッキーカラーを反映）
        document.getElementById('omikuji-result-card').style.setProperty('--omikuji-color', '#' + hex);

        navigate('omikuji-result');
    },
};
