// Protótipo navegável da Maratona (12/12/2026): o site real (index.html + app.js), com o servidor simulado neste navegador.
// Nada sai daqui: nenhuma conta, e-mail ou cobrança de verdade. Filmes e escolhas vêm das regras reais, calculadas antes.
(function () {
  const D = window.__D;
  const K = 'proto:st';
  const get = () => { try { return JSON.parse(localStorage.getItem(K)) || { fase: 'visitante' }; } catch (e) { return { fase: 'visitante' }; } };
  const put = (s) => { try { localStorage.setItem(K, JSON.stringify(s)); } catch (e) {} };
  const limpa = () => { try { Object.keys(localStorage).filter((k) => !k.startsWith('pcf:tema')).forEach((k) => localStorage.removeItem(k)); } catch (e) {} };
  window.__proto = { get, put, limpa };
  const logado = () => !['visitante', 'link'].includes(get().fase);
  const sess = { access_token: 'proto', user: { id: 'proto-user', email: 'voce@exemplo.com' } };
  const subs = [];
  window.__sb = { auth: {
    getSession: async () => ({ data: { session: logado() ? sess : null } }),
    refreshSession: async () => ({ data: { session: logado() ? sess : null } }),
    onAuthStateChange(fn) { subs.push(fn); return { data: { subscription: { unsubscribe() {} } } }; },
    signOut: async () => { put({ fase: 'visitante' }); return {}; },
    signInWithOtp: async () => { const s = get(); s.fase = 'link'; put(s); setTimeout(() => window.__protoPainel && window.__protoPainel(), 50); return { error: null }; },
    signInWithIdToken: async () => ({ error: { message: 'Indisponível no protótipo' } }),
  }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }), rpc: async () => ({ data: null }) };
  const J = (b, s = 200) => Promise.resolve(new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } }));
  const F = (t, extra = {}) => ({ ...D.FILMS[t], ...extra });
  function picks(s) {
    const st = s || get(), n = (st.films || []).length;
    if (!n) return { ready: true, used: 0, left: 3, trilha_done: false, trilha_left: 1, chat_left: 0, paid: 0, chat_credits: 0, pend: 0 };
    return { ready: true, used: 3, left: 0, trilha_done: true, trilha_left: 0, chat_left: 0, paid: 0, chat_credits: 0, pend: 3 - n };
  }
  const films = (st) => (st.films || []).map((x) => F(x.t, x.x || {}));
  const resp = (st, extra = {}) => ({ film: films(st)[0], why: (st.films[0] || {}).x ? st.films[0].x.why : [], films: films(st), pend: 3 - st.films.length, picks: picks(st), ...extra });
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, init = {}) => {
    const p = String(url), m = (init.method || 'GET').toUpperCase();
    let b = {}; try { b = init.body ? JSON.parse(init.body) : {}; } catch (e) {}
    if (!p.startsWith('/api/')) return realFetch(url, init);
    const st = get();
    if (p.startsWith('/api/config')) return J({ supabaseUrl: 'https://proto.local', supabaseAnonKey: 'proto', google: false });
    if (p.startsWith('/api/me')) return J(logado() ? { loggedIn: true, active: false, admin: false, email: sess.user.email, nick: 'Você', regras: true, pontos: 0, picks: picks(st) } : { loggedIn: false });
    if (p.startsWith('/api/catalog')) return J([]);
    if (p.startsWith('/api/chat') && m === 'GET') return J({ chat: 0, mode: 'picks', on: true, history: [], picks: picks(st) });
    if (p.startsWith('/api/trilha')) {
      if (m === 'GET') return st.films && st.films.length ? J(resp(st)) : J({ film: null, picks: picks(st), outras: [] });
      if (b.answers) { // Quiz: 1º ingresso
        if (st.films && st.films.length) return J(resp(st, { again: true }));
        const q = D.QUIZ[String(b.answers)[0]] || D.QUIZ.r; st.fase = 'conta'; st.films = [{ t: q.t, x: { why: q.why } }]; put(st);
        return J(resp(st));
      }
      if (b.resgate === 2 && typeof b.ler === 'string') { const l = D.LER[b.ler]; return J(l || { entendi: [], feijao: false }); }
      if (b.resgate === 2) {
        if (!st.films || st.films.length !== 1) return J(resp(st, { again: true }));
        const a = b.ajuste || {}, v = a.d ? 'f' + a.d : 't' + (a.tm || 'm'), tb = D.CHAT[st.films[0].t] || {};
        const r = tb[(D.LER[a.txt] ? a.txt : '') + '|' + v] || tb['|' + v] || Object.values(tb)[0];
        st.films.push({ t: r.t, x: { why: r.why, aj: { k: D.LER[a.txt] ? 'chat' : 'livre', entendi: r.entendi } } }); put(st);
        return J(resp(st, { novo: r.t }));
      }
      if (b.resgate === 3 && b.filtros) {
        if (!st.films || st.films.length !== 2) return J(resp(st, { again: true }));
        const f = b.filtros, usados = st.films.map((x) => x.t);
        const c = (D.FIL[f.p + f.e + f.g] || []).filter((x) => !usados.includes(x.t));
        if (b.escolha == null) return J({ sel: c.length, exato: c.filter((x) => x.n === 3).length });
        const x = c[b.escolha]; if (!x) return J({ error: 'escolha' }, 400);
        st.films.push({ t: x.t, x: { why: x.why, pm: x.mp ? f.p : undefined, ex: f.e, aj: { k: 'filtros', ...f, exato: x.n === 3 } } }); put(st);
        return J(resp(st, { novo: x.t }));
      }
      return J({ error: 'x' }, 400);
    }
    return J({});
  };
})();
// Painel do protótipo: pular etapas, recomeçar e simular a abertura do link do e-mail.
(function () {
  const P = window.__proto, D = window.__D;
  const ir = (s) => { P.limpa(); P.put(s); location.reload(); };
  const um = () => { const q = D.QUIZ.p; return [{ t: q.t, x: { why: q.why } }]; };
  const dois = () => { const a = um(); const tb = D.CHAT[a[0].t]; const k = Object.keys(tb).find((k) => k.startsWith('Algo para dar boas risadas|f=')) || Object.keys(tb)[0]; const r = tb[k]; a.push({ t: r.t, x: { why: r.why, aj: { k: 'chat', entendi: r.entendi } } }); return a; };
  const tres = () => { const a = dois(); const c = D.FIL.Tna.filter((x) => !a.some((y) => y.t === x.t)); a.push({ t: c[0].t, x: { why: c[0].why, pm: 'T', ex: 'n', aj: { k: 'filtros', p: 'T', e: 'n', g: 'a', exato: c[0].n === 3 } } }); return a; };
  function painel() {
    let el = document.getElementById('protoP');
    if (!el) { el = document.createElement('aside'); el.id = 'protoP'; document.body.append(el); }
    if (!el.dataset.aberto) el.dataset.aberto = innerWidth < 700 && P.get().fase !== 'link' ? '0' : '1';
    const s = P.get(), aberto = el.dataset.aberto !== '0' || s.fase === 'link';
    el.innerHTML = `<button type="button" class="pt" data-p="tg">${aberto ? '▾' : '▸'} Protótipo da Maratona</button>`
      + (aberto ? `<div class="pb"><p>Servidor simulado neste navegador: nada é enviado.</p>`
      + (s.fase === 'link' ? '<button type="button" class="pk" data-p="link">📩 Abrir o link do e-mail</button>' : '')
      + '<button type="button" data-p="v">1. Visitante (início)</button><button type="button" data-p="c">Conta nova, sem ingresso</button><button type="button" data-p="1">2. Com o 01 (vai para o Chat)</button><button type="button" data-p="2">3. Com 01 e 02 (vai para os Filtros)</button><button type="button" data-p="3">Maratona completa</button></div>' : '');
  }
  window.__protoPainel = painel;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#protoP [data-p]'); if (!b) return;
    const v = b.dataset.p, el = document.getElementById('protoP');
    if (v === 'tg') { el.dataset.aberto = el.dataset.aberto === '0' ? '1' : '0'; painel(); return; }
    if (v === 'link') { const s = P.get(); s.fase = 'conta'; P.put(s); location.reload(); return; }
    if (v === 'v') ir({ fase: 'visitante' });
    if (v === 'c') ir({ fase: 'conta' });
    if (v === '1') ir({ fase: 'conta', films: um() });
    if (v === '2') ir({ fase: 'conta', films: dois() });
    if (v === '3') ir({ fase: 'conta', films: tres() });
  });
  addEventListener('DOMContentLoaded', () => {
    painel();
    // A janela da trilha fica por cima de tudo: o botão que simula o link do e-mail entra dentro dela.
    const tb = document.getElementById('trBody');
    if (tb) new MutationObserver(() => {
      if (P.get().fase !== 'link' || tb.querySelector('.protolink') || !/Abra o link que enviamos/.test(tb.textContent)) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'trgo gold protolink'; b.textContent = '📩 Protótipo: abrir o link do e-mail';
      b.onclick = () => { const s = P.get(); s.fase = 'conta'; P.put(s); location.reload(); };
      (tb.querySelector('.trfade') || tb).append(b);
    }).observe(tb, { childList: true, subtree: true });
  });
})();
