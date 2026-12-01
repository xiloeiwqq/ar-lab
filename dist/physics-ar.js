import { trackTableMarker } from './marker-tracker.js';

export function connectPhysicsAR(section, { refresh, pause, report }) {
  const get = (id) => section.querySelector(`#physics-${id}`);
  const open = get('ar-open');
  const close = get('ar-close');
  const video = get('ar-video');
  const container = get('ar-renderer');
  const diagram = get('canvas');
  const dock = get('ar-dock');
  const pane = get('ar-settings');
  const toggle = get('ar-settings-toggle');
  const notice = get('ar-status');
  const markerLink = get('ar-marker');
  const replace = get('ar-replace');
  let session;
  let scene;
  let stopTracking;

  const controls = [
    [get('experiments'), pane],
    [get('parameters'), pane],
    [get('metrics'), get('ar-controls')],
    [get('run'), get('ar-controls')],
  ].map(([node, destination]) => {
    const home = document.createComment(node.id);
    node.before(home);
    return { node, destination, home };
  });

  function setPane(opened) {
    pane.hidden = !opened;
    toggle.setAttribute('aria-expanded', String(opened));
    toggle.textContent = opened ? 'Закрыть настройки' : 'Параметры и опыты';
  }

  function setLayout(active) {
    section.classList.toggle('physics-ar-active', active);
    document.body.classList.toggle('physics-ar-open', active);
    get('ar-top').hidden = !active;
    dock.hidden = !active;
    diagram.hidden = active;
    container.hidden = !active;
    setPane(false);
    for (const { node, destination, home } of controls) {
      if (active) {
        destination.insertBefore(node, destination === pane ? null : toggle);
      } else {
        home.after(node);
      }
    }
  }

  function setTracking(state) {
    session.state = state;
    const messages = {
      loading: 'Включаем камеру…',
      waiting: 'Положите QR-код на стол и наведите камеру.',
      code: 'Покажите камере детали стола рядом с кодом.',
      surface: 'Опыт закреплён на столе.',
      lost: 'Привязка потеряна. Верните в кадр тот же участок стола.',
    };
    notice.textContent = messages[state];
    markerLink.hidden = state === 'loading' || state === 'surface';
    replace.hidden = state !== 'lost' && state !== 'surface';
  }

  function finish(message, focus = true) {
    if (!session) return;
    const { stream } = session;
    session = undefined;
    stopTracking?.();
    stopTracking = undefined;
    for (const track of stream?.getTracks() ?? []) track.stop();
    video.srcObject = null;
    video.hidden = true;
    scene?.resetPlacement();
    setLayout(false);
    refresh();
    if (message) report(message);
    if (focus) open.focus({ preventScroll: true });
  }

  function beginTracking(active) {
    stopTracking?.();
    active.placed = false;
    scene.resetPlacement();
    setTracking('waiting');
    const failed = () => {
      if (session !== active) return;
      finish('Не удалось продолжить AR. Опыт открыт в обычном режиме.');
    };
    try {
      stopTracking = trackTableMarker(video, (pose, tracking) => {
        if (session !== active) return;
        if (!pose && active.placed) pause('Пауза: верните участок стола в кадр.');
        active.placed = Boolean(pose);
        scene.setPose(pose);
        const state = tracking ?? 'lost';
        if (state !== active.state) setTracking(state);
        refresh();
      }, failed);
    } catch {
      failed();
      return;
    }
    refresh();
  }

  async function start() {
    if (session) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      report('Камера недоступна в этом браузере.');
      return;
    }
    pause();
    const active = { placed: false };
    session = active;
    setLayout(true);
    setTracking('loading');
    close.focus({ preventScroll: true });
    try {
      const camera = navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      const stream = camera.then((value) => {
        if (session === active) active.stream = value;
        else for (const track of value.getTracks()) track.stop();
        return value;
      });
      const [media, module] = await Promise.all([stream, scene ? null : import('./physics-ar-scene.js')]);
      if (session !== active) return;
      if (module) scene = module.createPhysicsARScene(container, video, refresh);
      for (const track of media.getVideoTracks()) {
        track.addEventListener('ended', () => {
          if (session === active) finish('Камера отключилась. Опыт открыт в обычном режиме.');
        }, { once: true });
      }
      video.srcObject = media;
      await video.play();
      if (session !== active) return;
      video.hidden = false;
      beginTracking(active);
    } catch (error) {
      if (session !== active) return;
      finish(error.name === 'NotAllowedError' ? 'Нет разрешения на доступ к камере.' : 'Не удалось открыть AR.');
    }
  }

  open.disabled = false;
  open.addEventListener('click', start);
  close.addEventListener('click', () => finish());
  toggle.addEventListener('click', () => setPane(pane.hidden));
  replace.addEventListener('click', () => {
    if (!session) return;
    pause();
    beginTracking(session);
    close.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', (event) => {
    if (!session || event.key !== 'Escape') return;
    if (pane.hidden) finish();
    else {
      setPane(false);
      toggle.focus({ preventScroll: true });
    }
  });
  window.addEventListener('pagehide', () => finish('', false));

  return {
    get active() { return Boolean(session); },
    get ready() { return !session || session.placed; },
    draw(id, state) { scene?.draw(id, state); },
  };
}
