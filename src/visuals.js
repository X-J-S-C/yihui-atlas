// Reference-image-driven + 1:1 editorial live motion engine.
// Every live animation directly animates its real reference image or brings the exact textbook diagram to life at 60fps.

export function renderVisual(term, refImgUrl = '') {
  const slug = term.slug;
  const safeImg = refImgUrl ? escapeHtml(refImgUrl) : '';

  // === 1. IMAGE-DRIVEN LIVE MOTION (Real reference photos/artworks brought to life!) ===

  // Follow-Through: animate Muybridge's actual 1878 4x3 "The Horse in Motion" sprite sheet!
  if (slug === 'follow-through' && safeImg) {
    return `<div class="demo-stage ed-dark">
      <div class="muy-viewport">
        <div class="muy-sprite" style="background-image:url('${safeImg}')"></div>
      </div>
      <span class="ed-meta dark">Muybridge 1878 · 11-frame live gallop</span>
    </div>`;
  }

  // Anticipation: animate Muybridge's actual 2-frame crouch -> leap reference!
  if (slug === 'anticipation' && safeImg) {
    return `<div class="demo-stage ed-dark">
      <div class="ant2-viewport">
        <div class="ant2-strip" style="background-image:url('${safeImg}')"></div>
      </div>
      <span class="ed-meta dark">crouch (wind-up) → launch</span>
    </div>`;
  }

  // Kinetic Blur: animate real Amsterdam train light trails with directional ghosting
  if (slug === 'kinetic-blur' && safeImg) {
    return `<div class="demo-stage ed-dark">
      <div class="img-stage">
        <img src="${safeImg}" class="img-live kb-real-base" alt="" />
        <img src="${safeImg}" class="img-live kb-real-ghost" alt="" />
      </div>
      <span class="ed-meta dark">180° shutter · directional trail</span>
    </div>`;
  }

  // Whip Pan: real night taxi panning photo whipping horizontally with blur band
  if (slug === 'whip-pan' && safeImg) {
    return `<div class="demo-stage ed-dark">
      <div class="img-stage">
        <img src="${safeImg}" class="img-live wp-real" alt="" />
      </div>
      <span class="ed-meta dark">whip pan → snap stop</span>
    </div>`;
  }

  // Speed Ramp: real humpback whale breach with fast ramp-in -> 0.3x slow-mo hold
  if (slug === 'speed-ramp' && safeImg) {
    return `<div class="demo-stage ed-dark">
      <div class="img-stage">
        <img src="${safeImg}" class="img-live sr-real" alt="" />
        <div class="sr-badge"><span class="sr-spd"></span></div>
      </div>
      <span class="ed-meta dark">400% → 40% slow-mo crest</span>
    </div>`;
  }

  // Secondary Action: real surface water ripples with subtle expanding concentric pulse
  if (slug === 'secondary-action' && safeImg) {
    return `<div class="demo-stage ed-dark">
      <div class="img-stage">
        <img src="${safeImg}" class="img-live sa-real" alt="" />
        <div class="sa-ring r1"></div>
        <div class="sa-ring r2"></div>
      </div>
      <span class="ed-meta dark">primary impact → secondary ripple</span>
    </div>`;
  }

  // Dolly In/Out: real ridge photo smoothly dollying in/out with viewfinder frame
  if (slug === 'dolly-in-out' && safeImg) {
    return `<div class="demo-stage ed-dark">
      <div class="img-stage">
        <img src="${safeImg}" class="img-live dl-real" alt="" />
        <div class="vf-guides"></div>
      </div>
      <span class="ed-meta dark">DOLLY IN ⇄ OUT · 35mm</span>
    </div>`;
  }

  // Dolly Zoom: real reference photo pulsing perspective depth while center reticle stays locked
  if (slug === 'dolly-zoom' && safeImg) {
    return `<div class="demo-stage ed-dark">
      <div class="img-stage">
        <img src="${safeImg}" class="img-live dz-real" alt="" />
        <div class="dz-reticle"></div>
      </div>
      <span class="ed-meta dark">28mm ⇄ 100mm · locked subject</span>
    </div>`;
  }

  // Orbit Shot: real reference photo orbiting in 3D perspective stage
  if (slug === 'orbit-shot' && safeImg) {
    return `<div class="demo-stage ed-dark">
      <div class="orb-real-stage">
        <img src="${safeImg}" class="orb-real-img" alt="" />
      </div>
      <span class="ed-meta dark">360° ORBIT ARC</span>
    </div>`;
  }

  // Parallax: real vintage tram photo split into depth-shifted sliding layers
  if (slug === 'parallax' && safeImg) {
    return `<div class="demo-stage ed-dark">
      <div class="img-stage">
        <img src="${safeImg}" class="img-live px-real-far" alt="" />
        <img src="${safeImg}" class="img-live px-real-near" alt="" />
      </div>
      <span class="ed-meta dark">far 0.3x · near 1.4x parallax</span>
    </div>`;
  }

  // Rack Focus: real macro beetle split photo smoothly alternating focus + focus ruler
  if (slug === 'rack-focus' && safeImg) {
    return `<div class="demo-stage ed-dark">
      <div class="rf-ruler"><span>0.8m</span><i class="rf-tick"></i><span>4.2m</span></div>
      <div class="rf-real-split">
        <div class="rf-half left"><img src="${safeImg}" alt="" /></div>
        <div class="rf-half right"><img src="${safeImg}" alt="" /></div>
      </div>
      <span class="ed-meta dark">RACK FOCUS · f/1.4</span>
    </div>`;
  }

  // Jump Cut: real film editing photo with crisp stepped jump-cut punch-ins
  if (slug === 'jump-cut' && safeImg) {
    return `<div class="demo-stage ed-dark">
      <div class="img-stage">
        <img src="${safeImg}" class="img-live jc-real" alt="" />
      </div>
      <span class="ed-meta dark">Δt stepped jump cut</span>
    </div>`;
  }

  // Smash Cut: abrupt silence black frame slamming directly into real doorway silhouette
  if (slug === 'smash-cut' && safeImg) {
    return `<div class="demo-stage ed-dark">
      <div class="img-stage">
        <img src="${safeImg}" class="img-live sm-real" alt="" />
        <div class="sm-blackout"><span>silence…</span></div>
      </div>
      <span class="ed-meta dark">0-frame hard smash cut</span>
    </div>`;
  }

  // === 2. 1:1 TEXTBOOK DIAGRAM LIVE ANIMATIONS (Exact visual match to reference!) ===

  // Squash & Stretch: exact A (rigid blue ball) vs B (squash & stretch blue ball) side-by-side!
  if (slug === 'squash-and-stretch') {
    return `<div class="demo-stage ed-paper">
      <div class="ss2-stage">
        <div class="ss2-col">
          <div class="ss2-ball rigid"></div>
          <div class="ss2-floor"></div>
          <span class="ss2-lbl">A · 僵硬</span>
        </div>
        <div class="ss2-col">
          <div class="ss2-ball elastic"></div>
          <div class="ss2-floor"></div>
          <span class="ss2-lbl">B · 挤压拉伸</span>
        </div>
      </div>
    </div>`;
  }

  // Morphing: exact P0–P1–P2–P3 Bezier control handles live morphing curve!
  if (slug === 'morphing') {
    return `<div class="demo-stage ed-paper">
      <svg viewBox="0 0 220 124" class="demo-svg">
        <path class="mp-poly" d="M34,98 L68,24 L164,34 L188,98" fill="none" stroke="var(--text-3)" stroke-dasharray="4 4" stroke-width="1.2"/>
        <path class="mp-curve" d="M34,98 C68,24 164,34 188,98" fill="none" stroke="var(--text-1)" stroke-width="2.4" stroke-linecap="round"/>
        <circle cx="34" cy="98" r="3.5" fill="var(--text-1)"/><text x="20" y="102" fill="var(--text-2)" font-size="9" font-family="serif">P₀</text>
        <circle class="mp-p1" cx="68" cy="24" r="4" fill="var(--accent)"/><text x="54" y="20" fill="var(--accent)" font-size="9" font-family="serif">P₁</text>
        <circle class="mp-p2" cx="164" cy="34" r="4" fill="var(--accent)"/><text x="172" y="30" fill="var(--accent)" font-size="9" font-family="serif">P₂</text>
        <circle cx="188" cy="98" r="3.5" fill="var(--text-1)"/><text x="195" y="102" fill="var(--text-2)" font-size="9" font-family="serif">P₃</text>
      </svg>
      <span class="ed-meta">live Bézier path morph</span>
    </div>`;
  }

  if (slug === 'ease-in-out') {
    return `<div class="demo-stage ed-paper">
      <div class="eio-wrap">
        <svg viewBox="0 0 180 94" class="eio-svg">
          <g stroke="currentColor" stroke-opacity="0.12" stroke-width="1">
            <line x1="22" y1="12" x2="22" y2="78"/><line x1="22" y1="78" x2="162" y2="78"/>
            <line x1="22" y1="18" x2="162" y2="18" stroke-dasharray="3 3"/>
          </g>
          <line x1="22" y1="78" x2="156" y2="18" stroke="currentColor" stroke-opacity="0.22" stroke-dasharray="3 3" stroke-width="1.2"/>
          <path d="M22,78 C78,78 100,18 156,18" fill="none" stroke="#2563eb" stroke-width="2.4" stroke-linecap="round"/>
          <text x="88" y="12" text-anchor="middle" fill="var(--text-2)" font-size="9" font-family="monospace">ease-in-out</text>
        </svg>
        <div class="eio-lanes">
          <div class="eio-lane"><span>linear</span><i class="eio-dot lin"></i></div>
          <div class="eio-lane"><span>ease</span><i class="eio-dot eas"></i></div>
        </div>
      </div>
    </div>`;
  }
  if (slug === 'overshoot-spring') {
    return `<div class="demo-stage ed-paper">
      <div class="os-wrap">
        <svg viewBox="0 0 190 86" class="os-svg">
          <line x1="16" y1="34" x2="178" y2="34" stroke="currentColor" stroke-opacity="0.2" stroke-dasharray="3 3"/>
          <path d="M16,74 C44,74 52,12 74,16 C92,19 98,42 118,36 C134,32 146,35 176,34" fill="none" stroke="#2563eb" stroke-width="2.2" stroke-linecap="round"/>
          <text x="96" y="78" text-anchor="middle" fill="var(--text-3)" font-size="8.5" font-family="monospace">overshoot → settle</text>
        </svg>
        <div class="os-pill"></div>
      </div>
    </div>`;
  }
  if (slug === 'stagger') {
    return `<div class="demo-stage ed-dark">
      <div class="stg-grid">
        <div class="stg-tile t1" style="--d:0s"></div>
        <div class="stg-tile t2" style="--d:.12s"></div>
        <div class="stg-tile t3" style="--d:.24s"></div>
        <div class="stg-tile t4" style="--d:.36s"></div>
        <div class="stg-tile t5" style="--d:.48s"></div>
      </div>
      <span class="ed-meta dark">delay: +120ms each</span>
    </div>`;
  }
  if (slug === 'beat-sync') {
    return `<div class="demo-stage ed-dark">
      <div class="bs-wrap">
        <div class="bs-preview"></div>
        <div class="bs-timeline">
          <div class="bs-wave">
            <i style="--h:30%"></i><i class="hi" style="--h:96%"></i><i style="--h:40%"></i><i style="--h:32%"></i>
            <i class="hi" style="--h:92%"></i><i style="--h:44%"></i><i style="--h:36%"></i><i class="hi" style="--h:100%"></i>
            <i style="--h:42%"></i><i style="--h:28%"></i><i class="hi" style="--h:90%"></i><i style="--h:34%"></i>
          </div>
          <div class="bs-playhead"></div>
        </div>
      </div>
    </div>`;
  }
  if (slug === 'skeleton-screen') {
    return `<div class="demo-stage ed-paper">
      <div class="sk3-grid">
        <div class="sk3-card"><div class="sk3-img"></div><div class="sk3-l1"></div><div class="sk3-l2"></div></div>
        <div class="sk3-card"><div class="sk3-img"></div><div class="sk3-l1"></div><div class="sk3-l2"></div></div>
        <div class="sk3-card"><div class="sk3-img"></div><div class="sk3-l1"></div><div class="sk3-l2"></div></div>
      </div>
    </div>`;
  }
  if (slug === 'shared-element-transition') {
    return `<div class="demo-stage ed-paper">
      <div class="se-phone">
        <div class="se-hero"></div>
        <div class="se-lines"><i></i><i class="s"></i></div>
      </div>
      <span class="ed-meta">Card ⇄ Hero</span>
    </div>`;
  }
  if (slug === 'micro-interaction') {
    return `<div class="demo-stage ed-paper">
      <div class="mi-toggle">
        <div class="mi-knob"></div>
      </div>
      <span class="ed-meta">tactile switch</span>
    </div>`;
  }
  if (slug === 'scroll-driven-animation') {
    return `<div class="demo-stage ed-paper">
      <div class="sda-page">
        <div class="sda-prog"></div>
        <div class="sda-h">Reading Progress</div>
        <div class="sda-bar w85"></div>
        <div class="sda-bar w65"></div>
        <div class="sda-bar w75"></div>
      </div>
    </div>`;
  }

  // === 3. CLEAN TYPOGRAPHIC SCHEMATICS FOR CODE / AI / CUSTOM ===
  const catBadge = {
    motion: 'MOTION',
    camera: 'CAMERA',
    lighting: 'LIGHT',
    composition: 'FRAME',
    typography: 'TYPE',
    code: 'CODE',
    product: 'PRODUCT',
    ai: 'AI / LLM',
    audio: 'AUDIO',
    architecture: 'ARCH',
    custom: 'CUSTOM',
  }[term.category] || 'TERM';

  const snippets = {
    'system-prompt': 'system: "Concise, grounded..."',
    'structured-output': '{ "term": "JSON", "strict": true }',
    'ablation': '-80% rules → rerun → keep 3',
    'mcp': 'tools/call ⇄ ui://app.html',
    'skill': 'SKILL.md + scripts/',
    'context-window': '[Sys][History][Tools] ▓▓▓░',
    'idempotency': 'f(f(x)) === f(x) · Key=UUID',
    'debounce-throttle': 'burst ──[180ms]──▶ 1 call',
    'finite-state-machine': 'idle → loading → ready | err',
    'backpressure': 'pool(6) ◀── bounded queue',
    'atomic-write': 'write(.tmp) → rename(state)',
    'unidirectional-isolation': 'UI ──▶ Domain ──▶ Core ✕↩',
    'red-teaming': 'Claim ──▶ Red-Team ──▶ Proof',
    'eval-benchmark': 'v1: 76.6%  →  v2: 94.3%',
    'guardrails': 'Schema + Sandbox + Confirm',
    'tool-routing': 'Intent ─┬─▶ CLI / Subagent',
    'reranking': 'Top-30 ──[Rerank]──▶ Top-5',
    'fail-closed': 'if (!verified) throw BLOCK',
  };
  const snippet = snippets[slug] || (term.en || term.zh);

  return `<div class="demo-stage demo-schematic">
    <span class="schem-kicker">${catBadge}</span>
    <code class="schem-code">${escapeHtml(snippet)}</code>
  </div>`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
