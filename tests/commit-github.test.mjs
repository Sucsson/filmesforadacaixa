// commitGitHub: lê só os arquivos pedidos e refaz se outra gravação publicou no meio
import { commitGitHub } from '../functions/_sugestoes.js';
let ok = 0, bad = 0; const t = (c, m) => { c ? ok++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const lidos = []; let patches = 0, head = 1;
const fake = async (url, init = {}) => {
  const u = String(url), r = (b, st = 200) => ({ ok: st < 300, status: st, text: async () => (typeof b === 'string' ? b : JSON.stringify(b)) });
  if (/\/git\/ref\/heads\//.test(u)) return r({ object: { sha: 'h' + head } });
  if (/\/git\/commits\/h/.test(u)) return r({ tree: { sha: 't' } });
  if (/\/contents\//.test(u)) { lidos.push(u.split('/contents/')[1].split('?')[0]); return r('export default {};'); }
  if (/\/git\/trees/.test(u)) return r({ sha: 'nt' });
  if (/\/git\/commits$/.test(u)) return r({ sha: 'nc' });
  if (/\/git\/refs\/heads\//.test(u)) { patches++; if (patches === 1) { head++; return r('{"message":"Update is not a fast forward"}', 422); } return r({}); }
  return r({}, 404);
};
const res = await commitGitHub({ GITHUB_TOKEN: 'x' }, (f) => ({ out: { onde: f.onde + '\n' } }), 'teste', fake, ['onde']);
t(lidos.every((p) => p === 'functions/_onde.js') && lidos.length === 2, 'com only=[onde] lê só o _onde.js (o catálogo grande não é baixado)');
t(patches === 2 && res.sha === 'nc', 'se outra gravação publicou no meio, refaz com a versão nova e grava');
console.log(`${ok} ok, ${bad} falharam`); if (bad) process.exitCode = 1;
