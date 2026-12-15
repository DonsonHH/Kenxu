// Motion communicates a user's action; polling never starts an animation.
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let modality='idle';
const active=new Set();
document.addEventListener('pointerdown',()=>{modality='pointer';document.body.dataset.input='pointer';},{capture:true});
document.addEventListener('keydown',()=>{modality='keyboard';document.body.dataset.input='keyboard';stopMotion();},{capture:true});
reduced.addEventListener('change',()=>{stopMotion();});
export const pointerMotion=()=>modality==='pointer'&&!reduced.matches;


const easeOut = 'cubic-bezier(0.23, 1, 0.32, 1)';

function stopMotion() {
  for (const animation of active) animation.cancel();
  active.clear();
}

function play(element, frames, duration, delay = 0, options = {}) {
  if (!element?.animate || reduced.matches || document.hidden) return;
  const animation = element.animate(frames, { duration, delay, easing: easeOut, fill: 'backwards', ...options });
  active.add(animation);
  animation.finished.catch(() => {}).finally(() => active.delete(animation));
}

const rise = [
  { opacity: 0, transform: 'translateY(9px)' },
  { opacity: 1, transform: 'translateY(0)' },
];

export function revealPanel(element) {
  stopMotion();
  if (!element || !pointerMotion()) return;
  const items = [...element.children].filter(child => !child.hidden).slice(0, 4);
  if (!element.matches('section[data-panel]') || items.length < 2) {
    play(element, rise, 180);
    return;
  }
  items.forEach((item, index) => play(item, rise, 220, index * 30));
}

export function moveSelection(previous, next) {
  if (!previous || !next || !pointerMotion() || matchMedia('(max-width:850px)').matches) return;
  const distance = previous.offsetTop - next.offsetTop;
  if (!distance || !window.KeyframeEffect || !('pseudoElement' in KeyframeEffect.prototype)) return;
  play(next, [
    { transform: 'translateY(' + distance + 'px)', opacity: .45 },
    { transform: 'translateY(0)', opacity: 1 },
  ], 220, 0, { pseudoElement: '::before' });
}

export function revealView(element, { initial = false } = {}) {
  stopMotion();
  if (!element || modality === 'keyboard' || (!initial && !pointerMotion())) return;
  if (element.id === 'login-view') {
    play(element.querySelector('#login-scene'), [
      { opacity: .75, transform: 'scale(1.055)' },
      { opacity: 1, transform: 'scale(1)' },
    ], 600);
    play(element.querySelector('.intro-caption'), rise, 300, 60);
    play(element.querySelector('.login-card'), rise, 250, 30);
    return;
  }
  play(element, [{ opacity: .38 }, { opacity: 1 }], 180);
  const dashboard = element.querySelector('[data-panel="dashboard"]:not([hidden])');
  if (!dashboard) return;
  const sections = dashboard.querySelectorAll('.dashboard-lead, .stats, .charts-grid');
  sections.forEach((section, index) => play(section, rise, 250, index * 30));
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopMotion();
});
