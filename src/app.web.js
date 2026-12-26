/* ══════════════════════════════════════════════════════════════
   PROMPT FORGE · application logic
   Single-file, zero-dependency, local-first.
   ══════════════════════════════════════════════════════════════ */
(() => {
'use strict';

const LS_KEY = 'promptforge.state.v1';
const DEFAULT_SYSTEM = '你是一名严谨的产品工程师。只输出可执行的改动要求，每条都必须能验收；不要解释，不要扩写未被要求的范围，优先保证现有功能不回退。';
const MAX_PINNED = 8;

const PRESET_VERBS = [
  {verb:'更新', icon:'arrow-clockwise', group:'变更', desc:'推进版本、依赖或内容'},
  {verb:'修复', icon:'wrench', group:'质量', desc:'消除缺陷与回归'},
  {verb:'新增', icon:'plus-circle', group:'变更', desc:'加入一个明确能力'},
  {verb:'功能', icon:'squares-four', group:'变更', desc:'补齐功能与能力'},
  {verb:'重构', icon:'tree-structure', group:'结构', desc:'调整结构，不改行为'},
  {verb:'优化', icon:'sparkle', group:'质量', desc:'改善体验、效率或结果'},
  {verb:'测试', icon:'flask', group:'验证', desc:'补上可重复的验证'},
  {verb:'文档', icon:'file-text', group:'协作', desc:'同步说明与决策'},
  {verb:'部署', icon:'rocket-launch', group:'交付', desc:'发布到目标环境'},
  {verb:'回滚', icon:'arrow-u-up-left', group:'交付', desc:'安全退回上一状态'},
  {verb:'审查', icon:'shield-check', group:'质量', desc:'检查风险与遗漏'},
  {verb:'清理', icon:'broom', group:'结构', desc:'删除冗余与临时代码'},
  {verb:'发布', icon:'paper-plane-tilt', group:'交付', desc:'对外交付一个版本'},
  {verb:'性能', icon:'gauge', group:'质量', desc:'改善耗时与资源占用'},
  {verb:'安全', icon:'lock-key', group:'质量', desc:'收紧权限与防护'},
  {verb:'适配', icon:'device-mobile', group:'体验', desc:'适配屏幕与设备'},
  {verb:'调研', icon:'magnifying-glass', group:'探索', desc:'比较方案与证据'},
  {verb:'体验', icon:'cursor-click', group:'体验', desc:'打磨交互与手感'},
  {verb:'设计', icon:'paint-brush', group:'探索', desc:'定义视觉与结构'}
];
const GROUP_ORDER = ['全部','变更','质量','结构','验证','协作','交付','体验','探索','自定义'];
const ICON_CHOICES = ['magic-wand','lightning','key','code','stack','seal-check'];
/* ── utilities ─────────────────────────────────────────────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const esc = (v = '') => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const deep = v => JSON.parse(JSON.stringify(v));
const byteLen = s => new TextEncoder().encode(String(s)).length;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const nowISO = () => new Date().toISOString();
function icon(name, size = 18) {
  const body = (typeof ICONS !== 'undefined' && ICONS[name]) ? ICONS[name] : '';
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false">${body}</svg>`;
}
function sanitizeVerbName(v) {
  return String(v == null ? '' : v).replace(/[：:;；\s/\\|]/g, '').slice(0, 6);
}
function sanitizeContent(v) {
  let s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  s = s.replace(/^[：:;；\s]+/, '').replace(/[：:;；\s]+$/, '');
  s = s.replace(/[：:]\s*/g, '，').replace(/[；;]\s*/g, '，').replace(/，\s*，/g, '，').replace(/\s+/g, ' ').trim();
  return s;
}
function sanitizeDividerContent(v) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, 120);
}
function isDivider(b) { return !!(b && b.type === 'divider'); }
function normalizeBlock(b) {
  if (!b || typeof b !== 'object') return null;
  if (b.type === 'divider') {
    return {id:String(b.id || uid()), type:'divider', content:sanitizeDividerContent(b.content)};
  }
  return {
    id:String(b.id || uid()),
    verb:sanitizeVerbName(b.verb) || '新增',
    content:String(b.content != null ? b.content : '')
  };
}
function makePayloadFromDoc(doc) {
  return {
    systemPrompt: String(doc.systemPrompt || '').trim(),
    blocks: (doc.blocks || []).filter(b => b && !isDivider(b)).map(b => ({verb:sanitizeVerbName(b.verb), content:sanitizeContent(b.content)})).filter(b => b.verb && b.content)
  };
}
function formatBytes(n) {
  n = Number(n) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
function formatRelativeTime(ts) {
  if (!ts) return '尚未同步';
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 45) return '刚刚';
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} 分钟前`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小时前`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} 天前`;
  const d = new Date(ts); return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}
function formatStars(n) {
  if (n == null) return '';
  if (n >= 10000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}
function hydrateIcons(root = document) {
  $$('[data-icon]', root).forEach(el => {
    if (el.dataset.iconDone) return;
    const size = +(el.dataset.size || 18);
    el.innerHTML = icon(el.dataset.icon, size);
    el.dataset.iconDone = '1';
  });
}
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

/* ── state ─────────────────────────────────────────────────── */
function defaultBlocks() {
  return [
    {id:uid(), verb:'更新', content:'更新版本号为0.0.0'},
    {id:uid(), verb:'修复', content:'登录状态在刷新页面后丢失的问题'},
    {id:uid(), verb:'优化', content:'首屏在 1440px 与 390px 下的阅读节奏'},
    {id:uid(), verb:'测试', content:'为增量同步补充断网与冲突用例'}
  ];
}
function defaultState() {
  return {
    doc: {title:'发布准备 · 登录体验修复', systemPrompt:DEFAULT_SYSTEM, blocks:defaultBlocks(), updatedAt:Date.now()},
    archives: [],
    activeArchiveId: null,
    customVerbs: [],
    pinned: ['更新','修复','新增','功能','优化','测试','发布'],
    settings: { theme: 'miui' }
  };
}
function normalizeArchive(a) {
  if (!a || typeof a !== 'object') return null;
  const blocks = Array.isArray(a.blocks) ? a.blocks.map(normalizeBlock).filter(Boolean) : [];
  const id = String(a.id || uid()).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || uid();
  const title = String(a.title || a.name || '未命名提示词').trim().slice(0, 60) || '未命名提示词';
  return {
    schema: 'promptforge.archive.v1', id, name:String(a.name || title).trim().slice(0, 60) || title, title,
    systemPrompt: (typeof a.systemPrompt === 'string' ? a.systemPrompt : DEFAULT_SYSTEM).slice(0, 1200), blocks,
    updatedAt: Number(a.updatedAt) || Date.now(), rev: Math.max(1, Number(a.rev) || 1), deleted: !!a.deleted
  };
}
function loadState() {
  const d = defaultState();
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { raw = null; }
  if (!raw || typeof raw !== 'object') return d;
  try {
    if (raw.doc && typeof raw.doc === 'object') {
      d.doc.title = String(raw.doc.title || d.doc.title).slice(0, 60) || d.doc.title;
      d.doc.systemPrompt = typeof raw.doc.systemPrompt === 'string' ? raw.doc.systemPrompt.slice(0, 1200) : d.doc.systemPrompt;
      if (Array.isArray(raw.doc.blocks)) {
        d.doc.blocks = raw.doc.blocks.map(normalizeBlock).filter(Boolean);
      }
      d.doc.updatedAt = Number(raw.doc.updatedAt) || Date.now();
    }
    if (Array.isArray(raw.archives)) d.archives = raw.archives.map(normalizeArchive).filter(Boolean);
    if (raw.activeArchiveId && d.archives.some(a => a.id === raw.activeArchiveId && !a.deleted)) d.activeArchiveId = String(raw.activeArchiveId);
    if (Array.isArray(raw.customVerbs)) {
      const seen = new Set(PRESET_VERBS.map(v => v.verb));
      d.customVerbs = raw.customVerbs.slice(0, 12).map(v => {
        const verb = sanitizeVerbName(v && v.verb); if (!verb || seen.has(verb)) return null; seen.add(verb);
        return {verb, icon: ICON_CHOICES.includes(v.icon) ? v.icon : 'magic-wand', group:'自定义', desc:String(v.desc || '自定义快捷动词').slice(0, 40)};
      }).filter(Boolean);
    }
    const allNames = new Set([...PRESET_VERBS, ...d.customVerbs].map(v => v.verb));
    if (Array.isArray(raw.pinned)) d.pinned = [...new Set(raw.pinned.map(String).filter(v => allNames.has(v)))].slice(0, MAX_PINNED);
  } catch (e) { console.warn('state merge failed', e); }
  return d;
}

let state = defaultState();
let ui = {tab:'output', verbGroup:'全部', verbSearch:'', settingsTab:'prompt', modalOpen:false, lastFocus:null};
let selectedBlockIds = new Set();
let draftTimer = null;

function saveState() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); }
  catch (e) { console.warn('localStorage write failed', e); }
}
function allVerbs() {
  return [...PRESET_VERBS, ...state.customVerbs.map(v => ({...v, custom:true}))];
}
function getVerbInfo(verb) {
  return allVerbs().find(v => v.verb === verb) || {verb, icon:'sparkle', group:'自定义', desc:'自定义动词'};
}
function isPinned(verb) { return state.pinned.includes(verb); }

/* ── derived doc values ────────────────────────────────────── */
function formatBody() {
  const lines = [];
  for (const b of (state.doc.blocks || [])) {
    if (isDivider(b)) {
      const t = sanitizeDividerContent(b.content);
      lines.push(t ? `── ${t} ──` : '────────');
      continue;
    }
    const verb = sanitizeVerbName(b.verb), content = sanitizeContent(b.content);
    if (verb && content) lines.push(`${verb}：${content};`);
  }
  return lines.join('\n');
}
function composeFull() {
  const sys = String(state.doc.systemPrompt || '').trim();
  const body = formatBody();
  if (sys && body) return `${sys}\n\n${body}`;
  return sys || body;
}
function invalidCount() {
  return state.doc.blocks.filter(b => !isDivider(b) && (!sanitizeVerbName(b.verb) || !sanitizeContent(b.content))).length;
}
function validCount() { return makePayloadFromDoc(state.doc).blocks.length; }
function activeArchives() { return state.archives.filter(a => a.deleted !== true); }

/* ── toasts & clipboard ────────────────────────────────────── */
let toastTimer = null;
function toast(msg, type = 'ok') {
  const el = $('#toast'); if (!el) return;
  el.textContent = msg;
  el.classList.toggle('is-error', type === 'error');
  el.classList.add('is-show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-show'), 3200);
}
async function copyText(text, okMsg, btn = null) {
  if (!text) { toast('还没有可复制的内容', 'error'); return false; }
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); ok = true; }
  } catch (e) { ok = false; }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove();
    } catch (e) { ok = false; }
  }
  if (ok) {
    toast(okMsg || '已复制到剪贴板');
    if (btn) flashButton(btn);
  } else {
    toast('复制失败，请手动选择文本后复制', 'error');
  }
  return ok;
}
function flashButton(btn) {
  if (!btn || btn.dataset.flash) return;
  btn.dataset.flash = '1';
  const old = btn.innerHTML;
  btn.innerHTML = `${icon('check', 16)}已复制`;
  setTimeout(() => { btn.innerHTML = old; delete btn.dataset.flash; }, 1500);
}

/* ── theme ─────────────────────────────────────────────────── */
function applyTheme(theme, doPersist = true) {
  state.settings.theme = 'miui';
  document.documentElement.setAttribute('data-theme', 'miui');
  if (doPersist) saveState();
}

/* ── rendering: verbs / pinned ─────────────────────────────── */
function renderPinned() {
  const wrap = $('#heroPinned'); if (!wrap) return;
  const list = state.pinned.filter(v => allVerbs().some(x => x.verb === v));
  if (!list.length) {
    wrap.innerHTML = `<span class="hv-empty">还没有固定动词，去 <a href="#verbs">动词库</a> 点图钉固定一个。</span>`;
    return;
  }
  wrap.innerHTML = list.map(v => {
    const info = getVerbInfo(v);
    return `<button type="button" class="verb-chip" data-add-verb="${esc(info.verb)}" data-origin="hero" title="添加「${esc(info.verb)}」子句"><span class="vc-ico">${icon(info.icon, 16)}</span>${esc(info.verb)}</button>`;
  }).join('');
}
function renderVerbLibrary() {
  const grid = $('#verbGrid'), filters = $('#verbFilters'), count = $('#verbCount');
  if (!grid || !filters) return;
  const all = allVerbs();
  const groups = GROUP_ORDER.filter(g => g === '全部' || all.some(v => v.group === g));
  if (!groups.includes(ui.verbGroup)) ui.verbGroup = '全部';
  filters.innerHTML = groups.map(g => `<button type="button" class="filter-chip ${g === ui.verbGroup ? 'is-active' : ''}" data-verb-filter="${esc(g)}" aria-pressed="${g === ui.verbGroup}">${esc(g)}</button>`).join('');
  const q = ui.verbSearch.trim().toLowerCase();
  const visible = all.filter(v => (ui.verbGroup === '全部' || v.group === ui.verbGroup) && (!q || v.verb.toLowerCase().includes(q) || v.desc.toLowerCase().includes(q)));
  if (count) count.textContent = `${all.length} 个`;
  if (!visible.length) {
    grid.innerHTML = `<div class="verb-empty" style="grid-column:1/-1">没有找到「${esc(ui.verbSearch.trim())}」。换个词，或在下方自定义一个动词。</div>`;
    return;
  }
  grid.innerHTML = visible.map(v => {
    const pin = isPinned(v.verb);
    return `<div class="verb-tile ${pin ? 'is-pinned' : ''}" role="button" tabindex="0" data-add-verb="${esc(v.verb)}" data-origin="library" aria-label="添加「${esc(v.verb)}」子句：${esc(v.desc)}">
      <span class="vt-ico">${icon(v.icon, 19)}</span>
      <span class="vt-name">${esc(v.verb)}</span>
      <span class="vt-desc">${esc(v.desc)}</span>
      <button type="button" class="pin-btn ${pin ? 'is-pinned' : ''}" data-pin-verb="${esc(v.verb)}" aria-label="${pin ? '取消固定' : '固定到快捷栏'} ${esc(v.verb)}" aria-pressed="${pin}" title="${pin ? '取消固定' : '固定置顶'}">${icon(pin ? 'push-pin-slash' : 'push-pin', 14)}</button>
    </div>`;
  }).join('');
}

/* ── rendering: document fields / blocks ───────────────────── */
function renderDocFields() {
  const el = $('#docTitle');
  if (el && document.activeElement !== el) el.value = state.doc.title;
  renderStudioSystem();
}
function renderStudioSystem() {
  const sys = $('#sysPrompt');
  if (sys && document.activeElement !== sys) sys.value = state.doc.systemPrompt;
  const hs = $('#heroSysInput');
  if (hs && document.activeElement !== hs) hs.value = state.doc.systemPrompt;
}
function blockOptionsHTML(selected) {
  const all = allVerbs();
  if (!all.some(v => v.verb === selected)) all.push({verb:selected});
  return all.map(v => `<option value="${esc(v.verb)}" ${v.verb === selected ? 'selected' : ''}>${esc(v.verb)}</option>`).join('');
}
function blockRowHTML(b, i, mode) {
  const divider = isDivider(b);
  const has = !!String(b.content || '').trim();
  const selected = selectedBlockIds.has(b.id);
  const dragGrip = `<span class="row-grip" data-drag-handle="1" title="按住拖动调整位置" aria-label="拖动调整第 ${i + 1} 条的位置" role="button" tabindex="-1">${icon('dots-three', 15)}</span>`;
  const check = `<label class="row-check" title="选择第 ${i + 1} 条"><input type="checkbox" data-role="select" aria-label="选择第 ${i + 1} 条" ${selected ? 'checked' : ''}></label>`;
  const tools = [];
  if (mode === 'studio') {
    tools.push(`<button type="button" class="icon-btn sm" data-action="up" aria-label="上移第 ${i + 1} 条" title="上移" ${i === 0 ? 'disabled' : ''}>${icon('arrow-up', 15)}</button>`);
    tools.push(`<button type="button" class="icon-btn sm" data-action="down" aria-label="下移第 ${i + 1} 条" title="下移" ${i === state.doc.blocks.length - 1 ? 'disabled' : ''}>${icon('arrow-down', 15)}</button>`);
  }
  tools.push(`<button type="button" class="icon-btn sm danger" data-action="remove" aria-label="删除第 ${i + 1} 条" title="${divider ? '删除分界线' : '删除子句'}">${icon('trash', 15)}</button>`);
  if (divider) {
    return `<div class="clause-row is-divider${selected ? ' is-selected' : ''}" data-block-id="${esc(b.id)}" data-divider="1">
      <span class="row-idx" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>
      ${dragGrip}
      ${check}
      <span class="divider-tag">${icon('list', 14)}分界线</span>
      <textarea class="row-input divider-input ${has ? '' : 'is-empty'}" data-role="divider-content" rows="1" placeholder="在分界线上填写内容（可选，如：验收标准）" aria-label="第 ${i + 1} 条分界线内容" autocomplete="off" spellcheck="false">${esc(b.content || '')}</textarea>
      <span class="row-tools">${tools.join('')}</span>
    </div>`;
  }
  return `<div class="clause-row${selected ? ' is-selected' : ''}" data-block-id="${esc(b.id)}">
    <span class="row-idx" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>
    ${dragGrip}
    ${check}
    <span class="verb-select-wrap"><select class="verb-select" data-role="verb" aria-label="第 ${i + 1} 条的动作动词">${blockOptionsHTML(b.verb)}</select><span class="sel-arrow">${icon('caret-down', 12)}</span></span>
    <textarea class="row-input ${has ? '' : 'is-empty'}" data-role="content" rows="1" placeholder="补充「${esc(b.verb)}」要执行的具体内容" aria-label="第 ${i + 1} 条补充内容" autocomplete="off" spellcheck="false">${esc(b.content || '')}</textarea>
    <span class="row-tools">${tools.join('')}</span>
  </div>`;
}
function renderHeroBlocks() {
  const wrap = $('#heroBlocks'); if (!wrap) return;
  const empty = `<div class="clause-empty"><b>还没有子句</b>点上面固定的动词，或点下方“添加一条子句”。</div>`;
  wrap.innerHTML = state.doc.blocks.length ? state.doc.blocks.map((b, i) => blockRowHTML(b, i, 'hero')).join('') : empty;
}
function renderClauseList() {
  const wrap = $('#clauseList'); if (!wrap) return;
  const validIds = new Set(state.doc.blocks.map(b => b.id));
  [...selectedBlockIds].forEach(id => { if (!validIds.has(id)) selectedBlockIds.delete(id); });
  const empty = `<div class="clause-empty"><b>还没有子句</b>从左侧动词库点一个动词、用上方快捷添加，或点“添加子句”开始。</div>`;
  wrap.innerHTML = state.doc.blocks.length ? state.doc.blocks.map((b, i) => blockRowHTML(b, i, 'studio')).join('') : empty;
  renderSelectionBar();
  resizeClauseInputs();
}
function autoGrowTextarea(ta) {
  if (!ta || ta.tagName !== 'TEXTAREA') return;
  ta.style.height = 'auto';
  const next = Math.max(34, ta.scrollHeight);
  ta.style.height = `${next}px`;
  ta.style.overflowY = 'hidden';
}
function autoGrowRow(row) {
  if (!row) return;
  row.querySelectorAll('textarea.row-input').forEach(autoGrowTextarea);
}
function resizeClauseInputs() {
  $$('#clauseList .clause-row, #heroBlocks .clause-row').forEach(autoGrowRow);
}
function renderSelectionBar() {
  const ids = state.doc.blocks.filter(b => selectedBlockIds.has(b.id)).map(b => b.id);
  if (ids.length !== selectedBlockIds.size) selectedBlockIds = new Set(ids);
  $$('.clause-row').forEach(row => {
    const on = selectedBlockIds.has(row.dataset.blockId);
    row.classList.toggle('is-selected', on);
    const cb = row.querySelector('[data-role="select"]');
    if (cb) cb.checked = on;
  });
  const bar = $('#bulkBar'); if (bar) bar.hidden = ids.length === 0;
  const count = $('#bulkCount'); if (count) count.textContent = `已选 ${ids.length} 条`;
  const all = $('#selectAllClauses');
  if (all) {
    all.checked = state.doc.blocks.length > 0 && ids.length === state.doc.blocks.length;
    all.indeterminate = ids.length > 0 && ids.length < state.doc.blocks.length;
  }
}
function clearBlockSelection() {
  selectedBlockIds = new Set();
  renderSelectionBar();
}
function toggleBlockSelection(id, checked) {
  if (checked) selectedBlockIds.add(id); else selectedBlockIds.delete(id);
  renderSelectionBar();
}
function deleteSelectedBlocks() {
  const ids = state.doc.blocks.filter(b => selectedBlockIds.has(b.id)).map(b => b.id);
  if (!ids.length) { toast('先勾选要删除的语句', 'error'); return; }
  state.doc.blocks = state.doc.blocks.filter(b => !selectedBlockIds.has(b.id));
  selectedBlockIds = new Set();
  renderHeroBlocks(); renderClauseList(); onDocEdited();
  toast(`已删除所选 ${ids.length} 条`);
}
function setAllBlocksSelected(checked) {
  selectedBlockIds = new Set(checked ? state.doc.blocks.map(b => b.id) : []);
  renderSelectionBar();
}
function moveBlock(dragId, targetId, after) {
  if (!dragId || dragId === targetId) return;
  const from = state.doc.blocks.findIndex(b => b.id === dragId); if (from < 0) return;
  const beforeIds = state.doc.blocks.map(b => b.id).join(',');
  const item = state.doc.blocks.splice(from, 1)[0];
  const ti = state.doc.blocks.findIndex(b => b.id === targetId);
  if (ti < 0) state.doc.blocks.push(item);
  else state.doc.blocks.splice(after ? ti + 1 : ti, 0, item);
  if (state.doc.blocks.map(b => b.id).join(',') === beforeIds) return;
  renderHeroBlocks(); renderClauseList(); onDocEdited();
  toast('已拖动调整位置');
}
function parseQuickLine(line, fallbackVerb) {
  let raw = String(line || '').trim();
  if (!raw) return null;
  raw = raw.replace(/^[-*•]\s+/, '').replace(/^\d+\s*[.、)]\s*/, '').trim();
  if (/^(?:-{3,}|—{3,}|─{2,})$/.test(raw.replace(/\s+/g, ''))) return {type:'divider', content:''};
  let m = raw.match(/^(?:分界线|分隔线|分隔)\s*[:：]\s*(.*)$/);
  if (m) return {type:'divider', content:sanitizeDividerContent(m[1].replace(/[;；]$/, ''))};
  m = raw.match(/^([^\s：:;；]{1,6})\s*[：:]\s*(.+)$/);
  let verb, content;
  if (m) { verb = sanitizeVerbName(m[1]); content = sanitizeContent(m[2]); }
  else { verb = sanitizeVerbName(fallbackVerb) || '新增'; content = sanitizeContent(raw); }
  if (!verb || !content) return null;
  return {type:'clause', verb, content};
}
function quickAddStatements(raw) {
  const lines = String(raw || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  if (!lines.length) { toast('先输入要添加的语句，例如「修复：登录状态丢失」', 'error'); return 0; }
  const fallback = state.pinned[0] || '新增';
  let added = 0, dividers = 0, newVerbs = 0;
  for (const line of lines) {
    const p = parseQuickLine(line, fallback); if (!p) continue;
    if (p.type === 'divider') {
      state.doc.blocks.push({id:uid(), type:'divider', content:p.content || ''});
      dividers++; added++; continue;
    }
    if (!allVerbs().some(v => v.verb === p.verb)) {
      state.customVerbs.push({verb:p.verb, icon:'magic-wand', group:'自定义', desc:'快捷添加的动词'});
      newVerbs++;
    }
    state.doc.blocks.push({id:uid(), verb:p.verb, content:p.content});
    added++;
  }
  if (!added) { toast('没有识别到可添加的语句；格式示例：修复：登录状态丢失', 'error'); return 0; }
  if (newVerbs) { renderVerbLibrary(); renderPinned(); }
  renderHeroBlocks(); renderClauseList(); onDocEdited();
  const input = $('#quickAddInput'); if (input) { input.value = ''; input.focus(); }
  toast(`已快捷添加 ${added} 条语句${dividers ? `（含 ${dividers} 条分界线）` : ''}`);
  return added;
}

/* ── output & validation ───────────────────────────────────── */
function renderFormatChecklist() {
  const el = $('#formatChecklist'); if (!el) return;
  const valid = validCount(), invalid = invalidCount(), sys = String(state.doc.systemPrompt || '').trim();
  const items = [];
  if (valid === 0 && invalid >= 0) items.push({warn:true, text:'还没有有效子句：至少填写一条“动作动词：补充内容;”。'});
  if (invalid > 0) items.push({warn:true, text:`还有 ${invalid} 条子句内容为空，暂不会写入输出。`});
  if (valid > 0) items.push({warn:false, text:`${valid} 条子句已按「动作动词：补充内容;」组装完成，每条占一行。`});
  if (valid > 0 && invalid === 0) items.push({warn:false, text:'每条动词与内容完整，全角冒号与半角分号已自动校准。'});
  items.push({warn:false, text: sys ? `系统提示词已填写（${sys.length} 字符），会随完整结果一起复制。` : '系统提示词为空：一键复制时只输出句式。'});
  el.innerHTML = items.map(it => `<div class="check-item ${it.warn ? 'is-warn' : ''}">${icon(it.warn ? 'warning-circle' : 'check-circle', 16)}<span>${esc(it.text)}</span></div>`).join('');
}
function syncRows(source = null) {
  state.doc.blocks.forEach(b => {
    $$(`.clause-row[data-block-id="${b.id}"]`).forEach(row => {
      const idx = state.doc.blocks.findIndex(x => x.id === b.id);
      if (isDivider(b)) {
        const input = row.querySelector('[data-role="divider-content"]');
        if (input && input !== source && document.activeElement !== input) {
          input.value = b.content || '';
          input.classList.toggle('is-empty', !String(b.content || '').trim());
        }
        if (input) input.setAttribute('aria-label', `第 ${idx + 1} 条分界线内容`);
        return;
      }
      const input = row.querySelector('[data-role="content"]');
      if (input && input !== source && document.activeElement !== input) {
        input.value = b.content || '';
        input.classList.toggle('is-empty', !String(b.content || '').trim());
      }
      const sel = row.querySelector('[data-role="verb"]');
      if (sel && sel !== source && document.activeElement !== sel) sel.value = b.verb;
      if (input) input.placeholder = `补充「${b.verb}」要执行的具体内容`;
      if (input) input.setAttribute('aria-label', `第 ${idx + 1} 条补充内容`);
      if (sel) sel.setAttribute('aria-label', `第 ${idx + 1} 条的动作动词`);
    });
  });
}
function updateOutputs(source = null) {
  const body = formatBody();
  const full = composeFull();
  const sys = String(state.doc.systemPrompt || '').trim();
  const valid = validCount(), invalid = invalidCount();
  syncRows(source);
  const heroOut = $('#heroOutput'); if (heroOut) heroOut.textContent = body;
  const fullOut = $('#outputFull'); if (fullOut) fullOut.textContent = body;
  const heroCount = $('#heroCount'); if (heroCount) heroCount.textContent = `${valid} 条就绪${invalid ? ' · ' + invalid + ' 条待补充' : ''}`;
  const heroSysPreview = $('#heroSysPreview'); if (heroSysPreview) heroSysPreview.textContent = sys ? sys.replace(/\s+/g, ' ') : '未填写系统提示词';
  const sysBrief = $('#sysBriefText'); if (sysBrief) sysBrief.textContent = sys ? sys.replace(/\s+/g, ' ') : '未填写 · 复制时只输出句式';
  const sysBox = $('#resultSys');
  if (sysBox) sysBox.innerHTML = `<b>SYSTEM PROMPT</b>${esc(sys || '（未填写系统提示词，复制时只包含句式）')}`;
  const sysCount = $('#sysCount'); if (sysCount) sysCount.textContent = `${state.doc.systemPrompt.length} / 1200`;
  const setSysCount = $('#setSysCount'); if (setSysCount && $('#setSysPrompt')) setSysCount.textContent = `${$('#setSysPrompt').value.length} / 1200`;
  const heroSysInput = $('#heroSysInput'); if (heroSysInput && document.activeElement !== heroSysInput) heroSysInput.value = state.doc.systemPrompt;
  const sysInput = $('#sysPrompt'); if (sysInput && document.activeElement !== sysInput) sysInput.value = state.doc.systemPrompt;
  $('#statBlocks').textContent = valid;
  $('#statChars').textContent = body.length;
  $('#statSystem').textContent = sys.length;
  const clauseTotal = state.doc.blocks.filter(b => !isDivider(b)).length;
  const dividerTotal = state.doc.blocks.filter(isDivider).length;
  $('#clauseCount').textContent = dividerTotal ? `${clauseTotal} 条子句 · ${dividerTotal} 条分界线` : `${clauseTotal} 条子句`;
  $('#pipeCount').textContent = `${valid} 条就绪`;
  $('#clauseHint').textContent = state.doc.blocks.length === 0 ? '点右侧“添加子句”或快捷添加开始' : (invalid ? `还有 ${invalid} 条待补充` : '全部就绪');
  const heroValid = $('#heroValid');
  if (heroValid) {
    heroValid.classList.toggle('is-warn', invalid > 0 || valid === 0);
    heroValid.innerHTML = `${icon(invalid > 0 || valid === 0 ? 'warning-circle' : 'check-circle', 15)}${invalid > 0 ? `还有 ${invalid} 条待补充` : (valid === 0 ? '等待子句' : '格式通过')}`;
  }
  const fm = $('.fm-item[data-fm="body"]');
  if (fm) {
    fm.classList.toggle('is-warn', invalid > 0);
    const ico = fm.querySelector('.fm-ico'); if (ico) ico.innerHTML = icon(invalid > 0 ? 'warning-circle' : 'check-circle', 15);
    const hint = $('#fmBodyHint'); if (hint) hint.textContent = invalid ? `${invalid} 条还空着` : '每条都已填写';
  }
  renderFormatChecklist();
}
function updateDraftState(quiet = false) {
  const el = $('#draftState'); if (!el) return;
  if (quiet) { el.innerHTML = '<span class="dot" aria-hidden="true"></span>本机已自动保存'; return; }
  el.innerHTML = '<span class="dot" aria-hidden="true"></span>正在写入本机…';
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => { el.innerHTML = '<span class="dot" aria-hidden="true"></span>本机已自动保存'; }, 360);
}

/* ── archive snapshots ─────────────────────────────────────── */
function ensureActiveArchiveSnapshot() {
  if (!state.activeArchiveId) return null;
  const a = state.archives.find(x => x.id === state.activeArchiveId && !x.deleted);
  if (!a) return null;
  a.title = state.doc.title.trim() || '未命名提示词';
  a.name = a.title;
  a.systemPrompt = state.doc.systemPrompt;
  a.blocks = deep(state.doc.blocks);
  a.updatedAt = Date.now();
  return a;
}
function onDocEdited() {
  state.doc.updatedAt = Date.now();
  if (state.activeArchiveId) ensureActiveArchiveSnapshot();
  saveState();
  updateOutputs();
  updateDraftState(false);
  scheduleAutoSync();
}
function addBlock(verb, content = '', origin = 'studio', afterId = null) {
  const v = sanitizeVerbName(verb) || '新增';
  const b = {id:uid(), verb:v, content:String(content || '')};
  if (afterId) {
    const i = state.doc.blocks.findIndex(x => x.id === afterId);
    if (i >= 0) state.doc.blocks.splice(i + 1, 0, b); else state.doc.blocks.push(b);
  } else state.doc.blocks.push(b);
  renderHeroBlocks(); renderClauseList(); onDocEdited();
  const scope = origin === 'hero' ? '#heroBlocks' : '#clauseList';
  const input = $(`.clause-row[data-block-id="${b.id}"] [data-role="content"]`, $(scope));
  if (input) { input.focus(); input.select?.(); }
  return b;
}
function addDivider(afterId = null) {
  const b = {id:uid(), type:'divider', content:''};
  if (afterId) {
    const i = state.doc.blocks.findIndex(x => x.id === afterId);
    if (i >= 0) state.doc.blocks.splice(i + 1, 0, b); else state.doc.blocks.push(b);
  } else state.doc.blocks.push(b);
  renderHeroBlocks(); renderClauseList(); onDocEdited();
  const input = $(`#clauseList .clause-row[data-block-id="${b.id}"] [data-role="divider-content"]`);
  if (input) { input.focus(); input.scrollIntoView({block:'nearest'}); }
  toast('已添加分界线，可在分界线上填写内容');
  return b;
}
function handleBlockAction(kind, id) {
  const i = state.doc.blocks.findIndex(b => b.id === id); if (i < 0) return;
  if (kind === 'remove') {
    selectedBlockIds.delete(id);
    state.doc.blocks.splice(i, 1); renderHeroBlocks(); renderClauseList(); onDocEdited();
    toast('已删除语句');
  } else if (kind === 'up' && i > 0) {
    [state.doc.blocks[i - 1], state.doc.blocks[i]] = [state.doc.blocks[i], state.doc.blocks[i - 1]];
    renderHeroBlocks(); renderClauseList(); onDocEdited();
    const input = $(`.clause-row[data-block-id="${id}"] .row-input`, $('#clauseList')); input?.focus();
  } else if (kind === 'down' && i < state.doc.blocks.length - 1) {
    [state.doc.blocks[i + 1], state.doc.blocks[i]] = [state.doc.blocks[i], state.doc.blocks[i + 1]];
    renderHeroBlocks(); renderClauseList(); onDocEdited();
    const input = $(`.clause-row[data-block-id="${id}"] .row-input`, $('#clauseList')); input?.focus();
  }
}
function handleBlockInput(e) {
  const row = e.target.closest('.clause-row'); if (!row) return;
  const b = state.doc.blocks.find(x => x.id === row.dataset.blockId); if (!b) return;
  if (e.target.dataset.role === 'divider-content') {
    b.content = sanitizeDividerContent(e.target.value);
    e.target.classList.toggle('is-empty', !b.content);
    if (e.target.tagName === 'TEXTAREA') autoGrowTextarea(e.target);
    onDocEdited();
  } else if (e.target.dataset.role === 'content') {
    b.content = e.target.value;
    e.target.classList.toggle('is-empty', !b.content.trim());
    if (e.target.tagName === 'TEXTAREA') autoGrowTextarea(e.target);
    onDocEdited();
  } else if (e.target.dataset.role === 'verb') {
    b.verb = sanitizeVerbName(e.target.value) || '新增';
    onDocEdited();
    const input = row.querySelector('[data-role="content"]');
    if (input) input.placeholder = `补充「${b.verb}」要执行的具体内容`;
  }
}
function bindBlockContainer(container) {
  container.addEventListener('input', handleBlockInput);
  container.addEventListener('change', e => {
    if (e.target.matches('[data-role="select"]')) {
      const row = e.target.closest('.clause-row'); if (!row) return;
      toggleBlockSelection(row.dataset.blockId, e.target.checked);
      return;
    }
    handleBlockInput(e);
  });
  container.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]'); if (!btn) return;
    if (btn.disabled) return;
    const row = btn.closest('.clause-row'); if (!row) return;
    handleBlockAction(btn.dataset.action, row.dataset.blockId);
  });
  container.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    if (!e.target.matches('.row-input')) return;
    e.preventDefault();
    const row = e.target.closest('.clause-row'); if (!row) return;
    addBlock('新增', '', container.id === 'heroBlocks' ? 'hero' : 'studio', row.dataset.blockId);
  });
  // pointer drag sorting — works in browser and Tauri WebView (no native DnD dependence)
  let dragId = null, dragRow = null, dragPointerId = null, dragStartX = 0, dragStartY = 0;
  let dragMoved = false, dropTargetId = null, dropAfter = false;
  const clearMarkers = () => container.querySelectorAll('.drop-before,.drop-after').forEach(el => el.classList.remove('drop-before','drop-after'));
  const cleanupDrag = () => {
    clearMarkers();
    container.querySelectorAll('.clause-row.is-dragging').forEach(r => r.classList.remove('is-dragging'));
    document.body.classList.remove('is-row-dragging');
    dragId = null; dragRow = null; dragPointerId = null; dragMoved = false; dropTargetId = null; dropAfter = false;
  };
  const updateDropTarget = (x, y) => {
    if (!dragRow) return;
    const cr = container.getBoundingClientRect();
    if (y < cr.top + 34) container.scrollTop -= 12;
    else if (y > cr.bottom - 34) container.scrollTop += 12;
    const rows = [...container.querySelectorAll('.clause-row')].filter(r => r !== dragRow);
    clearMarkers();
    dropTargetId = null; dropAfter = false;
    if (!rows.length) return;
    const next = rows.find(r => {
      const rr = r.getBoundingClientRect();
      return y < rr.top + rr.height / 2;
    });
    const target = next || rows[rows.length - 1];
    const after = !next;
    target.classList.add(after ? 'drop-after' : 'drop-before');
    dropTargetId = target.dataset.blockId;
    dropAfter = after;
  };
  const onPointerMove = e => {
    if (!dragId || e.pointerId !== dragPointerId) return;
    if (!dragMoved) {
      if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) < 4) return;
      dragMoved = true;
      dragRow.classList.add('is-dragging');
      document.body.classList.add('is-row-dragging');
    }
    e.preventDefault();
    updateDropTarget(e.clientX, e.clientY);
  };
  const finishDrag = e => {
    if (!dragId || (e && e.pointerId !== undefined && e.pointerId !== dragPointerId)) return;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', finishDrag);
    window.removeEventListener('pointercancel', finishDrag);
    const id = dragId, targetId = dropTargetId, after = dropAfter, moved = dragMoved;
    try { if (dragRow) { const grip = dragRow.querySelector('[data-drag-handle]'); if (grip && grip.hasPointerCapture && e && e.pointerId !== undefined) grip.releasePointerCapture(e.pointerId); } } catch (err) {}
    cleanupDrag();
    if (moved && targetId && targetId !== id) moveBlock(id, targetId, after);
  };
  container.addEventListener('pointerdown', e => {
    if (e.button !== undefined && e.button !== 0) return;
    const grip = e.target.closest ? e.target.closest('[data-drag-handle]') : null;
    if (!grip) return;
    const row = grip.closest('.clause-row'); if (!row || !container.contains(row)) return;
    e.preventDefault();
    dragId = row.dataset.blockId; dragRow = row; dragPointerId = e.pointerId;
    dragStartX = e.clientX; dragStartY = e.clientY; dragMoved = false; dropTargetId = null; dropAfter = false;
    try { grip.setPointerCapture(e.pointerId); } catch (err) {}
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
  });
  window.addEventListener('blur', () => { if (dragId) { window.removeEventListener('pointermove', onPointerMove); window.removeEventListener('pointerup', finishDrag); window.removeEventListener('pointercancel', finishDrag); cleanupDrag(); } });
}

/* ── system prompt ─────────────────────────────────────────── */
function setSystemPrompt(value, msg = null) {
  state.doc.systemPrompt = String(value || '').slice(0, 1200);
  ['#sysPrompt', '#heroSysInput', '#setSysPrompt'].forEach(sel => { const el = $(sel); if (el) el.value = state.doc.systemPrompt; });
  const cnt = $('#setSysCount'); if (cnt) cnt.textContent = `${state.doc.systemPrompt.length} / 1200`;
  onDocEdited();
  if (msg) toast(msg);
}

function clearAllLocalData() {
  try {
    try { localStorage.removeItem(LS_KEY); } catch (e) {}
    state = defaultState();
    selectedBlockIds = new Set();
    ui = {tab:'output', verbGroup:'全部', verbSearch:'', settingsTab:'prompt', modalOpen:false, lastFocus:null};
    const cf = $('#clearConfirm'); if (cf) cf.hidden = true;
    closeSettings();
    applyTheme('miui', false);
    renderAll();
    toast('已清除所有本地数据');
  } catch (e) { toast('清除失败：' + (e && e.message ? e.message : e), 'error'); }
}

/* ── document actions ──────────────────────────────────────── */
function defaultDoc() {
  return {title:'发布准备 · 登录体验修复', systemPrompt:DEFAULT_SYSTEM, blocks:defaultBlocks(), updatedAt:Date.now()};
}
function loadDefaultExample(msg = '已填入示例：4 条子句') {
  const keepPrompt = typeof state.doc.systemPrompt === 'string' ? state.doc.systemPrompt : DEFAULT_SYSTEM;
  state.doc = defaultDoc(); state.doc.systemPrompt = keepPrompt; state.activeArchiveId = null;
  selectedBlockIds = new Set();
  saveState(); renderAll(); scheduleAutoSync();
  toast(msg);
}
function newDraft() {
  const hadArchive = !!state.activeArchiveId;
  const keepPrompt = typeof state.doc.systemPrompt === 'string' ? state.doc.systemPrompt : DEFAULT_SYSTEM;
  state.doc = {title:'未命名提示词', systemPrompt:keepPrompt, blocks:[{id:uid(), verb:'更新', content:''}], updatedAt:Date.now()};
  state.activeArchiveId = null;
  selectedBlockIds = new Set();
  saveState(); renderAll(); switchTab('output');
  const first = $('#clauseList .row-input'); if (first) { first.focus(); first.scrollIntoView({block:'center', behavior:'smooth'}); }
  toast(hadArchive ? '已新建草稿；刚才的内容仍保存在存档里' : '已新建空白草稿');
}
function saveArchive() {
  const title = String(state.doc.title || '').trim() || '未命名提示词';
  let a = state.activeArchiveId ? state.archives.find(x => x.id === state.activeArchiveId && !x.deleted) : null;
  if (a) {
    a.title = title; a.name = title; a.systemPrompt = state.doc.systemPrompt;
    a.blocks = deep(state.doc.blocks); a.updatedAt = Date.now(); a.rev = (a.rev || 1) + 1; a.deleted = false;
  } else {
    a = normalizeArchive({id:uid(), title, name:title, systemPrompt:state.doc.systemPrompt, blocks:deep(state.doc.blocks), updatedAt:Date.now(), rev:1, deleted:false});
    state.archives.push(a); state.activeArchiveId = a.id;
  }
  saveState(); renderArchivePanel(); updateOutputs(); updateSyncPill(); scheduleAutoSync();
  toast(`已保存存档「${a.title}」`);
}
function loadArchive(id) {
  const a = state.archives.find(x => x.id === id && !x.deleted); if (!a) return;
  state.activeArchiveId = a.id;
  selectedBlockIds = new Set();
  state.doc = {title:a.title, systemPrompt:(typeof a.systemPrompt === 'string' ? a.systemPrompt : DEFAULT_SYSTEM), blocks:deep(a.blocks), updatedAt:a.updatedAt};
  saveState(); renderAll(); switchTab('output');
  toast(`已载入存档「${a.title}」`);
}
function deleteArchive(id) {
  const a = state.archives.find(x => x.id === id && !x.deleted); if (!a) return;
  a.deleted = true; a.updatedAt = Date.now();
  if (state.activeArchiveId === id) state.activeArchiveId = null;
  saveState(); renderArchivePanel(); updateOutputs(); updateSyncPill(); scheduleAutoSync();
  toast('已删除存档');
}
function exportPayloadFor(a) {
  return {schema:'promptforge.archive.v1', id:a.id, name:a.name || a.title, title:a.title, systemPrompt:a.systemPrompt, blocks:a.blocks.map(b => isDivider(b) ? ({type:'divider', content:b.content || ''}) : ({verb:b.verb, content:b.content})), updatedAt:a.updatedAt, rev:a.rev || 1, deleted:!!a.deleted};
}
function safeFilename(title) {
  return (String(title || 'prompt').replace(/[\\/:*?"<>|]/g, '-').trim().replace(/\s+/g, '-').slice(0, 28) || 'prompt');
}
function downloadBlob(content, filename) {
  const blob = new Blob([content], {type:'application/json;charset=utf-8'});
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast('已导出 JSON 文件');
}
function downloadCurrentJson() {
  const title = String(state.doc.title || '').trim() || '未命名提示词';
  const existing = state.activeArchiveId ? state.archives.find(x => x.id === state.activeArchiveId) : null;
  const payload = exportPayloadFor({id: existing ? existing.id : uid(), title, name:title, systemPrompt:state.doc.systemPrompt, blocks:state.doc.blocks, updatedAt:Date.now(), rev: existing ? (existing.rev || 1) : 1});
  downloadBlob(JSON.stringify(payload, null, 2), `${safeFilename(title)}.promptforge.json`);
  toast('已导出当前提示词 JSON 文件');
}
function exportArchiveById(id) {
  const a = state.archives.find(x => x.id === id); if (!a) return;
  downloadBlob(JSON.stringify(exportPayloadFor(a), null, 2), `${safeFilename(a.title)}.promptforge.json`);
  toast('已导出 JSON 文件');
}
function exportAllArchives() {
  const list = activeArchives();
  if (!list.length) { toast('还没有可导出的存档', 'error'); return; }
  const payload = {schema:'promptforge.library.v1', exportedAt:nowISO(), archives:list.map(exportPayloadFor)};
  downloadBlob(JSON.stringify(payload, null, 2), `prompt-forge-全部存档-${new Date().toISOString().slice(0, 10)}.json`);
  toast(`已导出 ${list.length} 个存档`);
}
function importPayload(raw) {
  let docs = [];
  if (!raw || typeof raw !== 'object') throw new Error('文件内容不是 JSON 对象');
  if (raw.schema === 'promptforge.library.v1' || Array.isArray(raw.archives)) docs = Array.isArray(raw.archives) ? raw.archives : [];
  else if (Array.isArray(raw.blocks)) docs = [raw];
  else if (raw.doc && Array.isArray(raw.doc.blocks)) docs = [raw.doc];
  else throw new Error('没有找到 blocks 数组，无法识别为提示词存档');
  const imported = [];
  for (const d of docs.slice(0, 50)) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.blocks)) continue;
    const a = normalizeArchive({id:uid(), title:d.title || d.name || '导入的提示词', name:d.name || d.title || '导入的提示词', systemPrompt:typeof d.systemPrompt === 'string' ? d.systemPrompt : DEFAULT_SYSTEM, blocks:d.blocks, updatedAt:Date.now(), rev:1, deleted:false});
    if (a) imported.push(a);
  }
  if (!imported.length) throw new Error('文件里没有有效的存档（至少需要 blocks 数组）');
  state.archives.push(...imported);
  state.activeArchiveId = imported[0].id;
  state.doc = {title:imported[0].title, systemPrompt:imported[0].systemPrompt, blocks:deep(imported[0].blocks), updatedAt:Date.now()};
  selectedBlockIds = new Set();
  saveState(); renderAll(); switchTab('output'); scheduleAutoSync();
  toast(imported.length > 1 ? `已导入 ${imported.length} 个存档，当前载入「${imported[0].title}」` : `已导入「${imported[0].title}」`);
}
async function handleImportFile(file) {
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) { toast('文件超过 2 MB，无法导入', 'error'); return; }
  try {
    const text = await file.text();
    let raw; try { raw = JSON.parse(text); } catch (e) { throw new Error('不是合法的 JSON 文件'); }
    importPayload(raw);
  } catch (err) { toast(`导入失败：${err.message}`, 'error'); }
}

/* ── archive panel + sync status ───────────────────────────── */
function renderArchivePanel() {
  const list = activeArchives().sort((a, b) => b.updatedAt - a.updatedAt);
  const el = $('#archiveList'); if (!el) return;
  const totalKB = list.reduce((n, a) => n + byteLen(JSON.stringify(exportPayloadFor(a))), 0);
  $('#archiveSummary').textContent = `${list.length} 个 · ${formatBytes(totalKB)}`;
  if (!list.length) {
    el.innerHTML = `<div class="empty-state"><b>还没有存档</b>点上方“保存当前为存档”，会出现在这里，并可单独导出 JSON。</div>`;
  } else {
    el.innerHTML = list.map(a => {
      const valid = (a.blocks || []).filter(b => sanitizeVerbName(b.verb) && sanitizeContent(b.content)).length;
      const size = formatBytes(byteLen(JSON.stringify(exportPayloadFor(a))));
      return `<div class="archive-item ${a.id === state.activeArchiveId ? 'is-active' : ''}">
        <button type="button" class="arc-main" data-arc-action="load" data-id="${esc(a.id)}" title="载入「${esc(a.title)}」">
          <span class="arc-title">${esc(a.title)}</span>
          <span class="arc-meta">${valid} 条 · ${formatRelativeTime(a.updatedAt)} · ${size}${a.id === state.activeArchiveId ? ' · 当前' : ''}</span>
        </button>
        <span class="arc-actions">
          <button type="button" class="icon-btn sm" data-arc-action="export" data-id="${esc(a.id)}" aria-label="导出「${esc(a.title)}」为 JSON" title="导出 JSON">${icon('download-simple', 15)}</button>
          <button type="button" class="icon-btn sm danger" data-arc-action="delete" data-id="${esc(a.id)}" aria-label="删除存档「${esc(a.title)}」" title="删除存档">${icon('trash', 15)}</button>
        </span>
      </div>`;
    }).join('');
  }

}
function updateSyncPill() {
  const pill = $('#syncPill'); if (!pill) return;
  pill.classList.remove('is-busy', 'is-err');
  pill.classList.add('is-off');
  pill.innerHTML = `${icon('hard-drives', 17)}<span id="syncPillText">本机已保存</span>`;
  pill.title = '草稿与存档保存在当前浏览器 localStorage';
}

function scheduleAutoSync() {}

/* ── tabs / settings modal ─────────────────────────────────── */
function switchTab(tab) {
  if (!['output','archive'].includes(tab)) tab = 'output';
  ui.tab = tab;
  $$('.pipe-tab').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
  $$('.tab-panel').forEach(p => { const on = p.dataset.panel === tab; p.classList.toggle('is-active', on); p.hidden = !on; });
  if (tab === 'archive') renderArchivePanel();
}
function setModalTab(tab) {
  tab = 'prompt'; ui.settingsTab = tab;
  $$('.modal-tab').forEach(b => { const on = b.dataset.settingsTab === tab; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
  $$('.settings-pane').forEach(p => { p.hidden = p.dataset.settingsPane !== tab; });
}
function populateSettings() {
  const sp = $('#setSysPrompt'); if (sp) sp.value = state.doc.systemPrompt || '';
  const spc = $('#setSysCount'); if (spc) spc.textContent = `${(state.doc.systemPrompt || '').length} / 1200`;
}
function openSettings(tab = 'prompt') {
  ui.lastFocus = document.activeElement;
  populateSettings(); setModalTab(tab);
  const m = $('#settingsModal'); m.hidden = false; ui.modalOpen = true;
  document.body.style.overflow = 'hidden';
  setTimeout(() => { const f = m.querySelector('.modal-tab.is-active'); if (f) f.focus(); }, 30);
}
function closeSettings() {
  const m = $('#settingsModal'); if (!m || m.hidden) return;
  m.hidden = true; ui.modalOpen = false; document.body.style.overflow = '';
  if (ui.lastFocus && typeof ui.lastFocus.focus === 'function') ui.lastFocus.focus();
}
function readSettingsForm() {
  return {sysPrompt: ($('#setSysPrompt') ? $('#setSysPrompt').value : state.doc.systemPrompt || '').slice(0, 1200)};
}
function saveSettingsFromForm() {
  const f = readSettingsForm();
  const sysChanged = f.sysPrompt !== state.doc.systemPrompt;
  if (sysChanged) {
    state.doc.systemPrompt = f.sysPrompt; state.doc.updatedAt = Date.now();
    if (state.activeArchiveId) ensureActiveArchiveSnapshot();
  }
  saveState(); closeSettings(); renderArchivePanel(); updateOutputs(); updateSyncPill();
  toast('设置已保存');
}

/* ── custom form helpers ──────────────────────────── */
function togglePin(verb) {
  const i = state.pinned.indexOf(verb);
  if (i >= 0) { state.pinned.splice(i, 1); toast(`已取消固定「${verb}」`); }
  else {
    if (state.pinned.length >= MAX_PINNED) { toast(`最多固定 ${MAX_PINNED} 个动词，请先取消一个`, 'error'); return; }
    state.pinned.push(verb); toast(`已固定「${verb}」，会排在动词库前面`);
  }
  saveState(); renderPinned(); renderVerbLibrary();
}
function handleCustomVerbSubmit(e) {
  e.preventDefault();
  const input = $('#customVerbName');
  const verb = sanitizeVerbName(input.value);
  if (!verb) { toast('动词不能为空，也不能包含冒号或分号', 'error'); input.focus(); return; }
  if (allVerbs().some(v => v.verb === verb)) { toast(`「${verb}」已经在动词库里了`, 'error'); input.focus(); return; }
  const picked = $('#customIconPick .icon-opt.is-picked');
  const iconName = picked ? picked.dataset.iconChoice : 'magic-wand';
  state.customVerbs.push({verb, icon: ICON_CHOICES.includes(iconName) ? iconName : 'magic-wand', group:'自定义', desc:'自定义快捷动词'});
  if (state.pinned.length < MAX_PINNED) state.pinned.push(verb);
  saveState();
  input.value = '';
  renderVerbLibrary(); renderPinned(); renderHeroBlocks(); renderClauseList();
  toast(`已添加自定义动词「${verb}」${isPinned(verb) ? '并固定置顶' : '（固定位已满，未固定）'}`);
}

/* ── events ────────────────────────────────────────────────── */
function bindEvents() {
  window.addEventListener('resize', debounce(resizeClauseInputs, 60));
  $('#openSettings').addEventListener('click', () => openSettings('prompt'));
  $('#footerSettings')?.addEventListener('click', () => openSettings('prompt'));
  $('#syncPill').addEventListener('click', () => { switchTab('archive'); toast('草稿与存档自动保存在当前浏览器'); });

  // forge (optional; inline builder removed)
  $('#fillExample')?.addEventListener('click', () => loadDefaultExample('已填入示例：4 条子句'));
  $('#heroSysToggle')?.addEventListener('click', () => {
    const wrap = $('#heroSysEditor'), btn = $('#heroSysToggle');
    const open = wrap.hidden;
    wrap.hidden = !open; btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { const ta = $('#heroSysInput'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
  });
  $('#heroSysInput')?.addEventListener('input', e => {
    state.doc.systemPrompt = e.target.value.slice(0, 1200);
    const main = $('#sysPrompt'); if (main && document.activeElement !== main) main.value = state.doc.systemPrompt;
    onDocEdited();
  });
  $('#heroSysReset')?.addEventListener('click', () => setSystemPrompt(DEFAULT_SYSTEM, '已恢复默认系统提示词'));
  $('#heroAddRow')?.addEventListener('click', () => addBlock(state.pinned[0] || '新增', '', 'hero'));
  $('#heroCopy')?.addEventListener('click', () => {
    const t = composeFull();
    if (!t) { toast('还没有可复制的内容', 'error'); return; }
    copyText(t, `已复制完整结果：系统提示词 + ${validCount()} 条指令`, $('#heroCopy'));
  });
  $('#heroPinned')?.addEventListener('click', e => {
    const b = e.target.closest('[data-add-verb]'); if (!b) return;
    addBlock(b.dataset.addVerb, '', 'hero');
    toast(`已添加「${b.dataset.addVerb}」子句，补充内容后自动进入句式`);
  });
  if ($('#heroBlocks')) bindBlockContainer($('#heroBlocks'));

  // document bar
  $('#docTitle').addEventListener('input', e => {
    state.doc.title = e.target.value.slice(0, 60);
    state.doc.updatedAt = Date.now();
    if (state.activeArchiveId) ensureActiveArchiveSnapshot();
    saveState(); updateDraftState(false); scheduleAutoSync();
  });
  $('#docTitle').addEventListener('blur', () => {
    if (!state.doc.title.trim()) { state.doc.title = '未命名提示词'; $('#docTitle').value = state.doc.title; }
    if (state.activeArchiveId) ensureActiveArchiveSnapshot();
    saveState(); renderArchivePanel();
  });
  $('#newDocBtn').addEventListener('click', newDraft);
  $('#saveArchiveBtn').addEventListener('click', saveArchive);
  $('#saveArchiveBtn2').addEventListener('click', saveArchive);
  $('#downloadJsonBtn').addEventListener('click', downloadCurrentJson);

  // editor
  bindBlockContainer($('#clauseList'));
  $('#addClauseBtn').addEventListener('click', () => addBlock(state.pinned[0] || '新增', '', 'studio'));
  $('#addDividerBtn')?.addEventListener('click', () => addDivider());
  $('#quickAddBtn')?.addEventListener('click', () => quickAddStatements($('#quickAddInput')?.value || ''));
  $('#quickAddInput')?.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); quickAddStatements(e.target.value); }
  });
  $('#selectAllClauses')?.addEventListener('change', e => setAllBlocksSelected(e.target.checked));
  $('#bulkDeleteBtn')?.addEventListener('click', deleteSelectedBlocks);
  $('#bulkCancelBtn')?.addEventListener('click', clearBlockSelection);
  $('#sysPrompt')?.addEventListener('input', e => {
    state.doc.systemPrompt = e.target.value.slice(0, 1200);
    const hero = $('#heroSysInput'); if (hero && document.activeElement !== hero) hero.value = state.doc.systemPrompt;
    const setp = $('#setSysPrompt'); if (setp && document.activeElement !== setp) setp.value = state.doc.systemPrompt;
    onDocEdited();
  });
  $('#sysResetBtn')?.addEventListener('click', () => setSystemPrompt(DEFAULT_SYSTEM, '已恢复默认系统提示词'));
  $('#sysClearBtn')?.addEventListener('click', () => setSystemPrompt('', '已清空系统提示词，复制时只输出句式'));
  $('#sysEditInSettings').addEventListener('click', () => openSettings('prompt'));

  // library
  $('#verbSearch').addEventListener('input', e => { ui.verbSearch = e.target.value.slice(0, 40); renderVerbLibrary(); });
  $('#verbFilters').addEventListener('click', e => {
    const b = e.target.closest('[data-verb-filter]'); if (!b) return;
    ui.verbGroup = b.dataset.verbFilter; renderVerbLibrary();
  });
  $('#verbGrid').addEventListener('click', e => {
    const pin = e.target.closest('[data-pin-verb]');
    if (pin) { e.stopPropagation(); togglePin(pin.dataset.pinVerb); return; }
    const tile = e.target.closest('[data-add-verb]'); if (!tile) return;
    addBlock(tile.dataset.addVerb, '', 'studio');
    toast(`已添加「${tile.dataset.addVerb}」子句，补充内容后自动进入句式`);
  });
  $('#verbGrid').addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target.closest('[data-pin-verb]')) return;
    const tile = e.target.closest('[data-add-verb]'); if (!tile) return;
    e.preventDefault(); addBlock(tile.dataset.addVerb, '', 'studio');
    toast(`已添加「${tile.dataset.addVerb}」子句，补充内容后自动进入句式`);
  });
  $('#customToggle').addEventListener('click', () => {
    const form = $('#customVerbForm'), btn = $('#customToggle'); const open = form.hidden;
    form.hidden = !open; btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) setTimeout(() => $('#customVerbName').focus(), 30);
  });
  $('#customIconPick').addEventListener('click', e => {
    const b = e.target.closest('[data-icon-choice]'); if (!b) return;
    $$('#customIconPick .icon-opt').forEach(x => { const on = x === b; x.classList.toggle('is-picked', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  });
  $('#customVerbForm').addEventListener('submit', handleCustomVerbSubmit);

  // pipeline tabs
  $$('.pipe-tab').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));

  // output actions
  $('#copyFullBtn').addEventListener('click', () => {
    const t = composeFull();
    if (!t) { toast('还没有可复制的内容', 'error'); return; }
    copyText(t, `已复制完整结果：系统提示词 + ${validCount()} 条指令`, $('#copyFullBtn'));
  });
  $('#copyBodyBtn').addEventListener('click', () => {
    const t = formatBody();
    if (!t) { toast('还没有可复制的句式', 'error'); return; }
    copyText(t, '已复制句式（不含系统提示词）');
  });
  $('#contractCopy')?.addEventListener('click', () => copyText('动作动词：补充内容;', '已复制标准句式：动作动词：补充内容;'));

  // archive
  $('#archiveList').addEventListener('click', e => {
    const b = e.target.closest('[data-arc-action]'); if (!b) return;
    const id = b.dataset.id, act = b.dataset.arcAction;
    if (act === 'load') loadArchive(id);
    else if (act === 'export') exportArchiveById(id);
    else if (act === 'delete') deleteArchive(id);
  });
  $('#importJsonBtn').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', async e => { const f = e.target.files && e.target.files[0]; await handleImportFile(f); e.target.value = ''; });
  $('#exportAllBtn').addEventListener('click', exportAllArchives);

  // modal
  $('#closeSettings').addEventListener('click', closeSettings);
  $('#cancelSettings').addEventListener('click', closeSettings);
  $('#settingsModal').addEventListener('click', e => { if (e.target === $('#settingsModal')) closeSettings(); });
  $$('.modal-tab').forEach(b => b.addEventListener('click', () => setModalTab(b.dataset.settingsTab)));
  $('#setSysPrompt').addEventListener('input', e => { const c = $('#setSysCount'); if (c) c.textContent = `${e.target.value.length} / 1200`; });
  $('#setSysReset').addEventListener('click', () => { const ta = $('#setSysPrompt'); ta.value = DEFAULT_SYSTEM; const c = $('#setSysCount'); if (c) c.textContent = `${DEFAULT_SYSTEM.length} / 1200`; ta.focus(); });
  $('#settingsForm').addEventListener('submit', e => { e.preventDefault(); saveSettingsFromForm(); });
  $('#clearLocalDataBtn').addEventListener('click', () => { const cf = $('#clearConfirm'); if (cf) { cf.hidden = false; } const b = $('#clearConfirmBtn'); if (b) b.focus(); });
  $('#clearCancelBtn').addEventListener('click', () => { const cf = $('#clearConfirm'); if (cf) cf.hidden = true; });
  $('#clearConfirmBtn').addEventListener('click', clearAllLocalData);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && ui.modalOpen) { closeSettings(); return; }
    if (e.key === 'Tab' && ui.modalOpen) {
      const m = $('#settingsModal'); const focusables = $$('button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), a[href], textarea:not([disabled])', m).filter(el => el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
}

/* ── boot ──────────────────────────────────────────────────── */
function renderAll() {
  applyTheme(state.settings.theme, false);
  renderPinned();
  renderDocFields();
  renderHeroBlocks();
  renderClauseList();
  renderVerbLibrary();
  updateOutputs();
  renderArchivePanel();
  updateSyncPill();
  updateDraftState(true);
}
function init() {
  state = loadState();
  hydrateIcons();
  bindEvents();
  renderAll();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

})();