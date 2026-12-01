import * as T from 'three';
import { createMarkerOrientation, updateMarkerProjection } from './marker-view.js';

const support = '#4f496a';
const platform = '#e2def3';
const violet = '#7362dd';
const orange = '#f26735';

function box(group, width, height, depth, color, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(new T.BoxGeometry(width, height, depth), new T.MeshStandardMaterial({ color, roughness: .64 }));
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

function pendulum() {
  const object = new T.Group();
  const y = .275;
  box(object, .25, .012, .12, platform, 0, .006);
  for (const x of [-.107, .107]) box(object, .012, y, .012, support, x, y / 2, -.035);
  box(object, .226, .012, .016, support, 0, y, -.035);
  box(object, .012, .012, .068, support, 0, y, -.01);

  const arm = new T.Group();
  arm.position.set(0, y, .025);
  object.add(arm);
  const string = box(arm, .003, 1, .003, violet);
  const bob = new T.Mesh(new T.SphereGeometry(.021, 24, 16), new T.MeshStandardMaterial({ color: orange, roughness: .32 }));
  arm.add(bob);

  return { object, update({ length, theta }) {
    const distance = length * .108;
    arm.rotation.z = theta;
    string.position.y = -distance / 2;
    string.scale.y = distance;
    bob.position.y = -distance;
  } };
}

function spring() {
  const object = new T.Group();
  box(object, .34, .012, .13, platform, 0, .006);
  box(object, .013, .061, .102, support, -.149, .039);
  box(object, .002, .002, .116, violet, .047, .013);
  const load = box(object, .046, .044, .058, orange, .047, .034);

  const start = -.142;
  // Stretch an existing helix instead of rebuilding geometry as the load moves.
  const points = Array.from({ length: 65 }, (_, i) => {
    const t = i / 64;
    const angle = t * Math.PI * 16;
    return new T.Vector3(t, Math.sin(angle) * .007, Math.cos(angle) * .007);
  });
  const helix = new T.CatmullRomCurve3(points);
  const coil = new T.Mesh(new T.TubeGeometry(helix, 96, .0017, 6), new T.MeshStandardMaterial({ color: violet }));
  coil.position.set(start, .034, 0);
  object.add(coil);
  return { object, update({ displacement }) {
    load.position.x = .047 + displacement * .32;
    coil.scale.x = load.position.x - .023 - start;
  } };
}

function incline() {
  const object = new T.Group();
  const rampLength = .255;
  box(object, .31, .012, .15, platform, 0, .006);
  const supportLeg = box(object, .014, 1, .1, support);
  const slope = new T.Group();
  slope.position.set(.13, .021, 0);
  object.add(slope);
  box(slope, rampLength, .009, .104, violet, -rampLength / 2);
  const load = box(slope, .042, .033, .059, orange, -.2, .021);
  return { object, update({ tilt, progress }) {
    slope.rotation.z = -tilt;
    const height = rampLength * Math.sin(tilt);
    supportLeg.scale.y = height;
    supportLeg.position.set(slope.position.x - rampLength * Math.cos(tilt), .012 + height / 2, 0);
    load.position.x = -.229 + .204 * progress;
  } };
}

export function createPhysicsARScene(container, video, refresh) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0, 0);
  container.append(renderer.domElement);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(45, 1, .02, 10);
  const anchor = new T.Group();
  anchor.visible = false;
  scene.add(anchor);
  scene.add(new T.HemisphereLight('#fff8f1', '#50496b', 2));
  const key = new T.DirectionalLight('#ffffff', 2.1);
  key.position.set(-1, 2, 2);
  scene.add(key);

  const demos = { pendulum: pendulum(), spring: spring(), incline: incline() };
  const position = new T.Vector3();
  const rotation = new T.Quaternion();
  const orientation = createMarkerOrientation();
  let visibleDemo;
  let scaleLocked = false;
  let width = 0;
  let height = 0;
  const observer = new ResizeObserver(() => {
    const nextWidth = container.clientWidth;
    const nextHeight = container.clientHeight;
    if (!nextWidth || !nextHeight || (width === nextWidth && height === nextHeight)) return;
    width = nextWidth;
    height = nextHeight;
    renderer.setSize(width, height, false);
    refresh();
  });
  observer.observe(container);

  function setPose(pose) {
    if (!pose) {
      anchor.visible = false;
      return;
    }
    position.fromArray(pose.position);
    orientation(pose, rotation);
    if (!scaleLocked) {
      updateMarkerProjection(camera, video, width || container.clientWidth, height || container.clientHeight);
      const verticalSpan = -2 * position.z * Math.tan(T.MathUtils.degToRad(camera.fov / 2));
      const horizontalSpan = verticalSpan * camera.aspect;
      // Pick a scale once at placement so moving the phone still changes apparent size.
      anchor.scale.setScalar(Math.min(.72, horizontalSpan / .6, verticalSpan / .58));
      scaleLocked = true;
    }
    if (anchor.visible) {
      anchor.position.lerp(position, .55);
      anchor.quaternion.slerp(rotation, .36);
    } else {
      anchor.position.copy(position);
      anchor.quaternion.copy(rotation);
      anchor.visible = true;
    }
  }

  function resetPlacement() {
    anchor.visible = false;
    scaleLocked = false;
  }

  function draw(id, state) {
    const next = demos[id];
    if (visibleDemo !== next) {
      if (visibleDemo) anchor.remove(visibleDemo.object);
      anchor.add(next.object);
      visibleDemo = next;
    }
    updateMarkerProjection(camera, video, width, height);
    next.update(state);
    renderer.render(scene, camera);
  }

  return { setPose, resetPlacement, draw };
}
