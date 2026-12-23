import * as THREE from 'three';
import { createClockFaceTexture } from './textures';

export interface WallClockRig {
  group: THREE.Group;
  update: (date: Date) => void;
}

export function buildAnalogClock(): WallClockRig {
  const group = new THREE.Group();
  group.name = 'analog-wall-clock';

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xa6833c,
    metalness: 0.82,
    roughness: 0.34,
  });

  const casingMat = new THREE.MeshStandardMaterial({
    color: 0x26211b,
    metalness: 0.3,
    roughness: 0.58,
  });

  // Back wooden/metal casing
  const casing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.34, 0.085, 36),
    casingMat,
  );
  casing.rotation.x = Math.PI / 2;
  casing.castShadow = true;
  casing.receiveShadow = true;
  group.add(casing);

  // Brass bezel ring
  const bezel = new THREE.Mesh(
    new THREE.TorusGeometry(0.305, 0.024, 14, 42),
    brassMat,
  );
  bezel.position.z = 0.04;
  bezel.castShadow = true;
  group.add(bezel);

  // Clock dial face
  const faceTex = createClockFaceTexture();
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.295, 36),
    new THREE.MeshStandardMaterial({
      map: faceTex,
      roughness: 0.72,
      metalness: 0.04,
      emissive: new THREE.Color(0x2d2415),
      emissiveIntensity: 0.18,
    }),
  );
  face.position.z = 0.044;
  face.receiveShadow = true;
  group.add(face);

  // Hour hand pivot
  const hourHand = new THREE.Group();
  hourHand.position.z = 0.052;
  const hourBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, 0.16, 0.006),
    new THREE.MeshStandardMaterial({ color: 0x161412, roughness: 0.4, metalness: 0.5 }),
  );
  hourBar.position.y = 0.068;
  hourHand.add(hourBar);
  group.add(hourHand);

  // Minute hand pivot
  const minuteHand = new THREE.Group();
  minuteHand.position.z = 0.059;
  const minuteBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.22, 0.006),
    new THREE.MeshStandardMaterial({ color: 0x161412, roughness: 0.4, metalness: 0.5 }),
  );
  minuteBar.position.y = 0.095;
  minuteHand.add(minuteBar);
  group.add(minuteHand);

  // Second hand pivot (vintage crimson needle)
  const secondHand = new THREE.Group();
  secondHand.position.z = 0.066;
  const secondBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.005, 0.245, 0.004),
    new THREE.MeshStandardMaterial({
      color: 0xa4342e,
      roughness: 0.35,
      metalness: 0.3,
    }),
  );
  secondBar.position.y = 0.095;
  secondHand.add(secondBar);
  group.add(secondHand);

  // Center pin cap
  const pinCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, 0.014, 16),
    brassMat,
  );
  pinCap.rotation.x = Math.PI / 2;
  pinCap.position.z = 0.07;
  group.add(pinCap);

  // Subtle glass cover
  const glass = new THREE.Mesh(
    new THREE.CircleGeometry(0.295, 36),
    new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      transparent: true,
      opacity: 0.07,
      roughness: 0.08,
      metalness: 0.1,
    }),
  );
  glass.position.z = 0.074;
  group.add(glass);

  const update = (date: Date) => {
    const ms = date.getMilliseconds();
    const sec = date.getSeconds() + ms / 1000;
    const min = date.getMinutes() + sec / 60;
    const hr = (date.getHours() % 12) + min / 60;

    // Negative rotation around +Z turns clockwise when facing the viewer (+Z)
    hourHand.rotation.z = -(hr / 12) * Math.PI * 2;
    minuteHand.rotation.z = -(min / 60) * Math.PI * 2;
    // Crisp subtle tick feel with tiny sweep
    secondHand.rotation.z = -(Math.floor(sec) / 60) * Math.PI * 2;
  };

  update(new Date());

  return { group, update };
}
