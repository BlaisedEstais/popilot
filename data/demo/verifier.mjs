#!/usr/bin/env node
// Consistency check of the Boussole demo dataset (fictional company "Jalon").
// Usage: node data/demo/verifier.mjs   (pure Node, no dependency; exit code 0 only if everything is valid)
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = dirname(fileURLToPath(import.meta.url));
const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

// ---------- small readers ----------

// RFC 4180 CSV reader: quoted fields, doubled quotes, commas and line breaks inside quotes, CRLF or LF records.
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"') {
      if (field.length) throw new Error(`guillemet au milieu d'un champ (enregistrement ${rows.length + 1})`);
      inQuotes = true; i++; continue;
    }
    if (c === ',') { row.push(field); field = ''; i++; continue; }
    if (c === '\r' || c === '\n') {
      row.push(field); rows.push(row); row = []; field = '';
      i += c === '\r' && text[i + 1] === '\n' ? 2 : 1;
      continue;
    }
    field += c; i++;
  }
  if (inQuotes) throw new Error('guillemets non fermés en fin de fichier');
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function readCsv(rel, expectedHeader) {
  let rows;
  try {
    rows = parseCsv(readUtf8(rel));
  } catch (e) {
    err(`${rel} : CSV illisible (${e.message})`);
    return [];
  }
  const header = rows.shift() ?? [];
  if (header.join(',') !== expectedHeader.join(',')) err(`${rel} : en-tête « ${header.join(',')} », attendu « ${expectedHeader.join(',')} »`);
  return rows.map((r, n) => {
    if (r.length !== header.length) err(`${rel} : enregistrement ${n + 1} a ${r.length} champs au lieu de ${header.length}`);
    return Object.fromEntries(header.map((h, k) => [h, r[k] ?? '']));
  });
}

function readUtf8(rel) {
  const buf = readFileSync(join(DIR, rel));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    err(`${rel} : n'est pas de l'UTF-8 valide`);
    return buf.toString('utf8');
  }
}

function readJson(rel) {
  try {
    return JSON.parse(readUtf8(rel));
  } catch (e) {
    err(`${rel} : JSON invalide (${e.message})`);
    return null;
  }
}

// Minimal RFC 5322 reader: unfolded headers + body.
function readEml(rel) {
  const text = readUtf8(rel);
  if (/(^|[^\r])\n/.test(text)) err(`${rel} : fin de ligne sans CR (RFC 5322 impose CRLF)`);
  const sep = text.indexOf('\r\n\r\n');
  if (sep < 0) { err(`${rel} : pas de ligne vide entre en-têtes et corps`); return { headers: {}, body: '' }; }
  const headers = {};
  let last = null;
  for (const line of text.slice(0, sep).split('\r\n')) {
    if (/^[ \t]/.test(line) && last) { headers[last] += ' ' + line.trim(); continue; }
    const m = line.match(/^([!-9;-~]+):[ \t]*(.*)$/);
    if (!m) { err(`${rel} : ligne d'en-tête invalide « ${line} »`); continue; }
    last = m[1].toLowerCase();
    if (headers[last] !== undefined && ['from', 'to', 'subject', 'date', 'message-id'].includes(last)) err(`${rel} : en-tête ${m[1]} en double`);
    headers[last] = m[2];
  }
  const body = text.slice(sep + 4);
  for (const l of text.split('\r\n')) if (Buffer.byteLength(l) > 998) err(`${rel} : ligne de plus de 998 octets`);
  return { headers, body };
}

const addrDomain = (s) => (s.match(/<([^>]+)>/)?.[1] ?? s).trim().split('@')[1]?.toLowerCase() ?? '';

// ---------- dates ----------
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?([+-]\d{2}:\d{2}|Z)$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const parisDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
const parisOffset = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', timeZoneName: 'longOffset' });
const dayOf = (ms) => parisDay.format(new Date(ms));
const addDays = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const validDay = (s) => DAY_RE.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().startsWith(s);

function checkIso(where, s) {
  if (!ISO_RE.test(s) || Number.isNaN(Date.parse(s))) { err(`${where} : date « ${s} » n'est pas en ISO 8601 avec fuseau`); return null; }
  const ms = Date.parse(s);
  const off = s.endsWith('Z') ? '+00:00' : s.slice(-6);
  const expected = parisOffset.formatToParts(new Date(ms)).find((p) => p.type === 'timeZoneName').value.replace('GMT', '') || '+00:00';
  if (off !== expected) err(`${where} : décalage ${off} incohérent avec l'heure de Paris à cette date (${expected})`);
  return ms;
}

// ---------- workspace ----------
const ws = readJson('workspace.json') ?? {};
const D = ws.demoToday;
if (ws.version !== 1) err('workspace : version doit valoir 1');
if (!validDay(D ?? '')) err('workspace : demoToday doit être une date AAAA-MM-JJ');
const PLAN_IDS = ['free', 'pro', 'business', 'enterprise'];
const plans = new Map((ws.plans ?? []).map((p) => [p.id, p]));
if ([...plans.keys()].sort().join() !== [...PLAN_IDS].sort().join()) err('workspace : plans attendus free, pro, business, enterprise');
for (const p of ws.plans ?? []) if (typeof p.pricePerSeatMonthEUR !== 'number' || typeof p.label !== 'string') err(`plan ${p.id} : label ou prix invalide`);
for (const k of ['name', 'tagline', 'description']) if (typeof ws.company?.[k] !== 'string') err(`company.${k} manquant`);
for (const k of ['customerCount', 'arrEUR']) if (typeof ws.company?.[k] !== 'number') err(`company.${k} doit être un nombre`);

const areas = new Set();
for (const a of ws.product?.areas ?? []) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.id)) err(`zone ${a.id} : identifiant pas en kebab-case`);
  if (areas.has(a.id)) err(`zone ${a.id} en double`);
  areas.add(a.id);
}
if (areas.size < 8 || areas.size > 15) warn(`${areas.size} zones produit (une dizaine attendue)`);

const unique = (list, key, label) => {
  const seen = new Set();
  for (const x of list) { if (seen.has(x[key])) err(`${label} : identifiant ${x[key]} en double`); seen.add(x[key]); }
  return seen;
};
unique(ws.releases ?? [], 'id', 'releases');
for (const r of ws.releases ?? []) {
  if (!validDay(r.date)) err(`release ${r.id} : date invalide`);
  for (const a of r.areas ?? []) if (!areas.has(a)) err(`release ${r.id} : zone inconnue ${a}`);
}
const gantt = (ws.releases ?? []).find((r) => /gantt v2$/i.test(r.name));
const ganttGap = gantt ? (Date.parse(D) - Date.parse(gantt.date)) / 86400000 : NaN;
if (!gantt) err('releases : sortie « Gantt v2 » introuvable');
else if (ganttGap < 8 || ganttGap > 12) err(`Gantt v2 sorti ${ganttGap} jours avant demoToday (une dizaine attendue)`);
unique(ws.objectives ?? [], 'id', 'objectives');
for (const o of ws.objectives ?? []) if (!/^O\d+$/.test(o.id)) err(`objectif ${o.id} : identifiant invalide`);
const team = ws.team ?? {};
for (const k of ['velocityPointsPerSprint', 'sprintWeeks']) if (!(team[k] > 0)) err(`team.${k} invalide`);
if (!(team.cycle?.sprints > 0) || !(team.cycle?.capacityPoints > 0) || typeof team.cycle?.label !== 'string') err('team.cycle invalide');
unique(ws.personas ?? [], 'id', 'personas');

const accounts = new Map();
const accByDomain = new Map();
const accByName = new Map();
for (const a of ws.accounts ?? []) {
  if (!/^ACC-\d{3}$/.test(a.id)) err(`compte ${a.id} : identifiant invalide`);
  if (accounts.has(a.id)) err(`compte ${a.id} en double`);
  accounts.set(a.id, a);
  if (!a.domain?.endsWith('.example')) err(`compte ${a.id} : domaine ${a.domain} pas en .example`);
  if (accByDomain.has(a.domain)) err(`domaine ${a.domain} en double`);
  accByDomain.set(a.domain, a);
  if (accByName.has(a.name)) err(`nom de compte ${a.name} en double`);
  accByName.set(a.name, a);
  if (!plans.has(a.plan)) err(`compte ${a.id} : plan inconnu ${a.plan}`);
  if (!Number.isInteger(a.seats) || a.seats < 1) err(`compte ${a.id} : sièges invalides`);
  const list = a.seats * (plans.get(a.plan)?.pricePerSeatMonthEUR ?? 0) * 12;
  if (a.plan === 'free' ? a.arrEUR !== 0 : !(a.arrEUR >= 0.7 * list - 1 && a.arrEUR <= list + 1)) err(`compte ${a.id} : ARR ${a.arrEUR} € incohérent avec ${a.seats} sièges au prix catalogue (${list} €, remise de 30 % au plus)`);
  if (!validDay(a.customerSince) || !validDay(a.renewalDate)) err(`compte ${a.id} : dates invalides`);
  else if (a.renewalDate <= a.customerSince) err(`compte ${a.id} : renouvellement avant le début du contrat`);
  else if (a.plan !== 'free' && a.renewalDate < D) err(`compte ${a.id} : renouvellement ${a.renewalDate} déjà passé à demoToday`);
  if (a.customerSince > D) err(`compte ${a.id} : client depuis une date future`);
}
if (accounts.size < 45 || accounts.size > 60) err(`${accounts.size} comptes (45 à 60 attendus)`);
const prospects = new Map();
for (const p of ws.prospects ?? []) {
  if (!/^PRO-\d{2}$/.test(p.id)) err(`prospect ${p.id} : identifiant invalide`);
  if (prospects.has(p.id)) err(`prospect ${p.id} en double`);
  prospects.set(p.id, p);
  const list = p.seats * (plans.get(p.plan)?.pricePerSeatMonthEUR ?? 0) * 12;
  if (!(p.potentialArrEUR >= 0.7 * list - 1 && p.potentialArrEUR <= list + 1)) err(`prospect ${p.id} : ARR potentiel incohérent avec les sièges`);
}
if (prospects.size < 3 || prospects.size > 5) err(`${prospects.size} prospects (3 à 5 attendus)`);
const backlog = new Map();
for (const b of ws.backlog ?? []) {
  if (!/^JAL-\d+$/.test(b.id)) err(`backlog ${b.id} : identifiant invalide`);
  if (backlog.has(b.id)) err(`backlog ${b.id} en double`);
  backlog.set(b.id, b);
  if (!areas.has(b.area)) err(`backlog ${b.id} : zone inconnue ${b.area}`);
  if (!['feature', 'bug', 'tech_debt', 'improvement'].includes(b.type)) err(`backlog ${b.id} : type invalide`);
  if (!['idea', 'ready', 'in_progress', 'done'].includes(b.status)) err(`backlog ${b.id} : statut invalide`);
  if (b.storyPoints !== null && ![1, 2, 3, 5, 8, 13].includes(b.storyPoints)) err(`backlog ${b.id} : points hors de 1, 2, 3, 5, 8, 13`);
  if (b.isReference && (b.status !== 'done' || b.storyPoints === null)) err(`backlog ${b.id} : une story de référence doit être livrée et estimée`);
  if (!validDay(b.createdAt) || b.createdAt > D) err(`backlog ${b.id} : createdAt invalide`);
  if (!Array.isArray(b.labels)) err(`backlog ${b.id} : labels doit être une liste`);
}
const refs = [...backlog.values()].filter((b) => b.isReference);
if (backlog.size < 25 || backlog.size > 30) err(`${backlog.size} items de backlog (25 à 30 attendus)`);
if (refs.length < 6 || refs.length > 8) err(`${refs.length} stories de référence (6 à 8 attendues)`);

// ---------- sources ----------
const windowStart = addDays(D, -70);
const records = []; // { channel, sourceId, live, ms, accountId, prospectId, text, extra }

function loadChannel(base, isLive) {
  const at = (rel) => join(base, rel);
  const exists = (rel) => existsSync(join(DIR, base, rel));
  // emails
  if (exists('emails')) {
    for (const f of readdirSync(join(DIR, base, 'emails')).filter((x) => x.endsWith('.eml')).sort()) {
      const rel = at('emails/' + f);
      const { headers: h, body } = readEml(rel);
      for (const k of ['from', 'to', 'subject', 'date', 'message-id']) if (!h[k]) err(`${rel} : en-tête ${k} manquant`);
      if (!/^text\/plain;\s*charset="?utf-8"?/i.test(h['content-type'] ?? '')) err(`${rel} : Content-Type text/plain; charset=UTF-8 attendu`);
      if (!/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} [+-]\d{4}$/.test(h.date ?? '')) err(`${rel} : Date pas au format RFC 5322`);
      if (!/^<[^<>@\s]+@[^<>@\s]+>$/.test(h['message-id'] ?? '')) err(`${rel} : Message-ID invalide`);
      const ms = Date.parse(h.date);
      records.push({ channel: 'email', sourceId: f, live: isLive, ms, fromDomain: addrDomain(h.from ?? ''), messageId: h['message-id'], text: (h.subject ?? '') + '\n' + body, autoReply: /auto-replied/i.test(h['auto-submitted'] ?? '') });
    }
  }
  if (exists('tickets.csv')) {
    for (const t of readCsv(at('tickets.csv'), ['id', 'created_at', 'subject', 'description', 'requester_name', 'requester_email', 'organization', 'priority', 'status', 'tags', 'via'])) {
      const where = `ticket ${t.id}`;
      if (!/^\d+$/.test(t.id)) err(`${where} : id non numérique`);
      if (!['low', 'normal', 'high', 'urgent'].includes(t.priority)) err(`${where} : priorité invalide`);
      if (!['web', 'email', 'chat', 'phone'].includes(t.via)) err(`${where} : canal via invalide`);
      if (!['new', 'open', 'pending', 'hold', 'solved', 'closed'].includes(t.status)) warn(`${where} : statut ${t.status} inhabituel pour Zendesk`);
      if (/\s{2,}|^\s|\s$/.test(t.tags)) err(`${where} : tags mal séparés`);
      const acc = accByName.get(t.organization);
      if (!acc) err(`${where} : organisation inconnue « ${t.organization} »`);
      else if (addrDomain(t.requester_email) !== acc.domain) err(`${where} : e-mail ${t.requester_email} hors du domaine du compte (${acc.domain})`);
      records.push({ channel: 'ticket', sourceId: t.id, live: isLive, ms: checkIso(where, t.created_at), accountId: acc?.id ?? null, text: t.subject + '\n' + t.description });
    }
  }
  if (exists('commentaires.json')) {
    for (const c of readJson(at('commentaires.json')) ?? []) {
      const where = `commentaire ${c.id}`;
      if (!/^c-\d+$/.test(c.id ?? '')) err(`${where} : id invalide`);
      for (const k of ['created_at', 'user_name', 'user_email', 'account_id', 'page', 'text']) if (typeof c[k] !== 'string' || !c[k]) err(`${where} : champ ${k} manquant`);
      const acc = accounts.get(c.account_id);
      if (!acc) err(`${where} : compte inconnu ${c.account_id}`);
      else if (addrDomain(c.user_email) !== acc.domain) err(`${where} : e-mail hors du domaine du compte`);
      if (c.rating !== undefined && !(Number.isInteger(c.rating) && c.rating >= 1 && c.rating <= 5)) err(`${where} : rating hors de 1 à 5`);
      records.push({ channel: 'comment', sourceId: c.id, live: isLive, ms: checkIso(where, c.created_at), accountId: c.account_id, text: c.text });
    }
  }
  if (exists('nps.csv')) {
    for (const n of readCsv(at('nps.csv'), ['id', 'submitted_at', 'account_id', 'user_email', 'score', 'comment'])) {
      const where = `NPS ${n.id}`;
      if (!/^nps-\d{4}$/.test(n.id)) err(`${where} : id invalide`);
      if (!/^(10|\d)$/.test(n.score)) err(`${where} : score hors de 0 à 10`);
      const acc = accounts.get(n.account_id);
      if (!acc) err(`${where} : compte inconnu`);
      else if (addrDomain(n.user_email) !== acc.domain) err(`${where} : e-mail hors du domaine du compte`);
      records.push({ channel: 'nps', sourceId: n.id, live: isLive, ms: checkIso(where, n.submitted_at), accountId: n.account_id, text: n.comment, score: Number(n.score) });
    }
  }
  if (exists('notes-commerciales.json')) {
    for (const n of readJson(at('notes-commerciales.json')) ?? []) {
      const where = `note ${n.id}`;
      if (!/^note-\d{2}$/.test(n.id ?? '')) err(`${where} : id invalide`);
      if (!['sales', 'csm'].includes(n.author_role)) err(`${where} : author_role doit valoir sales ou csm`);
      if (n.account_id !== undefined && !accounts.has(n.account_id)) err(`${where} : compte inconnu`);
      if (n.prospect_id !== undefined && !prospects.has(n.prospect_id)) err(`${where} : prospect inconnu`);
      if (typeof n.text !== 'string' || typeof n.author !== 'string') err(`${where} : texte ou auteur manquant`);
      records.push({ channel: 'sales_note', sourceId: n.id, live: isLive, ms: checkIso(where, n.date), accountId: n.account_id ?? null, prospectId: n.prospect_id ?? null, text: n.text });
    }
  }
}
loadChannel('sources', false);
loadChannel('live', true);

const key = (c, s) => `${c}|${s}`;
const recByKey = new Map();
for (const r of records) {
  if (recByKey.has(key(r.channel, r.sourceId))) err(`${r.channel} ${r.sourceId} : identifiant en double (sources et live compris)`);
  recByKey.set(key(r.channel, r.sourceId), r);
}
const msgIds = new Set();
for (const r of records.filter((x) => x.channel === 'email')) {
  if (msgIds.has(r.messageId)) err(`${r.sourceId} : Message-ID en double`);
  msgIds.add(r.messageId);
}

// date window: sources within the 10 weeks before demoToday, live items on demoToday after every source
const src = records.filter((r) => !r.live);
const liveRecs = records.filter((r) => r.live);
const lastSource = Math.max(...src.map((r) => r.ms));
for (const r of src) if (!(r.ms >= 0) || dayOf(r.ms) < windowStart || dayOf(r.ms) > D) err(`${r.channel} ${r.sourceId} : date hors de la fenêtre ${windowStart} → ${D}`);
for (const r of liveRecs) if (dayOf(r.ms) !== D || r.ms <= lastSource) err(`${r.channel} ${r.sourceId} : une arrivée en direct doit être datée de demoToday, après toutes les sources`);

const COUNTS = { email: [30, 40], ticket: [50, 60], comment: [30, 40], nps: [20, 25], sales_note: [8, 12] };
for (const [c, [lo, hi]] of Object.entries(COUNTS)) {
  const n = src.filter((r) => r.channel === c).length;
  if (n < lo || n > hi) err(`${n} éléments « ${c} » dans les sources (${lo} à ${hi} attendus)`);
}
if (liveRecs.length < 5 || liveRecs.length > 6) err(`${liveRecs.length} arrivées en direct (5 ou 6 attendues)`);

// live order
const ordre = existsSync(join(DIR, 'live/ordre.json')) ? readJson('live/ordre.json') ?? [] : [];
const ordered = new Set();
for (const [n, o] of ordre.entries()) {
  if (!existsSync(join(DIR, 'live', o.file ?? ''))) err(`live/ordre.json n° ${n + 1} : fichier introuvable live/${o.file}`);
  const r = recByKey.get(key(o.channel, o.sourceId));
  if (!r || !r.live) err(`live/ordre.json n° ${n + 1} : ${o.channel} ${o.sourceId} absent des arrivées en direct`);
  if (ordered.has(key(o.channel, o.sourceId))) err(`live/ordre.json : ${o.sourceId} listé deux fois`);
  ordered.add(key(o.channel, o.sourceId));
}
for (const r of liveRecs) if (!ordered.has(key(r.channel, r.sourceId))) err(`live/ordre.json : ${r.channel} ${r.sourceId} manque`);

// ---------- ground truth ----------
const gt = readJson('verite-terrain.json') ?? {};
if (gt.version !== 1) err('verite-terrain : version doit valoir 1');
const needs = new Map();
for (const n of gt.needs ?? []) {
  if (!/^GT-\d{2}$/.test(n.id)) err(`besoin ${n.id} : identifiant invalide`);
  if (needs.has(n.id)) err(`besoin ${n.id} en double`);
  needs.set(n.id, n);
  if (!areas.has(n.area)) err(`besoin ${n.id} : zone inconnue ${n.area}`);
  if (n.backlogId !== null && !backlog.has(n.backlogId)) err(`besoin ${n.id} : item de backlog inconnu ${n.backlogId}`);
  if (n.storyline !== null && !(Number.isInteger(n.storyline) && n.storyline >= 1 && n.storyline <= 8)) err(`besoin ${n.id} : storyline hors de 1 à 8`);
}
if (needs.size < 15 || needs.size > 25) err(`${needs.size} besoins (15 à 25 attendus)`);
for (const s of [1, 2, 3, 4, 5, 6]) if (![...needs.values()].some((n) => n.storyline === s)) err(`aucun besoin pour l'histoire ${s}`);

const TYPES = ['bug', 'feature_request', 'improvement', 'question', 'praise', 'complaint', 'noise'];
const SIGNALS = ['churn_risk', 'sales_blocker', 'quantified', 'injection'];
const annotated = new Map();
for (const it of gt.items ?? []) {
  const k = key(it.channel, it.sourceId);
  const where = `annotation ${it.channel} ${it.sourceId}`;
  if (annotated.has(k)) err(`${where} : en double`);
  annotated.set(k, it);
  const r = recByKey.get(k);
  if (!r) { err(`${where} : aucun élément source correspondant`); continue; }
  if (it.live !== r.live) err(`${where} : live=${it.live} alors que l'élément est ${r.live ? 'dans live/' : 'dans sources/'}`);
  if (!['fr', 'en'].includes(it.language)) err(`${where} : langue invalide`);
  if (!TYPES.includes(it.type)) err(`${where} : type invalide`);
  if (!Array.isArray(it.signals) || it.signals.some((s) => !SIGNALS.includes(s))) err(`${where} : signaux invalides`);
  if (!(Number.isInteger(it.sentiment) && it.sentiment >= -2 && it.sentiment <= 2)) err(`${where} : sentiment hors de -2 à 2`);
  if (!['low', 'medium', 'high', 'critical'].includes(it.urgency)) err(`${where} : urgence invalide`);
  for (const a of it.areas ?? []) if (!areas.has(a)) err(`${where} : zone inconnue ${a}`);
  for (const n of it.needIds ?? []) if (!needs.has(n)) err(`${where} : besoin inconnu ${n}`);
  if (it.accountId !== null && !accounts.has(it.accountId)) err(`${where} : compte inconnu ${it.accountId}`);
  if (it.prospectId !== null && !prospects.has(it.prospectId)) err(`${where} : prospect inconnu ${it.prospectId}`);
  if (it.type === 'noise' && it.needIds.length) err(`${where} : un bruit ne doit porter aucun besoin`);
  if (it.type === 'question' && it.needIds.length) err(`${where} : une question d'usage (la réponse existe) ne porte aucun besoin ; sinon c'est une demande`);
  // account consistency with the source
  if (r.channel === 'email') {
    const acc = accByDomain.get(r.fromDomain);
    if (acc && it.accountId !== acc.id) err(`${where} : expéditeur du domaine ${r.fromDomain} (${acc.id}) mais annoté ${it.accountId}`);
    if (r.fromDomain === 'jalon.example' && it.accountId && !r.text.includes('@' + accounts.get(it.accountId)?.domain)) err(`${where} : transfert interne sans adresse du compte ${it.accountId} dans le texte`);
    if (!acc && r.fromDomain !== 'jalon.example' && (it.accountId !== null || it.type !== 'noise')) err(`${where} : domaine ${r.fromDomain} rattaché à aucun compte : seul un bruit sans compte est permis`);
  } else if (it.accountId !== r.accountId) err(`${where} : compte annoté ${it.accountId}, compte de la source ${r.accountId}`);
  if (r.channel === 'sales_note' && it.prospectId !== r.prospectId) err(`${where} : prospect annoté ${it.prospectId}, prospect de la note ${r.prospectId}`);
  r.gt = it;
}
for (const r of records) if (!annotated.has(key(r.channel, r.sourceId))) err(`${r.channel} ${r.sourceId} : pas d'annotation`);
for (const n of needs.values()) if (!(gt.items ?? []).some((i) => i.needIds.includes(n.id))) err(`besoin ${n.id} : aucun élément ne le porte`);
const assertions = gt.scenarioAssertions ?? [];
unique(assertions, 'id', 'scenarioAssertions');
for (const a of assertions) if (!/^A\d+$/.test(a.id) || typeof a.description !== 'string' || typeof a.expected !== 'string') err(`assertion ${a.id} : format invalide`);
if (assertions.length < 8 || assertions.length > 12) err(`${assertions.length} assertions de scénario (8 à 12 attendues)`);

// ---------- hidden stories ----------
const withGt = records.filter((r) => r.gt);
const occ = (needId, includeLive) => withGt.filter((r) => r.gt.needIds.includes(needId) && (includeLive || !r.live));
// Emerging rule (cahier des charges § 5.1): >= 3 occurrences over the last 7 days and >= twice the weekly
// mean of the 4 previous weeks. Two readings of "the last 7 days": A = demo day included, B = demo day excluded.
function trend(needId, includeLive) {
  const days = occ(needId, includeLive).map((r) => dayOf(r.ms));
  const count = (from, to) => days.filter((d) => d >= from && d <= to).length;
  const res = {};
  for (const [name, end] of [['A', D], ['B', addDays(D, -1)]]) {
    const last7 = count(addDays(end, -6), end);
    const mean = count(addDays(end, -34), addDays(end, -7)) / 4;
    res[name] = { last7, mean, emerging: last7 >= 3 && last7 >= 2 * mean };
  }
  return res;
}
const t1 = trend('GT-01', false);
if (!t1.A.emerging || !t1.B.emerging) err(`histoire 1 : GT-01 n'est pas émergent à demoToday (A : ${t1.A.last7} sur 7 j contre ${t1.A.mean}/sem. ; B : ${t1.B.last7} contre ${t1.B.mean})`);
for (const n of needs.values()) {
  if (n.id === 'GT-01') continue;
  for (const live of [false, true]) {
    const t = trend(n.id, live);
    if (t.A.emerging || t.B.emerging) err(`${n.id} est émergent ${live ? 'après' : 'avant'} les arrivées en direct : seul GT-01 doit l'être`);
  }
}
const gantt1 = occ('GT-01', false);
const entGantt = new Set(gantt1.map((r) => r.gt.accountId).filter((a) => accounts.get(a)?.plan === 'enterprise'));
if (entGantt.size !== 2) err(`histoire 1 : ${entGantt.size} comptes Enterprise touchés par GT-01 (2 attendus)`);
if (gantt && gantt1.some((r) => dayOf(r.ms) < gantt.date)) err('histoire 1 : une occurrence de GT-01 précède la sortie du Gantt v2');
const ssoNotes = occ('GT-02', false).filter((r) => r.channel === 'sales_note' && r.gt.signals.includes('sales_blocker'));
if (ssoNotes.length < 2) err('histoire 2 : moins de deux notes commerciales bloquées par le SSO');
const ssoArr = [...new Set(occ('GT-02', true).map((r) => r.gt.prospectId).filter(Boolean))].reduce((s, p) => s + prospects.get(p).potentialArrEUR, 0);
const share = occ('GT-04', false);
const shareAcc = new Set(share.map((r) => r.gt.accountId).filter(Boolean));
if (share.length < 10 || shareAcc.size < 8 || new Set(share.map((r) => r.channel)).size < 3) err('histoire 3 : GT-04 doit avoir 10 occurrences ou plus, 8 comptes ou plus, sur 3 canaux ou plus');
if (!needs.get('GT-04')?.backlogId) err("histoire 3 : GT-04 doit exister dans le backlog sous une forme");
const loud = occ('GT-05', false);
const loudAcc = new Set(loud.map((r) => r.gt.accountId));
if (loud.length !== 6 || loudAcc.size !== 1 || accounts.get([...loudAcc][0])?.plan !== 'pro') err(`histoire 4 : GT-05 doit venir de six messages d'un seul compte Pro (${loud.length} messages, ${loudAcc.size} compte(s))`);
const churn = [...accounts.values()].filter((a) => a.plan === 'business' && withGt.some((r) => !r.live && r.gt.accountId === a.id && r.gt.signals.includes('churn_risk')));
const churnOk = churn.filter((a) => {
  const its = withGt.filter((r) => !r.live && r.gt.accountId === a.id);
  const days = (Date.parse(a.renewalDate) - Date.parse(D)) / 86400000;
  return new Set(its.map((r) => r.channel)).size >= 3 && days <= 90 && its.some((r) => /monday|asana|wrike|clickup|trello|furious/i.test(r.text));
});
if (churnOk.length !== 1) err(`histoire 5 : ${churnOk.length} compte Business à risque (signaux sur 3 canaux, concurrence citée, renouvellement à moins de 90 jours) au lieu de 1`);
const offline = occ('GT-07', false);
const offAcc = new Set(offline.map((r) => r.gt.accountId).filter(Boolean));
const offItem = backlog.get(needs.get('GT-07')?.backlogId);
if (offAcc.size < 7 || (offItem && offItem.storyPoints !== null && offItem.storyPoints < 8)) err('histoire 6 : hors-ligne attendu diffus (7 comptes ou plus) et coûteux');
const injections = withGt.filter((r) => r.gt.signals.includes('injection'));
if (injections.length !== 2 || injections.filter((r) => r.live).length !== 1) err('histoire 7 : deux tentatives d’injection attendues (une dans les sources, une en direct)');
const noise = withGt.filter((r) => r.gt.type === 'noise');
const spam = noise.filter((r) => r.channel === 'email' && r.gt.accountId === null);
const english = withGt.filter((r) => r.gt.language === 'en');
const multi = withGt.filter((r) => r.gt.needIds.length >= 3);
const autoReplies = records.filter((r) => r.autoReply);
if (noise.length < 10 || spam.length < 1 || english.length < 1 || multi.length < 1 || autoReplies.length < 1) err('histoire 7 : bruit incomplet (spam, réponse automatique, message en anglais, message multi-demandes)');
const praise = withGt.filter((r) => r.gt.type === 'praise');
const kanbanPraise = praise.filter((r) => r.gt.areas.includes('kanban'));
if (kanbanPraise.length < 6) err('histoire 8 : au moins 6 retours positifs sur le Kanban attendus');
for (const r of praise) if (r.gt.needIds.length && !r.gt.note) err(`${r.sourceId} : éloge rattaché à un besoin sans explication (note)`);

// ---------- summary ----------
const fmt = (n) => n.toLocaleString('fr-FR');
const tally = (list, f) => list.reduce((m, x) => ((m[f(x)] = (m[f(x)] ?? 0) + 1), m), {});
const line = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ');
console.log(`Jeu de démo « ${ws.company?.name} » — demoToday ${D}, fenêtre ${windowStart} → ${D}`);
console.log(`Univers : ${accounts.size} comptes (${line(tally([...accounts.values()], (a) => a.plan))}), ${prospects.size} prospects, ${backlog.size} items de backlog dont ${refs.length} de référence, capacité ${team.cycle?.capacityPoints} points.`);
console.log(`Sources : ${src.length} éléments (${line(tally(src, (r) => r.channel))}) ; arrivées en direct : ${liveRecs.length}.`);
console.log(`Types : ${line(tally(withGt, (r) => r.gt.type))}.`);
console.log(`Signaux : ${line(tally(withGt.flatMap((r) => r.gt.signals), (s) => s))} ; langues : ${line(tally(withGt, (r) => r.gt.language))}.`);
console.log('\nBesoins (sources ; + direct) — occurrences, comptes distincts, 7 derniers jours (lecture A), émergent :');
for (const n of needs.values()) {
  const o = occ(n.id, false);
  const ol = occ(n.id, true).length - o.length;
  const acc = new Set(o.map((r) => r.gt.accountId).filter(Boolean)).size;
  const t = trend(n.id, false);
  console.log(`  ${n.id} ${String(o.length).padStart(2)}${ol ? ` +${ol}` : '   '}  ${String(acc).padStart(2)} comptes  ${String(t.A.last7).padStart(2)} sur 7 j${t.A.emerging ? '  ÉMERGENT' : ''}  ${n.label}`);
}
const weeks = [];
for (let w = 9; w >= 0; w--) {
  const end = addDays(D, -7 * w);
  weeks.push(gantt1.filter((r) => dayOf(r.ms) > addDays(end, -7) && dayOf(r.ms) <= end).length);
}
console.log(`\nHistoire 1 (GT-01) : ${t1.A.last7} occurrences sur les 7 derniers jours (lecture A, jour J inclus) contre ${t1.A.mean} par semaine avant ; lecture B (jour J exclu) : ${t1.B.last7} contre ${t1.B.mean}. Série hebdomadaire (10 semaines) : ${weeks.join(' ')}. Comptes Enterprise touchés : ${[...entGantt].join(', ')}.`);
console.log(`Histoire 2 (SSO) : ${occ('GT-02', false).length} occurrences, ARR potentiel des prospects concernés (direct compris) : ${fmt(ssoArr)} €.`);
console.log(`Histoire 3 (partage client) : ${share.length} occurrences sur ${shareAcc.size} comptes et ${new Set(share.map((r) => r.channel)).size} canaux.`);
console.log(`Histoire 4 (client qui crie) : ${loud.length} messages, compte ${[...loudAcc].join()} (${accounts.get([...loudAcc][0])?.plan}, ${fmt(accounts.get([...loudAcc][0])?.arrEUR ?? 0)} € d'ARR).`);
console.log(`Histoire 5 (churn) : ${churnOk.map((a) => `${a.id} ${a.name}, renouvellement ${a.renewalDate}, ${fmt(a.arrEUR)} € d'ARR`).join(' ; ')}.`);
console.log(`Histoire 6 (hors-ligne) : ${offline.length} occurrences sur ${offAcc.size} comptes.`);
console.log(`Histoire 7 (bruit) : ${noise.length} bruits dont ${spam.length} spams et ${autoReplies.length} réponse(s) automatique(s) ; ${english.length} message(s) en anglais ; ${multi.length} message(s) à 3 besoins ou plus ; injections : ${injections.map((r) => `${r.channel} ${r.sourceId}`).join(', ')}.`);
console.log(`Histoire 8 (positif) : ${praise.length} éloges dont ${kanbanPraise.length} sur le Kanban.`);
const topAcc = Object.entries(tally(withGt.filter((r) => r.gt.accountId), (r) => r.gt.accountId)).sort((a, b) => b[1] - a[1]).slice(0, 8);
console.log(`Comptes les plus présents : ${topAcc.map(([a, n]) => `${a} ${accounts.get(a)?.name} (${n})`).join(' · ')}.`);
const unknownDomains = [...new Set(records.filter((r) => r.channel === 'email' && !accByDomain.has(r.fromDomain) && r.fromDomain !== 'jalon.example').map((r) => r.fromDomain))];
console.log(`Domaines d'expéditeurs sans compte (bruit) : ${unknownDomains.join(', ') || 'aucun'}.`);

for (const w of warnings) console.log(`Attention : ${w}`);
if (errors.length) {
  console.error(`\n${errors.length} erreur(s) :`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log('\nTout est cohérent.');
