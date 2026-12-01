import * as T from 'three';
import { markerFocalLength } from './marker-pose.js';

export function updateMarkerProjection(camera, video, width, height) {
  const { videoWidth, videoHeight } = video;
  if (!videoWidth || !videoHeight || !width || !height) return;
  const cover = Math.max(width / videoWidth, height / videoHeight);
  const focal = markerFocalLength(videoWidth, videoHeight) * cover;
  camera.aspect = width / height;
  camera.fov = T.MathUtils.radToDeg(2 * Math.atan(height / (2 * focal)));
  camera.updateProjectionMatrix();
}

export function createMarkerOrientation() {
  const right = new T.Vector3();
  const up = new T.Vector3();
  const down = new T.Vector3();
  const basis = new T.Matrix4();
  return (pose, quaternion) => {
    right.fromArray(pose.right).normalize();
    down.fromArray(pose.down);
    up.crossVectors(down, right).normalize();
    down.crossVectors(right, up).normalize();
    quaternion.setFromRotationMatrix(basis.makeBasis(right, up, down));
  };
}
