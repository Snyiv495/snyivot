/*****************
    public/js/features/read.js
    読み上げ機能 (Activity画面)

    ※ src/api/read.js (バックエンド) と同名のファイルがあるので注意
       共有・アップロード時は必ずこのパス (public/js/features/read.js) で区別すること
*****************/

(() => {
    const $ = (id) => document.getElementById(id);
    const SLIDER_SCALE = 100;       // スライダーは整数で動かし、100で割った値を設定値とする
    const SAMPLE_LABEL = '▶ サンプルを再生';

    // ================================================================
    // 共通部品
    // ================================================================

    function el(tag, className, text) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text != null) element.textContent = text;
        return element;
    }

    function guildParams() {
        if (!window.App.guildId) throw new Error('ギルド内のアクティビティでのみ利用できます');
        return { guildId: window.App.guildId };
    }

    // 辞書やギルド設定の通知先として、Activityを起動したチャンネルを渡す
    function noticeParams() {
        return { noticeChannelId: window.App.channelId };
    }

    // テキストチャンネルは「#」、テキストチャット機能のあるボイスチャンネルは「🔊」を付けて表示する
    function channelLabel(channel) {
        return (channel.type === 'voice' ? '🔊 ' : '#') + channel.name;
    }

    function emptyRow(text) {
        return el('div', 'channel-row-empty', text);
    }

    // チャンネル名の行。onEnd を渡すと終了ボタンが付く
    function channelRow(channel, onEnd) {
        const row = el('div', 'channel-row');
        row.append(el('span', 'channel-name', channelLabel(channel)));
        if (onEnd) {
            const button = el('button', 'btn btn-danger', '終了');
            button.addEventListener('click', () => { button.disabled = true; onEnd(); });
            row.append(button);
        }
        return row;
    }

    // 空欄ならundefined、整数ならその値、それ以外はエラー
    function readOptionalInt(inputId) {
        const text = $(inputId).value.trim();
        if (text === '') return undefined;
        if (!/^\d+$/.test(text)) throw new Error('アクセント位置と優先度は0以上の整数で入力してください');
        return parseInt(text, 10);
    }

    // サンプル音声 (同時に再生するのは1つだけ)
    const sample = { audio: new Audio(), button: null, id: 0 };

    function stopSample() {
        sample.audio.pause();
        if (sample.button) {
            sample.button.disabled = false;
            sample.button.textContent = SAMPLE_LABEL;
            sample.button = null;
        }
    }

    function playSample(url, button) {
        stopSample();
        const id = ++sample.id;
        sample.button = button;
        button.disabled = true;
        button.textContent = '再生中...';
        sample.audio.src = url;
        // 別のサンプルに切り替えたときに、前のplay()の失敗が新しい再生を止めないよう、IDで見分ける
        sample.audio.play().catch(() => { if (id === sample.id) stopSample(); });
    }

    sample.audio.addEventListener('ended', stopSample);
    sample.audio.addEventListener('error', () => {
        stopSample();
        showToast('サンプルを再生できませんでした', 'error');
    });

    // ================================================================
    // 設定パネル (ユーザー設定とギルド設定で共通)
    // ================================================================

    // prefix : 画面内の要素IDの接頭辞 (ユーザー設定は無し、ギルド設定は 'guild-')
    // params : スライダーで調整する数値 (VOICEVOXのプロパティ名と揃える)
    // texts / toggles : { APIの項目名 : 要素ID }
    // notice : 保存したときにチャンネルへ通知するか
    function createPanel({ scope, prefix, params, texts = {}, toggles = {}, notice = false, onLoad }) {
        const id = (name) => $(prefix + name);
        const slider = (param) => id(`${param}-slider`);

        return {
            speakerUuid: null,
            styleId: null,

            init() {
                if (SpeakerStore.list.length > 0) SpeakerStore.fillSelect(id('speaker-select'));

                id('speaker-select').addEventListener('change', (e) => {
                    this.speakerUuid = e.target.value;
                    this.renderStyles(null);
                });
                id('speaker-preview-img').addEventListener('error', (e) => { e.target.style.display = 'none'; });
                id('speaker-preview-play-btn').addEventListener('click', (e) => {
                    const query = new URLSearchParams({ speakerUuid: this.speakerUuid, styleId: this.styleId });
                    playSample(`/api/voice-sample?${query}`, e.currentTarget);
                });
                params.forEach(param => {
                    slider(param).addEventListener('input', () => this.showSliderValue(param));
                });
                $(`save-${scope}-btn`).addEventListener('click', () => this.saveWithFeedback());
            },

            // VOICEVOXのプロパティに合わせてスライダーの範囲を設定する
            applyRange(vv_property) {
                params.forEach(param => {
                    slider(param).min = Math.round(vv_property[`${param}_min`] * SLIDER_SCALE);
                    slider(param).max = Math.round(vv_property[`${param}_max`] * SLIDER_SCALE);
                });
            },

            showSliderValue(param) {
                id(`${param}-val`).textContent = (slider(param).value / SLIDER_SCALE).toFixed(2);
            },

            renderStyles(currentStyleId) {
                this.styleId = SpeakerStore.renderChips(id('style-chips'), this.speakerUuid, currentStyleId, (styleId) => {
                    this.styleId = styleId;
                    this.updatePreview();
                });
                this.updatePreview();
            },

            async updatePreview() {
                const { speakerUuid, styleId } = this;
                const section = id('speaker-preview-section');
                if (!speakerUuid || styleId == null) {
                    section.style.display = 'none';
                    return;
                }
                try {
                    const info = await Api.get('/api/style-info', { speakerUuid, styleId });
                    if (speakerUuid !== this.speakerUuid || styleId !== this.styleId) return;   // 待っている間に選び直された

                    const img = id('speaker-preview-img');
                    if (info.icon) img.src = `data:image/png;base64,${info.icon}`;
                    img.style.display = info.icon ? 'block' : 'none';
                    id('speaker-preview-name').textContent = info.name;
                    section.style.display = 'block';
                } catch {
                    section.style.display = 'none';
                }
            },

            // サーバーの現在値を画面に反映する
            async load() {
                const setting = await Api.get(`/api/read/${scope}`, guildParams());

                const speaker = SpeakerStore.find(setting.speakerUuid) ?? SpeakerStore.list[0];
                this.speakerUuid = speaker?.speaker_uuid ?? null;
                if (this.speakerUuid) id('speaker-select').value = this.speakerUuid;
                this.renderStyles(setting.styleId);

                params.forEach(param => {
                    slider(param).value = Math.round(setting[param] * SLIDER_SCALE);
                    this.showSliderValue(param);
                });
                for (const [key, inputId] of Object.entries(texts)) $(inputId).value = setting[key] ?? '';
                for (const [key, inputId] of Object.entries(toggles)) $(inputId).checked = !!setting[key];
                onLoad?.(setting);
            },

            async saveWithFeedback() {
                try {
                    await withBtn(`save-${scope}-btn`, '保存中...', async () => {
                        const body = { ...guildParams(), ...(notice ? noticeParams() : {}), speakerUuid: this.speakerUuid, styleId: this.styleId };
                        params.forEach(param => { body[param] = slider(param).value / SLIDER_SCALE; });
                        for (const [key, inputId] of Object.entries(texts)) body[key] = $(inputId).value.trim();
                        for (const [key, inputId] of Object.entries(toggles)) body[key] = $(inputId).checked;
                        await Api.post(`/api/read/${scope}`, body);
                    });
                    showToast('設定を保存しました');
                } catch (e) {
                    showToast(`保存失敗: ${e.message}`, 'error');
                }
            },
        };
    }

    // ================================================================
    // 読み上げ機能
    // ================================================================

    window.ReadFeature = {
        property: null,     // /api/read/property (設定値の範囲など)
        panels: {},
        status: null,       // /api/read/status
        statusError: null,

        async init() {
            // 一部が取得できなくても画面は使えるようにしておく
            await Promise.all([
                SpeakerStore.load().catch(e => {
                    console.error('[ReadFeature] speakers:', e.message);
                    [$('speaker-select'), $('guild-speaker-select')].forEach(select => select.replaceChildren(new Option('読み込み失敗', '')));
                }),
                Api.get('/api/read/property').then(property => { this.property = property; })
                    .catch(e => console.error('[ReadFeature] property:', e.message)),
            ]);

            this.panels = {
                user: createPanel({
                    scope: 'user',
                    prefix: '',
                    params: ['pitch', 'intonation'],
                    texts: { username: 'username-input', honorific: 'honorific-input' },
                    onLoad: (setting) => { $('user-override-note').style.display = setting.overridden ? 'block' : 'none'; },
                }),
                guild: createPanel({
                    scope: 'guild',
                    prefix: 'guild-',
                    params: ['speed', 'pitch', 'intonation', 'volume'],
                    toggles: { override: 'guild-override-toggle' },
                    notice: true,
                }),
            };
            Object.values(this.panels).forEach(panel => panel.init());

            $('read-start-btn').addEventListener('click', () => this.start());
            $('dict-add-btn').addEventListener('click', () => this.dictAdd());
            $('dict-del-btn').addEventListener('click', () => this.dictDel());

            if (this.property) this.applyProperty(this.property);
        },

        applyProperty({ voicevox, dictionary, format }) {
            Object.values(this.panels).forEach(panel => panel.applyRange(voicevox));

            // 「声の高さ」→「声の高さ（-0.15 〜 0.15）」
            document.querySelectorAll('[data-range]').forEach(hint => {
                const param = hint.dataset.range;
                hint.dataset.label ??= hint.textContent;
                hint.textContent = `${hint.dataset.label}（${voicevox[`${param}_min`].toFixed(2)} 〜 ${voicevox[`${param}_max`].toFixed(2)}）`;
            });

            $('dict-surface-input').maxLength = dictionary.surface_max;
            $('dict-kana-input').maxLength = dictionary.pronunciation_max;
            $('dict-priority-input').placeholder = `${dictionary.priority_min}〜${dictionary.priority_max}`;
            $('honorific-input').placeholder = `未設定なら「${format.honorific}」`;
        },

        // 画面を開いたときの読み込み (navigate.js と sdk.js から呼ばれる)
        onEnter(screen) {
            if (!window.App.userId) {   // 認証待ち。完了後に sdk.js がもう一度呼ぶ
                this.renderStatus();
                return;
            }

            const load = {
                'read-menu':     () => this.refresh(),
                'read-start':    () => this.refresh().then(() => this.loadStartChannels()),
                'read-end':      () => this.refresh(),
                'read-dict-del': () => this.loadDictList(),
                'read-user':     () => this.panels.user.load(),
                'read-guild':    () => this.panels.guild.load(),
            }[screen];
            load?.().catch(e => showToast(e.message, 'error'));
        },

        // ------------------------------------------------------------
        // 読み上げの状態・開始・終了
        // ------------------------------------------------------------

        // 状態を取得して、状態ページ・終了ページ・サイドバーのランプに反映する
        async refresh() {
            this.status = null;
            this.statusError = null;
            this.renderStatus();
            this.renderEndList();

            try {
                this.status = await Api.get('/api/read/status', guildParams());
            } catch (e) {
                this.statusError = e.message;
            }
            this.renderStatus();
            this.renderEndList();
        },

        renderStatus() {
            const { status, statusError } = this;
            const channels = status?.textChannels ?? [];
            const reading = channels.length > 0;

            let text = '確認中…';
            if (!window.App.userId) text = window.App.authFailed ? '認証に失敗しました' : '認証中…';
            else if (statusError) text = `取得に失敗しました（${statusError}）`;
            else if (status) text = !status.voiceChannel ? 'VC未参加' : reading ? '読み上げ中' : '停止中';

            const badge = $('read-status-badge');
            badge.textContent = text;
            badge.className = 'read-status-badge ' + (reading ? 'on' : 'off');

            $('read-status-vc-row').style.display = status?.voiceChannel ? 'flex' : 'none';
            $('read-status-vc').textContent = status?.voiceChannel?.name ?? '―';
            $('read-status-channels-section').style.display = reading ? 'block' : 'none';
            $('read-status-channel-list').replaceChildren(...channels.map(channel => channelRow(channel)));
            $('read-tab-lamp')?.classList.toggle('on', reading);
        },

        renderEndList() {
            const { status, statusError } = this;
            const list = $('read-end-channel-list');

            if (statusError) list.replaceChildren(emptyRow(`取得に失敗しました（${statusError}）`));
            else if (!status) list.replaceChildren(emptyRow('読み込み中…'));
            else if (!status.voiceChannel) list.replaceChildren(emptyRow('ボイスチャンネルに参加していません'));
            else if (status.textChannels.length === 0) list.replaceChildren(emptyRow('現在読み上げ中のチャンネルはありません'));
            else list.replaceChildren(...status.textChannels.map(channel => channelRow(channel, () => this.end(channel.id))));
        },

        // 開始ページの選択肢 (読み上げ中のチャンネルを除く)。参加中のVCがあればそれを初期選択にする
        async loadStartChannels() {
            const select = $('read-start-channel-select');
            const voiceChannel = this.status?.voiceChannel;
            const reading = new Set((this.status?.textChannels ?? []).map(channel => channel.id));

            const channels = await Api.get('/api/read/channels', guildParams());
            const candidates = channels.filter(channel => !reading.has(channel.id));

            // 選び直しても、読み込み中に選んでいたチャンネルが残っていればそのまま選択しておく
            const selected = select.value;
            if (candidates.length > 0) select.replaceChildren(...candidates.map(channel => new Option(channelLabel(channel), channel.id)));
            else select.replaceChildren(new Option('開始できるチャンネルがありません', ''));
            const initial = [selected, voiceChannel?.id].find(id => candidates.some(channel => channel.id === id));
            if (initial) select.value = initial;

            $('read-start-btn').disabled = !voiceChannel || candidates.length === 0;
            $('read-start-hint').textContent = this.statusError
                ? `状態を取得できませんでした（${this.statusError}）`
                : voiceChannel
                    ? '選んだチャンネルを、自分が参加中のVCで読み上げます'
                    : 'ボイスチャンネルに参加してから開始してください';
        },

        async start() {
            const channelId = $('read-start-channel-select').value;
            if (!channelId) { showToast('チャンネルを選択してください', 'error'); return; }

            try {
                await withBtn('read-start-btn', '開始中...', async () => {
                    const { textChannel } = await Api.post('/api/read/start', { ...guildParams(), channelId });
                    showToast(`${channelLabel(textChannel)} の読み上げを開始しました`);
                });
            } catch (e) {
                showToast(e.message, 'error');
            }
            await this.refresh();
            await this.loadStartChannels().catch(e => showToast(e.message, 'error'));
        },

        async end(channelId) {
            try {
                await Api.post('/api/read/end', { ...guildParams(), channelId });
                showToast('読み上げを終了しました');
            } catch (e) {
                showToast(e.message, 'error');
            }
            await this.refresh();
        },

        // ------------------------------------------------------------
        // 辞書
        // ------------------------------------------------------------

        async dictAdd() {
            try {
                const surface = $('dict-surface-input').value.trim();
                const kana = $('dict-kana-input').value.trim();
                if (!surface || !kana) throw new Error('語句と読みを入力してください');
                const accent = readOptionalInt('dict-accent-input');
                const priority = readOptionalInt('dict-priority-input');

                await withBtn('dict-add-btn', '追加中...', () =>
                    Api.post('/api/read/dict/add', { ...guildParams(), ...noticeParams(), surface, kana, accent, priority }));
                showToast(`「${surface}」を辞書に追加しました`);
                ['dict-surface-input', 'dict-kana-input', 'dict-accent-input', 'dict-priority-input'].forEach(inputId => { $(inputId).value = ''; });
            } catch (e) {
                showToast(`失敗: ${e.message}`, 'error');
            }
        },

        async dictDel() {
            try {
                const surface = $('dict-del-surface-input').value.trim();
                if (!surface) throw new Error('語句を入力してください');

                await withBtn('dict-del-btn', '削除中...', () =>
                    Api.post('/api/read/dict/del', { ...guildParams(), ...noticeParams(), surface }));
                showToast(`「${surface}」を削除しました`);
                $('dict-del-surface-input').value = '';
                await this.loadDictList();
            } catch (e) {
                showToast(`失敗: ${e.message}`, 'error');
            }
        },

        // 登録済みの辞書。語句を選ぶと削除欄に入力される
        async loadDictList() {
            const list = $('dict-word-list');
            list.replaceChildren(emptyRow('読み込み中…'));
            try {
                const words = await Api.get('/api/read/dict', guildParams());
                if (words.length === 0) {
                    list.replaceChildren(emptyRow('登録されている単語はありません'));
                    return;
                }
                list.replaceChildren(...words.map(word => {
                    const row = el('div', 'channel-row');
                    row.style.cursor = 'pointer';
                    row.append(el('span', 'channel-name', word.surface), el('span', 'channel-kana', word.pronunciation));
                    row.addEventListener('click', () => {
                        $('dict-del-surface-input').value = word.surface;
                        $('dict-del-surface-input').focus();
                    });
                    return row;
                }));
            } catch (e) {
                list.replaceChildren(emptyRow(`取得に失敗しました（${e.message}）`));
            }
        },
    };
})();
