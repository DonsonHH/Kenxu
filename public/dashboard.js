const trends = new Map();

function plot(canvas, values, color) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height || !values.length) return;

  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const ctx = canvas.getContext('2d');
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.scale(ratio, ratio);
  const min = Math.min(...values);
  const range = Math.max(...values) - min;
  const y = value => range ? height - 5 - (height - 10) * (value - min) / range : height / 2;
  const spacing = (width - 4) / Math.max(values.length - 1, 1);
  const line = new Path2D();
  line.moveTo(2, y(values[0]));
  for (let i = 1; i < values.length; i++) {
    const x = 2 + i * spacing;
    const mid = x - spacing / 2;
    line.bezierCurveTo(mid, y(values[i - 1]), mid, y(values[i]), x, y(values[i]));
  }
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.stroke(line);
  const wash = ctx.createLinearGradient(0, 0, 0, height);
  wash.addColorStop(0, color + '40');
  wash.addColorStop(1, color + '00');
  line.lineTo(width - 2, height);
  line.lineTo(2, height);
  ctx.fillStyle = wash;
  ctx.fill(line);
}

const resize = new ResizeObserver(entries => {
  for (const { target } of entries) {
    const series = trends.get(target);
    if (series) plot(target, series.values, series.color);
  }
});

function setTrend(id, values, color, label) {
  const canvas = document.getElementById(id);
  const last = trends.get(canvas);
  if (!last) resize.observe(canvas);
  if (last && last.values.length === values.length && last.values.every((v, i) => v === values[i])) return;
  trends.set(canvas, { values, color });
  canvas.title = label;
  if (values.length) plot(canvas, values, color);
  else canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
}

export function renderTrends(daily) {
  const totals = daily.map(day => day.up + day.down);
  setTrend('today-spark', totals.slice(-7), '#497deb', '近 7 天每日用量');
  let sum = 0;
  setTrend('total-spark', totals.map(amount => sum += amount), '#ec8959', '近 30 天累计趋势');
}

export function clearTrends() {
  resize.disconnect();
  for (const canvas of trends.keys()) {
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  }
  trends.clear();
}
