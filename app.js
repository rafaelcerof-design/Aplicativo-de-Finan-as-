"use strict";
const { SUPABASE_URL, SUPABASE_KEY } = window.APP_CONFIG;
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $app = document.getElementById("app");

const CATS_OUT = ["Moradia", "Escola", "Contas", "Mercado", "Combustível", "Alimentação fora", "Saúde", "Veículo", "Compras", "Dízimo", "Cartão", "Metas", "Outros"];
const CATS_IN = ["Salário", "Extra", "Outros"];
const METHODS = ["Pix", "Cartão Bradesco", "Cartão Nubank", "Boleto", "Débito", "Dinheiro"];
const TEMPLATE = [
  ["Dízimo", 600, 10, "Dízimo"], ["Aluguel da casa", 1400, 5, "Moradia"], ["Escola João Rafael (minha parte)", 458, 2, "Escola"],
  ["Plano de saúde Humana", 0, 10, "Saúde"], ["Luz", 140, 15, "Contas"], ["Água (Saneago)", 160, 21, "Contas"],
  ["Internet", 120, 10, "Contas"], ["Casa Aurelio", 500, 10, "Moradia"], ["Fatura Bradesco + Nubank", 2900, 10, "Cartão"]
];

const S = { user: null, hid: null, hname: "", code: "", tab: "home", month: ym(new Date()), tx: [], rec: [], goals: [], type: "saida" };

function ym(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
function shift(m, n) { const [y, mo] = m.split("-").map(Number); return ym(new Date(y, mo - 1 + n, 1)); }
function mlabel(m) { const [y, mo] = m.split("-").map(Number); return new Date(y, mo - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); }
const brl = v => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
function toast(t) { const e = document.getElementById("toast"); e.textContent = t; e.classList.add("show"); setTimeout(() => e.classList.remove("show"), 2600); }
function addMonths(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(y, m - 1 + n, 1); const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(Math.min(d, last)).padStart(2, "0");
}
function parseMoney(s) { return Number(String(s).replace(/\./g, "").replace(",", ".")) || 0; }

/* ---------- login ---------- */
function viewAuth(mode = "in", msg = "") {
  $app.innerHTML = `<div class="auth"><h1>💰 Finanças da Família</h1>
  <div class="card"><label>E-mail</label><input id="em" type="email" autocomplete="email">
  <label>Senha</label><input id="pw" type="password" autocomplete="${mode === "in" ? "current-password" : "new-password"}">
  <button class="btn" id="go">${mode === "in" ? "Entrar" : "Criar conta"}</button>
  <div class="err" id="er">${esc(msg)}</div>
  <button class="link" id="sw">${mode === "in" ? "Não tenho conta — criar" : "Já tenho conta — entrar"}</button></div></div>`;
  document.getElementById("sw").onclick = () => viewAuth(mode === "in" ? "up" : "in");
  document.getElementById("go").onclick = async () => {
    const email = document.getElementById("em").value.trim(), password = document.getElementById("pw").value;
    if (!email || password.length < 6) return viewAuth(mode, "Informe e-mail e senha (mínimo 6 caracteres).");
    const r = mode === "in" ? await sb.auth.signInWithPassword({ email, password }) : await sb.auth.signUp({ email, password });
    if (r.error) return viewAuth(mode, r.error.message);
    if (mode === "up" && !r.data.session) return viewAuth("in", "Conta criada. Confirme pelo e-mail que você recebeu e depois entre.");
    boot();
  };
}

/* ---------- familia ---------- */
function viewSetup(msg = "") {
  $app.innerHTML = `<div class="auth"><h1>Sua família</h1>
  <div class="card"><h3>Criar uma família nova</h3><label>Nome</label><input id="hn" value="Rafa e Fran">
  <button class="btn" id="cr">Criar</button></div>
  <div class="card"><h3>Entrar com código de convite</h3><label>Código</label><input id="cd" placeholder="ex: a1b2c3d4">
  <button class="btn sec" id="jn">Entrar na família</button></div>
  <div class="err">${esc(msg)}</div><button class="link" id="out">Sair</button></div>`;
  document.getElementById("cr").onclick = async () => {
    const { error } = await sb.rpc("create_household", { p_name: document.getElementById("hn").value.trim() || "Minha família" });
    error ? viewSetup(error.message) : boot();
  };
  document.getElementById("jn").onclick = async () => {
    const { error } = await sb.rpc("join_household", { p_code: document.getElementById("cd").value });
    error ? viewSetup(error.message) : boot();
  };
  document.getElementById("out").onclick = async () => { await sb.auth.signOut(); viewAuth(); };
}

/* ---------- dados ---------- */
async function loadMonth() {
  const from = S.month + "-01", to = shift(S.month, 1) + "-01";
  const [t, r, g] = await Promise.all([
    sb.from("transactions").select("*").eq("household_id", S.hid).gte("date", from).lt("date", to).order("date"),
    sb.from("recurring").select("*").eq("household_id", S.hid).order("due_day"),
    sb.from("goals").select("*").eq("household_id", S.hid).order("name")
  ]);
  if (t.error || r.error || g.error) { toast("Erro ao carregar: " + (t.error || r.error || g.error).message); return; }
  S.tx = t.data; S.rec = r.data; S.goals = g.data;
}
async function refresh() { await loadMonth(); render(); }

/* ---------- telas ---------- */
function shell(inner) {
  const tabs = [["home", "📊", "Início"], ["add", "➕", "Lançar"], ["fixed", "📌", "Fixas"], ["goals", "🎯", "Metas"]];
  $app.innerHTML = `<header><b>💰 ${esc(S.hname)}</b><button id="menu">Conta</button></header>
  <div class="wrap">${["home", "fixed"].includes(S.tab) ? `<div class="month"><button id="pm">‹</button><span>${mlabel(S.month)}</span><button id="nm">›</button></div>` : ""}${inner}</div>
  <nav>${tabs.map(t => `<button data-t="${t[0]}" class="${S.tab === t[0] ? "on" : ""}"><i>${t[1]}</i>${t[2]}</button>`).join("")}</nav>`;
  document.querySelectorAll("nav button").forEach(b => b.onclick = () => { S.tab = b.dataset.t; render(); });
  const pm = document.getElementById("pm"); if (pm) { pm.onclick = () => { S.month = shift(S.month, -1); refresh(); }; document.getElementById("nm").onclick = () => { S.month = shift(S.month, 1); refresh(); }; }
  document.getElementById("menu").onclick = viewAccount;
}
function render() { ({ home: viewHome, add: viewAdd, fixed: viewFixed, goals: viewGoals })[S.tab](); }

function viewHome() {
  const ent = S.tx.filter(t => t.type === "entrada").reduce((a, t) => a + +t.amount, 0);
  const sai = S.tx.filter(t => t.type === "saida").reduce((a, t) => a + +t.amount, 0);
  const pend = S.tx.filter(t => t.type === "saida" && !t.paid).reduce((a, t) => a + +t.amount, 0);
  const saldo = ent - sai;
  const byCat = {}; S.tx.filter(t => t.type === "saida").forEach(t => byCat[t.category] = (byCat[t.category] || 0) + +t.amount);
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const alert = saldo < 0 ? `<div class="card"><b class="neg">Atenção:</b> o mês fecha em ${brl(saldo)} se tudo for pago.</div>` : "";
  shell(`<div class="grid3"><div class="kpi"><small>Entradas</small><b class="pos">${brl(ent)}</b></div>
  <div class="kpi"><small>Saídas</small><b class="neg">${brl(sai)}</b></div>
  <div class="kpi"><small>Saldo</small><b class="${saldo < 0 ? "neg" : "pos"}">${brl(saldo)}</b></div></div>
  ${alert}
  <div class="card"><div class="row"><span>Ainda a pagar</span><b class="warn">${brl(pend)}</b></div></div>
  <div class="card"><h3>Gastos por categoria</h3>${cats.length ? cats.map(([c, v]) => `<div class="cat"><div class="row"><span>${esc(c)}</span><b>${brl(v)}</b></div><div class="bar"><i style="width:${(v / sai * 100).toFixed(0)}%"></i></div></div>`).join("") : '<div class="empty">Sem gastos neste mês.</div>'}</div>
  <div class="card"><h3>Lançamentos</h3>${S.tx.length ? S.tx.map(txRow).join("") : '<div class="empty">Nada lançado. Use a aba Lançar.</div>'}</div>`);
  document.querySelectorAll("[data-pay]").forEach(b => b.onclick = async () => {
    const t = S.tx.find(x => x.id === b.dataset.pay); await sb.from("transactions").update({ paid: !t.paid }).eq("id", t.id); refresh();
  });
  document.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
    const t = S.tx.find(x => x.id === b.dataset.del);
    let all = false;
    if (t.group_id && confirm("Esta compra é parcelada. OK = apagar TODAS as parcelas. Cancelar = escolher só esta.")) all = true;
    else if (!confirm("Apagar este lançamento?")) return;
    await (all ? sb.from("transactions").delete().eq("group_id", t.group_id) : sb.from("transactions").delete().eq("id", t.id)); refresh();
  });
}
function txRow(t) {
  const d = t.date.split("-").reverse().slice(0, 2).join("/");
  const parc = t.installment_total > 1 ? ` <span class="chip">${t.installment_no}/${t.installment_total}</span>` : "";
  return `<div class="tx"><div class="d"><b>${esc(t.description)}${parc}</b><small>${d} · ${esc(t.category)} · ${esc(t.method)}</small></div>
  <div class="v"><b class="${t.type === "entrada" ? "pos" : ""}">${t.type === "entrada" ? "+" : ""}${brl(t.amount)}</b><br>
  <button data-pay="${t.id}">${t.paid ? '<span class="chip ok">' + (t.type === "entrada" ? "recebido" : "pago") + "</span>" : "marcar " + (t.type === "entrada" ? "recebido" : "pago")}</button><button data-del="${t.id}">🗑</button></div></div>`;
}

function viewAdd() {
  const cats = S.type === "saida" ? CATS_OUT : CATS_IN;
  shell(`<div class="card"><div class="seg"><button data-ty="saida" class="${S.type === "saida" ? "on" : ""}">Saída</button><button data-ty="entrada" class="${S.type === "entrada" ? "on" : ""}">Entrada</button></div>
  <label>Descrição</label><input id="ds" placeholder="ex: Mercado Tático">
  <label>Valor (R$)</label><input id="vl" inputmode="decimal" placeholder="0,00">
  <label>Data</label><input id="dt" type="date" value="${today()}">
  <label>Categoria</label><select id="ct">${cats.map(c => `<option>${c}</option>`).join("")}</select>
  <label>Forma de pagamento</label><select id="mt">${METHODS.map(c => `<option>${c}</option>`).join("")}</select>
  ${S.type === "saida" ? `<label>Parcelas (1 = à vista)</label><input id="pc" type="number" min="1" max="48" value="1"><small style="color:var(--mut)">O valor informado é o de cada parcela. As próximas vão para os meses seguintes.</small>` : ""}
  <button class="btn" id="sv">Salvar</button></div>`);
  document.querySelectorAll("[data-ty]").forEach(b => b.onclick = () => { S.type = b.dataset.ty; viewAdd(); });
  document.getElementById("sv").onclick = async () => {
    const description = document.getElementById("ds").value.trim(), amount = parseMoney(document.getElementById("vl").value), date = document.getElementById("dt").value;
    if (!description || amount <= 0 || !date) return toast("Preencha descrição, valor e data.");
    const n = S.type === "saida" ? Math.max(1, parseInt(document.getElementById("pc").value) || 1) : 1;
    const gid = n > 1 ? crypto.randomUUID() : null, paidNow = S.type === "entrada" || document.getElementById("mt").value === "Dinheiro";
    const rows = Array.from({ length: n }, (_, i) => ({
      household_id: S.hid, date: addMonths(date, i), description, amount, type: S.type, category: document.getElementById("ct").value,
      method: document.getElementById("mt").value, installment_no: n > 1 ? i + 1 : null, installment_total: n > 1 ? n : null, group_id: gid, paid: paidNow && i === 0
    }));
    const { error } = await sb.from("transactions").insert(rows);
    if (error) return toast("Erro: " + error.message);
    toast(n > 1 ? `${n} parcelas lançadas` : "Lançado!"); S.tab = "home"; S.month = date.slice(0, 7); refresh();
  };
}

function viewFixed() {
  const done = new Set(S.tx.map(t => t.recurring_id).filter(Boolean));
  const falta = S.rec.filter(r => r.active && !done.has(r.id));
  shell(`<div class="card"><h3>Contas fixas (${S.rec.length})</h3>${S.rec.length ? S.rec.map(r => `<div class="tx"><div class="d"><b>${esc(r.name)}</b><small>dia ${r.due_day} · ${esc(r.category)}${done.has(r.id) ? " · já gerada neste mês" : ""}</small></div>
  <div class="v"><b>${brl(r.amount)}</b><br><button data-ed="${r.id}">editar valor</button><button data-rd="${r.id}">🗑</button></div></div>`).join("") : '<div class="empty">Nenhuma conta fixa ainda.</div>'}
  ${falta.length ? `<button class="btn" id="gen">Gerar ${falta.length} conta(s) de ${mlabel(S.month)}</button>` : ""}
  ${S.rec.length ? "" : '<button class="btn sec" id="tpl">Carregar modelo da sua planilha</button>'}</div>
  <div class="card"><h3>Nova conta fixa</h3><label>Nome</label><input id="rn"><label>Valor (R$)</label><input id="rv" inputmode="decimal">
  <label>Dia do vencimento</label><input id="rd" type="number" min="1" max="31" value="10"><label>Categoria</label><select id="rc">${CATS_OUT.map(c => `<option>${c}</option>`).join("")}</select>
  <button class="btn sec" id="ra">Adicionar</button></div>`);
  const gen = document.getElementById("gen");
  if (gen) gen.onclick = async () => {
    const [y, m] = S.month.split("-").map(Number), last = new Date(y, m, 0).getDate();
    const rows = falta.map(r => ({ household_id: S.hid, date: `${S.month}-${String(Math.min(r.due_day, last)).padStart(2, "0")}`, description: r.name, amount: r.amount, type: "saida", category: r.category, method: "Boleto", recurring_id: r.id }));
    const { error } = await sb.from("transactions").insert(rows); error ? toast(error.message) : (toast("Contas geradas"), refresh());
  };
  const tpl = document.getElementById("tpl");
  if (tpl) tpl.onclick = async () => {
    const { error } = await sb.from("recurring").insert(TEMPLATE.map(([name, amount, due_day, category]) => ({ household_id: S.hid, name, amount, due_day, category })));
    error ? toast(error.message) : (toast("Modelo carregado. Ajuste os valores."), refresh());
  };
  document.getElementById("ra").onclick = async () => {
    const name = document.getElementById("rn").value.trim(), amount = parseMoney(document.getElementById("rv").value);
    if (!name) return toast("Informe o nome.");
    const { error } = await sb.from("recurring").insert({ household_id: S.hid, name, amount, due_day: +document.getElementById("rd").value || 10, category: document.getElementById("rc").value });
    error ? toast(error.message) : refresh();
  };
  document.querySelectorAll("[data-ed]").forEach(b => b.onclick = async () => {
    const r = S.rec.find(x => x.id === b.dataset.ed), v = prompt("Novo valor de " + r.name, String(r.amount).replace(".", ","));
    if (v === null) return; await sb.from("recurring").update({ amount: parseMoney(v) }).eq("id", r.id); refresh();
  });
  document.querySelectorAll("[data-rd]").forEach(b => b.onclick = async () => { if (confirm("Apagar esta conta fixa? Os lançamentos já gerados continuam.")) { await sb.from("recurring").delete().eq("id", b.dataset.rd); refresh(); } });
}

function viewGoals() {
  shell(`<div class="card"><h3>Metas</h3>${S.goals.length ? S.goals.map(g => {
    const p = Math.min(100, g.target > 0 ? g.saved / g.target * 100 : 0);
    return `<div class="cat"><div class="row"><b>${esc(g.name)}</b><span>${brl(g.saved)} / ${brl(g.target)}</span></div><div class="bar"><i style="width:${p}%"></i></div>
    <div class="row" style="margin-top:6px"><small>${p.toFixed(0)}% · faltam ${brl(Math.max(0, g.target - g.saved))}</small><span><button class="btn sm sec" data-gs="${g.id}">+ guardar</button> <button class="btn sm sec" data-gd="${g.id}">🗑</button></span></div></div>`;
  }).join("") : '<div class="empty">Nenhuma meta. Sugestões: Reserva de emergência, Enxoval do bebê, Viagem.</div>'}</div>
  <div class="card"><h3>Nova meta</h3><label>Nome</label><input id="gn"><label>Valor da meta (R$)</label><input id="gt" inputmode="decimal">
  <button class="btn" id="ga">Adicionar meta</button></div>`);
  document.getElementById("ga").onclick = async () => {
    const name = document.getElementById("gn").value.trim(), target = parseMoney(document.getElementById("gt").value);
    if (!name || target <= 0) return toast("Informe nome e valor.");
    const { error } = await sb.from("goals").insert({ household_id: S.hid, name, target }); error ? toast(error.message) : refresh();
  };
  document.querySelectorAll("[data-gs]").forEach(b => b.onclick = async () => {
    const g = S.goals.find(x => x.id === b.dataset.gs), v = prompt("Quanto guardar em " + g.name + "? (R$)"); if (!v) return;
    await sb.from("goals").update({ saved: +g.saved + parseMoney(v) }).eq("id", g.id); refresh();
  });
  document.querySelectorAll("[data-gd]").forEach(b => b.onclick = async () => { if (confirm("Apagar meta?")) { await sb.from("goals").delete().eq("id", b.dataset.gd); refresh(); } });
}

function viewAccount() {
  $app.innerHTML = `<header><b>Conta</b><button id="bk">Voltar</button></header><div class="wrap">
  <div class="card"><h3>Usuário</h3>${esc(S.user.email)}</div>
  <div class="card"><h3>Código de convite da família "${esc(S.hname)}"</h3><div class="code">${esc(S.code)}</div>
  <small style="color:var(--mut)">Mande para a Fran ou familiares. Eles criam a conta e usam "Entrar com código". Quem entra vê todos os lançamentos desta família.</small></div>
  <button class="btn" id="out">Sair</button></div>`;
  document.getElementById("bk").onclick = render;
  document.getElementById("out").onclick = async () => { await sb.auth.signOut(); S.hid = null; viewAuth(); };
}

/* ---------- inicio ---------- */
async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return viewAuth();
  S.user = session.user;
  const { data: mem, error } = await sb.from("members").select("household_id").eq("user_id", S.user.id).limit(1);
  if (error) { $app.innerHTML = `<div class="auth"><div class="card"><b>Erro ao conectar:</b><br>${esc(error.message)}<br><small>Confira o config.js e se o schema.sql foi executado.</small></div></div>`; return; }
  if (!mem.length) return viewSetup();
  S.hid = mem[0].household_id;
  const { data: h } = await sb.from("households").select("name,invite_code").eq("id", S.hid).single();
  S.hname = h?.name || "Família"; S.code = h?.invite_code || "";
  await refresh();
}
if (SUPABASE_KEY.startsWith("COLE_")) $app.innerHTML = '<div class="auth"><div class="card"><b>Falta configurar</b><br>Abra o arquivo config.js e cole a chave do Supabase.</div></div>';
else boot();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
