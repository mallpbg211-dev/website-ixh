import * as THREE from 'three';
import {
  createBrushedRoughnessTexture,
  createCompassFloorTexture,
  createContactShadowTexture,
} from './proceduralTextures';

export type FinishPresetId = 'official' | 'silver' | 'bronze';

export interface FinishPreset {
  id: FinishPresetId;
  label: string;
  swatch: string;
  accentMetal: number;
  primaryNavy: number;
  secondaryBlue: number;
  pageColor: number;
}

export const FINISH_PRESETS: Record<FinishPresetId, FinishPreset> = {
  official: {
    id: 'official',
    label: 'Resmi Navy-Emas',
    swatch: '#F5A31A',
    accentMetal: 0xf5a31a,
    primaryNavy: 0x17365d,
    secondaryBlue: 0x3978b9,
    pageColor: 0xf4f7fb,
  },
  silver: {
    id: 'silver',
    label: 'Perak Akademik',
    swatch: '#CBD5E1',
    accentMetal: 0xdbe6f2,
    primaryNavy: 0x1e3a5f,
    secondaryBlue: 0x60a5fa,
    pageColor: 0xf8fafc,
  },
  bronze: {
    id: 'bronze',
    label: 'Perunggu Klasik',
    swatch: '#D97706',
    accentMetal: 0xd98a36,
    primaryNavy: 0x182b47,
    secondaryBlue: 0x4b7cb3,
    pageColor: 0xfaf5eb,
  },
};

export interface MonumentPartMeta {
  partId: string;
  partLabel: string;
  partDesc: string;
}

export interface MonumentAssembly {
  root: THREE.Group;
  interactables: THREE.Object3D[];
  applyFinish: (presetId: FinishPresetId) => void;
  updateMeta: (studentCount: number, academicPeriod: string) => void;
  update: (elapsed: number, delta: number, explodedAmount: number, animateMotion: boolean) => void;
  dispose: () => void;
}

interface OrbitNodeState {
  ringIndex: number;
  baseAngle: number;
  speed: number;
  radius: number;
  bobOffset: number;
}

const _dummy = new THREE.Object3D();
const _targetColor = new THREE.Color();

function createBeveledBookCoverGeo(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -height / 2);
  shape.lineTo(width, -height / 2);
  shape.lineTo(width, height / 2);
  shape.lineTo(0, height / 2);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function createArchedPageBlockGeo(width: number, depth: number): THREE.ExtrudeGeometry {
  // Arched cross-section in XY extruded along Z (book height)
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(width * 0.35, 0.22, width * 0.72, 0.2, width, 0.05);
  shape.lineTo(width, 0.24);
  shape.bezierCurveTo(width * 0.72, 0.42, width * 0.35, 0.44, 0, 0.16);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function createSwordMeshGroup(
  bladeMat: THREE.Material,
  hiltMat: THREE.Material,
  bladeLength: number,
  meta: MonumentPartMeta
): THREE.Group {
  const sword = new THREE.Group();

  // Beveled blade silhouette
  const bladeShape = new THREE.Shape();
  const halfW = 0.075;
  bladeShape.moveTo(-halfW, 0);
  bladeShape.lineTo(halfW, 0);
  bladeShape.lineTo(halfW * 0.75, bladeLength * 0.82);
  bladeShape.lineTo(0, bladeLength);
  bladeShape.lineTo(-halfW * 0.75, bladeLength * 0.82);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 2,
  });
  bladeGeo.translate(0, 0, -0.02);
  const bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
  bladeMesh.castShadow = true;
  bladeMesh.receiveShadow = true;

  const guardShape = new THREE.Shape();
  guardShape.moveTo(-0.24, -0.045);
  guardShape.lineTo(0.24, -0.045);
  guardShape.lineTo(0.28, 0.045);
  guardShape.lineTo(-0.28, 0.045);
  guardShape.closePath();
  const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  guardGeo.translate(0, 0, -0.04);
  const guardMesh = new THREE.Mesh(guardGeo, hiltMat);
  guardMesh.castShadow = true;

  const gripPoints = [
    new THREE.Vector2(0.0, -0.34),
    new THREE.Vector2(0.065, -0.30),
    new THREE.Vector2(0.036, -0.24),
    new THREE.Vector2(0.042, -0.05),
    new THREE.Vector2(0.0, -0.05),
  ];
  const gripGeo = new THREE.LatheGeometry(gripPoints, 16);
  const gripMesh = new THREE.Mesh(gripGeo, hiltMat);
  gripMesh.castShadow = true;

  sword.add(bladeMesh, guardMesh, gripMesh);
  sword.traverse((obj) => {
    obj.layers.enable(1);
    obj.userData = { ...meta };
  });
  return sword;
}

function createCompassStarMeshGroup(
  brightMetalMat: THREE.Material,
  navyMat: THREE.Material,
  blueMat: THREE.Material,
  meta: MonumentPartMeta
): THREE.Group {
  const compass = new THREE.Group();

  // 4-pointed compass rose built from 8 faceted bevel triangles (alternating light/dark halves like real IX-H crest)
  const tips: Array<[number, number, number]> = [
    [0, 1.38, 0], // Top
    [1.15, 0, 0], // Right
    [0, -1.25, 0], // Bottom
    [-1.15, 0, 0], // Left
  ];
  const shoulders: Array<[number, number, number]> = [
    [0.24, 0.24, 0],
    [0.24, -0.24, 0],
    [-0.24, -0.24, 0],
    [-0.24, 0.24, 0],
  ];
  const apexF: [number, number, number] = [0, 0, 0.24];
  const apexB: [number, number, number] = [0, 0, -0.24];

  const lightPositions: number[] = [];
  const darkPositions: number[] = [];

  const pushTri = (arr: number[], a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    arr.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  // Split front & back star facets along center spine for dual-tone crest shading
  for (let i = 0; i < 4; i++) {
    const tip = tips[i];
    const rightShoulder = shoulders[i];
    const leftShoulder = shoulders[(i + 3) % 4];

    pushTri(lightPositions, apexF, leftShoulder, tip);
    pushTri(darkPositions, apexF, tip, rightShoulder);

    pushTri(darkPositions, apexB, tip, leftShoulder);
    pushTri(lightPositions, apexB, rightShoulder, tip);
  }

  const lightGeo = new THREE.BufferGeometry();
  lightGeo.setAttribute('position', new THREE.Float32BufferAttribute(lightPositions, 3));
  lightGeo.computeVertexNormals();

  const darkGeo = new THREE.BufferGeometry();
  darkGeo.setAttribute('position', new THREE.Float32BufferAttribute(darkPositions, 3));
  darkGeo.computeVertexNormals();

  const lightMesh = new THREE.Mesh(lightGeo, brightMetalMat);
  const darkMesh = new THREE.Mesh(darkGeo, blueMat);
  lightMesh.castShadow = true;
  darkMesh.castShadow = true;

  const hubRingGeo = new THREE.TorusGeometry(0.28, 0.045, 16, 32);
  const hubRing = new THREE.Mesh(hubRingGeo, brightMetalMat);
  hubRing.position.z = 0.08;

  const hubCoreGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.28, 24);
  hubCoreGeo.rotateX(Math.PI / 2);
  const hubCore = new THREE.Mesh(hubCoreGeo, navyMat);

  compass.add(lightMesh, darkMesh, hubRing, hubCore);
  compass.traverse((obj) => {
    obj.layers.enable(1);
    obj.userData = { ...meta };
  });
  return compass;
}

export function buildIxhMonument(
  maxAnisotropy: number,
  studentCount: number,
  academicPeriod: string
): MonumentAssembly {
  const root = new THREE.Group();
  const interactables: THREE.Object3D[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const roughnessTex = createBrushedRoughnessTexture();
  const floorDialTex = createCompassFloorTexture(maxAnisotropy, academicPeriod);
  const shadowTex = createContactShadowTexture();
  disposables.push(roughnessTex, floorDialTex, shadowTex);

  // Studio PBR Materials (varied roughness >= 0.25 across adjacent surfaces)
  const pedestalMat = new THREE.MeshStandardMaterial({
    color: 0x102746,
    roughness: 0.58,
    metalness: 0.35,
  });
  const navyEnamelMat = new THREE.MeshPhysicalMaterial({
    color: FINISH_PRESETS.official.primaryNavy,
    roughness: 0.28,
    metalness: 0.45,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
  });
  const blueFacetMat = new THREE.MeshPhysicalMaterial({
    color: FINISH_PRESETS.official.secondaryBlue,
    emissive: 0x102d54,
    emissiveIntensity: 0.38,
    roughness: 0.25,
    metalness: 0.45,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const brushedGoldMat = new THREE.MeshPhysicalMaterial({
    color: FINISH_PRESETS.official.accentMetal,
    roughness: 0.18,
    roughnessMap: roughnessTex,
    metalness: 0.94,
    anisotropy: 0.75,
    clearcoat: 0.4,
  });
  const steelBladeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    roughnessMap: roughnessTex,
    metalness: 0.92,
  });
  const pageMat = new THREE.MeshStandardMaterial({
    color: FINISH_PRESETS.official.pageColor,
    roughness: 0.82,
    metalness: 0.04,
  });
  const orbitalTrackMat = new THREE.MeshStandardMaterial({
    color: 0x5fa4ea,
    roughness: 0.3,
    metalness: 0.78,
    transparent: true,
    opacity: 0.52,
  });

  disposables.push(
    pedestalMat,
    navyEnamelMat,
    blueFacetMat,
    brushedGoldMat,
    steelBladeMat,
    pageMat,
    orbitalTrackMat
  );

  const pedestalGroup = new THREE.Group();
  const pedestalMeta: MonumentPartMeta = {
    partId: 'pedestal',
    partLabel: 'Landasan & Kompas Waktu',
    partDesc: `Penanda jejak periode ${academicPeriod} kelas IX-H SMPN 1 Bojongsari.`,
  };

  // Offset shadow plane slightly above y=0 to avoid Z-fighting with the dial disc
  const shadowPlaneGeo = new THREE.PlaneGeometry(7.2, 7.2);
  shadowPlaneGeo.rotateX(-Math.PI / 2);
  const shadowPlaneMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
  shadowPlane.position.y = 0.01;
  disposables.push(shadowPlaneGeo, shadowPlaneMat);

  const dialDiscGeo = new THREE.CircleGeometry(3.45, 64);
  dialDiscGeo.rotateX(-Math.PI / 2);
  const dialDiscMat = new THREE.MeshBasicMaterial({
    map: floorDialTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const dialDisc = new THREE.Mesh(dialDiscGeo, dialDiscMat);
  dialDisc.position.y = 0.03;
  disposables.push(dialDiscGeo, dialDiscMat);

  const plinthPoints = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(2.15, 0),
    new THREE.Vector2(2.15, 0.14),
    new THREE.Vector2(1.92, 0.22),
    new THREE.Vector2(1.92, 0.34),
    new THREE.Vector2(1.62, 0.44),
    new THREE.Vector2(0, 0.44),
  ];
  const plinthGeo = new THREE.LatheGeometry(plinthPoints, 48);
  const plinthMesh = new THREE.Mesh(plinthGeo, pedestalMat);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  disposables.push(plinthGeo);

  const collarGeo = new THREE.TorusGeometry(1.76, 0.048, 16, 64);
  collarGeo.rotateX(Math.PI / 2);
  const collarMesh = new THREE.Mesh(collarGeo, brushedGoldMat);
  collarMesh.position.y = 0.39;
  collarMesh.castShadow = true;
  disposables.push(collarGeo);

  pedestalGroup.add(shadowPlane, dialDisc, plinthMesh, collarMesh);
  plinthMesh.layers.enable(1);
  plinthMesh.userData = { ...pedestalMeta };
  collarMesh.layers.enable(1);
  collarMesh.userData = { ...pedestalMeta };
  interactables.push(plinthMesh, collarMesh);

  const crestPivot = new THREE.Group();
  crestPivot.position.y = 0.46;

  const bookGroup = new THREE.Group();
  const bookMeta: MonumentPartMeta = {
    partId: 'book',
    partLabel: 'Buku Terbuka Pengetahuan',
    partDesc: 'Melambangkan semangat belajar dan literasi bersama di kelas IX-H.',
  };

  const coverGeo = createBeveledBookCoverGeo(1.72, 0.075, 1.45);
  const leftCover = new THREE.Mesh(coverGeo, navyEnamelMat);
  leftCover.position.set(-0.08, 0.22, 0);
  leftCover.rotation.z = Math.PI - 0.34;
  leftCover.castShadow = true;
  leftCover.receiveShadow = true;

  const rightCover = new THREE.Mesh(coverGeo, navyEnamelMat);
  rightCover.position.set(0.08, 0.22, 0);
  rightCover.rotation.z = 0.34;
  rightCover.castShadow = true;
  rightCover.receiveShadow = true;

  const spineGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.48, 20);
  spineGeo.rotateX(Math.PI / 2);
  const spineMesh = new THREE.Mesh(spineGeo, brushedGoldMat);
  spineMesh.position.set(0, 0.18, 0);
  spineMesh.castShadow = true;

  const pageBlockGeo = createArchedPageBlockGeo(1.56, 1.32);
  const rightPages = new THREE.Mesh(pageBlockGeo, pageMat);
  rightPages.position.set(0.06, 0.24, 0);
  rightPages.rotation.z = 0.27;
  rightPages.castShadow = true;
  rightPages.receiveShadow = true;

  const leftPages = new THREE.Mesh(pageBlockGeo, pageMat);
  leftPages.scale.x = -1;
  leftPages.position.set(-0.06, 0.24, 0);
  leftPages.rotation.z = -0.27;
  leftPages.castShadow = true;
  leftPages.receiveShadow = true;

  // Golden ribbon bookmark draping over front edge
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.32, 0.15),
    new THREE.Vector3(0.04, 0.28, 0.68),
    new THREE.Vector3(0.08, 0.08, 0.84),
  ]);
  const ribbonGeo = new THREE.TubeGeometry(ribbonCurve, 20, 0.025, 8, false);
  const ribbonMesh = new THREE.Mesh(ribbonGeo, brushedGoldMat);
  ribbonMesh.castShadow = true;

  disposables.push(coverGeo, spineGeo, pageBlockGeo, ribbonGeo);
  bookGroup.add(leftCover, rightCover, spineMesh, leftPages, rightPages, ribbonMesh);
  bookGroup.traverse((obj) => {
    obj.layers.enable(1);
    obj.userData = { ...bookMeta };
  });
  interactables.push(bookGroup);

  const swordsGroup = new THREE.Group();
  swordsGroup.position.set(0, 1.15, -0.26);
  const swordsMeta: MonumentPartMeta = {
    partId: 'swords',
    partLabel: 'Empat Bilah Keteguhan',
    partDesc: 'Melambangkan kedisiplinan, keberanian, kejujuran, dan tanggung jawab.',
  };

  const swordSpecs = [
    { x: -1.16, y: -0.18, len: 2.35 },
    { x: -0.58, y: 0.05, len: 2.75 },
    { x: 0.58, y: 0.05, len: 2.75 },
    { x: 1.16, y: -0.18, len: 2.35 },
  ];
  swordSpecs.forEach((spec) => {
    const s = createSwordMeshGroup(steelBladeMat, brushedGoldMat, spec.len, swordsMeta);
    s.position.set(spec.x, spec.y, 0);
    s.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        disposables.push((child as THREE.Mesh).geometry);
      }
    });
    swordsGroup.add(s);
  });
  interactables.push(swordsGroup);

  const compassGroup = new THREE.Group();
  compassGroup.position.set(0, 2.05, 0.14);
  const compassMeta: MonumentPartMeta = {
    partId: 'compass',
    partLabel: 'Bintang Kompas IX-H',
    partDesc: 'Arah cita-cita bersama: Together We Learn, Together We Grow.',
  };
  const compassStar = createCompassStarMeshGroup(
    brushedGoldMat,
    navyEnamelMat,
    blueFacetMat,
    compassMeta
  );
  compassStar.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      disposables.push((child as THREE.Mesh).geometry);
    }
  });
  compassGroup.add(compassStar);
  interactables.push(compassGroup);

  const constellationGroup = new THREE.Group();
  constellationGroup.position.set(0, 2.05, 0);
  const constellationMeta: MonumentPartMeta = {
    partId: 'constellation',
    partLabel: `Konstelasi ${studentCount} Siswa IX-H`,
    partDesc: `Tiga puluh dua bintang emas yang mengorbit lambang sebagai simbol kebersamaan seluruh siswa.`,
  };

  const ring1Geo = new THREE.TorusGeometry(2.35, 0.018, 12, 96);
  const ring1 = new THREE.Mesh(ring1Geo, orbitalTrackMat);
  ring1.rotation.x = Math.PI * 0.42;
  ring1.rotation.y = 0.25;

  const ring2Geo = new THREE.TorusGeometry(2.75, 0.015, 12, 96);
  const ring2 = new THREE.Mesh(ring2Geo, orbitalTrackMat);
  ring2.rotation.x = Math.PI * 0.56;
  ring2.rotation.y = -0.35;
  disposables.push(ring1Geo, ring2Geo);

  const starCount = Math.max(12, Math.min(64, studentCount || 32));
  const starGeo = new THREE.OctahedronGeometry(0.088, 0);
  const starMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.18,
    metalness: 0.88,
    emissive: 0x3a2400,
    emissiveIntensity: 0.35,
  });
  const starInstanced = new THREE.InstancedMesh(starGeo, starMat, starCount);
  starInstanced.frustumCulled = false;
  starInstanced.castShadow = true;
  disposables.push(starGeo, starMat);

  const nodeStates: OrbitNodeState[] = [];
  for (let i = 0; i < starCount; i++) {
    const ringIndex = i % 2;
    const idxInRing = Math.floor(i / 2);
    const countInRing = Math.ceil(starCount / 2);
    nodeStates.push({
      ringIndex,
      baseAngle: (idxInRing / countInRing) * Math.PI * 2,
      speed: ringIndex === 0 ? 0.28 : -0.22,
      radius: ringIndex === 0 ? 2.35 : 2.75,
      bobOffset: i * 0.45,
    });
    _targetColor.setHex(i % 3 === 0 ? 0xf5a31a : i % 3 === 1 ? 0xffe29a : 0x7dd3fc);
    starInstanced.setColorAt(i, _targetColor);
  }
  if (starInstanced.instanceColor) {
    starInstanced.instanceColor.needsUpdate = true;
  }
  starInstanced.layers.enable(1);
  starInstanced.userData = { ...constellationMeta };
  interactables.push(starInstanced);

  constellationGroup.add(ring1, ring2, starInstanced);

  // Ambient drifting dust motes (Points)
  const dustCount = 90;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const rad = 1.6 + Math.random() * 3.8;
    dustPositions[i * 3] = Math.cos(angle) * rad;
    dustPositions[i * 3 + 1] = 0.2 + Math.random() * 4.4;
    dustPositions[i * 3 + 2] = Math.sin(angle) * rad;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xf5a31a,
    size: 0.055,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  disposables.push(dustGeo, dustMat);

  crestPivot.add(bookGroup, swordsGroup, compassGroup, constellationGroup);
  root.add(pedestalGroup, crestPivot, dustPoints);

  // Damped exploded view state
  let currentExplode = 0;

  const update = (
    elapsed: number,
    delta: number,
    explodedAmount: number,
    animateMotion: boolean
  ) => {
    const dt = Math.min(delta, 0.08);
    currentExplode = THREE.MathUtils.damp(currentExplode, explodedAmount, 6.5, dt);

    // Exploded vertical & forward separations (bounded to stay framed inside viewport)
    bookGroup.position.y = currentExplode * 0.16;
    swordsGroup.position.y = 1.15 + currentExplode * 0.48;
    swordsGroup.position.z = -0.26 - currentExplode * 0.48;
    compassGroup.position.y = 2.05 + currentExplode * 0.36;
    compassGroup.position.z = 0.14 + currentExplode * 0.68;
    constellationGroup.position.y = 2.05 + currentExplode * 0.3;

    if (animateMotion) {
      crestPivot.rotation.y = Math.sin(elapsed * 0.35) * 0.24;
      compassGroup.position.y += Math.sin(elapsed * 1.4) * 0.045;
      compassStar.rotation.z = Math.sin(elapsed * 0.7) * 0.05;
    }

    // Position the 32 orbiting student star instances
    const ring1Euler = ring1.rotation;
    const ring2Euler = ring2.rotation;
    for (let i = 0; i < starCount; i++) {
      const st = nodeStates[i];
      const theta = st.baseAngle + (animateMotion ? elapsed * st.speed : 0);
      const r = st.radius + currentExplode * 0.45;
      _dummy.position.set(Math.cos(theta) * r, Math.sin(theta) * r, 0);
      _dummy.position.applyEuler(st.ringIndex === 0 ? ring1Euler : ring2Euler);
      _dummy.position.y += animateMotion ? Math.sin(elapsed * 1.8 + st.bobOffset) * 0.035 : 0;
      _dummy.rotation.set(elapsed * 0.8 + i, elapsed * 1.1, 0);
      const pulseScale = 0.88 + Math.sin(elapsed * 2 + st.bobOffset) * 0.14;
      _dummy.scale.setScalar(pulseScale);
      _dummy.updateMatrix();
      starInstanced.setMatrixAt(i, _dummy.matrix);
    }
    starInstanced.instanceMatrix.needsUpdate = true;

    if (animateMotion) {
      dustPoints.rotation.y = elapsed * 0.04;
    }
  };

  // Run initial frame placement immediately so first render is accurate
  update(0, 0.016, 0, true);
  starInstanced.computeBoundingSphere();

  const applyFinish = (presetId: FinishPresetId) => {
    const p = FINISH_PRESETS[presetId];
    brushedGoldMat.color.setHex(p.accentMetal);
    navyEnamelMat.color.setHex(p.primaryNavy);
    blueFacetMat.color.setHex(p.secondaryBlue);
    pageMat.color.setHex(p.pageColor);
  };

  const updateMeta = (nextStudentCount: number, nextAcademicPeriod: string) => {
    const nextPeriod = nextAcademicPeriod || academicPeriod;
    const nextFloorTex = createCompassFloorTexture(maxAnisotropy, nextPeriod);
    const oldMap = dialDiscMat.map;
    dialDiscMat.map = nextFloorTex;
    dialDiscMat.needsUpdate = true;
    oldMap?.dispose();
    disposables.push(nextFloorTex);

    constellationMeta.partLabel = `Konstelasi ${nextStudentCount} Siswa IX-H`;
    starInstanced.userData = { ...constellationMeta };
  };

  const dispose = () => {
    disposables.forEach((item) => item.dispose());
  };

  return {
    root,
    interactables,
    applyFinish,
    updateMeta,
    update,
    dispose,
  };
}
