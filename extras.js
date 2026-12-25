"use strict";
/* ===== extras: relatorios, importar fatura, parcelas, recuperar senha ===== */
const dmy2 = d => d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : "";
const mshort = m => MESES[+m.slice(5, 7) - 1].slice(0, 3) + "/" + m.slice(2, 4);
const TNAMES = { transactions: "Lançamentos", recurring: "Contas fixas", goals: "Metas", projects: "Projetos", trips: "Viagens", trip_expenses: "Despesas de viagem" };
async function fetchAll(t) {
  const r = await pageAll(() => sb.from(t).select("*").eq("household_id", S.hid).order("id"));
  if (r.error) throw new Error("Não consegui carregar: " + (TNAMES[t] || t) + " (" + ptErr(r.error.message) + ")");
  return r.data;
}
async function loadXlsx() { if (window.XLSX) return; await new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = XLSX_URL; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); }); }
async function saveXlsx(name, sheets) {
  try {
    await loadXlsx();
    const wb = XLSX.utils.book_new();
    Object.entries(sheets).forEach(([n, rows]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ "(vazio)": "" }]), n.slice(0, 31)));
    XLSX.writeFile(wb, name + ".xlsx"); toast("Planilha baixada.");
  } catch (e) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(sheets, null, 2)], { type: "application/json" })); a.download = name + ".json"; a.click();
    toast("Não consegui montar a planilha; baixei em formato JSON.");
  }
}

/* ---------- parcelas do cartao ---------- */
function instGroups(list, from) {
  const g = {}; list.filter(t => t.group_id).forEach(t => (g[t.group_id] = g[t.group_id] || []).push(t));
  return Object.values(g).map(l => {
    l.sort((x, y) => mref(x).localeCompare(mref(y)));
    const open = l.filter(t => mref(t) >= from && !t.paid); if (!open.length) return null;
    return { cur: open[0], name: l[0].description, method: l[0].method, total: l[0].installment_total, val: +open[0].amount, rest: open.length, restVal: r2(open.reduce((a, t) => a + +t.amount, 0)), last: mref(l[l.length - 1]), open };
  }).filter(Boolean).sort((x, y) => x.last.localeCompare(y.last));
}
function instHtml() {
  const gs = instGroups(S.inst || [], S.month);
  if (!gs.length) return `<div class="card"><h3>💳 Parcelas do cartão</h3><div class="empty">Nenhuma parcela em aberto. Compras parceladas aparecem aqui.</div></div>`;
  const by = {}; gs.forEach(g => g.open.forEach(t => by[mref(t)] = (by[mref(t)] || 0) + +t.amount));
  const meses = Object.keys(by).sort().slice(0, 6), totalRest = gs.reduce((a, g) => a + g.restVal, 0);
  return `<div class="card"><h3>💳 Parcelas do cartão <small>${brl(totalRest)} a pagar</small></h3>
  ${gs.map(g => `<div class="tx" style="cursor:pointer" data-act="edtx" data-id="${g.cur.id}"><div class="ico">💳</div><div class="d"><b>${esc(g.name)}</b><small>${esc(g.method || "")} · parcela ${g.cur.installment_no}/${g.total} · termina em ${mshort(g.last)}</small></div><div class="v">${brl(g.val)}<small style="display:block;color:var(--mut);font-weight:500">restam ${brl(g.restVal)}</small></div></div>`).join("")}
  <h3 style="margin-top:16px">Comprometido por mês</h3>${meses.map(m => `<div class="tx" style="cursor:default"><div class="d"><b style="text-transform:capitalize">${mlabel(m)}</b></div><div class="v">${brl(by[m])}</div></div>`).join("")}</div>`;
}

/* ---------- relatorios ---------- */
const tbl = (heads, rows, right = []) => `<div class="tw"><table><thead><tr>${heads.map((h, i) => `<th class="${right.includes(i) ? "r" : ""}">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td class="${right.includes(i) ? "r" : ""}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const monthsBetween = (a, b) => { const o = []; let m = a; while (m <= b && o.length < 60) { o.push(m); m = shift(m, 1); } return o; };
function reportSheet() {
  const m = S.month;
  sheet("Relatórios", `<label>Qual relatório</label><select id="r-t"><option value="resumo">Resumo do período</option><option value="det">Lançamentos detalhados</option><option value="cat">Gastos por categoria (mês a mês)</option><option value="cartao">Cartões e parcelas</option><option value="viagem">Viagens</option></select>
  <label>Mês de referência — de</label><input id="r-a" type="month" value="${m}"><label>até</label><input id="r-b" type="month" value="${m}">
  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px"><button class="btn sm sec" data-q="m">Este mês</button><button class="btn sm sec" data-q="p">Mês passado</button><button class="btn sm sec" data-q="t">3 meses</button><button class="btn sm sec" data-q="a">Ano todo</button></div>
  <div class="hint">Para um mês só, deixe "de" e "até" iguais. O relatório de viagens mostra todas as viagens.</div>
  <button class="btn" id="r-go">Ver relatório</button>`, () => {
    const set = (a, b) => { $("r-a").value = a; $("r-b").value = b; };
    document.querySelectorAll("[data-q]").forEach(b => b.onclick = () => { const q = b.dataset.q; q === "m" ? set(S.month, S.month) : q === "p" ? set(shift(S.month, -1), shift(S.month, -1)) : q === "t" ? set(shift(S.month, -2), S.month) : set(S.year + "-01", S.year + "-12"); });
    $("r-go").onclick = () => { const a = $("r-a").value, b = $("r-b").value, t = $("r-t").value; if (!a || !b) return toast("Escolha o período."); closeSheet(); showReport(t, a, b); };
  });
}
async function showReport(tipo, a, b) {
  if (a > b) [a, b] = [b, a];
  toast("Montando relatório...");
  let got; try { got = await Promise.all(["transactions", "trips", "trip_expenses"].map(fetchAll)); } catch (e) { return alert("Relatório cancelado, para não mostrar valores incompletos.\n\n" + e.message); }
  const [all, trips, texp] = got;
  const tx = all.filter(t => mref(t) >= a && mref(t) <= b).sort((x, y) => x.date.localeCompare(y.date) || String(x.description).localeCompare(String(y.description)));
  const per = a === b ? mlabel(a) : mlabel(a) + " a " + mlabel(b), ms = monthsBetween(a, b);
  const ent = tx.filter(t => t.type === "entrada").reduce((s, t) => s + +t.amount, 0), sai = tx.filter(t => t.type === "saida").reduce((s, t) => s + +t.amount, 0);
  const sums = (list, key) => { const o = {}; list.forEach(t => { const k = key(t) || "Sem categoria"; o[k] = (o[k] || 0) + +t.amount; }); return Object.entries(o).sort((x, y) => y[1] - x[1]); };
  const outs = tx.filter(t => t.type === "saida");
  const kpi = (l, v) => `<div class="rk"><small>${l}</small><b>${v}</b></div>`;
  let title, html, sheets;
  if (tipo === "resumo") {
    title = "Resumo do período";
    const mrows = ms.map(m => { const l = tx.filter(t => mref(t) === m), e = l.filter(t => t.type === "entrada").reduce((s, t) => s + +t.amount, 0), s2 = l.filter(t => t.type === "saida").reduce((s, t) => s + +t.amount, 0); return [m, e, s2]; });
    const cats = sums(outs, t => t.category), mets = sums(outs, t => t.method);
    html = `<div class="rks">${kpi("Entradas", brl(ent))}${kpi("Saídas", brl(sai))}${kpi("Saldo", brl(ent - sai))}${kpi("Renda comprometida", (ent ? Math.round(sai / ent * 100) : 0) + "%")}</div>
    <h3>Mês a mês</h3>${tbl(["Mês", "Entradas", "Saídas", "Saldo"], mrows.map(r => [mlabel(r[0]), brl(r[1]), brl(r[2]), brl(r[1] - r[2])]), [1, 2, 3])}
    <h3>Gastos por categoria</h3>${tbl(["Categoria", "Valor", "%"], cats.map(([c, v]) => [esc(c), brl(v), (sai ? Math.round(v / sai * 100) : 0) + "%"]), [1, 2])}
    <h3>Por forma de pagamento</h3>${tbl(["Forma", "Valor"], mets.map(([c, v]) => [esc(c), brl(v)]), [1])}`;
    sheets = { "Por mês": mrows.map(r => ({ "Mês": r[0], "Entradas": r[1], "Saídas": r[2], "Saldo": r[1] - r[2] })), "Por categoria": cats.map(([c, v]) => ({ "Categoria": c, "Valor": v })), "Por forma de pagamento": mets.map(([c, v]) => ({ "Forma": c, "Valor": v })) };
  } else if (tipo === "det") {
    title = "Lançamentos detalhados";
    const rows = tx.map(t => [dmy2(t.date), mshort(mref(t)), esc(t.description), esc(t.category || ""), esc(t.method || ""), t.installment_no ? t.installment_no + "/" + t.installment_total : "", t.paid ? "Sim" : "Não", (t.type === "entrada" ? "+ " : "- ") + brl(t.amount)]);
    html = `<div class="rks">${kpi("Entradas", brl(ent))}${kpi("Saídas", brl(sai))}${kpi("Saldo", brl(ent - sai))}</div>${tbl(["Data", "Ref.", "Descrição", "Categoria", "Forma", "Parcela", "Pago", "Valor"], rows, [7])}`;
    sheets = { "Lançamentos": tx.map(t => ({ "Data": t.date, "Mês de referência": mref(t), "Descrição": t.description, "Tipo": t.type === "entrada" ? "Entrada" : "Saída", "Categoria": t.category, "Forma de pagamento": t.method, "Parcela": t.installment_no ? t.installment_no + "/" + t.installment_total : "", "Pago": t.paid ? "Sim" : "Não", "Valor": +t.amount })) };
  } else if (tipo === "cat") {
    title = "Gastos por categoria, mês a mês";
    const cats = sums(outs, t => t.category).map(x => x[0]);
    const cell = (c, m) => outs.filter(t => (t.category || "Sem categoria") === c && mref(t) === m).reduce((s, t) => s + +t.amount, 0);
    const rows = cats.map(c => [esc(c), ...ms.map(m => cell(c, m) ? brl(cell(c, m)) : "—"), `<b>${brl(ms.reduce((s, m) => s + cell(c, m), 0))}</b>`]);
    rows.push(["<b>Total</b>", ...ms.map(m => `<b>${brl(outs.filter(t => mref(t) === m).reduce((s, t) => s + +t.amount, 0))}</b>`), `<b>${brl(sai)}</b>`]);
    html = tbl(["Categoria", ...ms.map(mshort), "Total"], rows, ms.map((_, i) => i + 1).concat([ms.length + 1]));
    sheets = { "Categorias por mês": cats.map(c => { const o = { "Categoria": c }; ms.forEach(m => o[mshort(m)] = cell(c, m)); o["Total"] = ms.reduce((s, m) => s + cell(c, m), 0); return o; }) };
  } else if (tipo === "cartao") {
    title = "Cartões e parcelas";
    const cards = [...new Set(outs.filter(t => /cart[aã]o/i.test(t.method || "")).map(t => t.method))];
    const crow = cards.map(c => [esc(c), ...ms.map(m => brl(outs.filter(t => t.method === c && mref(t) === m).reduce((s, t) => s + +t.amount, 0))), `<b>${brl(outs.filter(t => t.method === c).reduce((s, t) => s + +t.amount, 0))}</b>`]);
    const gs = instGroups(all, a);
    html = `<h3>Gasto no cartão por mês</h3>${crow.length ? tbl(["Cartão", ...ms.map(mshort), "Total"], crow, ms.map((_, i) => i + 1).concat([ms.length + 1])) : '<div class="empty">Sem gastos no cartão neste período.</div>'}
    <h3>Parcelas em aberto desde ${mlabel(a)}</h3>${gs.length ? tbl(["Compra", "Cartão", "Parcela", "Valor", "Restam", "Termina"], gs.map(g => [esc(g.name), esc(g.method || ""), g.cur.installment_no + "/" + g.total, brl(g.val), brl(g.restVal), mshort(g.last)]), [3, 4]) : '<div class="empty">Nenhuma parcela em aberto.</div>'}`;
    sheets = { "Cartão por mês": cards.map(c => { const o = { "Cartão": c }; ms.forEach(m => o[mshort(m)] = outs.filter(t => t.method === c && mref(t) === m).reduce((s, t) => s + +t.amount, 0)); return o; }), "Parcelas em aberto": gs.map(g => ({ "Compra": g.name, "Cartão": g.method, "Parcela atual": g.cur.installment_no + "/" + g.total, "Valor da parcela": g.val, "Restante": g.restVal, "Termina em": g.last })) };
  } else {
    title = "Viagens";
    const rows = trips.map(t => { const ex = texp.filter(e => e.trip_id === t.id), tot = ex.reduce((s, e) => s + +e.amount, 0); return { t, ex, tot }; });
    html = rows.length ? `<div class="rks">${kpi("Viagens", rows.length)}${kpi("Total gasto", brl(rows.reduce((s, r) => s + r.tot, 0)))}</div>` + rows.map(({ t, ex, tot }) => `<h3>✈️ ${esc(t.name)} <small>${brl(tot)}${+t.budget > 0 ? " de " + brl(t.budget) : ""}</small></h3>${t.start_date ? `<div class="hint">${dmy2(t.start_date)}${t.end_date ? " a " + dmy2(t.end_date) : ""}</div>` : ""}${tbl(["Data", "Descrição", "Categoria", "Valor"], ex.sort((x, y) => String(x.date || "9").localeCompare(String(y.date || "9"))).map(e => [dmy2(e.date), esc(e.description), esc(e.category || ""), brl(e.amount)]), [3])}`).join("") : '<div class="empty">Nenhuma viagem cadastrada.</div>';
    const tn = Object.fromEntries(trips.map(t => [t.id, t.name]));
    sheets = { "Viagens": rows.map(({ t, tot }) => ({ "Viagem": t.name, "Início": t.start_date || "", "Fim": t.end_date || "", "Orçamento": +t.budget, "Total gasto": tot })), "Despesas": texp.map(e => ({ "Viagem": tn[e.trip_id] || "", "Data": e.date || "", "Descrição": e.description, "Categoria": e.category, "Valor": +e.amount })) };
  }
  const sub = tipo === "viagem" ? "todas as viagens" : per;
  const el = document.createElement("div"); el.id = "rep";
  el.innerHTML = `<div class="rt"><button class="btn sm sec" id="rp-x">← Fechar</button><button class="btn sm" id="rp-p">🖨️ Imprimir / PDF</button><button class="btn sm sec" id="rp-e">⬇️ Excel</button></div><div class="rb"><h2>${esc(title)}</h2><p class="rsub">${esc(S.hname)} · ${esc(sub)} · gerado em ${dmy2(today())}</p>${html}</div>`;
  document.body.appendChild(el);
  $("rp-x").onclick = () => el.remove(); $("rp-p").onclick = () => window.print();
  $("rp-e").onclick = () => saveXlsx("relatorio-" + tipo + "-" + (tipo === "viagem" ? today() : a + (a === b ? "" : "_a_" + b)), sheets);
  document.getElementById("toast").classList.remove("show");
}

/* ---------- importar fatura (CSV) ---------- */
function parseCsv(text) {
  text = text.replace(/^\uFEFF/, ""); const first = text.split(/\r?\n/)[0] || "", d = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
  const rows = []; let r = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === d) { r.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; r.push(f); f = ""; if (r.some(x => x.trim())) rows.push(r); r = []; }
    else f += c;
  }
  if (f || r.length) { r.push(f); if (r.some(x => x.trim())) rows.push(r); }
  return rows;
}
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
function readFatura(text) {
  const rows = parseCsv(text); if (rows.length < 2) throw new Error("Arquivo vazio ou sem linhas.");
  const h = rows[0].map(norm), find = (...k) => h.findIndex(x => k.some(y => x.includes(y)));
  const ci = { d: find("date", "data"), t: find("title", "descri", "estabelec", "lancamento", "historico"), a: find("amount", "valor") };
  if (ci.d < 0 || ci.t < 0 || ci.a < 0) throw new Error("Não achei as colunas de data, descrição e valor. Colunas do arquivo: " + rows[0].join(", "));
  const out = [], skipped = []; let bad = 0;
  rows.slice(1).forEach(r => {
    let d = (r[ci.d] || "").trim(), m;
    if ((m = d.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})\b/))) d = `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; else if ((m = d.match(/^(\d{4}-\d{2}-\d{2})/))) d = m[1]; else { bad++; return; }
    const amt = parseMoney(r[ci.a] || ""), desc = (r[ci.t] || "").trim();
    if (!desc || !amt) { bad++; return; }
    amt > 0 ? out.push({ date: d, description: desc, amount: amt }) : skipped.push({ description: desc, amount: amt });
  });
  return { out, skipped, bad };
}
// compras da fatura (ex: "TV - Parcela 1/3") que ja foram lancadas como parcelas no app
function parcelOf(desc) { const m = String(desc).match(/(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\s*\)?\s*$/i); return m && +m[1] >= 1 && +m[2] >= 2 && +m[1] <= +m[2] ? [+m[1], +m[2]] : null; }
function findLaunched(rows, method) {
  const used = new Set(), hit = [];
  rows.forEach(r => {
    const p = parcelOf(r.description); if (!p) return;
    const e = (S.inst || []).find(t => !used.has(t.id) && t.method === method && t.installment_no === p[0] && t.installment_total === p[1] && Math.abs(+t.amount - r.amount) < 0.06);
    if (e) { used.add(e.id); hit.push({ row: r, tx: e }); }
  });
  return hit;
}
function importSheet() {
  const cards = METHODS.filter(x => /cart[aã]o/i.test(x));
  let parsed = null;
  sheet("Importar fatura (CSV)", `<div class="hint" style="margin-top:0">Escolha o arquivo CSV da fatura (no app do Nubank: Fatura → exportar). Compras viram saídas; pagamentos e estornos (valores negativos) são ignorados. Lançamentos que já existem com a mesma data, valor e descrição também são ignorados.</div>
  <label>Cartão</label><select id="i-m">${opts(cards, cards[1])}</select>
  <label>Mês da fatura (referência)</label><input id="i-r" type="month" value="${S.month}">
  <label>Arquivo CSV</label><input id="i-f" type="file" accept=".csv,.txt,text/csv">
  <div id="i-p" class="hint"></div><button class="btn" id="i-go" disabled>Importar</button>`, () => {
    $("i-f").onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { parsed = readFatura(await f.text()); const tot = parsed.out.reduce((a, t) => a + t.amount, 0); $("i-p").textContent = `${parsed.out.length} compras (${brl(tot)}). Ignorados: ${parsed.skipped.length} pagamentos/estornos${parsed.bad ? "; " + parsed.bad + " linha(s) que não consegui ler" : ""}.`; $("i-go").disabled = !parsed.out.length; }
      catch (err) { parsed = null; $("i-go").disabled = true; $("i-p").textContent = err.message; }
    };
    $("i-go").onclick = async () => {
      if (!parsed) return; const method = $("i-m").value, rm = $("i-r").value || S.month;
      const ds = parsed.out.map(t => t.date).sort(), ex = await pageAll(() => sb.from("transactions").select("date,amount,description,method").eq("household_id", S.hid).eq("method", method).gte("date", ds[0]).lte("date", ds[ds.length - 1]).order("id"));
      if (ex.error) return toast("Erro: " + ptErr(ex.error.message));
      const have = new Map(); ex.data.forEach(t => { const k = [t.date, (+t.amount).toFixed(2), norm(t.description)].join("|"); have.set(k, (have.get(k) || 0) + 1); });
      let rows = parsed.out.filter(t => { const k = [t.date, t.amount.toFixed(2), norm(t.description)].join("|"), n = have.get(k) || 0; if (n > 0) { have.set(k, n - 1); return false; } return true; }).map(t => ({ ...t, household_id: S.hid, type: "saida", category: "Sem categoria", method, paid: false, ref_month: rm }));
      const hit = findLaunched(rows, method);
      if (hit.length && confirm(`${hit.length} compra(s) parcelada(s) da fatura parecem já estar lançadas:\n\n${hit.slice(0, 8).map(h => `• ${h.row.description} = "${h.tx.description}" ${h.tx.installment_no}/${h.tx.installment_total} (${brl(h.row.amount)})`).join("\n")}${hit.length > 8 ? "\n..." : ""}\n\nOK = NÃO importar essas (evita contar em dobro).\nCancelar = importar mesmo assim.`)) { const skip = new Set(hit.map(h => h.row)); rows = rows.filter(r => !skip.has(r)); }
      if (!rows.length) return toast("Tudo isso já estava lançado.");
      if (await run(sb.from("transactions").insert(rows), rows.length + " compras importadas")) { closeSheet(); S.month = rm; S.tab = "list"; refresh(); }
    };
  });
}

/* ---------- recuperar senha ---------- */
function viewRecovery(msg = "") {
  $app.innerHTML = `<div class="lg"><div class="box"><h1>🔑 Nova senha</h1><p>Escolha a nova senha da sua conta</p>
  <label>Nova senha (mínimo 8 caracteres)</label><input id="rp" type="password" autocomplete="new-password"><button class="btn" id="rp-s">Salvar senha</button><div class="err">${esc(msg)}</div></div></div>`;
  $("rp-s").onclick = async () => {
    const p = $("rp").value; if (p.length < 8) return viewRecovery("A senha precisa ter pelo menos 8 caracteres.");
    const { error } = await sb.auth.updateUser({ password: p });
    if (error) return viewRecovery(ptErr(error.message));
    window.__rec = false; history.replaceState(null, "", location.pathname); toast("Senha alterada!"); boot();
  };
}
sb.auth.onAuthStateChange(ev => { if (ev === "PASSWORD_RECOVERY") { window.__rec = true; setTimeout(() => viewRecovery(), 300); } });
