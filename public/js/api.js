/*****************
    public/js/api.js
    サーバーAPIの呼び出し (認証トークンの付与とエラー処理)
*****************/

window.Api = {

    // 失敗時はサーバーが返したメッセージ付きのErrorを投げる
    async request(method, path, { params, body } = {}) {
        const headers = {};
        if (body) headers['Content-Type'] = 'application/json';
        if (window.App?.token) headers.Authorization = `Bearer ${window.App.token}`;

        const res = await fetch(params ? `${path}?${new URLSearchParams(params)}` : path, {
            method,
            headers,
            body: body ? JSON.stringify(body) : undefined,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? `通信に失敗しました (${res.status})`);
        return data;
    },

    get(path, params) { return this.request('GET', path, { params }); },
    post(path, body)  { return this.request('POST', path, { body }); },
};
