/* 社内OSの共通部分：ログイン状態の保持、台帳係の呼び出し、google.script.run の代わり */
(function () {
  const KEY = 'tta_os_session';
  function session() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.token && s.exp > Date.now()) return s;
    } catch (e) { /* 読めなければ未ログイン */ }
    return null;
  }
  const save = s => localStorage.setItem(KEY, JSON.stringify(s));
  const clear = () => localStorage.removeItem(KEY);

  async function post(payload) {
    let body;
    try {
      const res = await fetch(window.OS_CONFIG.API_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), credentials: 'omit',
      });
      body = await res.json();
    } catch (e) {
      throw new Error('サーバーにつながりませんでした。通信を確認して、少し待ってからもう一度お試しください。');
    }
    if (body.error) {
      const err = new Error(body.error);
      err.code = body.code;
      throw err;
    }
    return body.result;
  }

  async function api(action, args) {
    const s = session();
    if (!s) { clear(); throw new Error('ログインしてください。'); }
    try {
      return await post({ action, args: args || [], session: s.token });
    } catch (err) {
      if (err.code === 'auth') {
        sessionStorage.setItem('tta_os_notice', err.message);
        clear(); // 外枠が storage の変化を見てログイン画面に戻る
      }
      throw err;
    }
  }

  window.OS = { KEY, session, save, clear, api, login: idToken => post({ action: 'login', idToken }) };

  // 画面の中身だけを直接開いたときは、外枠（ログイン）へ
  if (window.OS_MAP && window.top === window && !session()) location.replace('./');

  // 進捗ボードと議事録の画面は google.script.run で呼ぶので、同じ形で台帳係につなぐ
  if (window.OS_MAP) {
    const runner = (ok, ng) => new Proxy({}, {
      get(_, name) {
        if (name === 'withSuccessHandler') return f => runner(f, ng);
        if (name === 'withFailureHandler') return g => runner(ok, g);
        return (...args) => {
          api(window.OS_MAP[name], args).then(ok || (() => {}), ng || (e => console.error(e)));
        };
      },
    });
    window.google = { script: { run: runner() } };
  }
})();
