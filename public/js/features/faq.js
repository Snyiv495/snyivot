/*****************
    public/js/features/faq.js
    FAQ機能 (フロントエンド)

    FAQの文章はサーバーの assets/json/faq/faq.json にあり、/api/faq から取得する (GUI用の文章とは別管理)
*****************/

window.FaqFeature = (() => {

    const $ = (id) => document.getElementById(id);

    let categories = [];

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    // ---- 一覧の描画 ----

    function renderCategories(data) {
        $('faq-intro').textContent = data.description;

        $('faq-category-list').replaceChildren(...data.categories.map(category => {
            const row = el('div', 'submenu-row');
            row.dataset.faqCategory = category.id;
            const text = el('div', 'submenu-text');
            text.append(el('div', 'submenu-title', category.label), el('div', 'submenu-desc', category.desc));
            row.append(el('div', 'submenu-icon', category.emoji), text, el('span', 'submenu-arrow', '›'));
            return row;
        }));

        $('faq-sidebar-nav').querySelectorAll('.sidebar-link').forEach(link => link.remove());
        $('faq-sidebar-nav').append(...data.categories.map(category => {
            const link = el('div', 'sidebar-link', category.label);
            link.dataset.faqCategory = category.id;
            return link;
        }));
    }

    function renderCategory(category) {
        $('faq-detail-title').textContent = category.title;
        $('faq-question-list').replaceChildren(...category.questions.map((question, index) => {
            const row = el('div', 'faq-q-row', question.label);
            row.addEventListener('click', () => renderAnswer(category, index));
            return row;
        }));
        navigate('faq-detail');
    }

    function renderAnswer(category, index) {
        const question = category.questions[index];
        $('faq-answer-title').textContent = question.label;
        $('faq-answer-body').textContent = question.answer;

        $('faq-answer-fields').replaceChildren(...question.fields.map(field => {
            const wrap = el('div', 'faq-field');
            wrap.append(el('div', 'faq-field-name', field.name), el('div', 'faq-field-value', field.value));
            return wrap;
        }));

        $('faq-answer-back').onclick = () => renderCategory(category);
        navigate('faq-answer');
    }

    return {
        async init() {
            // カテゴリは後から描画されるため、クリックは親要素でまとめて受ける (サイドバーも同様)
            document.addEventListener('click', (e) => {
                const target = e.target.closest('[data-faq-category]');
                const category = categories.find(c => c.id === target?.dataset.faqCategory);
                if (category) renderCategory(category);
            });

            try {
                const data = await Api.get('/api/faq');
                categories = data.categories;
                renderCategories(data);
            } catch (e) {
                $('faq-intro').textContent = 'FAQを読み込めませんでした。再読み込みしてください';
            }
        },
    };
})();
