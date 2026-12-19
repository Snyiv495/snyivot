/*****************
    public/js/speakers.js
    VOICEVOXスピーカーの一覧と、選択UIの共通処理
*****************/

window.SpeakerStore = {
    list: [],

    // 失敗時はErrorを投げる
    async load() {
        this.list = await Api.get('/api/speakers');
    },

    find(speakerUuid) {
        return this.list.find(s => s.speaker_uuid === speakerUuid) ?? null;
    },

    // <select> に全スピーカーを並べる
    fillSelect(select) {
        select.replaceChildren(...this.list.map(s => new Option(s.name, s.speaker_uuid)));
    },

    // スタイル選択のチップを描画し、選択状態になったスタイルIDを返す
    // currentStyleId がそのスピーカーに無ければ先頭のスタイルが選ばれる
    renderChips(container, speakerUuid, currentStyleId, onSelect) {
        const styles = this.find(speakerUuid)?.styles ?? [];
        const selected = styles.find(s => s.id === currentStyleId) ?? styles[0];

        container.replaceChildren(...styles.map(style => {
            const chip = document.createElement('div');
            chip.className = 'style-chip' + (style === selected ? ' active' : '');
            chip.textContent = style.name;
            chip.addEventListener('click', () => {
                [...container.children].forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                onSelect(style.id);
            });
            return chip;
        }));

        return selected?.id ?? null;
    },
};
