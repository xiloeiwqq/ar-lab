import { models } from './physics-models.js';
import { connectPhysicsAR } from './physics-ar.js';

const diagramWidth = 680;
const diagramHeight = 394;
const number = new Intl.NumberFormat('ru', { maximumFractionDigits: 2 });
const measure = (value, unit) => number.format(value) + (unit === '°' ? unit : unit ? ` ${unit}` : '');

export function openPhysics(section) {
  const get = (id) => section.querySelector(`#physics-${id}`);
  const canvas = get('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D unavailable');

  const play = get('play');
  const reset = get('reset');
  const status = get('status');
  let model;
  let parameters;
  let readingNodes;
  let colors;
  let time = 0;
  let previous;
  let frame;
  let finished = false;

  function readTheme() {
    const style = getComputedStyle(section);
    colors = {
      ink: style.getPropertyValue('--text').trim(),
      guide: style.getPropertyValue('--muted').trim(),
      accent: style.getPropertyValue('--accent').trim(),
      orange: style.getPropertyValue('--orange').trim(),
      tint: style.getPropertyValue('--accent-soft').trim(),
    };
  }

  function draw(state) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * density);
    const pixelHeight = Math.round(height * density);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    const scale = Math.min(pixelWidth / diagramWidth, pixelHeight / diagramHeight);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, pixelWidth, pixelHeight);
    context.setTransform(scale, 0, 0, scale, (pixelWidth - diagramWidth * scale) / 2, (pixelHeight - diagramHeight * scale) / 2);
    context.lineCap = 'round';
    context.lineJoin = 'round';
    model.draw(context, state, colors);
  }

  function render() {
    const state = model.sample(parameters, time);
    state.values.forEach((value, index) => {
      const text = measure(Math.abs(value) < .005 ? 0 : value, model.metrics[index][1]);
      if (readingNodes[index].textContent !== text) readingNodes[index].textContent = text;
    });
    if (ar.active) ar.draw(model.id, state);
    else draw(state);
    return state;
  }

  function pause(message = 'Пауза') {
    cancelAnimationFrame(frame);
    frame = undefined;
    previous = undefined;
    play.textContent = finished ? 'Повторить' : 'Запустить';
    status.textContent = message;
  }

  function rewind() {
    time = 0;
    finished = false;
    pause('Готов к запуску');
    render();
  }

  function advance(now) {
    if (previous !== undefined) time += Math.min((now - previous) / 1000, .25);
    previous = now;
    if (render().finished) {
      finished = true;
      pause('Брусок достиг конца склона.');
      return;
    }
    frame = requestAnimationFrame(advance);
  }

  play.addEventListener('click', () => {
    if (frame !== undefined) {
      pause();
      return;
    }
    if (!ar.ready) {
      status.textContent = 'Сначала разместите опыт на столе.';
      return;
    }
    if (finished) rewind();
    if (model.sample(parameters, time).blocked) {
      status.textContent = 'Трение удерживает брусок.';
      return;
    }
    play.textContent = 'Пауза';
    status.textContent = 'Опыт идёт';
    frame = requestAnimationFrame(advance);
  });
  reset.addEventListener('click', rewind);

  const tabs = models.map((experiment, index) => {
    const button = document.createElement('button');
    button.className = 'button secondary';
    button.type = 'button';
    button.textContent = experiment.name;
    button.addEventListener('click', () => select(index));
    return button;
  });
  get('experiments').replaceChildren(...tabs);

  function parameterControl(definition) {
    const wrapper = document.createElement('div');
    wrapper.className = 'physics-setting';
    const label = document.createElement('label');
    const value = document.createElement('span');
    const input = document.createElement('input');
    input.id = `physics-input-${definition.id}`;
    input.type = 'range';
    input.min = definition.min;
    input.max = definition.max;
    input.step = definition.step;
    input.value = parameters[definition.id];
    label.htmlFor = input.id;
    label.textContent = definition.label;
    value.setAttribute('aria-hidden', 'true');
    function updateValue() {
      value.textContent = measure(input.valueAsNumber, definition.unit);
      input.setAttribute('aria-valuetext', value.textContent);
    }
    updateValue();
    input.addEventListener('input', () => {
      parameters[definition.id] = input.valueAsNumber;
      updateValue();
      rewind();
    });
    wrapper.append(label, value, input);
    return wrapper;
  }

  function select(index) {
    const next = models[index];
    if (model === next) return;
    model = next;
    parameters = Object.fromEntries(model.parameters.map((item) => [item.id, item.initial]));
    tabs.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    get('experiment-title').textContent = model.title;
    canvas.setAttribute('aria-label', model.title);
    get('equation').textContent = model.equation;
    get('description').textContent = model.description;
    get('settings').replaceChildren(...model.parameters.map(parameterControl));
    readingNodes = [];
    get('metrics').replaceChildren(...model.metrics.map(([label]) => {
      const item = document.createElement('div');
      const term = document.createElement('dt');
      const value = document.createElement('dd');
      term.textContent = label;
      readingNodes.push(value);
      item.append(term, value);
      return item;
    }));
    rewind();
  }

  readTheme();
  const ar = connectPhysicsAR(section, {
    refresh: render,
    pause: (message) => { if (frame !== undefined) pause(message); },
    report: (message) => { status.textContent = message; },
  });
  select(0);
  play.disabled = false;
  reset.disabled = false;
  get('model').hidden = false;
  new ResizeObserver(render).observe(canvas);
  new MutationObserver(() => {
    readTheme();
    render();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && frame !== undefined) pause();
  });
}
