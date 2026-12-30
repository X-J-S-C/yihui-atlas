// All anchors below are fractions of the original artwork, never the viewport.
import { clamp, lerp, smoothstep } from '../engine.js';
import interpolateZoom from '../vendor/d3-zoom-interpolator.js';

const ink = '#ffe1a1';
const arc = Math.PI * 2;

// Each study has one continuous control. Hover scrubs it; leaving resumes the study.
function study(draw, axis = 'x', seconds = 8) {
  return (ctx, w, h, t, state) => {
    const { img, pointer } = state;
    if (!img?.width) return;
    const v = pointer?.inside ? clamp(pointer[axis]) : (1 - Math.cos(arc * t / seconds)) / 2;
    ctx.save();
    ctx.fillStyle = '#191b1c';
    ctx.fillRect(0, 0, w, h);
    draw(ctx, w, h, img, v);
    ctx.restore();
  };
}

// Project a chosen crop into the stage, retaining the photo's native aspect ratio.
function view(ctx, w, h, img, cx = .5, cy = .5, width = 1, height = 1, inset = 0) {
  const scale = Math.min((w - 2 * inset) / (width * img.width), (h - 2 * inset) / (height * img.height));
  const iw = img.width * scale, ih = img.height * scale;
  const x = u => w / 2 + (u - cx) * iw;
  const y = u => h / 2 + (u - cy) * ih;
  ctx.beginPath();
  ctx.rect(x(cx - width / 2), y(cy - height / 2), width * iw, height * ih);
  ctx.clip();
  ctx.drawImage(img, x(0), y(0), iw, ih);
  return { x, y, iw, ih };
}

// A D3 camera travels in isotropic source units. Keep the frame inside the original.
function camera(img, from, to, v) {
  const aspect = img.height / img.width;
  const pose = ([x, y, width]) => [x, y * aspect, width];
  const [cx, cy, width] = interpolateZoom.rho(1.1)(pose(from), pose(to))(v);
  return [cx, cy / aspect, Math.min(1, width)];
}

function stroke(ctx, points, opacity = 1, color = ink, size = 1.25) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.lineWidth = size;
  ctx.strokeStyle = color;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.shadowColor = '#17150ecd';
  ctx.shadowBlur = 2.5;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.stroke();
  ctx.restore();
}

function trace(ctx, m, a, b, v, opacity = 1) {
  stroke(ctx, [[m.x(a[0]), m.y(a[1])], [m.x(lerp(a[0], b[0], v)), m.y(lerp(a[1], b[1], v))]], opacity);
}

// Soften high frequencies as one would when squinting at the canvas from afar.
const weight = study((ctx, w, h, img, v) => {
  const m = view(ctx, w, h, img);
  ctx.filter = `grayscale(${v}) blur(${v * h * .022}px) contrast(${1 + v * .42})`;
  ctx.drawImage(img, m.x(0), m.y(0), m.iw, m.ih);
});

const figure = study((ctx, w, h, img, v) => {
  const [x, y, s] = camera(img, [.5, .5, 1], [.592, .373, .34], v);
  ctx.filter = `grayscale(${v}) contrast(${1 + 1.65 * v})`;
  view(ctx, w, h, img, x, y, s, s);
});

const lead = study((ctx, w, h, img, v) => {
  // Fixed subject scale: only the distance between nose and right edge changes.
  const width = .61, right = lerp(.644, .987, v);
  const m = view(ctx, w, h, img, right - width / 2, .195, width, .365);
  const y = m.y(.182), x = m.x(right) - 3;
  stroke(ctx, [[m.x(.633), y], [x, y]], .74, '#fff3d3', 1);
  stroke(ctx, [[x,y-4],[x,y+4]], .8);
});

const headroom = study((ctx, w, h, img, v) => {
  const top = lerp(.008, .17, v);
  const m = view(ctx, w, h, img, .47, top + .22, .826, .44);
  const edge = m.y(top), crown = m.y(.135), x = m.x(.26);
  const eyes = m.y(.283);
  stroke(ctx, [[m.x(.057), eyes], [m.x(.35), eyes]], .72);
  stroke(ctx, [[m.x(.635), eyes], [m.x(.883), eyes]], .72);
  if (crown > edge) stroke(ctx, [[x, edge], [x, crown], [m.x(.466), crown]], .85);
}, 'y');

const gaze = study((ctx,w,h,img,v) => {
  const m = view(ctx,w,h,img,.48,.418,.804,.8);
  const page = [.463,.513];
  const alpha = 1 - .75 * smoothstep(.8,1,v);
  trace(ctx,m,[.4,.265],page,smoothstep(0,.59,v),alpha);
  trace(ctx,m,[.549,.259],page,smoothstep(.17,.76,v),alpha);
  const r = h * lerp(.028,.16,smoothstep(.46,1,v));
  const g = ctx.createRadialGradient(m.x(page[0]),m.y(page[1]),0,m.x(page[0]),m.y(page[1]),r);
  g.addColorStop(0,`rgba(255,222,146,${.48*v})`);g.addColorStop(1,'rgba(255,222,146,0)');
  ctx.fillStyle = g; ctx.fillRect(0,0,w,h);
});

const tangent = study((ctx,w,h,img,v) => {
  const right = .604 + .201 * v;
  const m = view(ctx,w,h,img,right-.257,.305,.514,.51);
  const x = m.x(right)-1;
  stroke(ctx,[[x,m.y(.05)],[x,m.y(.56)]],.96,v<.08?'#fe9166':ink,2);
  trace(ctx,m,[.605,.328],[right,.328],1,.72);
});

const odds = study((ctx,w,h,img,v) => {
  const m = view(ctx,w,h,img);
  // The right pear disappears under the darkroom mask, not a fabricated background.
  const cut = m.x(.595 + .405 * v);
  ctx.fillStyle = '#100f0edb';ctx.fillRect(cut,0,w-cut,h);
  stroke(ctx,[[cut,0],[cut,h]],.84);
});

const diagonal = study((ctx,w,h,img,v) => {
  const m = view(ctx,w,h,img);
  trace(ctx,m,[.44,0],[.265,.249],smoothstep(0,.63,v),.86);
  trace(ctx,m,[1,.621],[.339,.39],smoothstep(.1,.78,v),.95);
  trace(ctx,m,[.993,.989],[.343,.499],smoothstep(.22,.98,v),.8);
});

const triangle = study((ctx,w,h,img,v) => {
  const m = view(ctx,w,h,img);
  const apex=[.46,.163], left=[.093,.727], right=[.848,.799];
  trace(ctx,m,apex,left,smoothstep(0,.41,v));
  trace(ctx,m,apex,right,smoothstep(.12,.61,v));
  trace(ctx,m,left,right,smoothstep(.55,.97,v));
});

// Trace the actual meanders from the foreground upstream, not an idealized S.
const river = study((ctx,w,h,img,v) => {
  const m = view(ctx,w,h,img), {x,y} = m;
  ctx.beginPath();ctx.moveTo(x(1),y(.881));
  ctx.bezierCurveTo(x(.76),y(.85),x(.443),y(.76),x(.358),y(.697));
  ctx.bezierCurveTo(x(.24),y(.641),x(.297),y(.65),x(.515),y(.602));
  ctx.bezierCurveTo(x(.652),y(.565),x(.799),y(.536),x(.739),y(.519));
  ctx.quadraticCurveTo(x(.644),y(.496),x(.514),y(.475));
  ctx.setLineDash([v * m.iw * 1.38, 2 * m.iw]);
  ctx.lineCap='round';ctx.lineWidth=2;ctx.strokeStyle='#145963dc';ctx.stroke();
}, 'x', 10);

const focalPoint = study((ctx, w, h, img, v) => {
  // Keep the fallen flower in colour while the bouquet fades to monochrome.
  const m = view(ctx, w, h, img);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.ellipse(m.x(.672), m.y(.889), m.iw * .09, m.ih * .071, 0, 0, arc);
  ctx.clip('evenodd');
  ctx.filter = `grayscale(${v}) brightness(${1 - .58 * v})`;
  ctx.drawImage(img, m.x(0), m.y(0), m.iw, m.ih);
});

const horizon = study((ctx,w,h,img,v) => {
  // A fixed crop small enough to place this very low horizon on either third.
  const line=.826, height=.255, top=line-height*lerp(.333,.67,v);
  const m=view(ctx,w,h,img,.665,top+height/2,.405,height);
  const y=m.y(line);
  stroke(ctx,[[m.x(.463),y],[m.x(.53),y]],.96);
  stroke(ctx,[[m.x(.798),y],[m.x(.867),y]],.96);
}, 'y');

const cropped = study((ctx,w,h,img,v) => {
  const m = view(ctx,w,h,img);
  const left=m.x(.35 * v), right=m.x(1-.167*v);
  ctx.fillStyle='#0e1011dd';ctx.fillRect(0,0,left,h);ctx.fillRect(right,0,w-right,h);
  stroke(ctx,[[left,0],[left,h]],.72);stroke(ctx,[[right,0],[right,h]],.72);
});

const margin = study((ctx,w,h,img,v) => {
  ctx.fillStyle='#e9dfc9';ctx.fillRect(0,0,w,h);
  const [cx,cy,s]=camera(img,[.602,.451,.303],[.5,.5,1],v);
  view(ctx,w,h,img,cx,cy,s,s,h*.062*v);
});

const dome = study((ctx,w,h,img,v) => {
  const m = view(ctx,w,h,img);
  // A moving annulus follows the real rings of coffers on the way to the oculus.
  const radius=lerp(.78,.115,v)*m.ih;
  const g=ctx.createRadialGradient(w/2,h/2,radius*.8,w/2,h/2,radius*1.19);
  g.addColorStop(0,'rgba(255,221,155,0)');g.addColorStop(.5,'rgba(255,221,155,.39)');g.addColorStop(1,'rgba(255,221,155,0)');
  ctx.globalCompositeOperation='screen';ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
});

export const COMPOSITION_A = {
  'visual-weight-balance': weight,
  'figure-ground-separation': figure,
  'lead-room-looking-space': lead,
  'headroom-framing': headroom,
  'eye-line-gaze-vector': gaze,
  'tangent-avoidance': tangent,
  'rule-of-odds': odds,
  'dynamic-diagonal': diagonal,
  'triangular-stability': triangle,
  's-curve-flow': river,
  'focal-point-isolation': focalPoint,
  'horizon-placement': horizon,
  'cropped-tension': cropped,
  'breathing-room-margin': margin,
  'radial-convergence': dome,
};
