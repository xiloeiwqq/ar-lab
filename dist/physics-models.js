const gravity = 9.81;
const radians = Math.PI / 180;
const slopeLength = 3;

const length = { id: 'length', label: 'Длина нити', unit: 'м', min: .6, max: 2, step: .05, initial: 1.4 };
const releaseAngle = { id: 'angle', label: 'Начальный угол', unit: '°', min: 5, max: 20, step: 1, initial: 17 };
const stiffness = { id: 'stiffness', label: 'Жёсткость пружины', unit: 'Н/м', min: 10, max: 80, step: 1, initial: 25 };
const mass = { id: 'mass', label: 'Масса груза', unit: 'кг', min: .15, max: 1.5, step: .05, initial: .8 };
const amplitude = { id: 'amplitude', label: 'Начальное смещение', unit: 'м', min: .05, max: .22, step: .01, initial: .16 };
const incline = { id: 'angle', label: 'Угол наклона', unit: '°', min: 10, max: 45, step: 1, initial: 23 };
const friction = { id: 'friction', label: 'Коэффициент трения', unit: '', min: 0, max: .8, step: .01, initial: .2 };

export const models = [
  {
    id: 'pendulum',
    name: 'Маятник',
    title: 'Колебания маятника',
    parameters: [length, releaseAngle],
    metrics: [['Период (прибл.)', 'с'], ['Угол', '°'], ['Скорость', 'м/с']],
    equation: 'T ≈ 2π√(L/g)',
    description: 'При малых углах длинный маятник колеблется медленнее. Сопротивлением воздуха пренебрегаем.',
    sample({ length, angle }, time) {
      const omega = Math.sqrt(gravity / length);
      const theta = angle * radians * Math.cos(omega * time);
      const speed = Math.abs(length * angle * radians * omega * Math.sin(omega * time));
      return { length, theta, angle, values: [2 * Math.PI / omega, theta / radians, speed] };
    },
    draw: drawPendulum,
  },
  {
    id: 'spring',
    name: 'Пружина',
    title: 'Груз на пружине',
    parameters: [stiffness, mass, amplitude],
    metrics: [['Период', 'с'], ['Смещение', 'м'], ['Сила', 'Н']],
    equation: 'F = −kx    T = 2π√(m/k)',
    description: 'Пружина тянет груз к положению равновесия. На горизонтальной поверхности в этой модели трения нет.',
    sample({ stiffness, mass, amplitude }, time) {
      const omega = Math.sqrt(stiffness / mass);
      const displacement = amplitude * Math.cos(omega * time);
      return { displacement, amplitude, values: [2 * Math.PI / omega, displacement, -stiffness * displacement] };
    },
    draw: drawSpring,
  },
  {
    id: 'incline',
    name: 'Наклонная плоскость',
    title: 'Движение по наклонной плоскости',
    parameters: [incline, friction],
    metrics: [['Ускорение', 'м/с²'], ['Скорость', 'м/с'], ['Путь', 'м']],
    equation: 'a = g(sin α − μ cos α)',
    description: 'Длина склона — 3 м. Используем один коэффициент для трения покоя и скольжения. Если трение удерживает брусок, ускорение равно нулю.',
    sample({ angle, friction }, time) {
      const tilt = angle * radians;
      const acceleration = Math.max(0, gravity * (Math.sin(tilt) - friction * Math.cos(tilt)));
      const duration = acceleration ? Math.sqrt(2 * slopeLength / acceleration) : Infinity;
      const elapsed = Math.min(time, duration);
      const distance = Math.min(slopeLength, .5 * acceleration * elapsed ** 2);
      return {
        tilt,
        progress: distance / slopeLength,
        blocked: acceleration === 0,
        finished: time >= duration,
        values: [acceleration, acceleration * elapsed, distance],
      };
    },
    draw: drawIncline,
  },
];

function line(ctx, color, width, ...points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function circle(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
}

function block(ctx, x, y, width, height, color) {
  ctx.fillStyle = color;
  if (!ctx.roundRect) {
    ctx.fillRect(x, y, width, height);
    return;
  }
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 10);
  ctx.fill();
}

function drawPendulum(ctx, { length, theta, angle }, colors) {
  const x = 340;
  const y = 70;
  const arm = length * 128;
  const bobX = x + arm * Math.sin(theta);
  const bobY = y + arm * Math.cos(theta);
  ctx.setLineDash([6, 8]);
  line(ctx, colors.guide, 2, [x, y], [x, 367]);
  ctx.beginPath();
  ctx.arc(x, y, arm, Math.PI / 2 - angle * radians, Math.PI / 2 + angle * radians);
  ctx.stroke();
  ctx.setLineDash([]);
  line(ctx, colors.ink, 4, [x, y], [bobX, bobY]);
  line(ctx, colors.guide, 5, [245, y], [435, y]);
  circle(ctx, x, y, 7, colors.accent);
  circle(ctx, bobX, bobY, 35, colors.tint);
  circle(ctx, bobX, bobY, 25, colors.orange);
  circle(ctx, bobX - 7, bobY - 8, 6, '#fff9');
}

function drawSpring(ctx, { displacement, amplitude }, colors) {
  const start = 105;
  const center = 399;
  const y = 227;
  const x = center + displacement * 735;
  const max = amplitude * 735;
  ctx.setLineDash([5, 7]);
  line(ctx, colors.guide, 2, [center, 145], [center, 327]);
  ctx.setLineDash([]);
  line(ctx, colors.guide, 3, [center - max, 318], [center + max, 318]);
  for (const tick of [center - max, center, center + max]) {
    line(ctx, colors.guide, 2, [tick, 310], [tick, 326]);
  }
  line(ctx, colors.guide, 5, [start, 178], [start, 263], [600, 263]);
  for (let i = 0; i < 5; i++) line(ctx, colors.guide, 2, [start - 16, 185 + 16 * i], [start, 177 + 16 * i]);
  const contacts = [[start, y], [start + 12, y]];
  const end = x - 35;
  for (let step = 1; step <= 16; step++) {
    const position = start + 12 + (end - start - 24) * step / 17;
    contacts.push([position, y + (step % 2 ? -15 : 15)]);
  }
  contacts.push([end - 9, y], [end, y]);
  line(ctx, colors.accent, 4, ...contacts);
  block(ctx, x - 35, y - 33, 70, 67, colors.orange);
  circle(ctx, x, y, 8, '#fff9');
}

function drawIncline(ctx, { tilt, progress }, colors) {
  const base = 335;
  const slope = 415;
  const left = 137;
  const right = left + slope * Math.cos(tilt);
  const top = base - slope * Math.sin(tilt);
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(right, base);
  ctx.lineTo(left, base);
  ctx.closePath();
  ctx.fillStyle = colors.tint;
  ctx.fill();
  line(ctx, colors.guide, 3, [81, base], [599, base]);
  line(ctx, colors.accent, 4, [left, top], [right, base]);
  ctx.save();
  ctx.translate(left, top);
  ctx.rotate(tilt);
  const position = (slope - 70) * progress + 5;
  block(ctx, position, -44, 62, 44, colors.orange);
  circle(ctx, position + 31, -25, 6, '#fff9');
  ctx.restore();
}
