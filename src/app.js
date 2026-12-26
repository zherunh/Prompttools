/* ══════════════════════════════════════════════════════════════
   PROMPT FORGE · application logic
   Single-file, zero-dependency, local-first.
   ══════════════════════════════════════════════════════════════ */
(() => {
'use strict';

const LS_KEY = 'promptforge.state.v1';
const DEFAULT_SYSTEM = '你是一名严谨的产品工程师。只输出可执行的改动要求，每条都必须能验收；不要解释，不要扩写未被要求的范围，优先保证现有功能不回退。';
const DEFAULT_AI_SYSTEM = '你是「提示词制造机」的提示词优化器。只把已有子句写得更具体、更可验收，不改变句式骨架。\n硬性规则：\n1. 只输出一个 JSON 对象，不要 Markdown 代码块，不要解释文字。结构：{"systemPrompt":string,"blocks":[{"verb":string,"content":string}]}。\n2. 每条子句必须遵守「动作动词：补充内容;」：verb 为 2–6 个汉字，不含冒号或分号；content 不含冒号或分号，也不换行。输出 JSON 字段里不要自己加冒号或分号。\n3. 保留输入子句的意图与顺序。只改写模糊、口语化或不可验收的 content，使其具体、可检查；不要编造与输入无关的新需求。\n4. 可以轻度整理 systemPrompt，但保留角色与边界；不得把子句并入 systemPrompt，也不要丢失任何一条有效子句。\n5. 合法输出示例：{"systemPrompt":"你是一名严谨的产品工程师。","blocks":[{"verb":"更新","content":"更新版本号为0.0.0"}]}\n6. 如果无法在不改变结构的前提下优化，就原样返回输入内容。';
const DEFAULT_GH_QUERY = 'prompt engineering in:name,description,readme stars:>1500';
const MAX_PINNED = 8;
const MAX_REFS = 3;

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
const PROVIDER_PRESETS = {
  openai: {name:'OpenAI', baseUrl:'https://api.openai.com/v1', model:'gpt-4o-mini'},
  deepseek: {name:'DeepSeek', baseUrl:'https://api.deepseek.com/v1', model:'deepseek-chat'},
  siliconflow: {name:'硅基流动', baseUrl:'https://api.siliconflow.cn/v1', model:'deepseek-ai/DeepSeek-V3'},
  openrouter: {name:'OpenRouter', baseUrl:'https://openrouter.ai/api/v1', model:'openai/gpt-4o-mini'},
  custom: {name:'自定义', baseUrl:'', model:''}
};
const CURATED_REPOS = [
  {
    full_name:'linshenkx/prompt-optimizer', html_url:'https://github.com/linshenkx/prompt-optimizer',
    description:'AI 提示词优化器：core / web / extension 分层，模板、模型、提示词与历史服务解耦。',
    language:'TypeScript', stargazers_count:null, topics:['prompt-engineering','vue','monorepo'], source:'curated',
    digest:'架构参考（docs/project-structure.md 与 PromptService）：pnpm workspace 拆成 packages/core、web、extension；core 内 LLM、model、prompt、template、history 各自成服务，PromptService 依赖 ModelManager、LLMService、TemplateManager、HistoryManager；Web 端用 PromptPanel / InputPanel / OutputPanel / ModelManager 分层，模板驱动优化流程并保留迭代链。本项目的取舍：把同样的分层收敛进一个零依赖 HTML，模板退化为固定 JSON 契约，历史链退化为本机存档。'
  },
  {
    full_name:'dair-ai/Prompt-Engineering-Guide', html_url:'https://github.com/dair-ai/Prompt-Engineering-Guide',
    description:'提示工程指南：系统提示词、结构化输出、少样本与评测思路的长期高星资料库。',
    language:'MDX', stargazers_count:null, topics:['prompt-engineering','llm','guide'], source:'curated',
    digest:'方法参考：清晰、具体的指令优先；用分隔符区分系统提示词、上下文与任务；要求模型以结构化格式输出并逐项校验；少样本示例能稳住输出形态。用于本项目的“优化不改骨架”约束：先用 JSON Schema 锁定结构与动词，再允许内容更具体，最后逐条做句式校验，失败则保留原文。'
  },
  {
    full_name:'Reign9201/anydav', html_url:'https://github.com/Reign9201/anydav',
    description:'带缓存与墓碑的 WebDAV 客户端；提供 ETag、条件写入与同步配方文档。',
    language:'TypeScript', stargazers_count:null, topics:['webdav','sync','etag'], source:'curated',
    digest:'同步配方（docs/sync-recipes.md）：先以 PROPFIND Depth:1 列出目录，缓存每个文件的 ETag/getlastmodified/size；差异只在 ETag 变化时 GET，只在本地脏时 PUT；更新携带 If-Match: ETag 防止覆盖别处修改，新建携带 If-None-Match: *；删除用 tombstone（deleted:true）传播；遇到 412 重新拉取并按 updatedAt 决定保留哪一版，再重试一次。多设备并发时用“稳定内容指纹”判断本地是否真的改动。'
  },
  {
    full_name:'openai/openai-cookbook', html_url:'https://github.com/openai/openai-cookbook',
    description:'OpenAI 官方 Cookbook：以清晰的 system / user 消息、结构化输出与可复现示例组织 API 调用。',
    language:'Jupyter Notebook', stargazers_count:null, topics:['openai','api','cookbook'], source:'curated',
    digest:'API 参考：把角色边界放进 system 消息，把待处理数据放进 user 消息；在提示中给出精确的输出模式与合法示例；对模型返回值做程序化校验，不让 UI 直接信任自由文本。对应本项目：提取 {systemPrompt, blocks} 前先解析 JSON，再按「动词：内容;」逐条校验，任何一步失败都不覆盖当前稿。'
  }
];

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
    settings: {
      theme: 'miui',
      api: {provider:'openai', baseUrl:PROVIDER_PRESETS.openai.baseUrl, model:PROVIDER_PRESETS.openai.model, apiKey:'', systemPrompt:''},
      sync: {enabled:false, auto:true, url:'', username:'', password:'', remotePath:'prompt-forge', proxy:'', cache:{}, lastSyncAt:null, lastStats:null},
      github: {token:'', auto:true, useInAi:true, selected:[], cache:[], cacheAt:0, query:DEFAULT_GH_QUERY}
    }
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
    const rs = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    if (rs.api && typeof rs.api === 'object') {
      d.settings.api.provider = Object.prototype.hasOwnProperty.call(PROVIDER_PRESETS, rs.api.provider) ? rs.api.provider : 'custom';
      d.settings.api.baseUrl = String(rs.api.baseUrl || d.settings.api.baseUrl).slice(0, 300);
      d.settings.api.model = String(rs.api.model || d.settings.api.model).slice(0, 120);
      d.settings.api.apiKey = String(rs.api.apiKey || '').slice(0, 500);
      d.settings.api.systemPrompt = typeof rs.api.systemPrompt === 'string' ? rs.api.systemPrompt.slice(0, 6000) : '';
    }
    if (rs.sync && typeof rs.sync === 'object') {
      const sy = rs.sync, ds = d.settings.sync;
      ds.enabled = !!sy.enabled; ds.auto = sy.auto !== false;
      ds.url = String(sy.url || '').slice(0, 400); ds.username = String(sy.username || '').slice(0, 200); ds.password = String(sy.password || '').slice(0, 400);
      ds.remotePath = String(sy.remotePath || 'prompt-forge').slice(0, 160) || 'prompt-forge'; ds.proxy = String(sy.proxy || '').slice(0, 400);
      ds.cache = (sy.cache && typeof sy.cache === 'object' && !Array.isArray(sy.cache)) ? sy.cache : {};
      ds.lastSyncAt = Number(sy.lastSyncAt) || null; ds.lastStats = sy.lastStats && typeof sy.lastStats === 'object' ? sy.lastStats : null;
    }
    if (rs.github && typeof rs.github === 'object') {
      const gh = rs.github, dg = d.settings.github;
      dg.token = String(gh.token || '').slice(0, 300); dg.auto = gh.auto !== false; dg.useInAi = gh.useInAi !== false;
      dg.cacheAt = Number(gh.cacheAt) || 0; dg.query = String(gh.query || DEFAULT_GH_QUERY).slice(0, 300);
      if (Array.isArray(gh.cache)) dg.cache = gh.cache.filter(x => x && x.full_name).slice(0, 8).map(normalizeRepo);
      if (Array.isArray(gh.selected)) dg.selected = gh.selected.filter(x => x && x.full_name).slice(0, MAX_REFS).map(r => {
        const n = normalizeRepo(r); n.digest = String(r.digest || '').slice(0, 1800); n.digestLoading = false; return n;
      });
    }
  } catch (e) { console.warn('state merge failed', e); }
  return d;
}
function normalizeRepo(r) {
  return {
    full_name: String(r.full_name || ''), html_url: String(r.html_url || ('https://github.com/' + r.full_name)),
    description: String(r.description || '').slice(0, 260), language: r.language ? String(r.language) : '',
    stargazers_count: (typeof r.stargazers_count === 'number') ? r.stargazers_count : null,
    topics: Array.isArray(r.topics) ? r.topics.slice(0, 6).map(String) : [],
    digest: String(r.digest || '').slice(0, 1800), digestLoading: false, source: r.source || 'live'
  };
}
let state = defaultState();
let ui = {tab:'output', verbGroup:'全部', verbSearch:'', settingsTab:'api', modalOpen:false, lastFocus:null};
let selectedBlockIds = new Set();
let aiState = {busy:false, last:null, backup:null};
let ghState = {loading:false, source:'curated', error:'', results:CURATED_REPOS.slice(), lastQuery:DEFAULT_GH_QUERY};
let autoSyncTimer = null, syncing = false, davReqCount = 0, draftTimer = null;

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
  const selected = state.settings.github.selected || [];
  const items = [];
  if (valid === 0 && invalid >= 0) items.push({warn:true, text:'还没有有效子句：至少填写一条“动作动词：补充内容;”。'});
  if (invalid > 0) items.push({warn:true, text:`还有 ${invalid} 条子句内容为空，暂不会写入输出。`});
  if (valid > 0) items.push({warn:false, text:`${valid} 条子句已按「动作动词：补充内容;」组装完成，每条占一行。`});
  if (valid > 0 && invalid === 0) items.push({warn:false, text:'每条动词与内容完整，全角冒号与半角分号已自动校准。'});
  items.push({warn:false, text: sys ? `系统提示词已填写（${sys.length} 字符），会随完整结果一起复制。` : '系统提示词为空：一键复制时只输出句式。'});
  items.push({warn:false, text: selected.length ? `GitHub 参考已选 ${selected.length} 个，将带入下一次 AI 优化。` : 'GitHub 参考未选择：不影响本地生成与复制。'});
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

/* ── desktop: user/ backup records & clear data ────────────── */
async function refreshUserBackups() {
  if (!DESKTOP) return;
  const listEl = $('#userBackupList'); if (!listEl) return;
  try {
    const dir = await tauriInvoke('user_backup_dir');
    const dp = $('#userDirPath'); if (dp) dp.textContent = dir || 'user/';
    const files = await tauriInvoke('list_user_backups');
    if (!files || !files.length) {
      listEl.innerHTML = '<span class="ub-empty">user/ 里还没有备份记录</span>';
      return;
    }
    listEl.innerHTML = files.slice(0, 8).map(f => `<div class="user-file"><span title="${esc(f.name)}">${esc(f.name)}</span><small>${formatBytes(f.size)}</small></div>`).join('');
  } catch (e) {
    listEl.innerHTML = '<span class="ub-empty">读取 user/ 失败</span>';
  }
}
async function backupArchiveToUser(a) {
  if (!DESKTOP || !a) return;
  try { await tauriInvoke('save_user_backup', {fileName: `${a.id}.json`, content: JSON.stringify(exportPayloadFor(a), null, 2)}); refreshUserBackups(); }
  catch (e) { console.warn('backup to user folder failed', e); }
}
async function removeUserBackup(a) {
  if (!DESKTOP || !a) return;
  try { await tauriInvoke('delete_user_backup', {fileName: `${a.id}.json`}); refreshUserBackups(); } catch (e) {}
}
async function restoreUserBackups() {
  if (!DESKTOP) return;
  try {
    const files = await tauriInvoke('list_user_backups');
    let merged = 0;
    for (const f of (files || [])) {
      if (!/\.json$/i.test(f.name)) continue;
      let raw; try { raw = JSON.parse(await tauriInvoke('read_user_backup', {fileName: f.name})); } catch (e) { continue; }
      if (!raw || typeof raw !== 'object') continue;
      const docs = raw.schema === 'promptforge.library.v1' || Array.isArray(raw.archives) ? raw.archives : [raw];
      for (const d of docs || []) {
        if (!d || typeof d !== 'object' || !Array.isArray(d.blocks)) continue;
        const a = normalizeArchive({...d, id: d.id || uid(), deleted: false});
        if (!a) continue;
        const idx = state.archives.findIndex(x => x.id === a.id);
        if (idx >= 0) { if ((a.updatedAt || 0) > (state.archives[idx].updatedAt || 0)) state.archives[idx] = a; }
        else state.archives.push(a);
        merged++;
      }
    }
    if (!merged) { toast('user/ 里没有可恢复的存档记录', 'error'); return; }
    saveState(); renderArchivePanel(); updateOutputs(); updateSyncPill();
    toast(`已从 user/ 合并 ${merged} 条备份记录`);
  } catch (e) { toast('从 user/ 恢复失败：' + (e && e.message ? e.message : e), 'error'); }
}
async function clearAllLocalData() {
  try {
    if (DESKTOP) { try { await tauriInvoke('clear_user_backups'); } catch (e) { console.warn(e); } }
    try { localStorage.removeItem(LS_KEY); } catch (e) {}
    state = defaultState();
    selectedBlockIds = new Set();
    ui = {tab:'output', verbGroup:'全部', verbSearch:'', settingsTab:'prompt', modalOpen:false, lastFocus:null};
    aiState = {busy:false, last:null, backup:null};
    ghState = {loading:false, source:'curated', error:'', results:CURATED_REPOS.slice(), lastQuery:DEFAULT_GH_QUERY};
    const cf = $('#clearConfirm'); if (cf) cf.hidden = true;
    closeSettings();
    applyTheme('miui', false);
    renderAll();
    toast(DESKTOP ? '已清除所有本地数据与 user/ 备份记录' : '已清除所有本地数据');
  } catch (e) { toast('清除失败：' + (e && e.message ? e.message : e), 'error'); }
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
  backupArchiveToUser(a);
  toast(DESKTOP ? `已保存存档「${a.title}」，并写入 user/` : `已保存存档「${a.title}」`);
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
  removeUserBackup(a);
  toast(state.settings.sync.enabled ? '已删除存档；删除标记会在下次同步时传播' : '已删除存档');
}
function exportPayloadFor(a) {
  return {schema:'promptforge.archive.v1', id:a.id, name:a.name || a.title, title:a.title, systemPrompt:a.systemPrompt, blocks:a.blocks.map(b => isDivider(b) ? ({type:'divider', content:b.content || ''}) : ({verb:b.verb, content:b.content})), updatedAt:a.updatedAt, rev:a.rev || 1, deleted:!!a.deleted};
}
function safeFilename(title) {
  return (String(title || 'prompt').replace(/[\\/:*?"<>|]/g, '-').trim().replace(/\s+/g, '-').slice(0, 28) || 'prompt');
}
const DESKTOP = !!(window.__TAURI__ && window.__TAURI__.core && typeof window.__TAURI__.core.invoke === 'function');
const tauriInvoke = (cmd, args) => window.__TAURI__.core.invoke(cmd, args);
async function downloadBlob(content, filename) {
  if (DESKTOP) {
    try {
      const savedPath = await tauriInvoke('save_user_backup', {fileName: filename, content});
      toast(`已写入 user 文件夹：${String(savedPath).split(/[\\/]/).pop()}`);
      refreshUserBackups();
      return;
    } catch (e) {
      toast('写入 user 文件夹失败：' + (e && e.message ? e.message : e), 'error');
      return;
    }
  }
  const blob = new Blob([content], {type:'application/json;charset=utf-8'});
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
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
    el.innerHTML = `<div class="empty-state"><b>还没有存档</b>点上方“保存当前为存档”，会出现在这里，并可单独导出 JSON 或参与同步。</div>`;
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
  const sy = state.settings.sync;
  const toggle = $('#davEnableToggle'); if (toggle) toggle.checked = !!sy.enabled;
  const configured = davConfigured(sy);
  const stateText = $('#davStateText');
  if (stateText) stateText.textContent = !sy.enabled ? '未开启 · 草稿只在本机' : (!configured ? '已开启 · 尚未配置 WebDAV' : (sy.auto ? '自动增量同步已开启' : '手动同步模式'));
  const stats = $('#davStats');
  if (stats) {
    if (sy.lastStats && sy.enabled) {
      const s = sy.lastStats;
      stats.innerHTML = `<b>上次同步 ${formatRelativeTime(s.at || sy.lastSyncAt)}</b><br>上传 ${s.uploaded || 0} · 下载 ${s.downloaded || 0} · 跳过 ${s.skipped || 0} · 正文 ${formatBytes((s.bytesUp || 0) + (s.bytesDown || 0))} · ${s.requests || 0} 次请求。未变化文件没有重复搬运。`;
    } else if (sy.lastError && sy.enabled) {
      stats.innerHTML = `<b>上次同步失败</b><br>${esc(sy.lastError)}`;
    } else {
      stats.textContent = sy.enabled ? '只上传变化的存档文件；未变化文件仅比对目录 ETag，不重复搬运。' : '开启后只上传变化的存档文件；未变化文件仅比对目录 ETag。';
    }
  }
  if (DESKTOP) refreshUserBackups();
}
function updateSyncPill() {
  const pill = $('#syncPill'); if (!pill) return;
  const sy = state.settings.sync; const configured = davConfigured(sy);
  pill.classList.remove('is-busy', 'is-off', 'is-err');
  let ico = 'cloud', text = '本机已保存', title = '草稿自动保存在当前浏览器；WebDAV 同步未开启';
  if (syncing) { pill.classList.add('is-busy'); ico = 'arrows-clockwise'; text = '同步中…'; title = '正在与 WebDAV 做增量同步'; }
  else if (sy.enabled && configured) {
    if (sy.lastError) { pill.classList.add('is-err'); ico = 'warning-circle'; text = '同步失败'; title = sy.lastError; }
    else if (sy.lastSyncAt) { ico = 'cloud-check'; text = `已同步 · ${formatRelativeTime(sy.lastSyncAt)}`; title = `上次同步：${new Date(sy.lastSyncAt).toLocaleString('zh-CN')}`; }
    else { ico = 'arrows-clockwise'; text = sy.auto ? '自动同步已开启' : 'WebDAV 已开启'; title = '等待首次同步'; }
  } else if (sy.enabled && !configured) { pill.classList.add('is-off'); ico = 'cloud-slash'; text = '待配置 WebDAV'; title = '已开启同步但未填写连接信息'; }
  else { pill.classList.add('is-off'); title = '本机已自动保存；WebDAV 自动同步已关闭'; }
  pill.innerHTML = `${icon(ico, 17)}<span id="syncPillText">${esc(text)}</span>`;
  pill.title = title;
}

/* ── WebDAV incremental client ─────────────────────────────── */
function b64utf8(s) {
  const bytes = new TextEncoder().encode(s); let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
function davConfigured(cfg) { return !!(cfg && String(cfg.url || '').trim() && String(cfg.username || '').trim() && String(cfg.password || '').length); }
function davRootUrl(cfg) {
  const base = String(cfg.url || '').trim().replace(/\/+$/, '');
  const segs = String(cfg.remotePath || 'prompt-forge').replace(/\\/g, '/').split('/').filter(s => s && s !== '.' && s !== '..').map(encodeURIComponent);
  return `${base}/${segs.join('/')}/`;
}
function davWrapped(cfg, url) {
  const proxy = String(cfg.proxy || '').trim();
  if (!proxy) return url;
  const enc = encodeURIComponent(url);
  return proxy.includes('{url}') ? proxy.replace(/\{url\}/g, enc) : proxy + enc;
}
async function davRequest(cfg, method, url, opts = {}) {
  davReqCount++;
  const headers = Object.assign({Authorization: 'Basic ' + b64utf8(cfg.username + ':' + cfg.password)}, opts.headers || {});
  return fetch(davWrapped(cfg, url), {method, headers, body: opts.body == null ? undefined : opts.body, cache:'no-store', redirect:'follow'});
}
async function davHttpError(res, label) {
  let snippet = '';
  try { snippet = (await res.text()).replace(/\s+/g, ' ').trim().slice(0, 80); } catch (e) {}
  const hint = res.status === 401 ? '账号或应用密码不正确' : res.status === 403 ? '没有权限访问该目录' : res.status === 404 ? '路径不存在' : res.status === 409 ? '父目录不存在' : res.status === 507 ? '远端空间不足' : '';
  return new Error(`${label}失败（HTTP ${res.status}${hint ? ' · ' + hint : ''}${!hint && snippet ? ' · ' + snippet : ''}）`);
}
function davFriendlyError(err) {
  const raw = err && err.message ? err.message : String(err);
  if (/Failed to fetch|NetworkError|Load failed|fetch failed|network error/i.test(raw)) return '无法连接 WebDAV：请检查地址与网络，或服务端是否允许浏览器跨域（CORS）；可在同步设置中填写 CORS 代理前缀。';
  return raw.replace(/^Error:\s*/, '');
}
function davVersion(info) {
  if (!info) return '';
  if (info.etag) return info.etag;
  if (info.lastmod && (info.size || info.lastmod)) return `${info.lastmod}|${info.size || 0}`;
  return '';
}
function parseDavListing(xml, dirUrl) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('WebDAV 返回的目录 XML 无法解析');
  let nodes = [...doc.getElementsByTagNameNS('*', 'response')];
  if (!nodes.length) nodes = [...doc.getElementsByTagName('response')];
  const out = {};
  for (const node of nodes) {
    const hrefEl = node.getElementsByTagNameNS('*', 'href')[0] || node.getElementsByTagName('href')[0];
    if (!hrefEl) continue;
    const href = hrefEl.textContent.trim();
    let pathname = href;
    try { pathname = new URL(href, dirUrl).pathname; } catch (e) {}
    let decoded = pathname; try { decoded = decodeURIComponent(pathname); } catch (e) {}
    const clean = decoded.replace(/\/+$/, '');
    const name = clean.split('/').pop() || '';
    const isCollection = !!(node.getElementsByTagNameNS('*', 'collection')[0] || node.getElementsByTagName('collection')[0]) || /\/$/.test(href);
    if (isCollection || !name) continue;
    const etagEl = node.getElementsByTagNameNS('*', 'getetag')[0] || node.getElementsByTagName('getetag')[0];
    const modEl = node.getElementsByTagNameNS('*', 'getlastmodified')[0] || node.getElementsByTagName('getlastmodified')[0];
    const lenEl = node.getElementsByTagNameNS('*', 'getcontentlength')[0] || node.getElementsByTagName('getcontentlength')[0];
    out[name] = { etag: etagEl ? etagEl.textContent.trim() : '', lastmod: modEl ? modEl.textContent.trim() : '', size: lenEl ? (parseInt(lenEl.textContent.trim(), 10) || 0) : 0 };
  }
  return out;
}
async function davPropfind(cfg, dirUrl) {
  const res = await davRequest(cfg, 'PROPFIND', dirUrl, {
    headers:{Depth:'1', 'Content-Type':'application/xml; charset=utf-8'},
    body:'<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:getetag/><d:getlastmodified/><d:getcontentlength/><d:resourcetype/></d:prop></d:propfind>'
  });
  if (res.status === 404) return null;
  if (![200, 207].includes(res.status)) throw await davHttpError(res, '读取远端目录');
  return parseDavListing(await res.text(), dirUrl);
}
async function davEnsureDirs(cfg) {
  const root = davRootUrl(cfg), docs = root + 'docs/';
  let list = await davPropfind(cfg, docs);
  if (list) return {root, docs, list};
  let res = await davRequest(cfg, 'MKCOL', root);
  if (![200, 201, 301, 302, 405].includes(res.status)) throw await davHttpError(res, '创建远端根目录');
  list = await davPropfind(cfg, docs);
  if (list) return {root, docs, list};
  res = await davRequest(cfg, 'MKCOL', docs);
  if (![200, 201, 301, 302, 405].includes(res.status)) throw await davHttpError(res, '创建 docs 目录');
  return {root, docs, list:{}};
}
function archiveSyncPayload(a) {
  return {schema:'promptforge.archive.v1', id:a.id, name:a.name || a.title, title:a.title, systemPrompt:a.systemPrompt || '', blocks:(a.blocks || []).map(b => ({verb:b.verb, content:b.content})), updatedAt:a.updatedAt, rev:a.rev || 1, deleted:!!a.deleted};
}
function archiveFingerprint(a) {
  return JSON.stringify([a.title || '', a.name || '', a.systemPrompt || '', (a.blocks || []).map(b => [sanitizeVerbName(b.verb), sanitizeContent(b.content)]), a.deleted ? 1 : 0]);
}
function parseRemoteArchive(text, fallbackId) {
  let raw; try { raw = JSON.parse(text); } catch (e) { throw new Error('远端存档不是合法 JSON'); }
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.blocks)) throw new Error('远端存档缺少 blocks');
  const a = normalizeArchive(raw);
  if (!a) throw new Error('远端存档内容无效');
  a.id = fallbackId;
  return a;
}
function scheduleAutoSync() {
  clearTimeout(autoSyncTimer);
  const cfg = state.settings.sync;
  if (!cfg.enabled || !cfg.auto || !davConfigured(cfg) || syncing) return;
  autoSyncTimer = setTimeout(() => { if (!syncing) syncNow(false); }, 3200);
}
async function syncNow(manual = false) {
  if (syncing) { if (manual) toast('同步正在进行中，请稍候'); return; }
  const cfg = state.settings.sync;
  if (!cfg.enabled) { if (manual) { openSettings('dav'); toast('先开启 WebDAV 同步开关，再填写连接信息', 'error'); } return; }
  if (!davConfigured(cfg)) { if (manual) { openSettings('dav'); toast('请先填写 WebDAV 根地址、账号与应用密码', 'error'); } return; }
  syncing = true; delete cfg.lastError; updateSyncPill(); renderArchivePanel();
  const started = Date.now(), reqStart = davReqCount;
  const stats = {uploaded:0, downloaded:0, skipped:0, bytesUp:0, bytesDown:0};
  if (manual) toast('开始增量同步…');
  try {
    const dirs = await davEnsureDirs(cfg);
    const docsUrl = dirs.docs;
    let listing = dirs.list || {};
    const cache = cfg.cache && typeof cfg.cache === 'object' ? cfg.cache : (cfg.cache = {});
    const localById = new Map(state.archives.map(a => [a.id, a]));
    const remotePulled = new Set();
    const names = Object.keys(listing).filter(n => /^[a-zA-Z0-9_-]+\.json$/.test(n) && !n.startsWith('_'));

    // 1) pull only changed remote files
    for (const fname of names) {
      const rid = fname.replace(/\.json$/i, '');
      const info = listing[fname], c = cache[fname], rv = davVersion(info);
      const changed = !c || !rv || c.v !== rv;
      if (!changed) continue;
      const res = await davRequest(cfg, 'GET', docsUrl + encodeURIComponent(fname));
      if (res.status !== 200) throw await davHttpError(res, '下载 ' + fname);
      const text = await res.text(); stats.bytesDown += byteLen(text);
      let remote;
      try { remote = parseRemoteArchive(text, rid); }
      catch (e) { stats.skipped++; continue; }
      const local = localById.get(rid);
      if (!local || (remote.updatedAt || 0) > (local.updatedAt || 0)) {
        if (local) Object.assign(local, remote);
        else { state.archives.push(remote); localById.set(rid, remote); }
        remotePulled.add(rid); stats.downloaded++;
        // if remote was accepted, the cache fingerprint now matches local
        cache[fname] = {v:rv, fp:archiveFingerprint(remote)};
      } else {
        // local is same age or newer: mark cache as the remote we just read so the push step sees local dirty
        cache[fname] = {v:rv, fp:archiveFingerprint(remote)};
      }
    }

    // 2) push new / locally changed files only
    let needRelist = false;
    for (const a of [...state.archives]) {
      const fname = a.id + '.json';
      const info = listing[fname];
      const c = cache[fname];
      const fp = archiveFingerprint(a);
      const rv = info ? davVersion(info) : '';
      const localDirty = !c || c.fp !== fp;
      const remoteChanged = info ? (!c || !rv || c.v !== rv) : !!c;
      if (!localDirty && !remoteChanged) { stats.skipped++; continue; }
      if (info && !localDirty && remoteChanged) { stats.skipped++; continue; }
      const body = JSON.stringify(archiveSyncPayload(a));
      const bytes = byteLen(body);
      let headers = {'Content-Type':'application/json; charset=utf-8'};
      if (info) headers['If-Match'] = info.etag || '*'; else headers['If-None-Match'] = '*';
      let res = await davRequest(cfg, 'PUT', docsUrl + encodeURIComponent(fname), {headers, body});
      if (res.status === 412) {
        const g = await davRequest(cfg, 'GET', docsUrl + encodeURIComponent(fname));
        if (g.status === 200) {
          const rt = await g.text(); stats.bytesDown += byteLen(rt);
          try {
            const remote = parseRemoteArchive(rt, a.id);
            if ((remote.updatedAt || 0) > (a.updatedAt || 0)) {
              const idx = state.archives.findIndex(x => x.id === a.id);
              if (idx >= 0) state.archives[idx] = remote;
              localById.set(a.id, remote); remotePulled.add(a.id); stats.downloaded++;
              const ni = {etag:g.headers.get('ETag') || '', lastmod:g.headers.get('Last-Modified') || '', size:byteLen(rt)};
              cache[fname] = {v:davVersion(ni) || '', fp:archiveFingerprint(remote)};
              continue;
            }
            const newEtag = g.headers.get('ETag') || (remote ? '*' : '');
            const h2 = {'Content-Type':'application/json; charset=utf-8', 'If-Match':newEtag || '*'};
            res = await davRequest(cfg, 'PUT', docsUrl + encodeURIComponent(fname), {headers:h2, body});
            if (res.status === 412) { stats.skipped++; continue; }
          } catch (e) { /* fall through to status handling */ }
        }
      }
      if (![200, 201, 204].includes(res.status)) throw await davHttpError(res, '上传 ' + fname);
      stats.bytesUp += bytes; stats.uploaded++;
      const newEtag = res.headers.get('ETag') || '';
      if (newEtag) cache[fname] = {v:newEtag, fp};
      else { cache[fname] = {v:'', fp}; needRelist = true; }
    }

    // 3) refresh ETags once for servers whose PUT does not return ETag
    if (needRelist) {
      const fresh = await davPropfind(cfg, docsUrl);
      if (fresh) {
        for (const a of state.archives) {
          const fname = a.id + '.json';
          if (fresh[fname] && cache[fname] && !cache[fname].v) {
            cache[fname].v = davVersion(fresh[fname]) || '';
            if (cache[fname].fp === archiveFingerprint(a)) cache[fname].fp = archiveFingerprint(a);
          }
        }
      }
    }

    // 4) commit
    const now = Date.now();
    cfg.lastSyncAt = now; delete cfg.lastError;
    cfg.lastStats = Object.assign({}, stats, {requests: davReqCount - reqStart, durationMs: now - started, at: now});
    saveState();
    if (state.activeArchiveId && remotePulled.has(state.activeArchiveId)) {
      const a = state.archives.find(x => x.id === state.activeArchiveId);
      if (a && !a.deleted) state.doc = {title:a.title, systemPrompt:a.systemPrompt, blocks:deep(a.blocks), updatedAt:a.updatedAt};
      else if (a && a.deleted) state.activeArchiveId = null;
    }
    renderAll();
    toast(`同步完成：上传 ${stats.uploaded} · 下载 ${stats.downloaded} · 跳过 ${stats.skipped} · 正文 ${formatBytes(stats.bytesUp + stats.bytesDown)}`);
  } catch (err) {
    const msg = davFriendlyError(err);
    cfg.lastError = msg; saveState();
    toast(`同步失败：${msg}`, 'error');
  } finally {
    syncing = false; saveState();
    updateSyncPill(); renderArchivePanel();
  }
}

/* ── AI optimize ───────────────────────────────────────────── */
function isApiConfigured() {
  const a = state.settings.api;
  return !!(String(a.baseUrl || '').trim() && String(a.model || '').trim() && String(a.apiKey || '').trim());
}
function renderAiPanel() {
  if (!$('#panel-ai')) return;
  const a = state.settings.api, cfgText = $('#aiConfigText'), chip = $('#aiApiState');
  const configured = isApiConfigured();
  if (cfgText) cfgText.textContent = configured ? `${PROVIDER_PRESETS[a.provider]?.name || 'OpenAI 兼容'} · ${a.model}` : (a.baseUrl && a.model ? '已填写地址与模型，还缺 API Key' : '尚未配置模型 API');
  if (chip) {
    chip.textContent = configured ? '已配置' : '未配置';
    chip.classList.toggle('is-on', configured); chip.classList.toggle('is-warn', !configured);
  }
  const sel = state.settings.github.selected || [];
  const refBox = $('#aiRefSummary');
  if (refBox) refBox.innerHTML = sel.length
    ? sel.map(r => `<span class="ref-chip is-on">${icon('github-logo', 12)} ${esc(r.full_name)}${r.digestLoading ? ' · 抓取中…' : ''}</span>`).join('')
    : `<span class="ref-chip">未带入 GitHub 参考</span>`;
  const useGh = $('#aiUseGithub'); if (useGh) useGh.checked = state.settings.github.useInAi !== false;
  const btn = $('#aiOptimizeBtn');
  if (btn) {
    btn.disabled = aiState.busy;
    btn.classList.toggle('is-spinning', aiState.busy);
    btn.innerHTML = aiState.busy ? `${icon('circle-notch', 16)}正在优化并校验格式…` : `${icon('sparkle', 16)}用 AI 优化提示词`;
  }
  const dot = $('#aiTabDot'); if (dot) dot.classList.toggle('is-on', configured);
  renderAiResult();
}
function renderAiResult() {
  const el = $('#aiResult'); if (!el) return;
  const r = aiState.last;
  if (!r) { el.className = 'ai-result'; el.innerHTML = ''; return; }
  if (r.ok) {
    el.className = 'ai-result is-visible';
    el.innerHTML = `<b>${icon('check-circle', 15)} ${esc(r.title || '已应用 AI 优化')}</b>
      ${r.detail ? `<div>${esc(r.detail)}</div>` : ''}
      ${Array.isArray(r.lines) && r.lines.length ? `<ul>${r.lines.map(x => `<li>${icon('check-circle', 14)}<span>${esc(x)}</span></li>`).join('')}</ul>` : ''}
      <div class="ai-result-foot"><span>${esc(r.foot || '结构校验通过，原文可随时恢复。')}</span>${aiState.backup ? `<button type="button" class="text-btn" id="aiUndoBtn">撤销这次优化</button>` : ''}</div>`;
  } else {
    el.className = 'ai-result is-visible is-error';
    el.innerHTML = `<b>${icon('warning-circle', 15)} ${esc(r.title || '优化未应用')}</b><div>${esc(r.detail || '模型返回不符合格式契约，已保留原文。')}</div>`;
  }
}
function buildAiMessages(payload, selected) {
  const sys = String(state.settings.api.systemPrompt || '').trim() || DEFAULT_AI_SYSTEM;
  let ref = '';
  if (selected.length) {
    ref = '\n\n以下是来自 GitHub 的优秀开源仓库参考。只借鉴它们组织提示词、做校验或做同步的架构思路，不要照抄，更不得改变输出 JSON 契约：\n' +
      selected.slice(0, MAX_REFS).map((r, i) => `[${i + 1}] ${r.full_name}\n${String(r.digest || r.description || '').slice(0, 1100)}`).join('\n\n');
  }
  return [
    {role:'system', content: sys + ref},
    {role:'user', content:'请优化以下提示词，仅返回 JSON：\n' + JSON.stringify(payload, null, 2)}
  ];
}
async function callChatApi(api, messages) {
  const base = String(api.baseUrl || '').trim().replace(/\/+$/, '');
  const url = base + '/chat/completions';
  let res;
  try {
    res = await fetch(url, {
      method:'POST',
      headers:{'Content-Type':'application/json', Authorization:'Bearer ' + String(api.apiKey || '').trim()},
      body:JSON.stringify({model:String(api.model || '').trim(), temperature:0.2, stream:false, messages})
    });
  } catch (e) {
    throw new Error('请求没有到达模型服务：请检查 Base URL、网络，或服务端是否允许浏览器跨域（CORS）');
  }
  const text = await res.text();
  let data = null; try { data = JSON.parse(text); } catch (e) {}
  if (!res.ok) {
    let detail = data && data.error ? (typeof data.error === 'string' ? data.error : (data.error.message || '')) : '';
    if (!detail) detail = text.replace(/\s+/g, ' ').trim().slice(0, 120);
    throw new Error(`模型接口返回 HTTP ${res.status}${detail ? '：' + detail : ''}`);
  }
  if (!data) throw new Error('模型接口返回了非 JSON 响应');
  if (data.error) throw new Error(typeof data.error === 'string' ? data.error : (data.error.message || '模型接口返回错误'));
  const choice = data.choices && data.choices[0];
  let content = choice && choice.message ? choice.message.content : (choice ? choice.text : '');
  if (Array.isArray(content)) content = content.map(p => (typeof p === 'string' ? p : (p && (p.text || p.content)) || '')).join('');
  if (typeof content !== 'string' || !content.trim()) throw new Error('模型没有返回可读内容');
  return content;
}
function parseAiResponse(raw) {
  let text = String(raw || '').trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i); if (fence) text = fence[1].trim();
  let obj;
  try { obj = JSON.parse(text); }
  catch (e) {
    const a = text.indexOf('{'), b = text.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('模型没有返回 JSON 对象');
    try { obj = JSON.parse(text.slice(a, b + 1)); } catch (e2) { throw new Error('模型返回的 JSON 无法解析'); }
  }
  if (!obj || !Array.isArray(obj.blocks)) throw new Error('模型返回的 JSON 缺少 blocks 数组');
  const blocks = [];
  for (let i = 0; i < obj.blocks.length; i++) {
    const b = obj.blocks[i];
    if (!b || typeof b !== 'object') throw new Error(`第 ${i + 1} 条不是对象`);
    const verb = sanitizeVerbName(b.verb), content = sanitizeContent(b.content);
    if (!verb || !content) throw new Error(`第 ${i + 1} 条缺少动词或内容`);
    if (String(b.content || '').length > 400) throw new Error(`第 ${i + 1} 条内容过长，可能偏离原意`);
    blocks.push({id:uid(), verb, content});
  }
  if (!blocks.length) throw new Error('优化结果没有任何有效子句');
  const sys = (typeof obj.systemPrompt === 'string' && obj.systemPrompt.trim()) ? obj.systemPrompt.trim().slice(0, 1200) : state.doc.systemPrompt;
  return {systemPrompt:sys, blocks};
}
async function runAiOptimize() {
  if (aiState.busy) return;
  const payload = makePayloadFromDoc(state.doc);
  if (!payload.blocks.length) { toast('先补充至少一条完整的子句，再让 AI 优化', 'error'); return; }
  if (!isApiConfigured()) { openSettings('api'); toast('先配置模型 API Key、Base URL 与模型名称', 'error'); return; }
  aiState.busy = true; aiState.last = null; renderAiPanel();
  try {
    const useGh = state.settings.github.useInAi !== false;
    const selected = useGh ? (state.settings.github.selected || []).slice(0, MAX_REFS) : [];
    const messages = buildAiMessages(payload, selected);
    const content = await callChatApi(state.settings.api, messages);
    const parsed = parseAiResponse(content);
    aiState.backup = {systemPrompt: state.doc.systemPrompt, blocks: deep(state.doc.blocks)};
    state.doc.systemPrompt = parsed.systemPrompt;
    const merged = []; let oi = 0;
    for (const old of state.doc.blocks) {
      if (isDivider(old)) { merged.push(deep(old)); continue; }
      if (oi < parsed.blocks.length) merged.push(parsed.blocks[oi++]);
      else merged.push(deep(old));
    }
    while (oi < parsed.blocks.length) merged.push(parsed.blocks[oi++]);
    state.doc.blocks = merged;
    aiState.last = {
      ok:true, title:'已应用 AI 优化',
      detail:`重写为 ${parsed.blocks.length} 条子句；每条都通过「动作动词：补充内容;」结构与空值校验，系统提示词${parsed.systemPrompt === aiState.backup.systemPrompt ? '保持原样' : '已轻度整理'}。`,
      lines: [`动词与分号位未变，仅更新补充内容`, selected.length ? `已带入 ${selected.length} 个 GitHub 参考仓库` : '未带入 GitHub 参考'],
      foot:'如不满意，可撤销恢复优化前的内容。'
    };
    onDocEdited(); renderAll(); switchTab('ai');
    toast('AI 优化完成：句式结构校验通过');
  } catch (err) {
    aiState.last = {ok:false, title:'优化未应用，原文保持不变', detail:`${err.message || err}。本次没有改动任何子句或系统提示词。`};
    renderAiResult();
    toast('AI 优化未应用：原文已保留', 'error');
  } finally {
    aiState.busy = false; renderAiPanel();
  }
}
function undoAi() {
  if (!aiState.backup) return;
  state.doc.systemPrompt = aiState.backup.systemPrompt;
  state.doc.blocks = deep(aiState.backup.blocks);
  aiState.backup = null;
  aiState.last = {ok:true, title:'已撤销 AI 优化', detail:'系统提示词与子句已恢复到本次优化前的内容。', foot:'可以再次运行优化，或继续手动编辑。'};
  onDocEdited(); renderAll(); switchTab('ai');
  toast('已撤销，恢复到优化前的内容');
}

/* ── GitHub search & context ───────────────────────────────── */
function cleanReadmeDigest(text, fullName) {
  let t = String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s*/gm, ' ')
    .replace(/[`*_~]/g, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ').trim();
  if (!t) return `${fullName}：开源仓库（README 没有可提取的文本）`;
  return `README 摘要：${t.slice(0, 1400)}${t.length > 1400 ? '…' : ''}`;
}
function renderGithubPanel() {
  const listEl = $('#githubList'), metaEl = $('#githubMeta'), selEl = $('#githubSelected');
  if (!listEl) return;
  const selected = state.settings.github.selected || [];
  if (selEl) {
    selEl.innerHTML = selected.length ? selected.map(r => `<span class="gh-sel-chip"><span>${esc(r.full_name)}</span><button type="button" data-gh-remove="${esc(r.full_name)}" aria-label="移除 ${esc(r.full_name)}">${icon('x', 12)}</button></span>`).join('') : '';
  }
  if (metaEl) {
    if (ghState.loading) metaEl.textContent = '正在向 GitHub 检索…';
    else if (ghState.source === 'live') metaEl.textContent = `实时检索 · ${ghState.results.length} 个结果 · ${formatRelativeTime(state.settings.github.cacheAt || Date.now())} · GitHub Search API`;
    else if (ghState.source === 'cache') metaEl.textContent = `缓存结果 · ${ghState.results.length} 个 · ${formatRelativeTime(state.settings.github.cacheAt)} · GitHub Search API`;
    else metaEl.textContent = `精选参考 · 已校验架构摘要${ghState.error ? ' · ' + ghState.error : ''}`;
  }
  if (ghState.loading && !ghState.results.length) {
    listEl.innerHTML = `<div class="gh-empty">正在向 GitHub 检索优秀开源仓库…</div>`; return;
  }
  const res = ghState.results || [];
  if (!res.length) {
    listEl.innerHTML = `<div class="gh-empty">没有检索到匹配的仓库。换个更短的关键词，例如 <b>prompt engineering</b>，或点上面的推荐词。</div>`; return;
  }
  listEl.innerHTML = res.map(r => {
    const sel = selected.find(s => s.full_name === r.full_name);
    const stars = (typeof r.stargazers_count === 'number') ? `<span>${icon('star', 12)} ${formatStars(r.stargazers_count)}</span>` : '';
    const lang = r.language ? `<span><i class="lang-dot" aria-hidden="true"></i>${esc(r.language)}</span>` : '';
    const badge = (ghState.source === 'curated' || r.source === 'curated') ? '精选参考' : 'GitHub';
    return `<div class="gh-item">
      <div class="gh-top"><a class="gh-name" href="${esc(r.html_url || ('https://github.com/' + r.full_name))}" target="_blank" rel="noopener noreferrer">${esc(r.full_name)}</a><span class="gh-badge ${badge === 'GitHub' ? 'live' : ''}">${badge}</span></div>
      <p class="gh-desc">${esc(r.description || '暂无仓库描述')}</p>
      <div class="gh-low">
        <div class="gh-tags">${lang}${stars}</div>
        <button type="button" class="gh-toggle ${sel ? 'is-on' : ''}" data-gh-toggle="${esc(r.full_name)}">${sel ? icon('check', 13) + (sel.digestLoading ? '抓取中…' : '已带入') : icon('plus', 13) + '带入上下文'}</button>
      </div>
    </div>`;
  }).join('');
}
function setGithubInput(q) { const el = $('#githubQuery'); if (el) el.value = q || ''; }
async function runGithubSearch(query, opts = {}) {
  query = String(query || '').trim(); if (!query || ghState.loading) return;
  ghState.loading = true; ghState.error = ''; renderGithubPanel();
  try {
    const headers = {'Accept':'application/vnd.github+json', 'X-GitHub-Api-Version':'2022-11-28'};
    const token = String(state.settings.github.token || '').trim();
    if (token) headers.Authorization = 'Bearer ' + token;
    const url = 'https://api.github.com/search/repositories?q=' + encodeURIComponent(query) + '&sort=stars&order=desc&per_page=6';
    let res;
    try { res = await fetch(url, {headers}); }
    catch (e) { throw new Error('无法连接 GitHub（网络或跨域）'); }
    if (!res.ok) {
      if (res.status === 401) throw new Error('GitHub Token 无效');
      if (res.status === 403 || res.status === 429) throw new Error('触发 GitHub 匿名限流，稍后再试或填写 Token');
      throw new Error('GitHub 返回 HTTP ' + res.status);
    }
    const data = await res.json();
    const items = (data.items || []).slice(0, 6).map(it => normalizeRepo({
      full_name: it.full_name, html_url: it.html_url, description: it.description || '',
      language: it.language, stargazers_count: it.stargazers_count, topics: it.topics, source:'live'
    }));
    if (!items.length) throw new Error('没有匹配的仓库');
    ghState.results = items; ghState.source = 'live'; ghState.lastQuery = query; ghState.error = '';
    state.settings.github.cache = deep(items).map(r => { delete r.digest; return r; });
    state.settings.github.cacheAt = Date.now(); state.settings.github.query = query;
    saveState(); setGithubInput(query);
    renderGithubPanel(); renderAiPanel();
  } catch (err) {
    ghState.error = `实时检索未完成：${err.message || err}`;
    if (!ghState.results || !ghState.results.length) { ghState.results = CURATED_REPOS.slice(); ghState.source = 'curated'; }
    renderGithubPanel();
    if (!opts.auto) toast(`GitHub 检索未完成：${err.message || err}`, 'error');
  } finally {
    ghState.loading = false; renderGithubPanel();
  }
}
function maybeAutoGithub() {
  const g = state.settings.github;
  if (!g.auto) return;
  const fresh = g.cacheAt && (Date.now() - g.cacheAt < 12 * 3600 * 1000);
  if (fresh && Array.isArray(g.cache) && g.cache.length) return;
  if (navigator.onLine === false) return;
  const q = ($('#githubQuery') && $('#githubQuery').value.trim()) || DEFAULT_GH_QUERY;
  runGithubSearch(q, {auto:true});
}
async function toggleGithubRepo(fullName) {
  const g = state.settings.github, selected = g.selected || (g.selected = []);
  const idx = selected.findIndex(r => r.full_name === fullName);
  if (idx >= 0) {
    selected.splice(idx, 1); saveState(); renderGithubPanel(); renderAiPanel(); toast(`已移除参考 ${fullName}`);
    return;
  }
  if (selected.length >= MAX_REFS) { toast(`最多带入 ${MAX_REFS} 个参考仓库，请先移除一个`, 'error'); return; }
  const repo = (ghState.results || []).find(r => r.full_name === fullName) || CURATED_REPOS.find(r => r.full_name === fullName);
  if (!repo) return;
  const entry = {
    full_name: repo.full_name, html_url: repo.html_url || ('https://github.com/' + repo.full_name),
    description: repo.description || '', language: repo.language || '', stargazers_count: repo.stargazers_count ?? null,
    digest: repo.digest || '', digestLoading: !repo.digest, source: repo.source || 'live'
  };
  selected.push(entry); saveState(); renderGithubPanel(); renderAiPanel();
  if (entry.digest) { toast(`已带入 ${fullName} 的参考摘要`); return; }
  try {
    const headers = {'Accept':'application/vnd.github.raw+json'};
    const token = String(g.token || '').trim(); if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch('https://api.github.com/repos/' + fullName + '/readme', {headers});
    if (!res.ok) throw new Error('README HTTP ' + res.status);
    entry.digest = cleanReadmeDigest(await res.text(), fullName);
    toast(`已抓取 ${fullName} 的 README 摘要并带入上下文`);
  } catch (err) {
    entry.digest = `${fullName}：${entry.description || '开源仓库'}（README 未能抓取，已使用仓库描述作为上下文）`;
    toast('README 抓取失败，已退回使用仓库描述', 'error');
  } finally {
    entry.digestLoading = false; saveState(); renderGithubPanel(); renderAiPanel();
  }
}

/* ── tabs / settings modal ─────────────────────────────────── */
function switchTab(tab) {
  if (!['output','ai','archive','github'].includes(tab)) tab = 'output';
  ui.tab = tab;
  $$('.pipe-tab').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
  $$('.tab-panel').forEach(p => { const on = p.dataset.panel === tab; p.classList.toggle('is-active', on); p.hidden = !on; });
  if (tab === 'ai') renderAiPanel();
  if (tab === 'archive') renderArchivePanel();
  if (tab === 'github') {
    if (!$('#githubQuery').value.trim()) setGithubInput(state.settings.github.query || DEFAULT_GH_QUERY);
    renderGithubPanel();
  }
}
function setModalTab(tab) {
  if (!['prompt','api','dav','github'].includes(tab)) tab = 'prompt';
  ui.settingsTab = tab;
  $$('.modal-tab').forEach(b => { const on = b.dataset.settingsTab === tab; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
  $$('.settings-pane').forEach(p => { p.hidden = p.dataset.settingsPane !== tab; });
  const testResult = $('#davTestResult'); if (testResult) { testResult.className = 'dav-test-result'; testResult.textContent = ''; }
}
function populateSettings() {
  const s = state.settings;
  $('#setApiProvider').value = s.api.provider;
  $('#setApiBase').value = s.api.baseUrl; $('#setApiModel').value = s.api.model; $('#setApiKey').value = s.api.apiKey;
  const sp = $('#setSysPrompt'); if (sp) sp.value = state.doc.systemPrompt || '';
  const spc = $('#setSysCount'); if (spc) spc.textContent = `${(state.doc.systemPrompt || '').length} / 1200`;
  const aip = $('#setAiSysPrompt'); if (aip) aip.value = String(s.api.systemPrompt || '').trim() || DEFAULT_AI_SYSTEM;
  $('#setDavEnabled').checked = !!s.sync.enabled; $('#setDavAuto').checked = s.sync.auto !== false;
  $('#setDavUrl').value = s.sync.url; $('#setDavUser').value = s.sync.username; $('#setDavPass').value = s.sync.password;
  $('#setDavPath').value = s.sync.remotePath; $('#setDavProxy').value = s.sync.proxy || '';
  $('#setGithubToken').value = s.github.token || ''; $('#setGithubAuto').checked = s.github.auto !== false;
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
  const provider = $('#setApiProvider').value;
  const base = $('#setApiBase').value.trim().replace(/\/+$/, ''), model = $('#setApiModel').value.trim(), key = $('#setApiKey').value.trim();
  const enabled = $('#setDavEnabled').checked, auto = $('#setDavAuto').checked;
  const url = $('#setDavUrl').value.trim(), user = $('#setDavUser').value.trim(), pass = $('#setDavPass').value;
  const remotePath = $('#setDavPath').value.trim().replace(/\\/g, '/').split('/').filter(s => s && s !== '.' && s !== '..').join('/') || 'prompt-forge';
  const proxy = $('#setDavProxy').value.trim();
  const token = $('#setGithubToken').value.trim(), ghAuto = $('#setGithubAuto').checked;
  const sysPrompt = ($('#setSysPrompt') ? $('#setSysPrompt').value : state.doc.systemPrompt || '').slice(0, 1200);
  const aiRaw = $('#setAiSysPrompt') ? $('#setAiSysPrompt').value.trim() : '';
  const aiSysPrompt = (!aiRaw || aiRaw === DEFAULT_AI_SYSTEM.trim()) ? '' : aiRaw.slice(0, 6000);
  return {provider, base, model, key, enabled, auto, url, user, pass, remotePath, proxy, token, ghAuto, sysPrompt, aiSysPrompt};
}
function saveSettingsFromForm() {
  const f = readSettingsForm();
  if (f.base && !/^https?:\/\//i.test(f.base)) { toast('Base URL 需要以 http:// 或 https:// 开头', 'error'); setModalTab('api'); $('#setApiBase').focus(); return; }
  if (f.enabled && !/^https?:\/\//i.test(f.url)) { toast('开启 WebDAV 同步前，需要填写以 http(s):// 开头的根地址', 'error'); setModalTab('dav'); $('#setDavUrl').focus(); return; }
  const s = state.settings;
  s.api = {provider:f.provider, baseUrl:f.base || PROVIDER_PRESETS[f.provider]?.baseUrl || '', model:f.model, apiKey:f.key, systemPrompt:f.aiSysPrompt};
  const sysChanged = f.sysPrompt !== state.doc.systemPrompt;
  if (sysChanged) {
    state.doc.systemPrompt = f.sysPrompt; state.doc.updatedAt = Date.now();
    if (state.activeArchiveId) ensureActiveArchiveSnapshot();
  }
  const wasEnabled = s.sync.enabled, wasConfigured = davConfigured(s.sync);
  s.sync.provider = undefined;
  s.sync.enabled = f.enabled; s.sync.auto = f.auto; s.sync.url = f.url; s.sync.username = f.user; s.sync.password = f.pass;
  s.sync.remotePath = f.remotePath; s.sync.proxy = f.proxy;
  s.github.token = f.token; s.github.auto = f.ghAuto;
  saveState(); closeSettings(); renderAiPanel(); renderArchivePanel(); updateOutputs(); updateSyncPill();
  if (sysChanged) scheduleAutoSync();
  toast('设置已保存');
  if (s.sync.enabled && !wasEnabled && davConfigured(s.sync)) {
    if (s.sync.auto) { toast('WebDAV 已开启，稍后自动做一次增量同步'); scheduleAutoSync(); }
    else toast('WebDAV 已开启，可点“立即同步”手动同步');
  }
}
async function testDavConnection() {
  const f = readSettingsForm();
  const out = $('#davTestResult'); const btn = $('#davTestBtn');
  const show = (cls, text) => { out.className = 'dav-test-result is-visible ' + cls; out.textContent = text; };
  if (!/^https?:\/\//i.test(f.url)) { show('is-err', '请先填写以 http(s):// 开头的 WebDAV 根地址。'); return; }
  if (!f.user || !f.pass) { show('is-err', '请填写账号与应用密码（不少服务需要“应用密码”而不是登录密码）。'); return; }
  const cfg = {url:f.url, username:f.user, password:f.pass, remotePath:f.remotePath, proxy:f.proxy};
  btn.disabled = true; btn.innerHTML = icon('circle-notch', 15) + '正在连接…'; show('', '正在执行 PROPFIND 并确认远端目录…');
  try {
    const dirs = await davEnsureDirs(cfg);
    const n = Object.keys(dirs.list || {}).filter(x => /^[a-zA-Z0-9_-]+\.json$/.test(x)).length;
    show('is-ok', `连接成功：远端目录可用（${davRootUrl(cfg)}docs/），发现 ${n} 个存档文件。保存设置后即可同步。`);
  } catch (err) {
    show('is-err', '连接失败：' + davFriendlyError(err));
  } finally {
    btn.disabled = false; btn.innerHTML = icon('plugs', 15) + '用当前填写内容测试连接';
  }
}

/* ── GitHub / custom form helpers ──────────────────────────── */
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
  $('#syncPill').addEventListener('click', () => {
    switchTab('archive');
    const target = $('#panel-archive');
    (target || $('#studio')).scrollIntoView({behavior:'smooth', block:'center'});
    if (!state.settings.sync.enabled && state.settings.sync.url === '') openSettings('dav');
  });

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

  // AI
  $('#aiConfigBtn').addEventListener('click', () => openSettings('api'));
  $('#aiOptimizeBtn').addEventListener('click', runAiOptimize);
  $('#aiUseGithub').addEventListener('change', e => { state.settings.github.useInAi = !!e.target.checked; saveState(); renderAiPanel(); });
  $('#aiResult').addEventListener('click', e => { if (e.target.closest('#aiUndoBtn')) undoAi(); });

  // archive & sync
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
  $('#davEnableToggle').addEventListener('change', e => {
    state.settings.sync.enabled = !!e.target.checked;
    if (state.settings.sync.enabled) delete state.settings.sync.lastError;
    saveState(); updateSyncPill(); renderArchivePanel();
    if (state.settings.sync.enabled) {
      if (!davConfigured(state.settings.sync)) { toast('WebDAV 已开启：去“同步设置”填写地址、账号与应用密码'); openSettings('dav'); }
      else if (state.settings.sync.auto) { scheduleAutoSync(); toast('WebDAV 已开启，将自动做增量同步'); }
      else toast('WebDAV 已开启，可点“立即同步”手动同步');
    } else {
      clearTimeout(autoSyncTimer); toast('WebDAV 同步已关闭，本机保存不受影响');
    }
  });
  $('#davSyncBtn').addEventListener('click', () => syncNow(true));
  $('#davSettingsBtn').addEventListener('click', () => openSettings('dav'));

  // GitHub
  $('#githubSearchForm').addEventListener('submit', e => {
    e.preventDefault();
    const q = $('#githubQuery').value.trim();
    if (!q) { toast('输入一个检索词，或点下面的推荐词', 'error'); $('#githubQuery').focus(); return; }
    runGithubSearch(q);
  });
  $('#githubPresets').addEventListener('click', e => {
    const b = e.target.closest('[data-gh-query]'); if (!b) return;
    setGithubInput(b.dataset.ghQuery); runGithubSearch(b.dataset.ghQuery);
  });
  $('#githubRefresh').addEventListener('click', () => {
    const q = $('#githubQuery').value.trim() || state.settings.github.query || DEFAULT_GH_QUERY;
    setGithubInput(q); runGithubSearch(q);
  });
  $('#githubList').addEventListener('click', e => {
    const b = e.target.closest('[data-gh-toggle]'); if (!b) return;
    toggleGithubRepo(b.dataset.ghToggle);
  });
  $('#githubSelected').addEventListener('click', e => {
    const b = e.target.closest('[data-gh-remove]'); if (!b) return;
    toggleGithubRepo(b.dataset.ghRemove);
  });

  // desktop user backup folder
  if (DESKTOP) {
    $('#userRefreshBtn')?.addEventListener('click', () => refreshUserBackups());
    $('#userRestoreBtn')?.addEventListener('click', restoreUserBackups);
  }

  // modal
  $('#closeSettings').addEventListener('click', closeSettings);
  $('#cancelSettings').addEventListener('click', closeSettings);
  $('#settingsModal').addEventListener('click', e => { if (e.target === $('#settingsModal')) closeSettings(); });
  $$('.modal-tab').forEach(b => b.addEventListener('click', () => setModalTab(b.dataset.settingsTab)));
  $('#setSysPrompt').addEventListener('input', e => { const c = $('#setSysCount'); if (c) c.textContent = `${e.target.value.length} / 1200`; });
  $('#setSysReset').addEventListener('click', () => { const ta = $('#setSysPrompt'); ta.value = DEFAULT_SYSTEM; const c = $('#setSysCount'); if (c) c.textContent = `${DEFAULT_SYSTEM.length} / 1200`; ta.focus(); });
  $('#setAiSysReset').addEventListener('click', () => { const ta = $('#setAiSysPrompt'); ta.value = DEFAULT_AI_SYSTEM; ta.focus(); });
  $('#setApiProvider').addEventListener('change', e => {
    const preset = PROVIDER_PRESETS[e.target.value];
    if (preset && e.target.value !== 'custom') { $('#setApiBase').value = preset.baseUrl; $('#setApiModel').value = preset.model; }
  });
  $('#davTestBtn').addEventListener('click', testDavConnection);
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
  renderAiPanel();
  renderArchivePanel();
  renderGithubPanel();
  updateSyncPill();
  updateDraftState(true);
}
function init() {
  state = loadState();
  const g = state.settings.github;
  if (Array.isArray(g.cache) && g.cache.length) {
    ghState.results = g.cache.map(normalizeRepo).map(r => ({...r, source:'live'}));
    ghState.source = 'cache';
    ghState.lastQuery = g.query || DEFAULT_GH_QUERY;
    setGithubInput(ghState.lastQuery);
  } else {
    ghState.results = CURATED_REPOS.slice(); ghState.source = 'curated';
    setGithubInput(g.query || DEFAULT_GH_QUERY);
  }
  hydrateIcons();
  bindEvents();
  renderAll();
  if (DESKTOP) refreshUserBackups();
  setTimeout(maybeAutoGithub, 1000);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

})();