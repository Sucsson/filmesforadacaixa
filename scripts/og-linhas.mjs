// Linhas do catálogo no mesmo formato de /api/catalog (para scripts/og-imagens.py). Uso: node scripts/og-linhas.mjs > /tmp/rows.json
const R = new URL('../functions/', import.meta.url).pathname;
const m = async (f) => (await import(R + f));
const [C, CU, IN, AD, BA, TE, G, P] = await Promise.all(['_catalog.js', '_curadoria.js', '_inclusao.js', '_adaptacoes.js', '_bastidores.js', '_tecnica.js', '_grau.js', '_pesado.js'].map(m));
const TEC = TE.default;
const tec = (t) => { const f = TEC[t]; if (!f) return ''; const o = {}; for (const k of ['di', 'ro', 'el', 'ps', 'pr', 'ba', 'cu', 'cf']) if (f[k]) o[k] = f[k]; return o; };
const rows = C.default.map((d) => [...d, ...(CU.default[d[0]] || ['', 'E', '', '', '']), IN.default[d[0]] || '', AD.default[d[0]] || '', BA.default[d[0]] || '', tec(d[0]), [], G.grauPublico(d[0]), '', P.avisoDe(d[0])]);
process.stdout.write(JSON.stringify(rows));
