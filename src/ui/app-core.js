import { buildNewTermFeedback, buildGeneralFeedback } from './feedback.js';

export function createAtlasApp(adapter) {
  const {
    renderVisual,
    mountVisual,
    hasLiveDemo,
    getLiveDemoCount,
    escapeHtml,
  } = adapter.visuals;

  const state = {
    categories: [],
    terms: [],
    favorites: new Set(),
    selected: new Set(),
    activeCategory: 'all',
    query: '',
    detailSlug: null,
    detailVisualMode: 'ref',
    loading: true,
    addModalOpen: false,
    aiModalOpen: false,
    feedbackModalOpen: false,
    feedbackTab: 'new-term', // 'new-term' | 'general'
    capabilities: { attach: false, send: false },
  };

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 2400);
  }

  function getRefImgUrl(term) {
    return adapter.getRefImgUrl ? adapter.getRefImgUrl(term) : null;
  }

  function notifyLayoutChanged() {
    if (typeof adapter.onLayoutChanged === 'function') {
      requestAnimationFrame(() => adapter.onLayoutChanged());
    }
  }

  function applyPayload(payload) {
    if (!payload) return;
    if (Array.isArray(payload.categories)) state.categories = payload.categories;
    if (Array.isArray(payload.terms)) state.terms = payload.terms;
    if (Array.isArray(payload.favorites)) state.favorites = new Set(payload.favorites);
    if (payload.initialFilter) {
      if (payload.initialFilter.category) state.activeCategory = payload.initialFilter.category;
      if (payload.initialFilter.query !== undefined) {
        state.query = payload.initialFilter.query;
        const input = document.getElementById('search-input');
        if (input) input.value = state.query;
      }
      if (payload.initialFilter.slug) state.detailSlug = payload.initialFilter.slug;
    }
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
      const itemsHtml = [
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
      ];
      sidebar.innerHTML = itemsHtml.join('');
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
      const order = state.categories.map((c) => c.id);
      for (const catId of order) {
        const items = filterByQuery(state.terms.filter((t) => t.category === catId));
        if (items.length === 0) continue;
        const m = getCategoryMeta(catId);
        sections.push({ num: m.num, zh: m.zh, en: m.en, items });
      }
    }

    const totalShown = sections.reduce((sum, s) => sum + s.items.length, 0);
    if (totalShown === 0) {
      container.innerHTML = `<div class="empty-state">没有匹配的词条。可以换个日常说法，或点击顶栏「反馈」向我们推荐新词。</div>`;
      return;
    }

    const showMasthead = state.activeCategory === 'all' && !state.query.trim();
    const realImgCount = state.terms.filter((t) => getRefImgUrl(t)).length;
    const mastheadHtml = showMasthead
      ? `<header class="masthead">
          <div class="mast-copy">
            <div class="mast-kicker">意会图鉴 · YIHUI ATLAS · 写给 AI 的画面词典</div>
            <div class="mast-title-row">
              <h2 class="mast-title">只可意会，<br>现在也能<em>言传</em>。</h2>
              <span class="mast-seal" aria-hidden="true">意</span>
            </div>
            <p class="mast-sub">${state.terms.length} 个词条 · ${realImgCount} 张参考图 · ${getLiveDemoCount()} 个实时演示 · 纯离线零外网</p>
          </div>
          <div class="mast-quick">
            <button class="quick-pill" data-cat="lighting">电影感布光</button>
            <button class="quick-pill" data-cat="motion">物理动效</button>
            <button class="quick-pill" data-cat="audio">声音与配乐</button>
            <button class="quick-pill" data-cat="architecture">建筑与空间</button>
          </div>
        </header>`
      : '';

    container.innerHTML =
      mastheadHtml +
      sections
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
        ${state.capabilities.attach ? `<button class="btn" data-basket="attach">挂入对话</button>` : ''}
        ${state.capabilities.send ? `<button class="btn btn-accent" data-basket="send">发给 AI 改写</button>` : ''}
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
    const hasDistinctScene = term.scene && term.scene.trim() !== (term.when || '').trim();

    panel.innerHTML = `
      <div class="drawer-head">
        <div>
          <span class="drawer-cat">${escapeHtml(m.num ? `${m.num} ${m.zh}` : m.zh)}</span>
          <h2 class="drawer-title">${escapeHtml(term.zh)}</h2>
          <div class="drawer-en">${escapeHtml(term.en || '')}</div>
        </div>
        <button class="icon-close" data-drawer="close" title="关闭">✕</button>
      </div>

      <div class="drawer-visual-wrap ${!showRef ? 'is-live' : (fitCover ? 'fit-cover' : '')}">
        ${
          showRef
            ? `<img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(term.zh)}" data-drawer-img="1" />`
            : `<div class="card-fallback">${renderVisual(term, imgUrl)}</div>`
        }
      </div>
      ${
        term.ref?.look || (imgUrl && canLive)
          ? `<div class="drawer-visual-bar">
              ${term.ref?.look ? `<div class="drawer-caption">看点：${escapeHtml(term.ref.look)}</div>` : '<span></span>'}
              ${
                imgUrl && canLive
                  ? `<div class="visual-tabs">
                      <button class="visual-tab ${state.detailVisualMode === 'ref' ? 'active' : ''}" data-vmode="ref">参考图</button>
                      <button class="visual-tab ${state.detailVisualMode === 'live' ? 'active' : ''}" data-vmode="live">实时演示</button>
                    </div>`
                  : ''
              }
            </div>`
          : ''
      }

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

      <div class="drawer-block plain-layer">
        <div class="blk-lbl">大白话</div>
        <p class="blk-text">${escapeHtml(term.plain || '')}</p>
      </div>
      ${
        term.aliases?.length
          ? `<div class="drawer-block"><div class="blk-lbl">怎么搜</div><div class="alias-row">${term.aliases
              .map((a) => `<span class="alias-pill">${escapeHtml(a)}</span>`)
              .join('')}</div></div>`
          : ''
      }
      ${
        term.when
          ? `<div class="drawer-block"><div class="blk-lbl">什么时候用</div><p class="blk-text">${escapeHtml(term.when)}</p></div>`
          : ''
      }
      ${
        hasDistinctScene
          ? `<div class="drawer-block"><div class="blk-lbl">画面例子</div><p class="blk-text">${escapeHtml(term.scene)}</p></div>`
          : ''
      }
      ${
        term.definition
          ? `<details class="drawer-block definition-layer">
              <summary class="blk-lbl">专业定义</summary>
              <p class="blk-text">${escapeHtml(term.definition)}</p>
            </details>`
          : ''
      }
      ${
        term.prompt
          ? `<div class="drawer-block">
              <div class="blk-head">
                <span class="blk-lbl">参考表达</span>
                <button class="btn btn-sm" data-drawer="copy-prompt">复制</button>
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
      <div class="drawer-foot">
        <button class="drawer-feedback-link" data-drawer="report-term">觉得这个词条哪里不准确？点这里纠错或补充</button>
      </div>
    `;

    panel.querySelector('img[data-drawer-img]')?.addEventListener('error', () => {
      state.detailVisualMode = 'live';
      renderDrawer();
    });

    if (!showRef) {
      const vwrap = panel.querySelector('.drawer-visual-wrap .card-fallback');
      if (vwrap) activeDrawerCleanup = mountVisual(vwrap, term, imgUrl || '');
    }
  }

  function renderAll() {
    renderSidebar();
    renderContent();
    renderBasket();
    renderDrawer();
    notifyLayoutChanged();
  }

  function buildSelectedPrompt(items) {
    const note = document.getElementById('basket-note')?.value?.trim() || '';
    const lines = items.map(
      (t) =>
        `- **${t.zh} (${t.en})**：${t.plain}${t.definition ? `\n  专业定义：${t.definition}` : ''}${t.prompt ? `\n  参考表达：${t.prompt}` : ''}`
    );
    const taskLine = note ? `\n\n我的原始需求：${note}` : '';
    return `请结合以下专业术语来处理或改写我的需求：\n\n${lines.join('\n')}${taskLine}`;
  }

  async function copyText(text, label = '已复制') {
    try {
      await adapter.copyText(text);
      showToast(label);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      let ok = false;
      try {
        ta.select();
        ok = document.execCommand('copy') === true;
      } catch {
        ok = false;
      } finally {
        ta.remove();
      }
      if (ok) {
        showToast(label);
        return true;
      }
      showToast('当前窗口限制自动复制，请手动选择复制');
      return false;
    }
  }

  async function openExternalUrl(url, fallbackCopyText) {
    try {
      const ok = await adapter.openExternal(url);
      if (ok) {
        showToast('已在浏览器打开 GitHub 提交页，核对后点确认即可');
        return;
      }
    } catch {
      // fall through
    }
    if (fallbackCopyText) {
      await copyText(fallbackCopyText, '当前窗口无法直接跳外链，已为你复制反馈内容');
    } else {
      await copyText(url, '已复制 GitHub 提交链接，粘贴到浏览器打开即可');
    }
  }

  async function toggleFavorite(slug) {
    if (state.favorites.has(slug)) state.favorites.delete(slug);
    else state.favorites.add(slug);
    renderAll();
    try {
      const nextFavs = await adapter.toggleFavorite(slug);
      if (Array.isArray(nextFavs)) state.favorites = new Set(nextFavs);
    } catch (e) {
      showToast('收藏同步失败：' + e.message);
    }
  }

  function setModalOpen(id, flagKey, open) {
    state[flagKey] = open;
    document.getElementById(id)?.classList.toggle('open', open);
    notifyLayoutChanged();
  }

  function setFeedbackTab(tab) {
    state.feedbackTab = tab === 'general' ? 'general' : 'new-term';
    document.querySelectorAll('[data-fb-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.fbTab === state.feedbackTab);
    });
    document.getElementById('fb-form-new-term')?.classList.toggle('active', state.feedbackTab === 'new-term');
    document.getElementById('fb-form-general')?.classList.toggle('active', state.feedbackTab === 'general');
  }

  function openFeedbackModal(tab = 'new-term', prefillTerm = null) {
    setFeedbackTab(tab);
    if (prefillTerm) {
      const input = document.querySelector('#fb-form-general input[name="termRef"]');
      if (input) input.value = `${prefillTerm.zh} (${prefillTerm.slug})`;
    }
    setModalOpen('feedback-modal', 'feedbackModalOpen', true);
  }

  function collectActiveFeedback() {
    const hostName = adapter.getHostName ? adapter.getHostName() : '未知端';
    if (state.feedbackTab === 'new-term') {
      const form = document.getElementById('fb-form-new-term');
      const fd = new FormData(form);
      const zh = String(fd.get('zh') || '').trim();
      const plain = String(fd.get('plain') || '').trim();
      if (!zh || !plain) {
        showToast('请先填写「中文术语」和「大白话解释」');
        return null;
      }
      return buildNewTermFeedback({
        zh,
        en: fd.get('en'),
        category: fd.get('category'),
        plain,
        when: fd.get('when'),
        refUrl: fd.get('refUrl'),
        note: fd.get('note'),
        hostName,
      });
    }
    const form = document.getElementById('fb-form-general');
    const fd = new FormData(form);
    const summary = String(fd.get('summary') || '').trim();
    const detail = String(fd.get('detail') || '').trim();
    if (!summary && !detail) {
      showToast('请先填写「一句话摘要」或「详细说明」');
      return null;
    }
    return buildGeneralFeedback({
      kind: fd.get('kind'),
      hostName,
      termRef: fd.get('termRef'),
      summary,
      detail,
    });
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
      const anyModal = state.addModalOpen || state.aiModalOpen || state.feedbackModalOpen;
      if (e.key === '/' && document.activeElement !== search && !anyModal) {
        e.preventDefault();
        search?.focus();
      }
      if (e.key === 'Escape') {
        if (state.feedbackModalOpen) setModalOpen('feedback-modal', 'feedbackModalOpen', false);
        else if (state.aiModalOpen) setModalOpen('ai-read-modal', 'aiModalOpen', false);
        else if (state.addModalOpen) setModalOpen('add-modal', 'addModalOpen', false);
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

    document.getElementById('add-btn')?.addEventListener('click', () => setModalOpen('add-modal', 'addModalOpen', true));
    document.getElementById('add-cancel')?.addEventListener('click', () => setModalOpen('add-modal', 'addModalOpen', false));
    document.getElementById('add-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'add-modal') setModalOpen('add-modal', 'addModalOpen', false);
    });

    const aiModal = document.getElementById('ai-read-modal');
    document.getElementById('ai-read-btn')?.addEventListener('click', () => setModalOpen('ai-read-modal', 'aiModalOpen', true));
    document.getElementById('ai-read-close')?.addEventListener('click', () => setModalOpen('ai-read-modal', 'aiModalOpen', false));
    aiModal?.addEventListener('click', (e) => {
      if (e.target === aiModal) setModalOpen('ai-read-modal', 'aiModalOpen', false);
      const cp = e.target.closest('[data-copy-ai]');
      if (cp) {
        const id = cp.dataset.copyAi === 'local' ? 'ai-prompt-local' : 'ai-prompt-web';
        const txt = document.getElementById(id)?.textContent || '';
        copyText(txt, '已复制口令，补上你的任务发给 AI 即可');
      }
    });

    const fbModal = document.getElementById('feedback-modal');
    document.getElementById('feedback-btn')?.addEventListener('click', () => openFeedbackModal('new-term'));
    document.getElementById('feedback-close')?.addEventListener('click', () => setModalOpen('feedback-modal', 'feedbackModalOpen', false));
    fbModal?.addEventListener('click', (e) => {
      if (e.target === fbModal) setModalOpen('feedback-modal', 'feedbackModalOpen', false);
      const tab = e.target.closest('[data-fb-tab]');
      if (tab) setFeedbackTab(tab.dataset.fbTab);
    });

    document.getElementById('fb-copy-btn')?.addEventListener('click', async () => {
      const payload = collectActiveFeedback();
      if (!payload) return;
      await copyText(payload.markdown, '已复制反馈内容，可直接发群或贴到 GitHub');
    });

    document.getElementById('fb-github-btn')?.addEventListener('click', async () => {
      const payload = collectActiveFeedback();
      if (!payload) return;
      if (payload.urlTruncated) {
        await copyText(payload.markdown, '内容较长，已截断链接并复制完整正文');
      }
      await openExternalUrl(payload.issueUrl, payload.markdown);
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
        const nextPayload = await adapter.addCustomTerm({
          zh,
          en: String(fd.get('en') || '').trim(),
          category: String(fd.get('category') || 'custom'),
          plain,
          when: String(fd.get('when') || '').trim(),
          prompt: String(fd.get('prompt') || '').trim(),
          aliases,
        });
        if (nextPayload) applyPayload(nextPayload);
        e.target.reset();
        setModalOpen('add-modal', 'addModalOpen', false);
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
          renderAll();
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

    document.getElementById('basket-bar')?.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-basket]');
      if (!btn) return;
      const act = btn.dataset.basket;
      const items = state.terms.filter((t) => state.selected.has(t.slug));
      if (act === 'clear') {
        state.selected.clear();
        renderAll();
      } else if (act === 'copy') {
        await copyText(buildSelectedPrompt(items), `已复制 ${items.length} 个词条提示词`);
      } else if (act === 'attach' && adapter.attachContext) {
        try {
          await adapter.attachContext(items);
          showToast(`已将 ${items.length} 个词条挂入对话上下文`);
        } catch (err) {
          showToast('挂入上下文失败：' + err.message);
        }
      } else if (act === 'send' && adapter.sendToChat) {
        try {
          const prompt = buildSelectedPrompt(items);
          await adapter.sendToChat(items, prompt);
          showToast('已发送到当前对话');
        } catch (err) {
          showToast('发送失败：' + err.message);
        }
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
        await copyText(`${term.zh} (${term.en})`, '已复制专业术语');
      } else if (e.target.closest('[data-drawer="copy-prompt"]')) {
        await copyText(term.prompt || `${term.zh} (${term.en})`, '已复制参考表达');
      } else if (e.target.closest('[data-drawer="report-term"]')) {
        openFeedbackModal('general', term);
      } else if (e.target.closest('[data-drawer="delete-custom"]')) {
        try {
          const nextPayload = await adapter.deleteCustomTerm(term.slug);
          state.detailSlug = null;
          state.selected.delete(term.slug);
          if (nextPayload) applyPayload(nextPayload);
          showToast('已删除私有词条');
        } catch (err) {
          showToast('删除失败：' + err.message);
        }
      }
    });
  }

  async function boot() {
    bindEvents();
    try {
      const caps = await adapter.init({ applyPayload, onToolInput });
      if (caps) {
        state.capabilities = {
          attach: !!caps.attach,
          send: !!caps.send,
        };
      }
      if (state.terms.length === 0) {
        const payload = await adapter.loadData();
        if (payload) applyPayload(payload);
      } else {
        renderAll();
      }
    } catch (err) {
      console.error('[yihui-atlas] boot error:', err);
      const content = document.getElementById('content');
      if (content) content.innerHTML = `<div class="empty-state">初始化失败：${escapeHtml(err.message)}</div>`;
    }
  }

  function onToolInput(args) {
    if (args?.query) state.query = args.query;
    if (args?.category) state.activeCategory = args.category;
    if (args?.slug) state.detailSlug = args.slug;
  }

  return { boot, applyPayload, openFeedbackModal, state };
}
