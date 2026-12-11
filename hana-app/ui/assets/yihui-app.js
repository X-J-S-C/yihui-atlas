import { hana } from './sdk.js';
import { renderVisual, mountVisual, hasLiveDemo, getLiveDemoCount, escapeHtml } from './yihui-visuals.js';

const state = {
  categories: [],
  terms: [],
  favorites: new Set(),
  selected: new Set(),
  activeCategory: 'all',
  query: '',
  detailSlug: null,
  detailVisualMode: 'ref',
  lastSyncedAt: null,
  loading: true,
  syncing: false,
  addModalOpen: false,
};

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2200);
}

function getRefImgUrl(term) {
  if (!term?.ref?.src) return null;
  return `./assets/refs/${term.slug}.webp`;
}

function applyThemeFromSnapshot(snap) {
  if (!snap) return;
  const isDark =
    snap.appearance === 'dark' ||
    (typeof snap.theme === 'string' && /dark|night|obsidian|noir/i.test(snap.theme));
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
}

function applyPayload(payload) {
  if (!payload) return;
  if (Array.isArray(payload.categories)) state.categories = payload.categories;
  if (Array.isArray(payload.terms)) state.terms = payload.terms;
  if (Array.isArray(payload.favorites)) state.favorites = new Set(payload.favorites);
  if (payload.lastSyncedAt !== undefined) state.lastSyncedAt = payload.lastSyncedAt;
  state.loading = false;
  renderAll();
}

function filterByQuery(list) {
  const q = state.query.trim().toLowerCase();
  if (!q) return list;
  const tokens = q.split(/\s+/).filter(Boolean);
  return list.filter((t) => {
    const hay = [
      t.zh || '',
      t.en || '',
      t.slug || '',
      ...(t.aliases || []),
      ...(t.tags || []),
      t.plain || '',
      t.definition || '',
      t.scene || '',
      t.when || '',
    ]
      .join(' ')
      .toLowerCase();
    return tokens.every((tok) => hay.includes(tok));
  });
}

function getCategoryMeta(catId) {
  const found = state.categories.find((c) => c.id === catId);
  if (found) {
    const m = found.label.match(/^(\d+)\s*(.*)$/);
    return {
      id: found.id,
      num: m ? m[1] : '',
      zh: m ? m[2] : found.label,
      en: found.en || '',
    };
  }
  return { id: catId, num: '', zh: catId, en: '' };
}

function renderSidebar() {
  const sidebar = document.getElementById('sidebar');
  const mobile = document.getElementById('mobile-cats');
  const favBtn = document.getElementById('fav-top-btn');
  if (favBtn) favBtn.textContent = `${state.favorites.size > 0 ? '★' : '☆'} ${state.favorites.size}`;

  const counts = {};
  for (const t of state.terms) counts[t.category] = (counts[t.category] || 0) + 1;
  const visibleCats = state.categories.filter((c) => c.id !== 'custom' || (counts.custom || 0) > 0);

  if (sidebar) {
    sidebar.innerHTML = [
      `<button class="nav-item ${state.activeCategory === 'all' ? 'active' : ''}" data-cat="all">
        <span>全部</span><span class="nav-count">${state.terms.length}</span>
      </button>`,
      ...visibleCats.map((c) => {
        const m = getCategoryMeta(c.id);
        return `<button class="nav-item ${state.activeCategory === c.id ? 'active' : ''}" data-cat="${escapeHtml(c.id)}">
          <span>${escapeHtml(m.zh)}</span><span class="nav-count">${counts[c.id] || 0}</span>
        </button>`;
      }),
      `<div class="nav-divider"></div>`,
      `<button class="nav-item ${state.activeCategory === 'saved' ? 'active' : ''}" data-cat="saved">
        <span>收藏</span><span class="nav-count">${state.favorites.size}</span>
      </button>`,
    ].join('');
  }

  if (mobile) {
    const chips = [
      { id: 'all', label: `全部 ${state.terms.length}` },
      ...visibleCats.map((c) => {
        const m = getCategoryMeta(c.id);
        return { id: c.id, label: `${m.zh} ${counts[c.id] || 0}` };
      }),
      { id: 'saved', label: `★ 收藏 ${state.favorites.size}` },
    ];
    mobile.innerHTML = chips
      .map(
        (c) =>
          `<button class="mobile-chip ${state.activeCategory === c.id ? 'active' : ''}" data-cat="${escapeHtml(c.id)}">${escapeHtml(c.label)}</button>`
      )
      .join('');
  }
}

function renderCardHtml(t) {
  const isFav = state.favorites.has(t.slug);
  const isSel = state.selected.has(t.slug);
  const imgUrl = getRefImgUrl(t);
  const fitCover = t.ref?.fit === 'cover';
  const sceneText = t.scene || t.when || t.plain || '';

  return `<article class="term-card ${isSel ? 'selected' : ''}" data-slug="${escapeHtml(t.slug)}">
    <div class="card-frame ${fitCover ? 'fit-cover' : ''}">
      ${
        imgUrl
          ? `<img class="card-img" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(t.zh)}" loading="lazy" decoding="async" data-fallback="1" />
             <div class="card-fallback" style="display:none">${renderVisual(t)}</div>`
          : `<div class="card-fallback">${renderVisual(t)}</div>`
      }
      <div class="frame-actions ${isFav || isSel ? 'has-active' : ''}">
        <button class="float-btn fav ${isFav ? 'active' : ''}" data-action="fav" data-slug="${escapeHtml(t.slug)}" title="收藏">${isFav ? '★' : '☆'}</button>
        <button class="float-btn sel ${isSel ? 'active' : ''}" data-action="select" data-slug="${escapeHtml(t.slug)}" title="加入选词篮">${isSel ? '✓' : '+'}</button>
      </div>
    </div>
    <div class="card-text">
      <h3 class="term-zh">${escapeHtml(t.zh)}</h3>
      <div class="term-en">${escapeHtml(t.en || '')}</div>
      <p class="term-scene">${escapeHtml(sceneText)}</p>
    </div>
  </article>`;
}

let activeCardCleanups = [];
let activeDrawerCleanup = null;

function cleanupCardVisuals() {
  for (const fn of activeCardCleanups) {
    try { fn(); } catch {}
  }
  activeCardCleanups = [];
}

function cleanupDrawerVisual() {
  if (activeDrawerCleanup) {
    try { activeDrawerCleanup(); } catch {}
    activeDrawerCleanup = null;
  }
}

function renderContent() {
  const container = document.getElementById('content');
  if (!container) return;
  cleanupCardVisuals();

  if (state.loading) {
    container.innerHTML = `<div class="empty-state">正在载入词库…</div>`;
    return;
  }

  let sections = [];
  if (state.activeCategory === 'saved') {
    const items = filterByQuery(state.terms.filter((t) => state.favorites.has(t.slug)));
    sections = [{ num: '★', zh: '收藏词条', en: 'Saved', items }];
  } else if (state.activeCategory !== 'all') {
    const m = getCategoryMeta(state.activeCategory);
    const items = filterByQuery(state.terms.filter((t) => t.category === state.activeCategory));
    sections = [{ num: m.num, zh: m.zh, en: m.en, items }];
  } else {
    for (const c of state.categories) {
      const items = filterByQuery(state.terms.filter((t) => t.category === c.id));
      if (items.length === 0) continue;
      const m = getCategoryMeta(c.id);
      sections.push({ num: m.num, zh: m.zh, en: m.en, items });
    }
  }

  const totalShown = sections.reduce((sum, s) => sum + s.items.length, 0);
  if (totalShown === 0) {
    container.innerHTML = `<div class="empty-state">没有匹配的词条，试试换个大白话或点击右上角「+ 新增词条」~</div>`;
    return;
  }

  const showMasthead = state.activeCategory === 'all' && !state.query.trim();
  const realImgCount = state.terms.filter((t) => getRefImgUrl(t)).length;
  const mastheadHtml = showMasthead
    ? `<header class="masthead">
        <div>
          <div class="mast-kicker">意会图鉴 · YIHUI ATLAS · 写给 AI 的画面词典</div>
          <h2 class="mast-title">只可意会，<br>现在也能<em>言传</em>。</h2><span class="mast-seal">意</span>
          <p class="mast-sub">${state.terms.length} 个精选专业词 · ${realImgCount} 张真实参考图 · ${getLiveDemoCount()} 个 60fps 实时演示 · 纯离线零外网</p>
        </div>
        <div class="mast-quick">
          <button class="quick-pill" data-cat="lighting">电影感布光</button>
          <button class="quick-pill" data-cat="motion">丝滑物理动效</button>
          <button class="quick-pill" data-cat="audio">声音与配乐</button>
          <button class="quick-pill" data-cat="architecture">建筑与空间</button>
        </div>
      </header>`
    : '';

  container.innerHTML = mastheadHtml + sections
    .map(
      (sec) => `<section class="section-block">
        <div class="section-head">
          ${sec.num ? `<span class="sec-num">${escapeHtml(sec.num)}</span>` : ''}
          <h2 class="sec-zh">${escapeHtml(sec.zh)}</h2>
          <span class="sec-en">${escapeHtml(sec.en)}</span>
          <span class="sec-count">${sec.items.length} 词</span>
        </div>
        <div class="card-grid">
          ${sec.items.map(renderCardHtml).join('')}
        </div>
      </section>`
    )
    .join('');

  container.querySelectorAll('img[data-fallback]').forEach((img) => {
    img.addEventListener('error', () => {
      img.style.display = 'none';
      const fb = img.nextElementSibling;
      if (fb) {
        fb.style.display = 'block';
        const card = img.closest('.term-card');
        const term = state.terms.find((x) => x.slug === card?.dataset.slug);
        if (term) activeCardCleanups.push(mountVisual(fb, term, ''));
      }
    });
  });

  container.querySelectorAll('.term-card').forEach((card) => {
    const fb = card.querySelector('.card-fallback');
    if (fb && fb.style.display !== 'none' && fb.querySelector('.vstage')) {
      const term = state.terms.find((x) => x.slug === card.dataset.slug);
      if (term) activeCardCleanups.push(mountVisual(fb, term, getRefImgUrl(term) || ''));
    }
  });
}

function renderBasket() {
  const bar = document.getElementById('basket-bar');
  if (!bar) return;
  const items = state.terms.filter((t) => state.selected.has(t.slug));
  if (items.length === 0) {
    bar.classList.remove('show');
    return;
  }
  const prevNote = document.getElementById('basket-note')?.value || '';
  bar.classList.add('show');
  const names = items.map((t) => `<span class="basket-tag">${escapeHtml(t.zh)}</span>`).join('');
  bar.innerHTML = `
    <div class="basket-left">
      <span class="basket-count">已选 ${items.length} 词</span>
      <div class="basket-tags">${names}</div>
    </div>
    <input id="basket-note" class="basket-input" type="text" placeholder="补充一句你的任务或画面（可选）…" value="${escapeHtml(prevNote)}" />
    <div class="basket-actions">
      <button class="btn btn-ghost" data-basket="clear">清空</button>
      <button class="btn" data-basket="copy">复制提示词</button>
      <button class="btn btn-accent" data-basket="emit">发给小花改写</button>
    </div>
  `;
}

function renderDrawer() {
  const overlay = document.getElementById('drawer-overlay');
  const panel = document.getElementById('drawer-panel');
  if (!overlay || !panel) return;
  cleanupDrawerVisual();
  const term = state.terms.find((t) => t.slug === state.detailSlug);
  if (!term) {
    overlay.classList.remove('open');
    return;
  }
  overlay.classList.add('open');
  const isFav = state.favorites.has(term.slug);
  const isSel = state.selected.has(term.slug);
  const imgUrl = getRefImgUrl(term);
  const canLive = hasLiveDemo(term.slug);
  const fitCover = term.ref?.fit === 'cover';
  const showRef = imgUrl && (!canLive || state.detailVisualMode === 'ref');
  const m = getCategoryMeta(term.category);
  const relatedTerms = (term.related || [])
    .map((s) => state.terms.find((x) => x.slug === s))
    .filter(Boolean);

  panel.innerHTML = `
    <div class="drawer-head">
      <div>
        <span class="drawer-cat">${escapeHtml(m.num ? `${m.num} ${m.zh}` : m.zh)}</span>
        <h2 class="drawer-title">${escapeHtml(term.zh)}</h2>
        <div class="drawer-en">${escapeHtml(term.en || '')}</div>
      </div>
      <button class="icon-close" data-drawer="close" title="关闭">✕</button>
    </div>

    <div class="drawer-visual-wrap ${showRef && fitCover ? 'fit-cover' : ''}">
      ${
        showRef
          ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(term.zh)}" data-drawer-img="1" />`
          : `<div class="card-fallback">${renderVisual(term, imgUrl)}</div>`
      }
      ${
        imgUrl && canLive
          ? `<div class="visual-tabs">
              <button class="visual-tab ${state.detailVisualMode === 'ref' ? 'active' : ''}" data-vmode="ref">参考图</button>
              <button class="visual-tab ${state.detailVisualMode === 'live' ? 'active' : ''}" data-vmode="live">实时动效</button>
            </div>`
          : ''
      }
    </div>
    ${term.ref?.look ? `<div class="drawer-caption">看点：${escapeHtml(term.ref.look)}</div>` : ''}

    <div class="drawer-actions">
      <button class="btn ${isSel ? 'btn-accent' : 'btn-primary'}" data-action="select" data-slug="${escapeHtml(term.slug)}">
        ${isSel ? '✓ 已在选词篮' : '+ 加入选词篮'}
      </button>
      <button class="btn" data-action="fav" data-slug="${escapeHtml(term.slug)}">
        ${isFav ? '★ 已收藏' : '☆ 收藏'}
      </button>
      <button class="btn" data-drawer="copy-term">复制术语</button>
      ${term.isCustom ? `<button class="btn btn-danger" data-drawer="delete-custom">删除</button>` : ''}
    </div>

    <div class="drawer-block ${term.definition ? 'plain-layer' : ''}">
      <div class="blk-lbl">${term.definition ? '大白话' : '一句话解释'}</div>
      <p class="blk-text">${escapeHtml(term.plain || '')}</p>
    </div>
    ${term.aliases?.length ? `<div class="drawer-block"><div class="blk-lbl">${term.definition ? '怎么搜' : '大白话别名'}</div><div class="alias-row">${term.aliases.map(a => `<span class="alias-pill">${escapeHtml(a)}</span>`).join('')}</div></div>` : ''}
    ${term.definition ? `
      <div class="drawer-block"><div class="blk-lbl">什么时候用</div><p class="blk-text">${escapeHtml(term.when || '')}</p></div>
      <div class="drawer-block"><div class="blk-lbl">生活里的例子</div><p class="blk-text">${escapeHtml(term.scene || '')}</p></div>
      <details class="drawer-block definition-layer"><summary class="blk-lbl">专业定义</summary><p class="blk-text">${escapeHtml(term.definition)}</p></details>
    ` : (term.when || term.scene ? `<div class="drawer-block"><div class="blk-lbl">典型场景</div><p class="blk-text">${escapeHtml(term.when || term.scene)}</p></div>` : '')}
    ${
      term.prompt
        ? `<div class="drawer-block">
            <div class="blk-head">
              <span class="blk-lbl">可直接套用的 Prompt</span>
              <button class="btn" style="padding:3px 9px;font-size:11.5px" data-drawer="copy-prompt">复制</button>
            </div>
            <pre class="prompt-box">${escapeHtml(term.prompt)}</pre>
          </div>`
        : ''
    }
    ${
      relatedTerms.length
        ? `<div class="drawer-block"><div class="blk-lbl">关联词条</div><div class="related-row">${relatedTerms
            .map(
              (r) =>
                `<button class="rel-chip" data-open-slug="${escapeHtml(r.slug)}">${escapeHtml(r.zh)}<span>${escapeHtml(r.en)}</span></button>`
            )
            .join('')}</div></div>`
        : ''
    }
  `;

  panel.querySelector('img[data-drawer-img]')?.addEventListener('error', () => {
    state.detailVisualMode = 'live';
    renderDrawer();
  });

  if (!showRef) {
    const vwrap = panel.querySelector('.drawer-visual-wrap .card-fallback');
    if (vwrap) {
      activeDrawerCleanup = mountVisual(vwrap, term, imgUrl || '');
    }
  }
}

function renderAll() {
  renderSidebar();
  renderContent();
  renderBasket();
  renderDrawer();
}

async function apiJson(path, options = {}) {
  const res = await hana.api.fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

function patchCardDom(slug) {
  const card = document.querySelector(`#content .term-card[data-slug="${CSS.escape(slug)}"]`);
  if (!card) return;
  const isFav = state.favorites.has(slug);
  const isSel = state.selected.has(slug);
  card.classList.toggle('selected', isSel);
  const actWrap = card.querySelector('.frame-actions');
  if (actWrap) actWrap.classList.toggle('has-active', isFav || isSel);
  const favBtn = card.querySelector('.float-btn.fav');
  if (favBtn) {
    favBtn.classList.toggle('active', isFav);
    favBtn.textContent = isFav ? '★' : '☆';
  }
  const selBtn = card.querySelector('.float-btn.sel');
  if (selBtn) {
    selBtn.classList.toggle('active', isSel);
    selBtn.textContent = isSel ? '✓' : '+';
  }
}

async function toggleFavorite(slug) {
  if (state.favorites.has(slug)) state.favorites.delete(slug);
  else state.favorites.add(slug);
  if (state.activeCategory === 'saved') {
    renderAll();
  } else {
    patchCardDom(slug);
    renderSidebar();
    if (state.detailSlug === slug) renderDrawer();
  }
  try {
    await apiJson('/favorite', { method: 'POST', body: JSON.stringify({ slug }) });
  } catch (e) {
    showToast('收藏同步失败：' + e.message);
  }
}

function buildSelectedPrompt(items) {
  const note = document.getElementById('basket-note')?.value?.trim() || '';
  const lines = items.map(
    (t) => `- **${t.zh} (${t.en})**：${t.plain}${t.definition ? `\n  专业定义：${t.definition}` : ""}${t.prompt ? `\n  参考写法：${t.prompt}` : ''}`
  );
  const taskLine = note ? `\n\n我的原始需求：${note}` : '';
  return `请结合以下专业术语与隐性规范来处理/改写我的需求：\n\n${lines.join('\n')}${taskLine}`;
}

async function copyText(text, label = '已复制') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(label);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(label);
  }
}

async function emitSelectedToHana() {
  const items = state.terms.filter((t) => state.selected.has(t.slug));
  if (!items.length) return;
  const prompt = buildSelectedPrompt(items);
  try {
    await hana.emit('vibe_terms_apply', {
      terms: items.map((t) => ({ slug: t.slug, zh: t.zh, en: t.en })),
      prompt,
    });
    showToast('已发送给当前小花对话');
  } catch {
    await copyText(prompt, '已复制到剪贴板（请在扩展权限中开启会话触发以直发）');
  }
}

async function syncRemote() {
  if (state.syncing) return;
  state.syncing = true;
  const btn = document.getElementById('sync-btn');
  if (btn) btn.textContent = '同步中…';
  try {
    const data = await apiJson('/sync', { method: 'POST', body: '{}' });
    applyPayload(data);
    showToast('已同步 vibe.wlongai.com 最新词库');
  } catch {
    showToast('同步失败（继续使用本地离线词库）');
  } finally {
    state.syncing = false;
    if (btn) btn.textContent = '同步官网';
  }
}

function openAddModal(open) {
  state.addModalOpen = open;
  document.getElementById('add-modal')?.classList.toggle('open', open);
}

function bindEvents() {
  const search = document.getElementById('search-input');
  search?.addEventListener('input', (e) => {
    state.query = e.target.value;
    renderContent();
  });

  document.getElementById('brand-reset')?.addEventListener('click', () => {
    state.activeCategory = 'all';
    state.query = '';
    if (search) search.value = '';
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  document.getElementById('fav-top-btn')?.addEventListener('click', () => {
    state.activeCategory = state.activeCategory === 'saved' ? 'all' : 'saved';
    renderAll();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== search && !state.addModalOpen) {
      e.preventDefault();
      search?.focus();
    }
    if (e.key === 'Escape') {
      if (state.addModalOpen) openAddModal(false);
      else if (state.detailSlug) {
        state.detailSlug = null;
        renderDrawer();
      }
    }
  });

  const handleCatClick = (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    state.activeCategory = btn.dataset.cat;
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  document.getElementById('sidebar')?.addEventListener('click', handleCatClick);
  document.getElementById('mobile-cats')?.addEventListener('click', handleCatClick);

  document.getElementById('sync-btn')?.addEventListener('click', syncRemote);
  document.getElementById('add-btn')?.addEventListener('click', () => openAddModal(true));
  document.getElementById('add-cancel')?.addEventListener('click', () => openAddModal(false));

  const aiModal = document.getElementById('ai-read-modal');
  document.getElementById('ai-read-btn')?.addEventListener('click', () => aiModal?.classList.add('open'));
  document.getElementById('ai-read-close')?.addEventListener('click', () => aiModal?.classList.remove('open'));
  aiModal?.addEventListener('click', (e) => {
    if (e.target === aiModal) aiModal.classList.remove('open');
    const cp = e.target.closest('[data-copy-ai]');
    if (cp) {
      const id = cp.dataset.copyAi === 'local' ? 'ai-prompt-local' : 'ai-prompt-web';
      const txt = document.getElementById(id)?.textContent || '';
      copyText(txt, '已复制「给 AI 读」口令，填上你的任务发给 AI 即可');
    }
  });

  document.getElementById('add-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const zh = String(fd.get('zh') || '').trim();
    const plain = String(fd.get('plain') || '').trim();
    if (!zh || !plain) return;
    const aliases = String(fd.get('aliases') || '')
      .split(/[,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      const data = await apiJson('/custom-term', {
        method: 'POST',
        body: JSON.stringify({
          zh,
          en: String(fd.get('en') || '').trim(),
          category: String(fd.get('category') || 'custom'),
          plain,
          when: String(fd.get('when') || '').trim(),
          prompt: String(fd.get('prompt') || '').trim(),
          aliases,
        }),
      });
      applyPayload(data);
      e.target.reset();
      openAddModal(false);
      showToast(`已新增私有词条「${zh}」`);
    } catch (err) {
      showToast('保存失败：' + err.message);
    }
  });

  document.getElementById('content')?.addEventListener('click', (e) => {
    const quick = e.target.closest('[data-cat]');
    if (quick) {
      state.activeCategory = quick.dataset.cat;
      renderAll();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const act = e.target.closest('[data-action]');
    if (act) {
      e.stopPropagation();
      const slug = act.dataset.slug;
      if (act.dataset.action === 'fav') toggleFavorite(slug);
      if (act.dataset.action === 'select') {
        if (state.selected.has(slug)) state.selected.delete(slug);
        else state.selected.add(slug);
        patchCardDom(slug);
        renderBasket();
        if (state.detailSlug === slug) renderDrawer();
      }
      return;
    }
    const card = e.target.closest('[data-slug]');
    if (card) {
      state.detailSlug = card.dataset.slug;
      state.detailVisualMode = 'ref';
      renderDrawer();
    }
  });

  document.getElementById('basket-bar')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-basket]');
    if (!btn) return;
    const act = btn.dataset.basket;
    const items = state.terms.filter((t) => state.selected.has(t.slug));
    if (act === 'clear') {
      state.selected.clear();
      renderAll();
    } else if (act === 'copy') {
      copyText(buildSelectedPrompt(items), `已复制 ${items.length} 个词条提示词`);
    } else if (act === 'emit') {
      emitSelectedToHana();
    }
  });

  document.getElementById('drawer-overlay')?.addEventListener('click', async (e) => {
    if (e.target.id === 'drawer-overlay' || e.target.closest('[data-drawer="close"]')) {
      state.detailSlug = null;
      renderDrawer();
      return;
    }
    const vmode = e.target.closest('[data-vmode]');
    if (vmode) {
      state.detailVisualMode = vmode.dataset.vmode;
      renderDrawer();
      return;
    }
    const rel = e.target.closest('[data-open-slug]');
    if (rel) {
      state.detailSlug = rel.dataset.openSlug;
      state.detailVisualMode = 'ref';
      renderDrawer();
      return;
    }
    const act = e.target.closest('[data-action]');
    if (act) {
      const slug = act.dataset.slug;
      if (act.dataset.action === 'fav') toggleFavorite(slug);
      if (act.dataset.action === 'select') {
        if (state.selected.has(slug)) state.selected.delete(slug);
        else state.selected.add(slug);
        renderAll();
      }
      return;
    }
    const term = state.terms.find((t) => t.slug === state.detailSlug);
    if (!term) return;
    if (e.target.closest('[data-drawer="copy-term"]')) {
      copyText(`${term.zh} (${term.en})`, '已复制专业术语');
    } else if (e.target.closest('[data-drawer="copy-prompt"]')) {
      copyText(term.prompt || `${term.zh} (${term.en})`, '已复制 Prompt');
    } else if (e.target.closest('[data-drawer="delete-custom"]')) {
      try {
        const data = await apiJson(`/custom-term/${encodeURIComponent(term.slug)}`, { method: 'DELETE' });
        state.detailSlug = null;
        state.selected.delete(term.slug);
        applyPayload(data);
        showToast('已删除自定义词条');
      } catch (err) {
        showToast('删除失败：' + err.message);
      }
    }
  });
}

function syncTitlebarInteractiveRegions() {
  if (typeof hana?.surface?.setInteractiveRegions !== 'function') return;
  const selectors = ['#brand-reset', '.search-wrap', '#ai-read-btn', '#add-btn', '#fav-top-btn'];
  const regions = [];
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      regions.push({
        x: Math.round(r.left),
        y: Math.round(r.top),
        width: Math.round(r.width),
        height: Math.round(r.height),
      });
    }
  }
  try {
    hana.surface.setInteractiveRegions(regions);
  } catch {
    // Ignore on surfaces without titlebar support
  }
}

async function boot() {
  document.documentElement.classList.add('hana-host');
  bindEvents();
  try {
    if (hana.theme?.getSnapshot) applyThemeFromSnapshot(hana.theme.getSnapshot());
    if (hana.theme?.subscribe) hana.theme.subscribe(applyThemeFromSnapshot);
    await hana.ready();
    syncTitlebarInteractiveRegions();
    let resizeRaf = 0;
    window.addEventListener('resize', () => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        syncTitlebarInteractiveRegions();
      });
    });
    const data = await apiJson('/data', { method: 'GET' });
    applyPayload(data);
    requestAnimationFrame(syncTitlebarInteractiveRegions);
  } catch (err) {
    console.error('[yihui-atlas-hana] boot error:', err);
    const content = document.getElementById('content');
    if (content) content.innerHTML = `<div class="empty-state">载入词库失败：${escapeHtml(err.message)}</div>`;
  }
}

boot();
