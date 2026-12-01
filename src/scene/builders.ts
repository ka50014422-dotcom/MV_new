import * as THREE from 'three';
import {
  createCourtyardPavingTexture,
  createDomeCourtTexture,
  createGateArchSignTexture,
  createPoolFloorTexture,
  createRoadTexture,
  createSchoolSignTexture,
  createThaiFlagTexture,
} from './textures';

export interface NightLightRig {
  windowMaterials: { mat: THREE.MeshStandardMaterial; baseEmissive: number }[];
  streetLampBulbs: THREE.MeshStandardMaterial[];
  streetPointLights: THREE.PointLight[];
  domePointLights: THREE.PointLight[];
  domeBulbMaterials: THREE.MeshStandardMaterial[];
  poolGlowMaterial: THREE.MeshStandardMaterial | null;
  poolPointLight: THREE.PointLight | null;
  signLight: THREE.PointLight | null;
  signBoardMaterial: THREE.MeshStandardMaterial | null;
  lanternMaterial: THREE.MeshStandardMaterial | null;
  headlightMaterial: THREE.MeshStandardMaterial | null;
  taillightMaterial: THREE.MeshStandardMaterial | null;
  guardHouseWindowMat: THREE.MeshStandardMaterial | null;
  buddhaLight: THREE.PointLight | null;
  buddhaHaloMaterial: THREE.MeshStandardMaterial | null;
}

export interface AnimatedVehicle {
  group: THREE.Group;
  speed: number;
  direction: 1 | -1;
  laneZ: number;
  limitX: number;
}

export interface AnimatedCloud {
  group: THREE.Group;
  speed: number;
  baseY: number;
  phase: number;
}

export interface SceneBuildResult {
  clickableTargets: THREE.Object3D[];
  nightRig: NightLightRig;
  flagMesh: THREE.Mesh;
  flagOriginalPositions: Float32Array;
  poolWaterMesh: THREE.Mesh;
  vehicles: AnimatedVehicle[];
  clouds: AnimatedCloud[];
  starField: THREE.InstancedMesh;
  starMaterial: THREE.MeshBasicMaterial;
  sunGroup: THREE.Group;
  moonGroup: THREE.Group;
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

interface BuildingOptions {
  locationId: string;
  width: number;
  depth: number;
  floors: number;
  wallColor: number;
  roofColor: number;
  trimColor?: number;
  position: [number, number, number];
  rotationY?: number;
  addChineseLanterns?: boolean;
  addGableAccent?: boolean;
}

function makeClickableProxy(
  locationId: string,
  width: number,
  height: number,
  depth: number,
): THREE.Mesh {
  const proxy = new THREE.Mesh(
    new THREE.BoxGeometry(width + 1.2, height + 1.5, depth + 1.2),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  proxy.position.y = height / 2;
  proxy.userData.locationId = locationId;
  return proxy;
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

function createHipRoofGeometry(
  width: number,
  depth: number,
  height: number,
  ridgeInsetRatio = 0.25,
): THREE.BufferGeometry {
  const hw = width / 2;
  const hd = depth / 2;
  const ridgeHalfW = Math.max(0.2, hw - Math.min(hw, hd) * ridgeInsetRatio * 1.4);
  const ridgeHalfD = Math.max(0.2, hd - Math.min(hw, hd) * ridgeInsetRatio * 1.4);

  const isWide = width >= depth;
  const rx = isWide ? ridgeHalfW : 0;
  const rz = isWide ? 0 : ridgeHalfD;

  // 4 base corners + 2 ridge endpoints
  const bFL = [-hw, 0, hd];
  const bFR = [hw, 0, hd];
  const bBR = [hw, 0, -hd];
  const bBL = [-hw, 0, -hd];

  const rA = isWide ? [-rx, height, 0] : [0, height, rz];
  const rB = isWide ? [rx, height, 0] : [0, height, -rz];

  const verts: number[] = [];
  const pushTri = (a: number[], b: number[], c: number[]) => {
    verts.push(...a, ...b, ...c);
  };

  if (isWide) {
    // Front slope (+Z)
    pushTri(bFL, bFR, rB);
    pushTri(bFL, rB, rA);
    // Back slope (-Z)
    pushTri(bBR, bBL, rA);
    pushTri(bBR, rA, rB);
    // Left hip (-X)
    pushTri(bBL, bFL, rA);
    // Right hip (+X)
    pushTri(bFR, bBR, rB);
  } else {
    // Front hip (+Z)
    pushTri(bFL, bFR, rA);
    // Back hip (-Z)
    pushTri(bBR, bBL, rB);
    // Left slope (-X)
    pushTri(bBL, bFL, rA);
    pushTri(bBL, rA, rB);
    // Right slope (+X)
    pushTri(bFR, bBR, rB);
    pushTri(bFR, rB, rA);
  }

  // Bottom cap
  pushTri(bFL, bBL, bBR);
  pushTri(bFL, bBR, bFR);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

export function buildSchoolWorld(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): SceneBuildResult {
  const clickableTargets: THREE.Object3D[] = [];
  const disposables = {
    geometries: [] as THREE.BufferGeometry[],
    materials: [] as THREE.Material[],
    textures: [] as THREE.Texture[],
  };

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposables.textures.push(t);
    return t;
  };

  // Shared materials for night window glow (3 warm variations for organic look)
  const windowEmissiveShades = [0xffe49e, 0xffd166, 0xfff1c1];
  const windowMaterials = windowEmissiveShades.map((hex, i) => ({
    mat: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        roughness: 0.16,
        metalness: 0.12,
        emissive: new THREE.Color(hex),
        emissiveIntensity: 0,
      }),
    ),
    baseEmissive: 1.05 + i * 0.18,
  }));

  const streetLampBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      roughness: 0.25,
      emissive: new THREE.Color(0xffd27d),
      emissiveIntensity: 0,
    }),
  );

  const domeBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.2,
      emissive: new THREE.Color(0xfff4d2),
      emissiveIntensity: 0,
    }),
  );

  const lanternMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      roughness: 0.45,
      emissive: new THREE.Color(0xff4d4f),
      emissiveIntensity: 0.12,
    }),
  );

  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfefce8,
      roughness: 0.2,
      emissive: new THREE.Color(0xfff5b8),
      emissiveIntensity: 0,
    }),
  );

  const taillightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.3,
      emissive: new THREE.Color(0xff2e2e),
      emissiveIntensity: 0,
    }),
  );

  const guardHouseWindowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      roughness: 0.18,
      metalness: 0.1,
      emissive: new THREE.Color(0xffe082),
      emissiveIntensity: 0,
    }),
  );

  const nightRig: NightLightRig = {
    windowMaterials,
    streetLampBulbs: [streetLampBulbMat],
    streetPointLights: [],
    domePointLights: [],
    domeBulbMaterials: [domeBulbMat],
    poolGlowMaterial: null,
    poolPointLight: null,
    signLight: null,
    signBoardMaterial: null,
    lanternMaterial: lanternMat,
    headlightMaterial: headlightMat,
    taillightMaterial: taillightMat,
    guardHouseWindowMat,
    buddhaLight: null,
    buddhaHaloMaterial: null,
  };

  // Shared neutral structural materials
  const whiteConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.82, metalness: 0.04 }),
  );
  const creamTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72, metalness: 0.05 }),
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.65 }),
  );
  const silverMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.28, metalness: 0.8 }),
  );
  const goldAccentMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.3, metalness: 0.72 }),
  );
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85, metalness: 0.02 }),
  );
  const doorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72, metalness: 0.05 }),
  );

  // =========================================================================
  // 1. EXPANSIVE NATURAL TERRAIN, COURTYARD, LAWNS & DISTANT HILLS
  // =========================================================================
  const groundMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x86c96c, roughness: 0.92, metalness: 0 }),
  );
  const outerGround = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(210, 48)), groundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.05;
  outerGround.receiveShadow = true;
  scene.add(outerGround);

  // Subtle decorative low-poly distant rolling hills around the far horizon
  const hillMat1 = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6db358, roughness: 0.95, flatShading: true }),
  );
  const hillMat2 = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7ac163, roughness: 0.95, flatShading: true }),
  );
  const hillSpecs: [number, number, number, number, number][] = [
    [-92, -88, 34, 14, 28],
    [-38, -104, 42, 17, 30],
    [35, -100, 46, 16, 32],
    [98, -76, 38, 15, 30],
    [-108, -18, 30, 11, 34],
    [112, -10, 32, 12, 34],
    [-95, 78, 36, 10, 26],
    [95, 80, 38, 11, 28],
  ];
  const hillGeo = trackGeo(new THREE.ConeGeometry(1, 1, 7));
  hillSpecs.forEach(([hx, hz, rx, ry, rz], idx) => {
    const hill = new THREE.Mesh(hillGeo, idx % 2 === 0 ? hillMat1 : hillMat2);
    hill.position.set(hx, ry * 0.42, hz);
    hill.scale.set(rx, ry, rz);
    hill.rotation.y = idx * 0.7;
    hill.receiveShadow = true;
    scene.add(hill);
  });

  // Campus main sandstone paved courtyard (matches warm beige courtyard in reference image)
  const courtyardTex = trackTex(createCourtyardPavingTexture(maxAnisotropy));
  const courtyardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: courtyardTex,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const campusPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(66, 0.14, 58)), courtyardMat);
  campusPad.position.set(2, 0.02, -3);
  campusPad.receiveShadow = true;
  scene.add(campusPad);

  // Cute manicured green lawn strips inside the campus (around flagpole, kindergarten, behind pool)
  const campusGrassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x65c466, roughness: 0.9, metalness: 0 }),
  );
  const lawnPatches: [number, number, number, number][] = [
    [-29, 4, 5.5, 42], // Left border lawn behind Chinese building
    [31, -4, 8, 44], // Right border garden around Kindergarten
    [-13, -29, 26, 5.5], // Back-left grove behind swimming pool
    [22, -29, 22, 5.5], // Back-right lawn behind Quality building
    [-19, 23, 13, 6], // Front-left garden near flagpole
    [22, 23, 22, 6], // Front-right garden beside EP building
  ];
  lawnPatches.forEach(([x, z, w, d]) => {
    const patch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.08, d)), campusGrassMat);
    patch.position.set(x, 0.08, z);
    patch.receiveShadow = true;
    scene.add(patch);
  });

  // =========================================================================
  // 2. HELPER: MULTI-STORY LOW-POLY THAI SCHOOL BUILDING BUILDER
  // =========================================================================
  function createSchoolBuilding(opts: BuildingOptions): THREE.Group {
    const {
      locationId,
      width,
      depth,
      floors,
      wallColor,
      roofColor,
      trimColor = 0xffffff,
      position,
      rotationY = 0,
      addChineseLanterns = false,
      addGableAccent = true,
    } = opts;

    const group = new THREE.Group();
    group.position.set(...position);
    group.rotation.y = rotationY;

    const floorHeight = 2.7;
    const totalWallHeight = floors * floorHeight;
    const plinthH = 0.45;
    const corridorDepth = 1.45;
    const coreDepth = depth - corridorDepth;

    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.78, metalness: 0.02 }),
    );
    const roofMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: roofColor,
        roughness: 0.46,
        metalness: 0.08,
        flatShading: true,
      }),
    );
    const trimMat = trackMat(
      new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.7, metalness: 0.04 }),
    );
    const floorBandMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(wallColor).multiplyScalar(0.86),
        roughness: 0.82,
      }),
    );

    // 1) Raised foundation plinth
    const plinth = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width + 0.6, plinthH, depth + 0.6)),
      whiteConcreteMat,
    );
    plinth.position.y = plinthH / 2;
    group.add(plinth);

    // 2) Main classroom volume (recessed slightly for the front open corridor!)
    const coreBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width, totalWallHeight, coreDepth)),
      wallMat,
    );
    coreBody.position.set(0, plinthH + totalWallHeight / 2, -corridorDepth / 2);
    group.add(coreBody);

    // 3) Floor slabs, balcony parapets, columns, classroom doors & glowing windows
    const numBays = Math.max(3, Math.round(width / 3.4));
    const bayWidth = width / numBays;
    const colGeo = trackGeo(new THREE.BoxGeometry(0.28, floorHeight, 0.28));
    const winGeo = trackGeo(new THREE.BoxGeometry(1.5, 1.18, 0.12));
    const winFrameGeo = trackGeo(new THREE.BoxGeometry(1.7, 1.38, 0.08));
    const doorGeo = trackGeo(new THREE.BoxGeometry(0.95, 1.9, 0.12));

    for (let f = 0; f < floors; f++) {
      const floorBaseY = plinthH + f * floorHeight;

      // Corridor floor slab / overhang
      const slab = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(width + 0.25, 0.22, depth + 0.15)),
        trimMat,
      );
      slab.position.set(0, floorBaseY + floorHeight - 0.11, 0);
      group.add(slab);

      // Decorative color accent stripe on balcony fascia
      if (f > 0) {
        const rail = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(width, 0.85, 0.18)),
          trimMat,
        );
        rail.position.set(0, floorBaseY + 0.45, depth / 2 - 0.12);
        group.add(rail);

        const railTop = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(width + 0.08, 0.12, 0.24)),
          floorBandMat,
        );
        railTop.position.set(0, floorBaseY + 0.9, depth / 2 - 0.12);
        group.add(railTop);
      }

      // Corridor columns
      for (let c = 0; c <= numBays; c++) {
        const cx = -width / 2 + c * bayWidth;
        const clampedX = Math.max(-width / 2 + 0.18, Math.min(width / 2 - 0.18, cx));
        const col = new THREE.Mesh(colGeo, trimMat);
        col.position.set(clampedX, floorBaseY + floorHeight / 2, depth / 2 - 0.16);
        group.add(col);
      }

      // Windows & classroom doors along front (+Z) and back (-Z) facades
      for (let b = 0; b < numBays; b++) {
        const bx = -width / 2 + (b + 0.5) * bayWidth;
        const winMatEntry = windowMaterials[(b + f * 2) % windowMaterials.length];

        // Front corridor classroom window
        const fFrame = new THREE.Mesh(winFrameGeo, whiteConcreteMat);
        fFrame.position.set(bx - 0.45, floorBaseY + 1.42, depth / 2 - corridorDepth + 0.04);
        group.add(fFrame);

        const fWin = new THREE.Mesh(winGeo, winMatEntry.mat);
        fWin.position.set(bx - 0.45, floorBaseY + 1.42, depth / 2 - corridorDepth + 0.08);
        group.add(fWin);

        // Front classroom door beside window
        const door = new THREE.Mesh(doorGeo, doorMat);
        door.position.set(bx + 0.88, floorBaseY + 0.98, depth / 2 - corridorDepth + 0.06);
        group.add(door);

        // Back wall windows (visible from all 360° angles!)
        const bFrame = new THREE.Mesh(winFrameGeo, whiteConcreteMat);
        bFrame.position.set(bx, floorBaseY + 1.42, -depth / 2 - 0.02);
        group.add(bFrame);

        const bWin = new THREE.Mesh(winGeo, winMatEntry.mat);
        bWin.position.set(bx, floorBaseY + 1.42, -depth / 2 - 0.06);
        group.add(bWin);

        // Optional cute Chinese red lanterns hanging under ground floor corridor eaves
        if (addChineseLanterns && f === 0 && b % 2 === 0) {
          const lantern = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 8, 6)), lanternMat);
          lantern.scale.set(1, 1.25, 1);
          lantern.position.set(bx, floorBaseY + floorHeight - 0.48, depth / 2 - 0.25);
          group.add(lantern);
        }
      }

      // Side gable windows (left & right end walls)
      const sideWinMat = windowMaterials[(f + 1) % windowMaterials.length].mat;
      [-1, 1].forEach((side) => {
        const sw = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 1.15, 1.6)), sideWinMat);
        sw.position.set(side * (width / 2 + 0.04), floorBaseY + 1.42, -corridorDepth / 2);
        group.add(sw);
      });
    }

    // 4) Central entrance steps & cute awning canopy on ground floor
    const steps = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.8, plinthH * 0.7, 1.1)),
      creamTrimMat,
    );
    steps.position.set(0, plinthH * 0.35, depth / 2 + 0.65);
    group.add(steps);

    const canopy = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(4.2, 0.26, 1.5)),
      roofMat,
    );
    canopy.position.set(0, plinthH + floorHeight - 0.05, depth / 2 + 0.65);
    group.add(canopy);

    // 5) Pitched low-poly hip roof with overhanging eaves + ridge cap
    const roofHeight = Math.min(3.4, Math.max(2.3, depth * 0.34));
    const roofGeo = trackGeo(createHipRoofGeometry(width + 1.7, depth + 1.7, roofHeight, 0.24));
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.position.set(0, plinthH + totalWallHeight, 0);
    group.add(roofMesh);

    // Roof eaves fascia trim
    const fascia = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(width + 1.5, 0.22, depth + 1.5)),
      whiteConcreteMat,
    );
    fascia.position.set(0, plinthH + totalWallHeight - 0.06, 0);
    group.add(fascia);

    // Cute front triangular roof pediment/dormer accent
    if (addGableAccent) {
      const pedimentGroup = new THREE.Group();
      const pedimentBase = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(2.3, 1.7, 4)),
        roofMat,
      );
      pedimentBase.rotation.y = Math.PI / 4;
      pedimentBase.scale.set(1.2, 1, 0.65);
      pedimentBase.position.set(0, plinthH + totalWallHeight + 0.88, depth / 2 + 0.12);
      pedimentGroup.add(pedimentBase);

      const emblem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.18, 12)), goldAccentMat);
      emblem.rotation.x = Math.PI / 2;
      emblem.position.set(0, plinthH + totalWallHeight + 0.65, depth / 2 + 0.92);
      pedimentGroup.add(emblem);
      group.add(pedimentGroup);
    }

    // 6) Cute potted bushes flanking the building entrance
    const potMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 }));
    const bushMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85, flatShading: true }),
    );
    [-2.4, 2.4].forEach((px) => {
      const pot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.24, 0.42, 7)), potMat);
      pot.position.set(px, 0.21, depth / 2 + 0.65);
      group.add(pot);

      const bush = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.45, 0)), bushMat);
      bush.position.set(px, 0.65, depth / 2 + 0.65);
      group.add(bush);
    });

    enableShadows(group, true, true);

    // Clickable hitbox proxy
    const proxy = makeClickableProxy(locationId, width, totalWallHeight + roofHeight, depth);
    group.add(proxy);
    clickableTargets.push(proxy);

    scene.add(group);
    return group;
  }

  // =========================================================================
  // 3. PLACE ALL 5 CLASSROOM BUILDINGS (EXACT COLORS & POSITIONS FROM MAP!)
  // =========================================================================
  // Left Zone: อาคาร ภาษาจีน 3 ชั้น สีฟ้าหลังคาสีส้ม (facing inward +X toward dome)
  createSchoolBuilding({
    locationId: 'chinese',
    width: 30,
    depth: 7.4,
    floors: 3,
    wallColor: 0x7dd3fc,
    roofColor: 0xf97316,
    position: [-23, 0.09, 3],
    rotationY: Math.PI / 2,
    addChineseLanterns: true,
  });

  // Right Zone: อาคาร EP 3 ชั้น สีชมพูหลังคาสีน้ำเงิน (aligned in one continuous row with Kindergarten!)
  createSchoolBuilding({
    locationId: 'ep',
    width: 20,
    depth: 7.4,
    floors: 3,
    wallColor: 0xf9a8d4,
    roofColor: 0x1d4ed8,
    position: [17.5, 0.09, 12.0],
    rotationY: -Math.PI / 2,
  });

  // Center-Back: อาคาร วิทย์-คณิต 3 ชั้น สีเขียวหลังคาสีเขียว (behind dome, facing +Z)
  createSchoolBuilding({
    locationId: 'sci-math',
    width: 21,
    depth: 7.2,
    floors: 3,
    wallColor: 0x6ee7b7,
    roofColor: 0x15803d,
    position: [-1, 0.09, -10],
    rotationY: 0,
  });

  // Center-Far-Back: อาคาร คุณภาพ 3 ชั้น สีน้ำเงินหลังคาสีฟ้า (behind pool, facing +Z)
  createSchoolBuilding({
    locationId: 'quality',
    width: 19,
    depth: 7.0,
    floors: 3,
    wallColor: 0x3b82f6,
    roofColor: 0x38bdf8,
    position: [11, 0.09, -25.5],
    rotationY: 0,
  });

  // Right Zone (continued): อาคาร อนุบาล 2 ชั้น สีชมพูหลังคาสีม่วง — aligned seamlessly in the same row as EP!
  createSchoolBuilding({
    locationId: 'kindergarten',
    width: 15,
    depth: 7.4,
    floors: 2,
    wallColor: 0xfbcfe8,
    roofColor: 0x8b5cf6,
    position: [17.5, 0.09, -7.7],
    rotationY: -Math.PI / 2,
  });

  // Covered walkway joint seamlessly uniting EP & Kindergarten into one continuous architectural row
  {
    const linkGroup = new THREE.Group();
    linkGroup.position.set(17.5, 0.09, 0.9);
    const linkWallMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfbcfe8, roughness: 0.78 }),
    );
    const linkRoofMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x6366f1, roughness: 0.48, flatShading: true }),
    );

    const linkPlinth = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(7.6, 0.45, 2.3)),
      whiteConcreteMat,
    );
    linkPlinth.position.y = 0.225;
    linkGroup.add(linkPlinth);

    const linkFloor2 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(7.4, 0.22, 2.3)),
      whiteConcreteMat,
    );
    linkFloor2.position.y = 0.45 + 2.7 - 0.11;
    linkGroup.add(linkFloor2);

    const linkRoof = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(7.6, 0.34, 2.3)),
      linkRoofMat,
    );
    linkRoof.position.y = 0.45 + 5.4;
    linkGroup.add(linkRoof);

    // Connecting corridor columns & back wall
    const linkBackWall = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.45, 5.4, 2.2)),
      linkWallMat,
    );
    linkBackWall.position.set(3.45, 0.45 + 2.7, 0);
    linkGroup.add(linkBackWall);

    [-0.95, 0.95].forEach((lz) => {
      const col = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.32, 5.4, 0.32)),
        whiteConcreteMat,
      );
      col.position.set(-3.45, 0.45 + 2.7, lz);
      linkGroup.add(col);
    });

    const linkRail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 0.85, 2.2)),
      whiteConcreteMat,
    );
    linkRail.position.set(-3.55, 0.45 + 2.7 + 0.45, 0);
    linkGroup.add(linkRail);

    enableShadows(linkGroup, true, true);
    scene.add(linkGroup);
  }

  // =========================================================================
  // 4. CENTER ZONE: อาคารโดมอเนกประสงค์ (MULTI-PURPOSE DOME — อาคารที่ 4)
  // =========================================================================
  {
    const domeGroup = new THREE.Group();
    domeGroup.position.set(-3, 0.09, 8);

    const domeW = 16.5;
    const domeL = 18;
    const colH = 6.2;

    // Raised sports floor with crisp painted multi-sport court
    const courtTex = trackTex(createDomeCourtTexture(maxAnisotropy));
    const courtMat = trackMat(
      new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.72, metalness: 0.04 }),
    );
    const courtFloor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(domeW, 0.34, domeL)),
      [
        whiteConcreteMat,
        whiteConcreteMat,
        courtMat,
        whiteConcreteMat,
        whiteConcreteMat,
        whiteConcreteMat,
      ],
    );
    courtFloor.position.y = 0.17;
    domeGroup.add(courtFloor);

    // Tall white steel columns with concrete bases along left & right edges
    const colBaseGeo = trackGeo(new THREE.BoxGeometry(0.95, 1.1, 0.95));
    const steelColGeo = trackGeo(new THREE.BoxGeometry(0.55, colH, 0.55));
    const baseAccentMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.6 }),
    );
    for (let i = 0; i < 5; i++) {
      const cz = -domeL / 2 + 1.4 + i * ((domeL - 2.8) / 4);
      [-domeW / 2 + 0.65, domeW / 2 - 0.65].forEach((cx) => {
        const base = new THREE.Mesh(colBaseGeo, baseAccentMat);
        base.position.set(cx, 0.55, cz);
        domeGroup.add(base);

        const col = new THREE.Mesh(steelColGeo, whiteConcreteMat);
        col.position.set(cx, 0.34 + colH / 2, cz);
        domeGroup.add(col);
      });
    }

    // Arched low-poly barrel-vault / pitched dome canopy built with ExtrudeGeometry
    const domeRoofShape = new THREE.Shape();
    const halfSpan = domeW / 2 + 1.1;
    domeRoofShape.moveTo(-halfSpan, 0);
    domeRoofShape.lineTo(-halfSpan * 0.72, 2.35);
    domeRoofShape.lineTo(-halfSpan * 0.28, 3.35);
    domeRoofShape.lineTo(halfSpan * 0.28, 3.35);
    domeRoofShape.lineTo(halfSpan * 0.72, 2.35);
    domeRoofShape.lineTo(halfSpan, 0);
    domeRoofShape.lineTo(halfSpan - 0.55, 0);
    domeRoofShape.lineTo(halfSpan * 0.68, 1.9);
    domeRoofShape.lineTo(halfSpan * 0.24, 2.85);
    domeRoofShape.lineTo(-halfSpan * 0.24, 2.85);
    domeRoofShape.lineTo(-halfSpan * 0.68, 1.9);
    domeRoofShape.lineTo(-halfSpan + 0.55, 0);
    domeRoofShape.closePath();

    const domeRoofGeo = trackGeo(
      new THREE.ExtrudeGeometry(domeRoofShape, {
        depth: domeL + 1.4,
        bevelEnabled: false,
      }),
    );
    domeRoofGeo.translate(0, 0, -(domeL + 1.4) / 2);

    const domeRoofMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        roughness: 0.42,
        metalness: 0.22,
        flatShading: true,
      }),
    );
    const domeRoof = new THREE.Mesh(domeRoofGeo, domeRoofMat);
    domeRoof.position.y = colH + 0.25;
    domeGroup.add(domeRoof);

    // Bright skylight ridge cap on top of the dome
    const skylightMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        roughness: 0.25,
        metalness: 0.15,
      }),
    );
    const skylight = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.8, 0.35, domeL + 1.2)),
      skylightMat,
    );
    skylight.position.y = colH + 3.68;
    domeGroup.add(skylight);

    // Front & back decorative gable trim beams
    const beamMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
    [-domeL / 2 + 0.4, domeL / 2 - 0.4].forEach((bz) => {
      const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(domeW - 0.4, 0.42, 0.42)), beamMat);
      beam.position.set(0, colH + 0.3, bz);
      domeGroup.add(beam);
    });

    // Cute basketball hoops at both ends of the dome court
    const hoopMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 }));
    [-domeL / 2 + 1.5, domeL / 2 - 1.5].forEach((hz) => {
      const sign = hz > 0 ? -1 : 1;
      const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.12, 3.2, 6)), darkMetalMat);
      pole.position.set(0, 1.8, hz);
      domeGroup.add(pole);

      const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.7, 1.1, 0.1)), whiteConcreteMat);
      board.position.set(0, 3.2, hz + sign * 0.35);
      domeGroup.add(board);

      const rim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.32, 0.05, 6, 12)), hoopMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, 2.95, hz + sign * 0.72);
      domeGroup.add(rim);
    });

    // Overhead dome ceiling lights (glow brightly onto the court at night!)
    const bulbGeo = trackGeo(new THREE.BoxGeometry(1.6, 0.22, 0.7));
    [-5.5, 0, 5.5].forEach((lz) => {
      [-3.5, 3.5].forEach((lx) => {
        const lamp = new THREE.Mesh(bulbGeo, domeBulbMat);
        lamp.position.set(lx, colH + 2.35, lz);
        domeGroup.add(lamp);
      });
    });

    // 2 warm interior dome PointLights
    [-4.5, 4.5].forEach((lz) => {
      const pt = new THREE.PointLight(0xfff1c9, 0, 26, 1.5);
      pt.position.set(0, colH + 1.6, lz);
      domeGroup.add(pt);
      nightRig.domePointLights.push(pt);
    });

    enableShadows(domeGroup, true, true);

    const proxy = makeClickableProxy('dome', domeW, colH + 3.8, domeL);
    domeGroup.add(proxy);
    clickableTargets.push(proxy);

    scene.add(domeGroup);
  }

  // =========================================================================
  // 5. CENTER ZONE: เสาธงชาติไทย (ANIMATED THAI FLAGPOLE)
  // =========================================================================
  let flagMesh!: THREE.Mesh;
  let flagOriginalPositions!: Float32Array;
  {
    const flagGroup = new THREE.Group();
    flagGroup.position.set(-13.5, 0.09, 22.8);

    // 3-tier ceremonial white pedestal
    const tier1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 0.36, 3.8)), whiteConcreteMat);
    tier1.position.y = 0.18;
    flagGroup.add(tier1);

    const tier2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.7, 0.36, 2.7)), creamTrimMat);
    tier2.position.y = 0.54;
    flagGroup.add(tier2);

    const tier3 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.4, 1.6)), whiteConcreteMat);
    tier3.position.y = 0.92;
    flagGroup.add(tier3);

    // Cute marigold flowers at the 4 corners of the pedestal
    const flowerMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.75, flatShading: true }),
    );
    const leafMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85, flatShading: true }),
    );
    [
      [-1.5, -1.5],
      [1.5, -1.5],
      [-1.5, 1.5],
      [1.5, 1.5],
    ].forEach(([fx, fz]) => {
      const bush = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.3, 0)), leafMat);
      bush.position.set(fx, 0.5, fz);
      flagGroup.add(bush);
      const bloom = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.17, 0)), flowerMat);
      bloom.position.set(fx, 0.76, fz);
      flagGroup.add(bloom);
    });

    // Metallic flagpole + golden finial
    const poleH = 10.6;
    const pole = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.09, 0.16, poleH, 10)),
      silverMetalMat,
    );
    pole.position.y = 1.1 + poleH / 2;
    flagGroup.add(pole);

    const finial = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 10, 8)), goldAccentMat);
    finial.position.y = 1.1 + poleH + 0.16;
    flagGroup.add(finial);

    // Animated Thai Trirong flag mesh (subdivided PlaneGeometry)
    const flagTex = trackTex(createThaiFlagTexture(maxAnisotropy));
    const flagGeo = trackGeo(new THREE.PlaneGeometry(3.2, 2.0, 14, 6));
    // Shift so left edge is pinned at x = 0 on the pole
    flagGeo.translate(1.6, 0, 0);
    flagOriginalPositions = new Float32Array(flagGeo.attributes.position.array);

    const flagMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: flagTex,
        roughness: 0.65,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
    );
    flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.position.set(0.1, 1.1 + poleH - 1.1, 0);
    flagGroup.add(flagMesh);

    enableShadows(flagGroup, true, true);

    const proxy = makeClickableProxy('flagpole', 4.2, poleH + 1.5, 4.2);
    flagGroup.add(proxy);
    clickableTargets.push(proxy);

    scene.add(flagGroup);
  }

  // =========================================================================
  // 5B. MAJESTIC GOLDEN BUDDHA STATUE IN FRONT OF FLAGPOLE FACING THE DOME
  // =========================================================================
  {
    const buddhaGroup = new THREE.Group();
    const bx = -10.2;
    const bz = 19.6;
    buddhaGroup.position.set(bx, 0.09, bz);
    // Orient front (+Z local) directly toward the center of the Dome (-3, 8)
    buddhaGroup.rotation.y = Math.atan2(-3 - bx, 8 - bz);

    const royalGoldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf5b935,
        roughness: 0.24,
        metalness: 0.82,
      }),
    );
    const brightGoldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        roughness: 0.2,
        metalness: 0.86,
      }),
    );
    const haloMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        roughness: 0.22,
        metalness: 0.72,
        emissive: new THREE.Color(0xf59e0b),
        emissiveIntensity: 0.22,
      }),
    );
    nightRig.buddhaHaloMaterial = haloMat;

    const marbleMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.35,
        metalness: 0.06,
      }),
    );
    const lotusPinkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        roughness: 0.48,
        metalness: 0.08,
        flatShading: true,
      }),
    );

    // 1) Traditional 3-tier stepped white marble & gold pedestal (ฐานชุกชี)
    const base1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.5, 0.38, 3.5)), marbleMat);
    base1.position.y = 0.19;
    buddhaGroup.add(base1);

    const trim1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.6, 0.09, 3.6)), royalGoldMat);
    trim1.position.y = 0.39;
    buddhaGroup.add(trim1);

    const base2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.65, 0.52, 2.65)), marbleMat);
    base2.position.y = 0.68;
    buddhaGroup.add(base2);

    const trim2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.78, 0.1, 2.78)), royalGoldMat);
    trim2.position.y = 0.96;
    buddhaGroup.add(trim2);

    const base3 = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.18, 1.32, 0.56, 8)),
      marbleMat,
    );
    base3.position.y = 1.28;
    buddhaGroup.add(base3);

    const goldRingBase = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.24, 1.24, 0.12, 16)),
      royalGoldMat,
    );
    goldRingBase.position.y = 1.58;
    buddhaGroup.add(goldRingBase);

    // 2) Upturned sculpted Lotus Throne (ฐานบัวหงาย)
    const lotusCore = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.06, 0.92, 0.38, 16)),
      royalGoldMat,
    );
    lotusCore.position.y = 1.82;
    buddhaGroup.add(lotusCore);

    const petalGeo = trackGeo(new THREE.ConeGeometry(0.26, 0.52, 4));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const petal = new THREE.Mesh(petalGeo, i % 2 === 0 ? lotusPinkMat : brightGoldMat);
      petal.position.set(Math.cos(a) * 1.0, 1.88, Math.sin(a) * 1.0);
      petal.rotation.y = -a + Math.PI / 2;
      petal.rotation.x = 0.38;
      buddhaGroup.add(petal);
    }

    // 3) Sculpted Golden Seated Buddha Figure (องค์พระพุทธรูปปางสมาธิ)
    const statueY = 2.02;

    // Cross-legged meditative lap (พระเพลา)
    const lapMain = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.95, 16, 12)), royalGoldMat);
    lapMain.scale.set(1.18, 0.42, 0.78);
    lapMain.position.set(0, statueY + 0.32, 0.08);
    buddhaGroup.add(lapMain);

    [-0.78, 0.78].forEach((kx) => {
      const knee = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.36, 12, 10)), royalGoldMat);
      knee.scale.set(1.05, 0.85, 0.95);
      knee.position.set(kx, statueY + 0.28, 0.25);
      buddhaGroup.add(knee);
    });

    // Graceful sculpted torso using LatheGeometry (broad serene shoulders, slender waist)
    const torsoPoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.68, 0.08),
      new THREE.Vector2(0.56, 0.42),
      new THREE.Vector2(0.46, 0.82),
      new THREE.Vector2(0.62, 1.38),
      new THREE.Vector2(0.72, 1.66),
      new THREE.Vector2(0.46, 1.82),
      new THREE.Vector2(0.24, 1.94),
      new THREE.Vector2(0.0, 1.96),
    ];
    const torsoGeo = trackGeo(new THREE.LatheGeometry(torsoPoints, 16));
    const torso = new THREE.Mesh(torsoGeo, royalGoldMat);
    torso.scale.set(1.08, 1.0, 0.68);
    torso.position.set(0, statueY + 0.36, -0.02);
    buddhaGroup.add(torso);

    // Draped diagonal robe sash (สังฆาฏิ) across chest
    const sash = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 1.48, 0.08)), brightGoldMat);
    sash.position.set(-0.22, statueY + 1.32, 0.44);
    sash.rotation.z = -0.14;
    sash.rotation.x = -0.1;
    buddhaGroup.add(sash);

    // Arms & serene folded meditative hands in lap
    [-1, 1].forEach((side) => {
      const shoulder = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.27, 10, 8)), royalGoldMat);
      shoulder.position.set(side * 0.72, statueY + 1.86, 0.02);
      buddhaGroup.add(shoulder);

      const upperArm = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.18, 0.15, 0.96, 10)),
        royalGoldMat,
      );
      upperArm.position.set(side * 0.76, statueY + 1.35, 0.08);
      upperArm.rotation.z = side * 0.12;
      upperArm.rotation.x = 0.12;
      buddhaGroup.add(upperArm);

      const forearm = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.14, 0.12, 0.78, 10)),
        royalGoldMat,
      );
      forearm.position.set(side * 0.44, statueY + 0.76, 0.38);
      forearm.rotation.z = side * 1.18;
      forearm.rotation.y = side * 0.35;
      buddhaGroup.add(forearm);
    });

    const hands = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.14, 0.28)), brightGoldMat);
    hands.position.set(0, statueY + 0.68, 0.48);
    buddhaGroup.add(hands);

    // Neck, serene oval head, elongated earlobes (พระกรรณ), hair-curl ushnisha & Sukhothai flame finial (พระเกตุมาลา)
    const neck = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.19, 0.24, 0.28, 12)),
      royalGoldMat,
    );
    neck.position.set(0, statueY + 2.34, 0.02);
    buddhaGroup.add(neck);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.37, 16, 14)), royalGoldMat);
    head.scale.set(0.92, 1.14, 0.96);
    head.position.set(0, statueY + 2.74, 0.05);
    buddhaGroup.add(head);

    // Elongated earlobes
    [-0.36, 0.36].forEach((ex) => {
      const ear = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.04, 0.36, 8)), royalGoldMat);
      ear.position.set(ex, statueY + 2.66, 0.02);
      buddhaGroup.add(ear);
    });

    // Ushnisha crown (พระเมาลี) + graceful golden flame finial (พระเกตุมาลา)
    const ushnisha = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.24, 12, 10)),
      brightGoldMat,
    );
    ushnisha.position.set(0, statueY + 3.16, 0.02);
    buddhaGroup.add(ushnisha);

    const flame = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.11, 0.56, 8)), brightGoldMat);
    flame.position.set(0, statueY + 3.58, 0.02);
    buddhaGroup.add(flame);

    // 4) Radiant Golden Halo Arch (ประภามณฑล) behind the head
    const haloOuter = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.86, 0.065, 8, 24)), haloMat);
    haloOuter.position.set(0, statueY + 2.78, -0.34);
    buddhaGroup.add(haloOuter);

    const haloInner = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.64, 0.035, 8, 20)), brightGoldMat);
    haloInner.position.set(0, statueY + 2.78, -0.34);
    buddhaGroup.add(haloInner);

    // 5) Twin 5-tier Golden Ceremonial Umbrellas (ฉัตรทอง 5 ชั้น) flanking the shrine
    [-1.48, 1.48].forEach((ux) => {
      const umbrellaPole = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.04, 0.055, 3.85, 8)),
        royalGoldMat,
      );
      umbrellaPole.position.set(ux, 2.3, -0.25);
      buddhaGroup.add(umbrellaPole);

      for (let tier = 0; tier < 5; tier++) {
        const radius = 0.42 - tier * 0.06;
        const tierMesh = new THREE.Mesh(
          trackGeo(new THREE.ConeGeometry(radius, 0.2, 8)),
          tier % 2 === 0 ? brightGoldMat : royalGoldMat,
        );
        tierMesh.position.set(ux, 3.05 + tier * 0.28, -0.25);
        buddhaGroup.add(tierMesh);
      }

      const topSpire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.05, 0.28, 6)), brightGoldMat);
      topSpire.position.set(ux, 4.5, -0.25);
      buddhaGroup.add(topSpire);
    });

    // 6) Ceremonial front offering pedestal with twin golden lotus vases & incense burner
    const altar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.44, 0.58)), marbleMat);
    altar.position.set(0, 0.62, 1.38);
    buddhaGroup.add(altar);

    [-0.48, 0.48].forEach((vx) => {
      const vase = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.11, 0.08, 0.34, 8)),
        royalGoldMat,
      );
      vase.position.set(vx, 1.0, 1.38);
      buddhaGroup.add(vase);

      const lotusBud = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.12, 0.24, 6)), lotusPinkMat);
      lotusBud.position.set(vx, 1.24, 1.38);
      buddhaGroup.add(lotusBud);
    });

    // Soft warm devotional uplight that illuminates the golden Buddha at dusk & night
    const buddhaLight = new THREE.PointLight(0xffe49e, 0, 14, 1.5);
    buddhaLight.position.set(0, 3.8, 2.2);
    buddhaGroup.add(buddhaLight);
    nightRig.buddhaLight = buddhaLight;

    enableShadows(buddhaGroup, true, true);

    const buddhaProxy = makeClickableProxy('buddha', 4.0, 6.2, 4.0);
    buddhaGroup.add(buddhaProxy);
    clickableTargets.push(buddhaProxy);

    scene.add(buddhaGroup);
  }

  // =========================================================================
  // 6. CENTER-BACK ZONE: สระว่ายน้ำ (SWIMMING POOL — อาคารที่ 6)
  // =========================================================================
  let poolWaterMesh!: THREE.Mesh;
  {
    const poolGroup = new THREE.Group();
    poolGroup.position.set(-7, 0.09, -22);

    const deckW = 17.5;
    const deckD = 11.5;
    const waterW = 13.6;
    const waterD = 8.0;

    // Pool deck tile surround
    const deckMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 }));
    const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(deckW, 0.36, deckD)), deckMat);
    deck.position.y = 0.18;
    poolGroup.add(deck);

    // Pool basin border curb
    const curbMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 }));
    const curb = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(waterW + 0.8, 0.42, waterD + 0.8)),
      curbMat,
    );
    curb.position.y = 0.22;
    poolGroup.add(curb);

    // Pool tiled bottom with lane markings
    const poolFloorTex = trackTex(createPoolFloorTexture(maxAnisotropy));
    const poolFloorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: poolFloorTex,
        roughness: 0.35,
        emissive: new THREE.Color(0x06b6d4),
        emissiveIntensity: 0,
      }),
    );
    nightRig.poolGlowMaterial = poolFloorMat;

    const poolFloor = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(waterW, waterD)),
      poolFloorMat,
    );
    poolFloor.rotation.x = -Math.PI / 2;
    poolFloor.position.y = 0.45;
    poolGroup.add(poolFloor);

    // Sparkling translucent low-poly water surface above the basin
    const waterMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.12,
        metalness: 0.15,
        transparent: true,
        opacity: 0.62,
        flatShading: true,
      }),
    );
    poolWaterMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(waterW - 0.1, waterD - 0.1, 12, 8)),
      waterMat,
    );
    poolWaterMesh.rotation.x = -Math.PI / 2;
    poolWaterMesh.position.y = 0.56;
    poolGroup.add(poolWaterMesh);

    // 5 floating lane divider ropes with alternating blue/white/yellow buoys
    const buoyGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 6));
    buoyGeo.rotateZ(Math.PI / 2);
    const buoyRed = trackMat(new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.5 }));
    const buoyWhite = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
    const buoyYellow = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }));

    for (let lane = 1; lane <= 5; lane++) {
      const lz = -waterD / 2 + (lane / 6) * waterD;
      const rope = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.03, 0.03, waterW - 0.3, 5)),
        buoyWhite,
      );
      rope.rotation.z = Math.PI / 2;
      rope.position.set(0, 0.58, lz);
      poolGroup.add(rope);

      for (let b = -5; b <= 5; b++) {
        const mat = Math.abs(b) >= 4 ? buoyRed : b % 2 === 0 ? buoyYellow : buoyWhite;
        const buoy = new THREE.Mesh(buoyGeo, mat);
        buoy.position.set(b * 1.1, 0.58, lz);
        poolGroup.add(buoy);
      }
    }

    // 6 starting blocks on the left edge
    for (let i = 0; i < 6; i++) {
      const bz = -waterD / 2 + ((i + 0.5) / 6) * waterD;
      const block = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.65, 0.55, 0.55)),
        whiteConcreteMat,
      );
      block.position.set(-waterW / 2 - 0.45, 0.65, bz);
      poolGroup.add(block);
    }

    // Cute poolside umbrellas (coral & mint) + benches
    const umbrellaColors = [0xfb7185, 0x34d399, 0xfbbf24];
    [-4.5, 0, 4.5].forEach((ux, idx) => {
      const pole = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6)),
        silverMetalMat,
      );
      pole.position.set(ux, 1.5, -waterD / 2 - 1.15);
      poolGroup.add(pole);

      const top = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(1.35, 0.6, 7)),
        trackMat(
          new THREE.MeshStandardMaterial({
            color: umbrellaColors[idx % umbrellaColors.length],
            roughness: 0.65,
            flatShading: true,
          }),
        ),
      );
      top.position.set(ux, 2.75, -waterD / 2 - 1.15);
      poolGroup.add(top);
    });

    // Safety perimeter fence around pool (matching reference map!)
    const poolFenceMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.6 }),
    );
    const fenceH = 1.45;
    const postGeo = trackGeo(new THREE.BoxGeometry(0.12, fenceH, 0.12));
    // North & South fence rails
    [-deckD / 2 + 0.1, deckD / 2 - 0.1].forEach((fz) => {
      const railTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(deckW, 0.08, 0.08)), poolFenceMat);
      railTop.position.set(0, 0.36 + fenceH - 0.12, fz);
      poolGroup.add(railTop);
      const railMid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(deckW, 0.06, 0.06)), poolFenceMat);
      railMid.position.set(0, 0.36 + fenceH * 0.5, fz);
      poolGroup.add(railMid);
      for (let x = -deckW / 2; x <= deckW / 2; x += 1.75) {
        const p = new THREE.Mesh(postGeo, poolFenceMat);
        p.position.set(x, 0.36 + fenceH / 2, fz);
        poolGroup.add(p);
      }
    });
    // East & West fence rails
    [-deckW / 2 + 0.1, deckW / 2 - 0.1].forEach((fx) => {
      const railTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.08, deckD)), poolFenceMat);
      railTop.position.set(fx, 0.36 + fenceH - 0.12, 0);
      poolGroup.add(railTop);
      for (let z = -deckD / 2; z <= deckD / 2; z += 1.9) {
        const p = new THREE.Mesh(postGeo, poolFenceMat);
        p.position.set(fx, 0.36 + fenceH / 2, z);
        poolGroup.add(p);
      }
    });

    // Soft turquoise night PointLight over the swimming pool
    const poolLight = new THREE.PointLight(0x38bdf8, 0, 20, 1.5);
    poolLight.position.set(0, 2.5, 0);
    poolGroup.add(poolLight);
    nightRig.poolPointLight = poolLight;

    enableShadows(poolGroup, true, true);
    poolWaterMesh.castShadow = false;

    const proxy = makeClickableProxy('pool', deckW, 3.6, deckD);
    poolGroup.add(proxy);
    clickableTargets.push(proxy);

    scene.add(poolGroup);
  }

  // =========================================================================
  // 7. RIGHT ZONE EXTRA CHARM: CUTE KINDERGARTEN PLAYGROUND
  // =========================================================================
  {
    const playGroup = new THREE.Group();
    playGroup.position.set(26.8, 0.12, -7.5);

    // Colorful soft rubber playground mat
    const matGeo = trackGeo(new THREE.BoxGeometry(7.2, 0.08, 7.6));
    const matMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.9 }));
    const rubberMat = new THREE.Mesh(matGeo, matMat);
    rubberMat.position.y = 0.04;
    playGroup.add(rubberMat);

    // Cute low-poly slide tower
    const towerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.6 }));
    const slideMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 }));
    const roofSlideMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.5, flatShading: true }),
    );
    const tower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 2.2, 1.6)), towerMat);
    tower.position.set(-1.5, 1.14, -1.6);
    playGroup.add(tower);

    const towerRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.4, 1.1, 4)), roofSlideMat);
    towerRoof.rotation.y = Math.PI / 4;
    towerRoof.position.set(-1.5, 2.75, -1.6);
    playGroup.add(towerRoof);

    const chute = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 0.16, 2.6)), slideMat);
    chute.rotation.x = 0.58;
    chute.position.set(-1.5, 1.1, 0.25);
    playGroup.add(chute);

    // Cute swing set frame
    const swingFrameMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.45, metalness: 0.2 }),
    );
    const topBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6)), swingFrameMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(1.5, 2.35, -1.4);
    playGroup.add(topBar);

    [-1.4, 1.4].forEach((sx) => {
      [-0.5, 0.5].forEach((sz) => {
        const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.08, 2.5, 6)), swingFrameMat);
        leg.rotation.x = sz > 0 ? -0.22 : 0.22;
        leg.position.set(1.5 + sx, 1.2, -1.4 + sz * 0.55);
        playGroup.add(leg);
      });
    });

    // Two colorful swing seats
    [0.9, 2.1].forEach((sx, i) => {
      const seat = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.6, 0.09, 0.35)),
        i === 0 ? towerMat : slideMat,
      );
      seat.position.set(sx, 0.72, -1.4);
      playGroup.add(seat);
    });

    // Seesaw
    const pivot = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.45, 0.65, 5)), swingFrameMat);
    pivot.position.set(0.6, 0.38, 2.1);
    playGroup.add(pivot);

    const plank = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.14, 0.42)), towerMat);
    plank.rotation.z = 0.14;
    plank.position.set(0.6, 0.72, 2.1);
    playGroup.add(plank);

    enableShadows(playGroup, true, true);
    scene.add(playGroup);
  }

  // =========================================================================
  // 8. FRONT ZONE (SOUTH, +Z): MAIN ROAD, ENTRANCE GATE, GUARD HOUSE & SIGN
  // =========================================================================
  {
    // Main Road running East-West along the South front
    const roadTex = trackTex(createRoadTexture(maxAnisotropy));
    const roadMat = trackMat(new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.88 }));
    const roadMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(190, 0.1, 10.5)), roadMat);
    roadMesh.position.set(0, 0.01, 35.5);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    // Sidewalks north & south of the road
    const sidewalkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85 }));
    const northWalk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(190, 0.18, 3.6)), sidewalkMat);
    northWalk.position.set(0, 0.06, 28.5);
    northWalk.receiveShadow = true;
    scene.add(northWalk);

    const southWalk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(190, 0.18, 3.0)), sidewalkMat);
    southWalk.position.set(0, 0.06, 42.2);
    southWalk.receiveShadow = true;
    scene.add(southWalk);

    // Crisp zebra crosswalk right in front of the school entrance gate!
    const stripeGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.04, 7.6));
    const stripeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }));
    for (let i = -3; i <= 3; i++) {
      const stripe = new THREE.Mesh(stripeGeo, stripeMat);
      stripe.position.set(-4 + i * 1.65, 0.08, 35.5);
      stripe.receiveShadow = true;
      scene.add(stripe);
    }

    // Main Entrance Group (Archway + Open Gates + Guard House + Prominent School Signboard!)
    const entranceGroup = new THREE.Group();

    // Gate archway pillars at x = -8.2 and x = +0.2, z = 26.5
    const pillarMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72 }));
    const archTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xbe185d, roughness: 0.55 }));

    [-8.2, 0.2].forEach((px) => {
      const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.8, 1.5)), archTrimMat);
      base.position.set(px, 0.4, 26.5);
      entranceGroup.add(base);

      const pillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 5.2, 1.1)), pillarMat);
      pillar.position.set(px, 3.0, 26.5);
      entranceGroup.add(pillar);

      const cap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.95, 0.8, 4)), goldAccentMat);
      cap.rotation.y = Math.PI / 4;
      cap.position.set(px, 6.0, 26.5);
      entranceGroup.add(cap);
    });

    // Overhead entrance arch beam with Thai name banner
    const archSignTex = trackTex(createGateArchSignTexture(maxAnisotropy));
    const archSignMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: archSignTex,
        roughness: 0.5,
        emissive: new THREE.Color(0xfff1f2),
        emissiveIntensity: 0.08,
      }),
    );
    const archBeam = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(9.6, 1.45, 0.7)),
      [
        archTrimMat,
        archTrimMat,
        archTrimMat,
        archTrimMat,
        archSignMat,
        archSignMat,
      ],
    );
    archBeam.position.set(-4, 5.3, 26.5);
    entranceGroup.add(archBeam);

    // Decorative golden pediment on top of arch
    const archCrest = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.4, 0.9, 4)), goldAccentMat);
    archCrest.rotation.y = Math.PI / 4;
    archCrest.position.set(-4, 6.42, 26.5);
    entranceGroup.add(archCrest);

    // Open wrought-iron gate leaves welcoming visitors inside
    [-7.3, -0.7].forEach((gx, idx) => {
      const leaf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 2.2, 2.8)), darkMetalMat);
      leaf.position.set(gx, 1.25, 25.0);
      leaf.rotation.y = idx === 0 ? 0.18 : -0.18;
      entranceGroup.add(leaf);
    });

    // Cute Guard Booth / ศาลาป้อมยาม on the left side of the gate (matching reference image!)
    const guardGroup = new THREE.Group();
    guardGroup.position.set(-10.8, 0.09, 25.8);
    const gBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.8, 2.5, 2.4)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.78 })),
    );
    gBody.position.y = 1.25;
    guardGroup.add(gBody);

    const gWindow = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.2, 1.0, 2.5)),
      guardHouseWindowMat,
    );
    gWindow.position.y = 1.65;
    guardGroup.add(gWindow);

    const gRoof = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(2.5, 1.35, 4)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.5, flatShading: true })),
    );
    gRoof.rotation.y = Math.PI / 4;
    gRoof.position.y = 3.15;
    guardGroup.add(gRoof);
    entranceGroup.add(guardGroup);

    // Prominent Front School Signboard Monument ("โรงเรียนอนุบาลกาฬสินธุ์") right beside the entrance!
    const signGroup = new THREE.Group();
    signGroup.position.set(7.5, 0.12, 27.9);

    const planterBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(10.2, 0.9, 1.8)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 })),
    );
    planterBase.position.y = 0.45;
    signGroup.add(planterBase);

    const signFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(9.4, 3.35, 0.55)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.55 })),
    );
    signFrame.position.y = 2.52;
    signGroup.add(signFrame);

    const signTex = trackTex(createSchoolSignTexture(maxAnisotropy));
    const signBoardMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: signTex,
        roughness: 0.38,
        metalness: 0.08,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: signTex,
        emissiveIntensity: 0.05,
      }),
    );
    nightRig.signBoardMaterial = signBoardMat;

    const signFaceFront = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(9.0, 2.98)), signBoardMat);
    signFaceFront.position.set(0, 2.52, 0.3);
    signGroup.add(signFaceFront);

    // Cute colorful flower bushes along the base of the school sign
    const flowerPalette = [0xf472b6, 0xfacc15, 0xfb923c, 0xa855f7];
    for (let i = -4; i <= 4; i++) {
      const shrub = new THREE.Mesh(
        trackGeo(new THREE.DodecahedronGeometry(0.36, 0)),
        trackMat(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85, flatShading: true })),
      );
      shrub.position.set(i * 0.95, 0.92, 0.62);
      signGroup.add(shrub);

      const petal = new THREE.Mesh(
        trackGeo(new THREE.DodecahedronGeometry(0.16, 0)),
        trackMat(
          new THREE.MeshStandardMaterial({
            color: flowerPalette[Math.abs(i) % flowerPalette.length],
            roughness: 0.7,
            flatShading: true,
          }),
        ),
      );
      petal.position.set(i * 0.95, 1.18, 0.72);
      signGroup.add(petal);
    }

    // Dedicated warm night light illuminating the school sign
    const signLight = new THREE.PointLight(0xfff1c9, 0, 14, 1.5);
    signLight.position.set(0, 3.8, 2.4);
    signGroup.add(signLight);
    nightRig.signLight = signLight;

    entranceGroup.add(signGroup);
    enableShadows(entranceGroup, true, true);

    const entranceProxy = makeClickableProxy('entrance', 22, 7.5, 6);
    entranceProxy.position.set(0, 3.5, 27.5);
    entranceGroup.add(entranceProxy);
    clickableTargets.push(entranceProxy);

    scene.add(entranceGroup);
  }

  // =========================================================================
  // 9. SCHOOL PERIMETER FENCE (INSTANCED POSTS + BRICK BASE WALL)
  // =========================================================================
  {
    const fenceBaseMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.82 }),
    );
    const fenceCapMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 }),
    );

    const segments: { x: number; z: number; len: number; rotY: number }[] = [
      // South front left of gate (x = -31 to -9.5, z = 26.5)
      { x: -20.25, z: 26.5, len: 21.5, rotY: 0 },
      // South front right of gate (x = +1 to +35, z = 26.5)
      { x: 18, z: 26.5, len: 34, rotY: 0 },
      // West left wall (x = -31, z = -32 to 26.5)
      { x: -31, z: -2.75, len: 58.5, rotY: Math.PI / 2 },
      // East right wall (x = +35, z = -32 to 26.5)
      { x: 35, z: -2.75, len: 58.5, rotY: Math.PI / 2 },
      // North back wall (x = -31 to +35, z = -32)
      { x: 2, z: -32, len: 66, rotY: 0 },
    ];

    const picketPositions: { x: number; z: number; rotY: number }[] = [];

    segments.forEach((seg) => {
      const wall = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(seg.len, 0.8, 0.35)),
        fenceBaseMat,
      );
      wall.position.set(seg.x, 0.4, seg.z);
      wall.rotation.y = seg.rotY;
      wall.castShadow = true;
      wall.receiveShadow = true;
      scene.add(wall);

      // Top iron rail
      const rail = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(seg.len, 0.1, 0.1)),
        darkMetalMat,
      );
      rail.position.set(seg.x, 2.05, seg.z);
      rail.rotation.y = seg.rotY;
      scene.add(rail);

      // Concrete columns every ~6 units
      const cols = Math.floor(seg.len / 6);
      const cos = Math.cos(seg.rotY);
      const sin = Math.sin(seg.rotY);
      for (let i = 0; i <= cols; i++) {
        const offset = -seg.len / 2 + (i / cols) * seg.len;
        const cx = seg.x + cos * offset;
        const cz = seg.z - sin * offset;
        const pillar = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.48, 2.35, 0.48)),
          fenceCapMat,
        );
        pillar.position.set(cx, 1.18, cz);
        pillar.castShadow = true;
        scene.add(pillar);
      }

      // Iron pickets along segment
      const step = 0.85;
      const count = Math.floor(seg.len / step);
      for (let i = 1; i < count; i++) {
        const offset = -seg.len / 2 + i * step;
        picketPositions.push({
          x: seg.x + cos * offset,
          z: seg.z - sin * offset,
          rotY: seg.rotY,
        });
      }
    });

    // Instanced iron fence bars for high performance
    const picketGeo = trackGeo(new THREE.BoxGeometry(0.08, 1.3, 0.08));
    const picketInst = new THREE.InstancedMesh(picketGeo, darkMetalMat, picketPositions.length);
    const dummy = new THREE.Object3D();
    picketPositions.forEach((p, idx) => {
      dummy.position.set(p.x, 1.45, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      picketInst.setMatrixAt(idx, dummy.matrix);
    });
    picketInst.instanceMatrix.needsUpdate = true;
    picketInst.computeBoundingSphere();
    scene.add(picketInst);
  }

  // =========================================================================
  // 10. STREETLAMPS & CAMPUS WALKWAY LIGHTS (GLOW WARMLY AT NIGHT!)
  // =========================================================================
  {
    const lampCoords: { x: number; z: number; rotY: number; hasLight: boolean }[] = [
      // Along front main road (South)
      { x: -28, z: 29.4, rotY: 0, hasLight: true },
      { x: -14, z: 29.4, rotY: 0, hasLight: true },
      { x: 0, z: 29.4, rotY: 0, hasLight: true },
      { x: 14, z: 29.4, rotY: 0, hasLight: true },
      { x: 28, z: 29.4, rotY: 0, hasLight: true },
      // South side across the road
      { x: -21, z: 41.2, rotY: Math.PI, hasLight: false },
      { x: -4, z: 41.2, rotY: Math.PI, hasLight: true },
      { x: 19, z: 41.2, rotY: Math.PI, hasLight: false },
      // Inside campus walkways
      { x: -14.5, z: 10, rotY: Math.PI / 2, hasLight: true },
      { x: 8.5, z: 12, rotY: -Math.PI / 2, hasLight: true },
      { x: 9.5, z: -14, rotY: -Math.PI / 2, hasLight: true },
      { x: 25.5, z: -16, rotY: Math.PI / 2, hasLight: false },
    ];

    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.13, 4.8, 6));
    const baseGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.28, 0.45, 6));
    const armGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.12, 1.05));
    const headGeo = trackGeo(new THREE.BoxGeometry(0.5, 0.18, 0.65));
    const bulbGeo = trackGeo(new THREE.SphereGeometry(0.24, 8, 6));

    lampCoords.forEach((loc, idx) => {
      const lamp = new THREE.Group();
      lamp.position.set(loc.x, 0.1, loc.z);
      lamp.rotation.y = loc.rotY;

      const base = new THREE.Mesh(baseGeo, darkMetalMat);
      base.position.y = 0.22;
      lamp.add(base);

      const pole = new THREE.Mesh(poleGeo, darkMetalMat);
      pole.position.y = 2.6;
      pole.castShadow = true;
      lamp.add(pole);

      const arm = new THREE.Mesh(armGeo, darkMetalMat);
      arm.position.set(0, 4.95, 0.45);
      lamp.add(arm);

      const head = new THREE.Mesh(headGeo, darkMetalMat);
      head.position.set(0, 4.92, 0.92);
      lamp.add(head);

      const bulb = new THREE.Mesh(bulbGeo, streetLampBulbMat);
      bulb.position.set(0, 4.74, 0.92);
      lamp.add(bulb);

      // Keep total real PointLights moderate for silky performance on all devices
      if (loc.hasLight && (!isSoftwareGl || idx % 2 === 0)) {
        const pt = new THREE.PointLight(0xffcb77, 0, 17, 1.6);
        pt.position.set(0, 4.4, 0.95);
        lamp.add(pt);
        nightRig.streetPointLights.push(pt);
      }

      scene.add(lamp);
    });
  }

  // =========================================================================
  // 11. LUSH LOW-POLY TREES (INSTANCED TRUNKS + MULTI-CLUSTER CANOPIES!)
  // =========================================================================
  {
    const treePlacements: [number, number, number][] = [
      // Right fence line beside Kindergarten & EP (matches lush row of green trees in map!)
      [32.5, 19, 1.1],
      [32.5, 13, 1.0],
      [32.5, 6, 1.15],
      [32.5, -1, 1.05],
      [32.8, -18, 1.1],
      [32.2, -24, 1.2],
      [31.5, -29, 1.0],
      // Back-left grove behind swimming pool (matches dense trees behind pool in map!)
      [-26, -24, 1.2],
      [-22, -28, 1.3],
      [-17, -29.5, 1.15],
      [-11, -29.5, 1.05],
      [-4, -29.5, 1.2],
      // Front-left corner & beside flagpole (matches trees at bottom-left of map!)
      [-28, 22, 1.15],
      [-24, 23.5, 1.0],
      [-18, 23.5, 0.95],
      [-28.5, 13, 1.0],
      [-28.5, -8, 1.1],
      [-28.5, -17, 1.05],
      // Front-right sidewalk & garden
      [25, 23.5, 1.0],
      [30, 23.5, 1.1],
      // Surrounding outer Kalasin neighborhood greenery outside school fence
      [-42, 18, 1.3],
      [-46, 4, 1.4],
      [-43, -12, 1.25],
      [-40, -28, 1.35],
      [-28, -42, 1.4],
      [-10, -44, 1.3],
      [12, -43, 1.35],
      [34, -40, 1.25],
      [46, -24, 1.4],
      [48, -6, 1.3],
      [45, 14, 1.25],
      [46, 26, 1.15],
      [-44, 48, 1.3],
      [-18, 49, 1.2],
      [14, 49, 1.25],
      [42, 48, 1.35],
    ];

    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.42, 2.4, 6));
    const trunkMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.9, flatShading: true }),
    );
    const canopyMainGeo = trackGeo(new THREE.DodecahedronGeometry(1.65, 0));
    const canopyTopGeo = trackGeo(new THREE.DodecahedronGeometry(1.2, 0));
    const canopyMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, flatShading: true }),
    );

    const count = treePlacements.length;
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const canopy1Inst = new THREE.InstancedMesh(canopyMainGeo, canopyMat, count);
    const canopy2Inst = new THREE.InstancedMesh(canopyTopGeo, canopyMat, count);

    trunkInst.castShadow = true;
    canopy1Inst.castShadow = true;
    canopy1Inst.receiveShadow = true;
    canopy2Inst.castShadow = true;

    const dummy = new THREE.Object3D();
    const greenPalette = [
      new THREE.Color(0x4ade80),
      new THREE.Color(0x22c55e),
      new THREE.Color(0x65a30d),
      new THREE.Color(0x34d399),
      new THREE.Color(0x16a34a),
    ];

    treePlacements.forEach(([tx, tz, sc], idx) => {
      const rot = (idx * 1.37) % (Math.PI * 2);
      const c1 = greenPalette[idx % greenPalette.length];
      const c2 = greenPalette[(idx + 2) % greenPalette.length];

      // Trunk grounded at y = 0
      dummy.position.set(tx, 1.2 * sc, tz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      // Lower lush foliage cluster
      dummy.position.set(tx, 3.0 * sc, tz);
      dummy.rotation.set(0.2, rot, 0.15);
      dummy.scale.set(sc * 1.05, sc * 0.95, sc * 1.05);
      dummy.updateMatrix();
      canopy1Inst.setMatrixAt(idx, dummy.matrix);
      canopy1Inst.setColorAt(idx, c1);

      // Upper offset foliage cluster for charming composite low-poly silhouette
      dummy.position.set(tx + Math.cos(rot) * 0.45 * sc, 4.25 * sc, tz + Math.sin(rot) * 0.45 * sc);
      dummy.rotation.set(0.1, rot + 1.1, 0.2);
      dummy.scale.set(sc * 0.9, sc * 0.9, sc * 0.9);
      dummy.updateMatrix();
      canopy2Inst.setMatrixAt(idx, dummy.matrix);
      canopy2Inst.setColorAt(idx, c2);
    });

    [trunkInst, canopy1Inst, canopy2Inst].forEach((inst) => {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    });
  }

  // =========================================================================
  // 12. CUTE LOW-POLY VEHICLES CRUISING ON THE FRONT MAIN ROAD
  // =========================================================================
  const vehicles: AnimatedVehicle[] = [];
  {
    const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.4, 0.4, 0.28, 8));
    wheelGeo.rotateX(Math.PI / 2);
    const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }));
    const glassMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.15, metalness: 0.2 }),
    );

    const createVehicle = (
      type: 'bus' | 'car',
      bodyColor: number,
      startX: number,
      laneZ: number,
      direction: 1 | -1,
      speed: number,
    ) => {
      const vg = new THREE.Group();
      vg.position.set(startX, 0.06, laneZ);
      vg.rotation.y = direction === 1 ? 0 : Math.PI;

      const bodyMat = trackMat(
        new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.42, metalness: 0.12 }),
      );

      if (type === 'bus') {
        // Cheerful low-poly yellow school bus!
        const lower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.2, 1.35, 2.05)), bodyMat);
        lower.position.y = 1.05;
        vg.add(lower);

        const upper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.9, 0.9, 1.92)), glassMat);
        upper.position.set(-0.05, 2.05, 0);
        vg.add(upper);

        const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.05, 0.22, 2.0)), whiteConcreteMat);
        roof.position.set(-0.05, 2.55, 0);
        vg.add(roof);

        // Wheels
        [
          [-1.55, -1.0],
          [-1.55, 1.0],
          [1.55, -1.0],
          [1.55, 1.0],
        ].forEach(([wx, wz]) => {
          const w = new THREE.Mesh(wheelGeo, tireMat);
          w.position.set(wx, 0.4, wz);
          vg.add(w);
        });

        // Headlights (+X front) & Taillights (-X back)
        [-0.65, 0.65].forEach((lz) => {
          const hl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.26, 0.34)), headlightMat);
          hl.position.set(2.62, 0.85, lz);
          vg.add(hl);
          const tl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.24, 0.34)), taillightMat);
          tl.position.set(-2.62, 0.85, lz);
          vg.add(tl);
        });
      } else {
        // Cute compact pastel car
        const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.82, 1.65)), bodyMat);
        chassis.position.y = 0.72;
        vg.add(chassis);

        const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 0.68, 1.48)), glassMat);
        cabin.position.set(-0.12, 1.42, 0);
        vg.add(cabin);

        const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.82, 0.14, 1.52)), bodyMat);
        roof.position.set(-0.12, 1.78, 0);
        vg.add(roof);

        [
          [-0.95, -0.82],
          [-0.95, 0.82],
          [0.95, -0.82],
          [0.95, 0.82],
        ].forEach(([wx, wz]) => {
          const w = new THREE.Mesh(wheelGeo, tireMat);
          w.position.set(wx, 0.38, wz);
          vg.add(w);
        });

        [-0.5, 0.5].forEach((lz) => {
          const hl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.22, 0.26)), headlightMat);
          hl.position.set(1.62, 0.75, lz);
          vg.add(hl);
          const tl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.2, 0.26)), taillightMat);
          tl.position.set(-1.62, 0.75, lz);
          vg.add(tl);
        });
      }

      enableShadows(vg, true, true);
      scene.add(vg);
      vehicles.push({ group: vg, speed, direction, laneZ, limitX: 82 });
    };

    createVehicle('bus', 0xfacc15, -36, 33.2, 1, 5.2);
    createVehicle('car', 0xfb7185, 28, 37.8, -1, 6.8);
    createVehicle('car', 0x38bdf8, -58, 37.8, -1, 5.9);
  }

  // =========================================================================
  // 13. FLUFFY LOW-POLY CLOUDS, SUN, MOON & NIGHT STARFIELD
  // =========================================================================
  const clouds: AnimatedCloud[] = [];
  {
    const cloudMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.92,
        flatShading: true,
      }),
    );
    const puffGeo = trackGeo(new THREE.DodecahedronGeometry(1, 0));

    const cloudCoords: [number, number, number, number][] = [
      [-45, 36, -32, 1.3],
      [-10, 40, -45, 1.5],
      [35, 38, -28, 1.2],
      [-50, 35, 25, 1.1],
      [48, 39, 18, 1.4],
      [5, 42, 40, 1.25],
    ];

    cloudCoords.forEach(([cx, cy, cz, sc], idx) => {
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);

      const offsets: [number, number, number, number][] = [
        [0, 0, 0, 2.8],
        [-2.2, -0.4, 0.3, 2.0],
        [2.3, -0.35, -0.2, 2.1],
        [0.8, 0.65, 0.4, 1.7],
      ];
      offsets.forEach(([ox, oy, oz, r]) => {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        puff.position.set(ox, oy, oz);
        puff.scale.set(r, r * 0.72, r * 0.85);
        cg.add(puff);
      });

      cg.scale.setScalar(sc);
      scene.add(cg);
      clouds.push({
        group: cg,
        speed: 0.55 + (idx % 3) * 0.25,
        baseY: cy,
        phase: idx * 1.4,
      });
    });
  }

  // Cute Low-Poly Sun & Moon celestial orbs
  const sunGroup = new THREE.Group();
  const sunOrb = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(4.2, 1)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xfde047 })),
  );
  sunGroup.add(sunOrb);
  scene.add(sunGroup);

  const moonGroup = new THREE.Group();
  const moonOrb = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(3.2, 1)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xf8fafc })),
  );
  moonGroup.add(moonOrb);
  scene.add(moonGroup);

  // Twinkling night starfield (InstancedMesh)
  const starCount = 160;
  const starGeo = trackGeo(new THREE.OctahedronGeometry(0.32, 0));
  const starMaterial = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const starField = new THREE.InstancedMesh(starGeo, starMaterial, starCount);
  {
    const dummy = new THREE.Object3D();
    for (let i = 0; i < starCount; i++) {
      // Deterministic spherical dome distribution above the horizon
      const theta = ((i * 137.508) % 360) * (Math.PI / 180);
      const phi = Math.acos(0.18 + ((i * 73) % 100) * 0.008);
      const radius = 128 + (i % 7) * 4;
      dummy.position.set(
        radius * Math.sin(phi) * Math.cos(theta),
        radius * Math.cos(phi),
        radius * Math.sin(phi) * Math.sin(theta),
      );
      const s = 0.65 + (i % 5) * 0.25;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      starField.setMatrixAt(i, dummy.matrix);
    }
    starField.instanceMatrix.needsUpdate = true;
    starField.computeBoundingSphere();
    starField.frustumCulled = false;
    scene.add(starField);
  }

  return {
    clickableTargets,
    nightRig,
    flagMesh,
    flagOriginalPositions,
    poolWaterMesh,
    vehicles,
    clouds,
    starField,
    starMaterial,
    sunGroup,
    moonGroup,
    disposables,
  };
}
