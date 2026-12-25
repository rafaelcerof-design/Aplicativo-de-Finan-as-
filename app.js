"use strict";
const { SUPABASE_URL, SUPABASE_KEY } = window.APP_CONFIG;
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $app = document.getElementById("app");

/* ---------- constantes ---------- */
const ICON = { Moradia: "🏠", Escola: "🎒", Contas: "💡", Mercado: "🛒", "Combustível": "⛽", "Alimentação fora": "🍽️", "Saúde": "🩺", "Veículo": "🏍️", Compras: "🛍️", "Dízimo": "🙏", "Cartão": "💳", Metas: "🎯", Outros: "📦", "Salário": "💼", Extra: "✨", "Sem categoria": "🏷️", Hospedagem: "🛏️", "Alimentação": "🍴", Passeios: "🎡", "Pedágio": "🛣️", Transporte: "🚌" };
const CATS_OUT = ["Moradia", "Escola", "Contas", "Mercado", "Combustível", "Alimentação fora", "Saúde", "Veículo", "Compras", "Dízimo", "Cartão", "Metas", "Outros"];
const CATS_IN = ["Salário", "Extra", "Outros"];
const METHODS = ["Pix", "Cartão Bradesco", "Cartão Nubank", "Boleto", "Débito", "Dinheiro"];
const PALETTE = ["#820AD1", "#21C25E", "#F5A524", "#E5484D", "#3B82F6", "#14B8A6", "#EC4899", "#8B5CF6", "#64748B", "#F97316", "#0EA5E9", "#84CC16", "#A855F7"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const TCATS = ["Combustível", "Hospedagem", "Alimentação", "Passeios", "Compras", "Pedágio", "Transporte", "Outros"];
const KINDS = { reserva: "Reserva de emergência", familia: "Fundo da família", anual: "Metas do ano" };

// modelos genericos: o repositorio e publico, nao coloque dados pessoais aqui
const TPL_REC = [
  ["Aluguel / prestação da casa", 0, 5, "Moradia"], ["Escola", 0, 5, "Escola"], ["Luz", 0, 15, "Contas"], ["Água", 0, 20, "Contas"],
  ["Internet", 0, 10, "Contas"], ["Dízimo", 0, 10, "Dízimo"], ["Fatura do cartão", 0, 10, "Cartão"]
];
const TPL_GOALS = [
  ["reserva", "Reserva de emergência (3 meses de despesas)", 0],
  ["familia", "Meta da família", 0], ["familia", "Reserva para imprevistos", 0],
  ["anual", "Viagem", 0], ["anual", "Curso", 0], ["anual", "Saúde", 0]
];
const TPL_PROJ = [
  ["Viagem em família", "Lazer", 0], ["Aniversário", "Celebração", 0], ["Curso", "Educação", 0], ["Cuidados com a saúde", "Saúde", 0],
  ["Compra planejada", "Patrimônio", 0], ["Novo projeto de renda", "Renda extra", 0]
];

const S = { user: null, hid: null, hname: "", code: "", tab: "home", sub: "goals", filter: "all", month: today().slice(0, 7), year: null, tx: [], rec: [], goals: [], proj: [], trips: [], texp: [], trip: null, inst: [] };

/* ---------- utilitarios ---------- */
function today() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function shift(m, n) { const [y, mo] = m.split("-").map(Number), d = new Date(y, mo - 1 + n, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
function mlabel(m) { const [y, mo] = m.split("-").map(Number); return MESES[mo - 1] + " " + y; }
const uname = () => (S.user?.user_metadata?.name || (S.user?.email || "?").split("@")[0]).trim();
const brl = v => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function toast(t) { const e = document.getElementById("toast"); e.textContent = t; e.classList.add("show"); setTimeout(() => e.classList.remove("show"), 2800); }
function addMonths(iso, n) {
  const [y, m, d] = iso.split("-").map(Number), t = new Date(y, m - 1 + n, 1), last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(Math.min(d, last)).padStart(2, "0");
}
function parseMoney(s) {
  s = String(s).trim().replace(/R\$|\s/g, ""); const neg = s.startsWith("-"); if (neg) s = s.slice(1);
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");       // 1.234,56
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); // 1.500 = mil e quinhentos
  const n = Number(s) || 0; return neg ? -n : n;
}
const mref = t => t.ref_month || t.date.slice(0, 7);
const inMonth = (t, m) => mref(t) === m;
function stats(m) {
  const l = S.tx.filter(t => inMonth(t, m));
  const ent = l.filter(t => t.type === "entrada").reduce((a, t) => a + +t.amount, 0);
  const sai = l.filter(t => t.type === "saida").reduce((a, t) => a + +t.amount, 0);
  const pend = l.filter(t => t.type === "saida" && !t.paid).reduce((a, t) => a + +t.amount, 0);
  return { l, ent, sai, pend, saldo: ent - sai, pct: ent ? Math.round(sai / ent * 100) : 0 };
}

/* ---------- janela (bottom sheet) ---------- */
function sheet(title, body, ready) {
  closeSheet();
  const d = document.createElement("div"); d.id = "ov";
  d.innerHTML = `<div class="sh"><div class="grab"></div><div class="top"><h2>${title}</h2><button class="x" id="shx">✕</button></div>${body}</div>`;
  document.body.appendChild(d);
  d.onclick = e => { if (e.target === d) closeSheet(); };
  document.getElementById("shx").onclick = closeSheet;
  ready && ready(d);
}
function closeSheet() { const o = document.getElementById("ov"); if (o) o.remove(); }
const $ = id => document.getElementById(id);
const opts = (arr, sel) => arr.map(c => `<option${c === sel ? " selected" : ""}>${esc(c)}</option>`).join("");

/* ---------- login ---------- */
function viewAuth(mode = "in", msg = "") {
  $app.innerHTML = `<div class="lg"><div class="box"><h1>💰 Controle Financeiro</h1><p>seu dinheiro organizado</p>
  <label>E-mail</label><input id="em" type="email" autocomplete="email">
  <label>Senha</label><input id="pw" type="password" autocomplete="${mode === "in" ? "current-password" : "new-password"}">
  <label class="ck"><input type="checkbox" id="sp"> Mostrar senha</label>
  ${mode === "up" ? '<label>Seu nome (opcional)</label><input id="nm" placeholder="como quer aparecer no app" autocomplete="name"><label>Código de convite (opcional)</label><input id="ic" placeholder="só se alguém te convidou" autocomplete="off"><div class="hint">Pode deixar em branco. Você também pode entrar em uma família depois, na tela Conta.</div>' : ""}
  <button class="btn" id="go">${mode === "in" ? "Entrar" : "Criar conta"}</button>
  <div class="err">${esc(msg)}</div>
  ${mode === "in" ? '<button class="link" id="fp">Esqueci a senha</button>' : ""}
  <button class="link" id="sw">${mode === "in" ? "Não tenho conta — criar" : "Já tenho conta — entrar"}</button></div></div>`;
  $("sw").onclick = () => viewAuth(mode === "in" ? "up" : "in");
  if ($("fp")) $("fp").onclick = async () => {
    const email = $("em").value.trim().toLowerCase(); if (!email) return viewAuth("in", "Digite seu e-mail e toque em \"Esqueci a senha\" de novo.");
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    viewAuth("in", error ? "Erro: " + error.message : "Se o e-mail existir, enviei um link para criar a nova senha. Veja também o spam.");
  };
  $("sp").onchange = () => { $("pw").type = $("sp").checked ? "text" : "password"; };
  $("go").onclick = async () => {
    const email = $("em").value.trim().toLowerCase(), password = $("pw").value;
    if (!email || password.length < 6) return viewAuth(mode, "Informe e-mail e senha (mínimo 6 caracteres).");
    const r = mode === "in" ? await sb.auth.signInWithPassword({ email, password }) : await sb.auth.signUp({ email, password, options: { data: { name: ($("nm") ? $("nm").value.trim() : "") } } });
    if (r.error) return viewAuth(mode, r.error.message);
    if (mode === "up" && $("ic") && $("ic").value.trim()) sessionStorage.setItem("pendingCode", $("ic").value.trim());
    if (mode === "up" && !r.data.session) return viewAuth("in", "Conta criada. Confirme pelo e-mail e depois entre.");
    boot();
  };
}
function viewSetup(msg = "") {
  $app.innerHTML = `<div class="lg"><div class="box"><h1>Sua família</h1><p>Crie uma nova ou entre com um convite</p>
  <label>Nome da família</label><input id="hn" value="Minha família"><button class="btn" id="cr">Criar família</button>
  <label style="margin-top:20px">Já tem um código de convite?</label><input id="cd" placeholder="ex: a1b2c3d4"><button class="btn sec" id="jn">Entrar na família</button>
  <div class="err">${esc(msg)}</div><button class="link" id="out">Sair</button></div></div>`;
  $("cr").onclick = async () => { const { error } = await sb.rpc("create_household", { p_name: $("hn").value.trim() || "Minha família" }); error ? viewSetup(error.message) : boot(); };
  $("jn").onclick = async () => { const { data, error } = await sb.rpc("join_household", { p_code: $("cd").value }); if (error) return viewSetup(joinErr(error)); try { localStorage.setItem("hid_" + S.user.id, data); } catch (e) {} boot(); };
  $("out").onclick = async () => { await sb.auth.signOut(); viewAuth(); };
}

const joinErr = e => /codigo/i.test(e.message) ? "Código inválido ou vencido. Peça um novo para quem convidou (Conta > Gerar novo código)." : e.message;

/* ---------- dados ---------- */
// o Supabase devolve no maximo 1.000 linhas por consulta: busca em paginas ate trazer tudo
async function allRows(mk) {
  const data = [];
  for (;;) {
    const r = await mk().order("id").range(data.length, data.length + 999);
    if (r.error) return { data: null, error: r.error };
    data.push(...(r.data || [])); if ((r.data || []).length < 1000) return { data, error: null };
  }
}
async function loadAll() {
  S.year = S.month.slice(0, 4);
  const [t, r, g, p, tr, te, ins] = await Promise.all([
    allRows(() => sb.from("transactions").select("*").eq("household_id", S.hid).gte("date", (Number(S.year) - 1) + "-12-01").lte("date", (Number(S.year) + 1) + "-01-31").order("date")),
    sb.from("recurring").select("*").eq("household_id", S.hid).order("due_day"),
    sb.from("goals").select("*").eq("household_id", S.hid).order("name"),
    sb.from("projects").select("*").eq("household_id", S.hid).order("name"),
    sb.from("trips").select("*").eq("household_id", S.hid).order("start_date", { ascending: false, nullsFirst: false }),
    allRows(() => sb.from("trip_expenses").select("*").eq("household_id", S.hid).order("date", { nullsFirst: false }).order("created_at")),
    allRows(() => sb.from("transactions").select("*").eq("household_id", S.hid).not("group_id", "is", null))
  ]);
  const err = t.error || r.error || g.error || p.error;
  if (err) { toast("Erro ao carregar: " + err.message); if (t.error || r.error) return; }
  S.tx = t.data || []; S.rec = r.data || []; S.goals = g.data || []; S.proj = p.data || []; S.trips = tr.error ? [] : tr.data || []; S.texp = te.error ? [] : te.data || []; S.inst = ins.error ? [] : ins.data || []; S.tripsErr = !!(tr.error || te.error);
}
async function refresh() { await loadAll(); render(); }
async function run(q, okMsg) { const { error } = await q; if (error) { toast("Erro: " + error.message); return false; } if (okMsg) toast(okMsg); return true; }

/* ---------- estrutura ---------- */
function topHero(inner, small) {
  return `<div class="hero ${small ? "small" : ""}"><div class="wrap"><div class="bar"><div class="logo">💰 ${esc(S.hname)}<small>Controle financeiro</small></div>
  <button class="usrbtn" data-act="menu"><i>${esc(uname()[0].toUpperCase())}</i><span>${esc(uname().split(" ")[0])}</span><em>▾</em></button></div>${inner}</div></div>`;
}
const monthBar = () => `<div class="month"><button data-act="pm">‹</button><span>${mlabel(S.month)}</span><button data-act="nm">›</button></div>`;
function nav() {
  const b = (t, e, l) => `<button data-act="tab" data-t="${t}" class="${S.tab === t ? "on" : ""}"><span class="e">${e}</span>${l}</button>`;
  return `<nav><div class="in">${b("home", "🏠", "Início")}${b("list", "🧾", "Extrato")}<button class="fab" data-act="newtx" aria-label="Novo lançamento">+</button>${b("bills", "📌", "Contas")}${b("goals", "🧭", "Planos")}</div></nav>`;
}
function render() {
  if (window.__rec) return viewRecovery();
  if (S.month.slice(0, 4) !== S.year && S.tab !== "acct") return refresh();
  const v = { home: viewHome, list: viewList, bills: viewBills, goals: viewGoals, acct: viewAcct }[S.tab]();
  $app.innerHTML = v + (S.tab === "acct" ? "" : nav());
  window.scrollTo(0, 0);
}

/* ---------- inicio ---------- */
function alerts(st) {
  const out = [], t0 = today(), isNow = S.month === t0.slice(0, 7);
  if (st.ent === 0 && st.sai > 0) out.push(["amb", "💬", "Sem entradas neste mês", "Lance seu salário para o saldo ficar correto."]);
  if (st.ent > 0 && st.saldo < 0) out.push(["red", "🚨", `O mês fecha em ${brl(st.saldo)}`, "As saídas lançadas passam das entradas. Veja o que dá para adiar ou cortar."]);
  else if (st.pct >= 90) out.push(["amb", "⚠️", `${st.pct}% da renda comprometida`, "Margem apertada. Evite novos gastos neste mês."]);
  const late = st.l.filter(t => t.type === "saida" && !t.paid && t.date < t0 && isNow);
  if (late.length) out.push(["red", "⏰", `${late.length} conta(s) com vencimento passado`, `Somam ${brl(late.reduce((a, t) => a + +t.amount, 0))}. Se já pagou, toque no círculo para marcar.`]);
  if (isNow) {
    const lim = new Date(); lim.setDate(lim.getDate() + 5);
    const lm = lim.getFullYear() + "-" + String(lim.getMonth() + 1).padStart(2, "0") + "-" + String(lim.getDate()).padStart(2, "0");
    const soon = st.l.filter(t => t.type === "saida" && !t.paid && t.date >= t0 && t.date <= lm);
    if (soon.length) out.push(["amb", "📅", `${soon.length} conta(s) vencem em até 5 dias`, soon.slice(0, 3).map(t => esc(t.description)).join(", ") + ` — ${brl(soon.reduce((a, t) => a + +t.amount, 0))}`]);
  }
  const res = S.goals.find(g => g.kind === "reserva");
  if (!res) out.push(["nu", "🛟", "Você ainda não tem reserva de emergência", "Crie essa meta na aba Metas. Sugestão: começar com R$ 300 por mês."]);
  else if (+res.saved < +res.target) out.push(["nu", "🛟", `Reserva em ${Math.round(res.saved / res.target * 100)}%`, `Faltam ${brl(res.target - res.saved)} para a meta.`]);
  const fut = S.tx.filter(t => t.group_id && mref(t) > S.month);
  if (fut.length) out.push(["nu", "💳", `${fut.length} parcela(s) ainda por vir neste ano`, `Somam ${brl(fut.reduce((a, t) => a + +t.amount, 0))} já comprometidos.`]);
  if (st.saldo > 0 && st.pct < 70 && st.ent > 0) out.push(["grn", "✅", "Mês no azul", `Sobram ${brl(st.saldo)}. Que tal separar uma parte para a reserva?`]);
  return out.map(a => `<div class="alert ${a[0]}"><span class="ic">${a[1]}</span><div><b>${a[2]}</b>${a[3]}</div></div>`).join("");
}
function viewHome() {
  const st = stats(S.month), cor = st.pct < 70 ? "var(--pp)" : st.pct < 90 ? "var(--amb)" : "var(--red)";
  const hero = topHero(`${monthBar()}<div class="bal"><small>Saldo previsto do mês</small><b>${brl(st.saldo)}</b></div>
  <div class="pill-row"><span class="pill">⬇️ Entradas <b>${brl(st.ent)}</b></span><span class="pill">⬆️ Saídas <b>${brl(st.sai)}</b></span></div>
  <div class="meter"><i style="width:${Math.min(100, st.pct)}%;background:${cor}"></i></div><div class="meter-l">${st.pct}% da renda comprometida · a pagar ${brl(st.pend)}</div>`);
  // grafico anual
  const ms = Array.from({ length: 12 }, (_, i) => S.year + "-" + String(i + 1).padStart(2, "0")), data = ms.map(m => stats(m));
  const mx = Math.max(1, ...data.flatMap(d => [d.ent, d.sai]));
  const chart = `<div class="chart">${ms.map((m, i) => `<button class="col ${m === S.month ? "on" : ""}" data-act="gom" data-m="${m}"><div class="bars"><i class="e" style="height:${data[i].ent / mx * 100}%"></i><i class="s" style="height:${data[i].sai / mx * 100}%"></i></div><span>${MESES[i][0].toUpperCase()}</span></button>`).join("")}</div>`;
  // categorias
  const byCat = {}; st.l.filter(t => t.type === "saida").forEach(t => byCat[t.category] = (byCat[t.category] || 0) + +t.amount);
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const catHtml = cats.length ? cats.map(([c, v], i) => `<div class="cat"><div class="t"><span>${ICON[c] || "📦"} ${esc(c)}</span><b>${brl(v)} <small style="color:var(--mut);font-weight:500">${Math.round(v / st.sai * 100)}%</small></b></div><div class="track"><i style="width:${v / st.sai * 100}%;background:${PALETTE[i % PALETTE.length]}"></i></div></div>`).join("") : '<div class="empty">Sem gastos neste mês.</div>';
  // vencimentos
  const prox = st.l.filter(t => t.type === "saida" && !t.paid).slice(0, 6);
  // cartoes
  const card = {}; st.l.filter(t => t.method && t.method.startsWith("Cartão") && t.type === "saida").forEach(t => card[t.method] = (card[t.method] || 0) + +t.amount);
  const cardHtml = Object.keys(card).length ? `<div class="card"><h3>💳 Cartões neste mês</h3>${Object.entries(card).map(([k, v]) => `<div class="tx" style="cursor:default"><div class="ico">💳</div><div class="d"><b>${esc(k)}</b><small>lançamentos no cartão</small></div><div class="v">${brl(v)}</div></div>`).join("")}</div>` : "";
  const ye = data.reduce((a, d) => a + d.ent, 0), ys = data.reduce((a, d) => a + d.sai, 0), gs = S.goals.reduce((a, g) => a + +g.saved, 0), gt = S.goals.reduce((a, g) => a + +g.target, 0),
    pok = S.proj.filter(p => p.done).length, tv = S.texp.reduce((a, e) => a + +e.amount, 0);
  const k = (e, l, v, sub, act, t, s2) => `<button class="kpi" data-act="${act}" data-t="${t}"${s2 ? ` data-s="${s2}"` : ""}><span class="e">${e}</span><small>${l}</small><b>${v}</b><em>${sub}</em></button>`;
  const kpis = `<div class="kpis full">${k("📆", "Saldo de " + S.year, brl(ye - ys), `entrou ${brl(ye)} · saiu ${brl(ys)}`, "go", "list")}${k("🎯", "Guardado nas metas", brl(gs), gt > 0 ? `de ${brl(gt)} (${Math.round(gs / gt * 100)}%)` : `${S.goals.length} meta(s)`, "go", "goals", "goals")}${k("✅", "Projetos", `${pok}/${S.proj.length}`, "concluídos", "go", "goals", "proj")}${k("✈️", "Viagens", brl(tv), `${S.trips.length} viagem(ns)`, "go", "goals", "trips")}</div>`;
  return hero + `<div class="wrap up"><div class="cols">
  ${kpis}
  <div class="full">${alerts(st)}</div>
  <div class="card full"><h3>Ano de ${S.year}<span class="legend"><span><i style="background:var(--pp)"></i>Entradas</span><span><i style="background:var(--nu)"></i>Saídas</span></span></h3>${chart}</div>
  <div class="card"><h3>Para onde foi o dinheiro</h3>${catHtml}</div>
  <div><div class="card"><h3>Próximas contas <small>a pagar</small></h3>${prox.length ? prox.map(txRow).join("") : '<div class="empty">Nada pendente 🎉</div>'}</div>${cardHtml}</div>
  </div></div>`;
}

/* ---------- extrato ---------- */
function txRow(t) {
  const d = t.date.slice(8, 10) + "/" + t.date.slice(5, 7), refc = mref(t) !== t.date.slice(0, 7) ? ` <span class="tag a">ref. ${MESES[+mref(t).slice(5, 7) - 1].slice(0, 3)}</span>` : "", parc = t.installment_total > 1 ? ` <span class="tag">${t.installment_no}/${t.installment_total}</span>` : "";
  return `<div class="tx" style="cursor:pointer" data-act="edtx" data-id="${t.id}"><div class="ico ${t.type === "entrada" ? "in" : ""}">${ICON[t.category] || "📦"}</div>
  <div class="d"><b>${esc(t.description)}${parc}${refc}</b><small>${d} · ${esc(t.category)} · ${esc(t.method)}</small></div>
  <div class="v ${t.type === "entrada" ? "in" : ""}">${t.type === "entrada" ? "+" : "−"} ${brl(t.amount)}</div>
  <button class="chk ${t.paid ? "on" : ""}" data-act="pay" data-id="${t.id}" aria-label="marcar como pago">${t.paid ? "✓" : ""}</button></div>`;
}
function viewList() {
  const st = stats(S.month);
  let l = st.l;
  if (S.filter === "entrada") l = l.filter(t => t.type === "entrada");
  if (S.filter === "saida") l = l.filter(t => t.type === "saida");
  if (S.filter === "pend") l = l.filter(t => !t.paid);
  const days = {}; l.slice().sort((a, b) => a.date < b.date ? 1 : -1).forEach(t => (days[t.date] = days[t.date] || []).push(t));
  const chip = (k, n) => `<button class="chip ${S.filter === k ? "on" : ""}" data-act="filter" data-k="${k}">${n}</button>`;
  return topHero(monthBar(), true) + `<div class="wrap up s"><div class="chips">${chip("all", "Tudo")}${chip("entrada", "Entradas")}${chip("saida", "Saídas")}${chip("pend", "A pagar")}</div>
  <div class="card">${Object.keys(days).length ? Object.entries(days).map(([d, a]) => `<div class="day">${d.slice(8, 10)} de ${MESES[+d.slice(5, 7) - 1]}</div>${a.map(txRow).join("")}`).join("") : '<div class="empty">Nada por aqui. Toque no <b>+</b> para lançar.</div>'}</div></div>`;
}

/* ---------- lancar / editar ---------- */
function txSheet(t) {
  const edit = !!t; let lastPc = null, type = t?.type || "saida", showCat = !!(t && t.category && t.category !== "Sem categoria"), refv = t ? mref(t) : today().slice(0, 7), refTouched = !!(t && t.ref_month && t.ref_month !== t.date.slice(0, 7));
  const body = () => `<div class="seg" id="sg"><button data-ty="saida" class="${type === "saida" ? "on out" : ""}">Saída</button><button data-ty="entrada" class="${type === "entrada" ? "on in" : ""}">Entrada</button></div>
  <label>Valor</label><input class="money" id="f-vl" inputmode="decimal" placeholder="R$ 0,00" value="${edit ? String(t.amount).replace(".", ",") : ""}">
  <label>Descrição</label><input id="f-ds" placeholder="ex: Supermercado" value="${esc(t?.description || "")}">
  <label>Data</label><input id="f-dt" type="date" value="${t?.date || today()}">
  <label>Mês de referência</label><input id="f-rm" type="month" value="${refv}"><div class="hint">É o mês em que esta despesa conta nos totais. Muda sozinho com a data, mas você pode escolher outro (ex: compra de hoje que só entra em janeiro).</div>
  ${showCat ? `<label>Categoria</label><select id="f-ct">${opts(type === "saida" ? CATS_OUT : CATS_IN, t?.category)}</select>` : `<button class="btn sec" type="button" id="f-addcat" style="margin-top:14px">🏷️ + Adicionar categoria (opcional)</button>`}
  <label>Forma de pagamento</label><select id="f-mt">${opts(METHODS, t?.method)}</select>
  ${!edit && type === "saida" ? `<label>Parcelas (1 = à vista)</label><input id="f-pc" type="number" min="1" max="48" value="1"><div class="hint">O valor informado é o de cada parcela. As próximas vão para os meses seguintes.</div>` : ""}
  <label class="ck"><input type="checkbox" id="f-pd" ${t?.paid ? "checked" : ""}> ${type === "entrada" ? "Já recebi" : "Já está pago"}</label>
  <button class="btn" id="f-sv">${edit ? "Salvar alterações" : "Lançar"}</button>${edit ? `<button class="btn del" id="f-dl">Excluir</button>` : ""}`;
  const bind = () => {
    const snap = () => { const o = snap0(); lastPc = o.pc; return o; }, snap0 = () => ({ v: $("f-vl").value, d: $("f-ds").value, dt: $("f-dt").value, rm: $("f-rm").value, mt: $("f-mt").value, pc: $("f-pc") ? ($("f-pc").value) : lastPc, pd: $("f-pd").checked });
    const back = k => { $("f-vl").value = k.v; $("f-ds").value = k.d; $("f-dt").value = k.dt; $("f-rm").value = k.rm; $("f-mt").value = k.mt; if (k.pc !== null && $("f-pc")) $("f-pc").value = k.pc; $("f-pd").checked = k.pd; };
    document.querySelectorAll("#sg [data-ty]").forEach(b => b.onclick = () => { const k = snap(); refv = k.rm || refv; type = b.dataset.ty; draw(); back(k); });
    if ($("f-addcat")) $("f-addcat").onclick = () => { const k = snap(); refv = k.rm || refv; showCat = true; draw(); back(k); };
    $("f-dt").onchange = () => { if (!refTouched && $("f-dt").value) $("f-rm").value = $("f-dt").value.slice(0, 7); };
    $("f-rm").onchange = () => { refTouched = true; };
    $("f-sv").onclick = async () => {
      const description = $("f-ds").value.trim(), amount = parseMoney($("f-vl").value), date = $("f-dt").value;
      if (!description || amount <= 0 || !date) return toast("Preencha valor, descrição e data.");
      const rm = $("f-rm").value || date.slice(0, 7), base = { description, amount, date, type, category: $("f-ct") ? $("f-ct").value : "Sem categoria", method: $("f-mt").value, paid: $("f-pd").checked, ref_month: rm };
      if (edit) { if (await run(sb.from("transactions").update(base).eq("id", t.id), "Salvo")) { closeSheet(); refresh(); } return; }
      const n = type === "saida" ? Math.max(1, parseInt($("f-pc").value) || 1) : 1, gid = n > 1 ? crypto.randomUUID() : null;
      const rows = Array.from({ length: n }, (_, i) => ({ ...base, household_id: S.hid, date: addMonths(date, i), ref_month: shift(rm, i), installment_no: n > 1 ? i + 1 : null, installment_total: n > 1 ? n : null, group_id: gid, paid: base.paid && i === 0 }));
      if (await run(sb.from("transactions").insert(rows), n > 1 ? `${n} parcelas lançadas` : "Lançado!")) { closeSheet(); S.month = rm; refresh(); }
    };
    if (edit) $("f-dl").onclick = async () => {
      let all = false;
      if (t.group_id && confirm("Compra parcelada. OK = apagar TODAS as parcelas. Cancelar = escolher só esta.")) all = true;
      else if (!confirm("Excluir este lançamento?")) return;
      if (await run(all ? sb.from("transactions").delete().eq("group_id", t.group_id) : sb.from("transactions").delete().eq("id", t.id), "Excluído")) { closeSheet(); refresh(); }
    };
  };
  const draw = () => { const sh = document.querySelector("#ov .sh"); if (!sh) return; const keep = sh.querySelector(".top").outerHTML; sh.innerHTML = `<div class="grab"></div>` + keep + body(); document.getElementById("shx").onclick = closeSheet; bind(); };
  sheet(edit ? "Editar lançamento" : "Novo lançamento", body(), bind);
}

/* ---------- contas fixas ---------- */
function viewBills() {
  const done = new Set(S.tx.filter(t => inMonth(t, S.month)).map(t => t.recurring_id).filter(Boolean));
  const falta = S.rec.filter(r => r.active && !done.has(r.id)), total = S.rec.filter(r => r.active).reduce((a, r) => a + +r.amount, 0);
  return topHero(monthBar() + `<div class="bal"><small>Total de contas fixas</small><b>${brl(total)}</b></div>`, true) + `<div class="wrap up s">
  ${falta.length ? `<div class="card"><b>${falta.length} conta(s) ainda não geradas em ${mlabel(S.month)}</b><button class="btn" data-act="genrec">Gerar contas do mês</button></div>` : ""}
  <div class="card"><h3>Contas fixas <small>${S.rec.length}</small></h3>${S.rec.length ? S.rec.map(r => `<div class="tx" style="cursor:pointer" data-act="edrec" data-id="${r.id}"><div class="ico">${ICON[r.category] || "📌"}</div><div class="d"><b>${esc(r.name)}</b><small>vence dia ${r.due_day} · ${esc(r.category)}${done.has(r.id) ? " · gerada" : ""}${r.active ? "" : " · pausada"}</small></div><div class="v">${brl(r.amount)}</div></div>`).join("") : '<div class="empty">Nenhuma conta fixa ainda.</div>'}
  <button class="btn sec" data-act="newrec">+ Nova conta fixa</button>${S.rec.length ? "" : '<button class="btn" data-act="tplrec">Carregar modelo</button>'}</div>${instHtml()}</div>`;
}
function recSheet(r) {
  const edit = !!r;
  sheet(edit ? "Editar conta fixa" : "Nova conta fixa", `<label>Nome</label><input id="r-n" value="${esc(r?.name || "")}">
  <label>Valor</label><input class="money" id="r-v" inputmode="decimal" placeholder="R$ 0,00" value="${edit ? String(r.amount).replace(".", ",") : ""}">
  <label>Dia do vencimento</label><input id="r-d" type="number" min="1" max="31" value="${r?.due_day || 10}">
  <label>Categoria</label><select id="r-c">${opts(CATS_OUT, r?.category)}</select>
  <label class="ck"><input type="checkbox" id="r-a" ${!edit || r.active ? "checked" : ""}> Ativa (gerar todo mês)</label>
  <button class="btn" id="r-s">Salvar</button>${edit ? '<button class="btn del" id="r-x">Excluir</button>' : ""}`, () => {
    $("r-s").onclick = async () => {
      const row = { name: $("r-n").value.trim(), amount: parseMoney($("r-v").value), due_day: Math.min(31, Math.max(1, +$("r-d").value || 10)), category: $("r-c").value, active: $("r-a").checked };
      if (!row.name) return toast("Informe o nome.");
      if (await run(edit ? sb.from("recurring").update(row).eq("id", r.id) : sb.from("recurring").insert({ ...row, household_id: S.hid }), "Salvo")) { closeSheet(); refresh(); }
    };
    if (edit) $("r-x").onclick = async () => { if (confirm("Excluir esta conta fixa? Os lançamentos já gerados continuam.") && await run(sb.from("recurring").delete().eq("id", r.id), "Excluída")) { closeSheet(); refresh(); } };
  });
}

/* ---------- metas e projetos ---------- */
function viewGoals() {
  if (S.sub === "trips" && S.trip && S.trips.find(x => x.id === S.trip)) return viewTrip();
  const seg = `<div class="sub"><button data-act="sub" data-s="goals" class="${S.sub === "goals" ? "on" : ""}">🎯 Metas</button><button data-act="sub" data-s="proj" class="${S.sub === "proj" ? "on" : ""}">✅ Projetos</button><button data-act="sub" data-s="trips" class="${S.sub === "trips" ? "on" : ""}">✈️ Viagens</button></div>`;
  return topHero(`<div class="bal" style="margin-top:14px"><small>${{ goals: "Guardado nas metas", proj: "Projetos concluídos", trips: "Gasto em viagens" }[S.sub]}</small><b>${S.sub === "goals" ? brl(S.goals.reduce((a, g) => a + +g.saved, 0)) : S.sub === "proj" ? S.proj.filter(p => p.done).length + " de " + S.proj.length : brl(S.texp.reduce((a, e) => a + +e.amount, 0))}</b></div>`, true) + `<div class="wrap up s">${seg}${S.sub === "goals" ? goalsHtml() : S.sub === "proj" ? projHtml() : tripsHtml()}</div>`;
}
function goalsHtml() {
  const grp = k => {
    const l = S.goals.filter(g => (g.kind || "anual") === k);
    return `<div class="card"><h3>${KINDS[k]}<small>${l.length > 1 ? brl(l.reduce((a, g) => a + +g.saved, 0)) + (l.some(g => +g.target > 0) ? " de " + brl(l.reduce((a, g) => a + +g.target, 0)) : "") : ""}</small></h3>
    ${l.map(g => { const p = Math.min(100, g.target > 0 ? g.saved / g.target * 100 : 0); return `<div class="prog"><div class="t"><b>${esc(g.name)}</b><span>${+g.target > 0 ? Math.round(p) + "%" : ""}</span></div><div class="track"><i style="width:${p}%"></i></div>
    <div class="s"><span>${+g.target > 0 ? brl(g.saved) + " de " + brl(g.target) : "Guardado: " + brl(g.saved)}</span><span><button class="btn sm sec" data-act="gsave" data-id="${g.id}">+ guardar</button> <button class="btn sm sec" data-act="edgoal" data-id="${g.id}">✎</button></span></div></div>`; }).join("") || '<div class="empty">Nenhuma meta aqui.</div>'}
    <button class="btn sec" data-act="newgoal" data-k="${k}">+ Nova meta</button>${l.length ? "" : `<button class="btn" data-act="tplgoal" data-k="${k}">Carregar modelo</button>`}</div>`;
  };
  return grp("reserva") + grp("familia") + grp("anual");
}
function goalSheet(g, k) {
  const edit = !!g;
  sheet(edit ? "Editar meta" : "Nova meta", `<label>Nome</label><input id="g-n" value="${esc(g?.name || "")}">
  <label>Valor da meta (opcional)</label><input class="money" id="g-t" inputmode="decimal" placeholder="R$ 0,00" value="${edit ? String(g.target).replace(".", ",") : ""}">
  <label>Grupo</label><select id="g-k">${Object.entries(KINDS).map(([v, n]) => `<option value="${v}"${(g?.kind || k || "anual") === v ? " selected" : ""}>${n}</option>`).join("")}</select>
  <button class="btn" id="g-s">Salvar</button>${edit ? '<button class="btn del" id="g-x">Excluir</button>' : ""}`, () => {
    $("g-s").onclick = async () => {
      const row = { name: $("g-n").value.trim(), target: parseMoney($("g-t").value), kind: $("g-k").value };
      if (!row.name) return toast("Informe o nome da meta.");
      if (await run(edit ? sb.from("goals").update(row).eq("id", g.id) : sb.from("goals").insert({ ...row, household_id: S.hid }), "Salvo")) { closeSheet(); refresh(); }
    };
    if (edit) $("g-x").onclick = async () => { if (confirm("Excluir meta?") && await run(sb.from("goals").delete().eq("id", g.id), "Excluída")) { closeSheet(); refresh(); } };
  });
}
function saveSheet(g) {
  sheet("Guardar em " + esc(g.name), `<label>Quanto você guardou agora?</label><input class="money" id="s-v" inputmode="decimal" placeholder="R$ 0,00"><div class="hint">Use valor negativo (ex: -100) para retirar.</div><button class="btn" id="s-s">Guardar</button>`, () => {
    $("s-s").onclick = async () => { const v = parseMoney($("s-v").value.replace("-", "")) * ($("s-v").value.includes("-") ? -1 : 1); if (!v) return toast("Informe o valor."); if (await run(sb.from("goals").update({ saved: Math.max(0, +g.saved + v) }).eq("id", g.id), "Guardado")) { closeSheet(); refresh(); } };
  });
}
function projHtml() {
  const tot = S.proj.length, ok = S.proj.filter(p => p.done).length, falta = S.proj.filter(p => !p.done).reduce((a, p) => a + +p.cost, 0);
  return `<div class="card"><div class="prog" style="margin-top:0"><div class="t"><b>${ok}/${tot} concluídos</b><span>${tot ? Math.round(ok / tot * 100) : 0}%</span></div><div class="track"><i style="width:${tot ? ok / tot * 100 : 0}%"></i></div><div class="s"><span>Custo estimado dos pendentes</span><b>${brl(falta)}</b></div></div>
  ${S.proj.map(p => `<div class="tx"><button class="chk ${p.done ? "on" : ""}" data-act="ptog" data-id="${p.id}">${p.done ? "✓" : ""}</button><div class="d" style="cursor:pointer" data-act="edproj" data-id="${p.id}"><b style="${p.done ? "text-decoration:line-through;color:var(--mut)" : ""}">${esc(p.name)}</b><small><span class="tag">${esc(p.category)}</span></small></div><div class="v">${+p.cost > 0 ? brl(p.cost) : ""}</div></div>`).join("") || '<div class="empty">Nenhum projeto ainda.</div>'}
  <button class="btn sec" data-act="newproj">+ Novo projeto</button>${tot ? "" : '<button class="btn" data-act="tplproj">Carregar modelo</button>'}</div>`;
}
function projSheet(p) {
  const edit = !!p, cats = ["Espiritual", "Celebração", "Lazer", "Educação", "Saúde", "Patrimônio", "Carreira", "Renda extra", "Família", "Outros"];
  sheet(edit ? "Editar projeto" : "Novo projeto", `<label>Nome</label><input id="p-n" value="${esc(p?.name || "")}"><label>Custo estimado (opcional)</label><input class="money" id="p-c" inputmode="decimal" placeholder="R$ 0,00" value="${edit && +p.cost ? String(p.cost).replace(".", ",") : ""}">
  <label>Categoria</label><select id="p-k">${opts(cats, p?.category)}</select><button class="btn" id="p-s">Salvar</button>${edit ? '<button class="btn del" id="p-x">Excluir</button>' : ""}`, () => {
    $("p-s").onclick = async () => {
      const row = { name: $("p-n").value.trim(), cost: parseMoney($("p-c").value), category: $("p-k").value };
      if (!row.name) return toast("Informe o nome.");
      if (await run(edit ? sb.from("projects").update(row).eq("id", p.id) : sb.from("projects").insert({ ...row, household_id: S.hid }), "Salvo")) { closeSheet(); refresh(); }
    };
    if (edit) $("p-x").onclick = async () => { if (confirm("Excluir projeto?") && await run(sb.from("projects").delete().eq("id", p.id), "Excluído")) { closeSheet(); refresh(); } };
  });
}


/* ---------- viagens ---------- */
const tripTotal = id => S.texp.filter(e => e.trip_id === id).reduce((a, e) => a + +e.amount, 0);
const dmy = d => d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : "";
function tripsHtml() {
  const miss = S.tripsErr ? '<div class="hint" style="color:var(--red)">Falta rodar o arquivo schema_v4.sql no Supabase para usar as viagens.</div>' : "";
  return `<div class="card"><h3>Minhas viagens <small>${S.trips.length}</small></h3>${miss}${S.trips.map(t => { const tot = tripTotal(t.id), n = S.texp.filter(e => e.trip_id === t.id).length, per = t.start_date ? dmy(t.start_date) + (t.end_date ? " a " + dmy(t.end_date) : "") : "sem data";
    return `<div class="tx" style="cursor:pointer" data-act="opentrip" data-id="${t.id}"><div class="ico">✈️</div><div class="d"><b>${esc(t.name)}</b><small>${per} · ${n} despesa(s)${+t.budget > 0 ? " · orçamento " + brl(t.budget) : ""}</small></div><div class="v">${brl(tot)}</div></div>`; }).join("") || '<div class="empty">Nenhuma viagem cadastrada.</div>'}
  <button class="btn" data-act="newtrip">+ Nova viagem</button></div>`;
}
function viewTrip() {
  const t = S.trips.find(x => x.id === S.trip), ex = S.texp.filter(e => e.trip_id === t.id), tot = ex.reduce((a, e) => a + +e.amount, 0), b = +t.budget;
  const dias = new Set(ex.filter(e => e.date).map(e => e.date)).size;
  const by = {}; ex.forEach(e => by[e.category || "Sem categoria"] = (by[e.category || "Sem categoria"] || 0) + +e.amount);
  const cats = Object.entries(by).sort((a, c) => c[1] - a[1]);
  const grp = {}; ex.forEach(e => (grp[e.date || "0"] = grp[e.date || "0"] || []).push(e));
  const keys = Object.keys(grp).sort((a, c) => a === "0" ? 1 : c === "0" ? -1 : a.localeCompare(c));
  const hero = topHero(`<div class="bal" style="margin-top:14px"><small>✈️ ${esc(t.name)}</small><b>${brl(tot)}</b></div>
  <div class="pill-row"><span class="pill">🧾 <b>${ex.length}</b> despesas</span>${dias ? `<span class="pill">📅 média/dia <b>${brl(tot / dias)}</b></span>` : ""}${b > 0 ? `<span class="pill">${tot > b ? "⚠️ estourou" : "💚 resta"} <b>${brl(Math.abs(b - tot))}</b></span>` : ""}</div>`, true);
  return hero + `<div class="wrap up s"><div class="card" style="display:flex;gap:8px"><button class="btn sec" style="margin:0" data-act="closetrip">← Viagens</button><button class="btn" style="margin:0" data-act="newexp">+ Despesa</button></div>
  ${t.notes ? `<div class="card"><small style="color:var(--mut)">${esc(t.notes)}</small></div>` : ""}
  ${cats.length ? `<div class="card"><h3>Por categoria</h3>${cats.map(([c, v], i) => `<div class="cat"><div class="t"><span>${ICON[c] || "📦"} ${esc(c)}</span><b>${brl(v)}</b></div><div class="track"><i style="width:${v / tot * 100}%;background:${PALETTE[i % PALETTE.length]}"></i></div></div>`).join("")}</div>` : ""}
  <div class="card"><h3>Despesas</h3>${keys.map(k => `<div class="day">${k === "0" ? "Sem data" : dmy(k)}</div>${grp[k].map(e => `<div class="tx" style="cursor:pointer" data-act="edexp" data-id="${e.id}"><div class="ico">${ICON[e.category] || "📦"}</div><div class="d"><b>${esc(e.description)}</b>${e.category && e.category !== "Sem categoria" ? `<small>${esc(e.category)}</small>` : ""}</div><div class="v">${brl(e.amount)}</div></div>`).join("")}`).join("") || '<div class="empty">Nenhuma despesa ainda. Toque em "+ Despesa".</div>'}</div>
  <div class="card"><button class="btn sec" data-act="edtrip" data-id="${t.id}" style="margin-top:0">✎ Editar viagem</button></div></div>`;
}
function tripSheet(t) {
  const edit = !!t;
  sheet(edit ? "Editar viagem" : "Nova viagem", `<label>Nome da viagem</label><input id="t-n" placeholder="ex: Praia em janeiro" value="${esc(t?.name || "")}">
  <label>Observação (opcional)</label><input id="t-o" placeholder="ex: roteiro, hospedagem" value="${esc(t?.notes || "")}">
  <label>Início (opcional)</label><input id="t-i" type="date" value="${t?.start_date || ""}">
  <label>Fim (opcional)</label><input id="t-f" type="date" value="${t?.end_date || ""}">
  <label>Orçamento (opcional)</label><input class="money" id="t-b" inputmode="decimal" placeholder="R$ 0,00" value="${edit && +t.budget ? String(t.budget).replace(".", ",") : ""}">
  <button class="btn" id="t-s">Salvar</button>${edit ? '<button class="btn del" id="t-x">Excluir viagem e despesas</button>' : ""}`, () => {
    $("t-s").onclick = async () => {
      const row = { name: $("t-n").value.trim(), notes: $("t-o").value.trim(), start_date: $("t-i").value || null, end_date: $("t-f").value || null, budget: parseMoney($("t-b").value) };
      if (!row.name) return toast("Informe o nome da viagem.");
      if (edit) { if (await run(sb.from("trips").update(row).eq("id", t.id), "Salvo")) { closeSheet(); refresh(); } return; }
      const { data, error } = await sb.from("trips").insert({ ...row, household_id: S.hid }).select().single();
      if (error) return toast("Erro: " + error.message);
      closeSheet(); S.sub = "trips"; S.trip = data.id; refresh();
    };
    if (edit) $("t-x").onclick = async () => { if (confirm("Excluir a viagem e todas as despesas dela? Não dá para desfazer.") && await run(sb.from("trips").delete().eq("id", t.id), "Excluída")) { closeSheet(); S.trip = null; refresh(); } };
  });
}
function expSheet(e, date) {
  const edit = !!e;
  sheet(edit ? "Editar despesa" : "Despesa da viagem", `<label>Valor</label><input class="money" id="e-v" inputmode="decimal" placeholder="R$ 0,00" value="${edit ? String(e.amount).replace(".", ",") : ""}">
  <label>Descrição</label><input id="e-d" placeholder="ex: Gasolina" value="${esc(e?.description || "")}">
  <label>Data (opcional)</label><input id="e-t" type="date" value="${edit ? e.date || "" : date || today()}">
  <label>Categoria (opcional)</label><select id="e-c"><option>Sem categoria</option>${opts(TCATS, e?.category)}</select>
  <button class="btn" id="e-s">${edit ? "Salvar" : "Lançar"}</button>${edit ? '<button class="btn del" id="e-x">Excluir</button>' : '<button class="btn sec" id="e-s2">Lançar e adicionar outra</button>'}`, () => {
    const save = async again => {
      const row = { description: $("e-d").value.trim(), amount: parseMoney($("e-v").value), date: $("e-t").value || null, category: $("e-c").value };
      if (!row.description || row.amount <= 0) return toast("Informe valor e descrição.");
      if (!(await run(edit ? sb.from("trip_expenses").update(row).eq("id", e.id) : sb.from("trip_expenses").insert({ ...row, trip_id: S.trip, household_id: S.hid }), "Salvo"))) return;
      closeSheet(); await loadAll(); render(); if (again) expSheet(null, row.date);
    };
    $("e-s").onclick = () => save(false); if (!edit) $("e-s2").onclick = () => save(true);
    if (edit) $("e-x").onclick = async () => { if (confirm("Excluir esta despesa?") && await run(sb.from("trip_expenses").delete().eq("id", e.id), "Excluída")) { closeSheet(); refresh(); } };
  });
}


/* ---------- exportar ---------- */
const XLSX_URL = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
async function exportData() {
  toast("Preparando a planilha...");
  let all; try { all = await Promise.all(["transactions", "recurring", "goals", "projects", "trips", "trip_expenses"].map(fetchAll)); } catch (e) { return alert("Exportação cancelada, para não gerar uma planilha incompleta.\n\n" + e.message); }
  const [tx, rec, goals, proj, trips, texp] = all;
  const sn = v => (v ? "Sim" : "Não"), num = v => Number(v) || 0, tname = Object.fromEntries(trips.map(t => [t.id, t.name]));
  const by = (a, k) => a.slice().sort((x, y) => String(x[k] || "~").localeCompare(String(y[k] || "~")));
  const sheets = {
    "Lançamentos": by(tx, "date").map(t => ({ "Data": t.date, "Mês de referência": t.ref_month || t.date.slice(0, 7), "Descrição": t.description, "Valor": num(t.amount), "Tipo": t.type === "entrada" ? "Entrada" : "Saída", "Categoria": t.category, "Forma de pagamento": t.method, "Pago": sn(t.paid), "Parcela": t.installment_no ? t.installment_no + "/" + t.installment_total : "" })),
    "Contas fixas": rec.map(r => ({ "Nome": r.name, "Valor": num(r.amount), "Dia do vencimento": r.due_day, "Categoria": r.category, "Ativa": sn(r.active) })),
    "Metas": goals.map(g => ({ "Grupo": KINDS[g.kind] || g.kind, "Nome": g.name, "Valor da meta": num(g.target), "Guardado": num(g.saved) })),
    "Projetos": proj.map(p => ({ "Nome": p.name, "Categoria": p.category, "Custo estimado": num(p.cost), "Concluído": sn(p.done) })),
    "Viagens": trips.map(t => ({ "Viagem": t.name, "Observação": t.notes || "", "Início": t.start_date || "", "Fim": t.end_date || "", "Orçamento": num(t.budget), "Total gasto": texp.filter(e => e.trip_id === t.id).reduce((a, e) => a + num(e.amount), 0) })),
    "Despesas de viagem": by(texp, "date").map(e => ({ "Viagem": tname[e.trip_id] || "", "Data": e.date || "", "Descrição": e.description, "Valor": num(e.amount), "Categoria": e.category })),
  };
  await saveXlsx("controle-financeiro-" + today(), sheets);
}

/* ---------- conta ---------- */
function viewAcct() {
  const at = S.at || "perfil", TABS = [["perfil", "👤 Dados pessoais"], ["familia", "👪 Família"], ["dados", "📄 Relatórios e dados"], ["seg", "🔒 Segurança"]];
  const link = location.origin + location.pathname, msg = encodeURIComponent(`Entre no nosso controle financeiro: ${link}\nCódigo da família: ${S.code}`);
  const P = {
    perfil: `<div class="card"><h3>Dados pessoais</h3><label style="margin-top:0">Nome</label><input id="pn" value="${esc(S.user.user_metadata?.name || "")}" placeholder="como você quer aparecer" autocomplete="name">
      <label>E-mail (usado no login)</label><input value="${esc(S.user.email)}" disabled><button class="btn" data-act="savename">Salvar</button></div>`,
    familia: `<div class="card"><h3>Família "${esc(S.hname)}"</h3><div class="hint" style="margin-top:0">Código de convite</div><div class="code">${esc(S.code)}</div>
      <div class="hint">Quem usar este código entra na família e passa a ver todos os lançamentos. ${S.exp ? "Válido até " + dmy(S.exp.slice(0, 10)) + "." : ""}</div>
      <a href="https://wa.me/?text=${msg}" target="_blank" rel="noopener"><button class="btn">Convidar pelo WhatsApp</button></a>
      <button class="btn sec" data-act="newcode">🔄 Gerar novo código (o atual deixa de valer)</button></div>
      <div class="card"><h3>Entrar em outra família</h3><div class="hint" style="margin-top:0">Recebeu um código de convite? Digite aqui para ver os dados dessa família.</div><input id="jc" placeholder="código de convite" autocomplete="off"><button class="btn sec" data-act="joinfam">Entrar com o código</button></div>`,
    dados: `<div class="card"><h3>Relatórios e dados</h3><button class="btn" data-act="report" style="margin-top:0">📄 Relatórios (por mês ou período)</button><button class="btn sec" data-act="import">📥 Importar fatura do cartão (CSV)</button><button class="btn sec" data-act="export">⬇️ Exportar todos os meus dados</button><div class="hint">A exportação baixa uma planilha (.xlsx) com tudo: lançamentos, contas fixas, metas, projetos, viagens e despesas de viagem.</div></div>`,
    seg: `<div class="card"><h3>Trocar senha</h3><label style="margin-top:0">Nova senha (mínimo 6 caracteres)</label><input id="np" type="text" autocomplete="off" placeholder="digite a nova senha"><button class="btn sec" data-act="newpw">Salvar nova senha</button></div>
      <div class="card"><button class="btn del" data-act="logout" style="margin-top:0">Sair da conta</button></div>`
  };
  return topHero(`<div class="bal" style="margin-top:14px"><small>Minha conta</small><b style="font-size:22px">${esc(uname())}</b><small>${esc(S.user.email)}</small></div>`, true) + `<div class="wrap up s">
  <div class="card" style="padding:10px"><button class="btn sec sm" data-act="back" style="margin:0">← Voltar ao app</button></div>
  <div class="sub acct">${TABS.map(([k, l]) => `<button data-act="at" data-s="${k}" class="${at === k ? "on" : ""}">${l}</button>`).join("")}</div>${P[at]}</div>`;
}

function userMenu() {
  if (document.getElementById("um")) return closeMenu();
  const items = [["perfil", "👤", "Minha conta"], ["familia", "👪", "Família e convites"], "-", ["report", "📄", "Relatórios"], ["import", "📥", "Importar fatura (CSV)"], ["export", "⬇️", "Exportar meus dados"], "-", ["seg", "🔒", "Segurança e senha"], ["logout", "🚪", "Sair"]];
  const d = document.createElement("div"); d.id = "um";
  d.innerHTML = `<div class="bk"></div><div class="mn"><div class="mh"><b>${esc(uname())}</b><small>${esc(S.user.email)}</small><small>👪 ${esc(S.hname)}</small></div>${items.map(x => x === "-" ? "<hr>" : `<button data-k="${x[0]}"><span>${x[1]}</span>${x[2]}</button>`).join("")}</div>`;
  document.body.appendChild(d);
  d.querySelector(".bk").onclick = closeMenu;
  d.querySelectorAll("button").forEach(b => b.onclick = async () => {
    const k = b.dataset.k; closeMenu();
    if (["perfil", "familia", "seg"].includes(k)) { S.tab = "acct"; S.at = k; render(); }
    else if (k === "report") reportSheet(); else if (k === "import") importSheet(); else if (k === "export") exportData();
    else if (k === "logout") { await sb.auth.signOut(); S.hid = null; viewAuth(); }
  });
}
const closeMenu = () => { const m = document.getElementById("um"); if (m) m.remove(); };

/* ---------- cliques ---------- */
document.addEventListener("click", async e => {
  const el = e.target.closest("[data-act]"); if (!el || !$app.contains(el)) return;
  const a = el.dataset.act, id = el.dataset.id;
  if (a === "pay") {
    e.stopPropagation(); const t = S.tx.find(x => x.id === id); t.paid = !t.paid; render();
    if (!(await run(sb.from("transactions").update({ paid: t.paid }).eq("id", id)))) refresh(); return;
  }
  const A = {
    tab: () => { S.tab = el.dataset.t; S.trip = null; render(); }, acct: () => { S.tab = "acct"; S.at = "perfil"; render(); }, menu: () => userMenu(), at: () => { S.at = el.dataset.s; render(); },
    savename: async () => { const n = $("pn").value.trim(); const { data, error } = await sb.auth.updateUser({ data: { name: n } }); if (error) return toast("Erro: " + error.message); S.user = data.user; toast("Nome salvo."); render(); },
    back: () => { S.tab = "home"; render(); },
    pm: () => { S.month = shift(S.month, -1); render(); }, nm: () => { S.month = shift(S.month, 1); render(); }, gom: () => { S.month = el.dataset.m; render(); },
    filter: () => { S.filter = el.dataset.k; render(); }, sub: () => { S.sub = el.dataset.s; render(); },
    newtx: () => txSheet(), edtx: () => txSheet(S.tx.find(x => x.id === id)),
    newrec: () => recSheet(), edrec: () => recSheet(S.rec.find(x => x.id === id)),
    newgoal: () => goalSheet(null, el.dataset.k), edgoal: () => goalSheet(S.goals.find(x => x.id === id)), gsave: () => saveSheet(S.goals.find(x => x.id === id)),
    go: () => { S.tab = el.dataset.t; if (el.dataset.s) S.sub = el.dataset.s; S.trip = null; render(); },
    opentrip: () => { S.trip = id; render(); }, closetrip: () => { S.trip = null; render(); }, newtrip: () => tripSheet(), edtrip: () => tripSheet(S.trips.find(x => x.id === id)),
    newexp: () => expSheet(), edexp: () => expSheet(S.texp.find(x => x.id === id)),
    newproj: () => projSheet(), edproj: () => projSheet(S.proj.find(x => x.id === id)),
    newpw: async () => { const p = $("np").value; if (p.length < 6) return toast("A senha precisa ter pelo menos 6 caracteres."); const { error } = await sb.auth.updateUser({ password: p }); error ? toast("Erro: " + error.message) : (toast("Senha trocada! Use a nova no celular."), $("np").value = ""); },
    joinfam: async () => {
      const c = $("jc").value.trim(); if (!c) return toast("Digite o código.");
      const { data, error } = await sb.rpc("join_household", { p_code: c });
      if (error) return toast(joinErr(error));
      try { localStorage.setItem("hid_" + S.user.id, data); } catch (e) {}
      S.tab = "home"; toast("Você entrou na família."); boot();
    },
    newcode: async () => {
      if (!confirm("Gerar um novo código? O código atual deixa de funcionar. Quem já entrou na família continua com acesso.")) return;
      const { data, error } = await sb.rpc("regenerate_invite", { p_hid: S.hid });
      if (error) return toast("Erro: " + error.message + " (rode o schema_v5.sql no Supabase)");
      S.code = data.code; S.exp = data.expires; render(); toast("Novo código gerado.");
    },
    export: () => exportData(), report: () => reportSheet(), import: () => importSheet(),
    logout: async () => { await sb.auth.signOut(); S.hid = null; viewAuth(); },
    genrec: async () => {
      if (window.__gen) return; window.__gen = true;
      try {
        const { data: ex } = await sb.from("transactions").select("recurring_id").eq("household_id", S.hid).eq("ref_month", S.month).not("recurring_id", "is", null);
        const done = new Set((ex || []).map(t => t.recurring_id)), [y, m] = S.month.split("-").map(Number), last = new Date(y, m, 0).getDate();
        const rows = S.rec.filter(r => r.active && !done.has(r.id)).map(r => ({ household_id: S.hid, date: `${S.month}-${String(Math.min(r.due_day, last)).padStart(2, "0")}`, description: r.name, amount: r.amount, type: "saida", category: r.category, method: "Boleto", recurring_id: r.id, ref_month: S.month }));
        if (!rows.length) { toast("Todas as contas do mês já foram geradas."); return refresh(); }
        let r = await sb.from("transactions").upsert(rows, { onConflict: "recurring_id,ref_month", ignoreDuplicates: true });
        if (r.error && r.error.code === "42P10") r = await sb.from("transactions").insert(rows);
        if (r.error) toast("Erro: " + r.error.message); else { toast("Contas geradas"); refresh(); }
      } finally { window.__gen = false; }
    },
    tplrec: async () => { if (await run(sb.from("recurring").insert(TPL_REC.map(([name, amount, due_day, category]) => ({ household_id: S.hid, name, amount, due_day, category }))), "Modelo carregado. Ajuste os valores.")) refresh(); },
    tplgoal: async () => { const k = el.dataset.k; if (await run(sb.from("goals").insert(TPL_GOALS.filter(g => g[0] === k).map(([kind, name, target]) => ({ household_id: S.hid, kind, name, target }))), "Modelo carregado")) refresh(); },
    tplproj: async () => { if (await run(sb.from("projects").insert(TPL_PROJ.map(([name, category, cost]) => ({ household_id: S.hid, name, category, cost }))), "Projetos carregados")) refresh(); },
    ptog: async () => { const p = S.proj.find(x => x.id === id); p.done = !p.done; render(); if (!(await run(sb.from("projects").update({ done: p.done }).eq("id", id)))) refresh(); }
  };
  A[a] && A[a]();
});

/* ---------- inicio ---------- */
async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return viewAuth();
  S.user = session.user;
  const { data: mem, error } = await sb.from("members").select("household_id").eq("user_id", S.user.id);
  if (error) { $app.innerHTML = `<div class="lg"><div class="box"><b>Erro ao conectar:</b><br>${esc(error.message)}<br><small>Confira o config.js e se o banco foi configurado.</small></div></div>`; return; }
  if (!mem.length) {
    // conta nova: o convite e opcional. Sem codigo, cria a familia da pessoa automaticamente.
    const pc = sessionStorage.getItem("pendingCode"); sessionStorage.removeItem("pendingCode");
    if (pc) { const { error: je } = await sb.rpc("join_household", { p_code: pc }); return je ? viewSetup("Conta criada! " + joinErr(je)) : boot(); }
    const { error: ce } = await sb.rpc("create_household", { p_name: "Minha família" });
    return ce ? viewSetup(ce.message) : boot();
  }
  let stored = null; try { stored = localStorage.getItem("hid_" + S.user.id); } catch (e) {}
  S.hid = (mem.find(m => m.household_id === stored) || mem[0]).household_id;
  let { data: h, error: he } = await sb.from("households").select("name,invite_code,invite_expires_at").eq("id", S.hid).single();
  if (he) ({ data: h } = await sb.from("households").select("name,invite_code").eq("id", S.hid).single());
  S.hname = h?.name || "Família"; S.code = h?.invite_code || ""; S.exp = h?.invite_expires_at || null;
  await loadAll(); render();
}
if (SUPABASE_KEY.startsWith("COLE_")) $app.innerHTML = '<div class="lg"><div class="box"><b>Falta configurar</b><br>Abra o config.js e cole a chave do Supabase.</div></div>';
else boot();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
