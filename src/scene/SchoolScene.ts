import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  OVERVIEW_CAMERA,
  SCHOOL_LOCATIONS,
  type SchoolLocation,
} from '../data/schoolLocations';
import { buildSchoolWorld, type SceneBuildResult } from './builders';

export interface ProjectedLabel {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface SchoolSceneCallbacks {
  onSelectLocation: (id: string | null) => void;
  onUpdateLabels: (positions: Record<string, { x: number; y: number; visible: boolean }>) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

// Reusable pre-allocated math objects (zero GC in render loop)
const _projVec = new THREE.Vector3();
const _skyColor = new THREE.Color();
const _fogColor = new THREE.Color();
const _sunColor = new THREE.Color();
const _hemiSky = new THREE.Color();
const _hemiGround = new THREE.Color();

const COLOR_SKY_NIGHT = new THREE.Color(0x0b132b);
const COLOR_SKY_DAWN = new THREE.Color(0xfba97c);
const COLOR_SKY_DAY = new THREE.Color(0x87cefa);
const COLOR_SKY_DUSK = new THREE.Color(0xeb7f6a);

const COLOR_FOG_NIGHT = new THREE.Color(0x111c3a);
const COLOR_FOG_DAWN = new THREE.Color(0xfcd3b5);
const COLOR_FOG_DAY = new THREE.Color(0xc7e8ff);
const COLOR_FOG_DUSK = new THREE.Color(0xd98a7c);

const COLOR_SUN_WARM = new THREE.Color(0xffe7ba);
const COLOR_SUN_GOLDEN = new THREE.Color(0xff9e5e);
const COLOR_MOON_COOL = new THREE.Color(0x93c5fd);

const COLOR_HEMI_SKY_DAY = new THREE.Color(0xbae6fd);
const COLOR_HEMI_SKY_NIGHT = new THREE.Color(0x1e3a8a);
const COLOR_HEMI_GROUND_DAY = new THREE.Color(0x7cc46b);
const COLOR_HEMI_GROUND_NIGHT = new THREE.Color(0x0f172a);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SchoolSceneController {
  private container: HTMLElement;
  private callbacks: SchoolSceneCallbacks;
  private isSoftwareGl: boolean;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private world: SceneBuildResult;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;
  private envTexture: THREE.Texture;

  private selectionRing: THREE.Mesh;
  private selectionRingMat: THREE.MeshBasicMaterial;
  private activeLocationId: string | null = null;

  // Smooth camera transition targets
  private isCameraTransitioning = false;
  private desiredCamPos = new THREE.Vector3(...OVERVIEW_CAMERA.position);
  private desiredTarget = new THREE.Vector3(...OVERVIEW_CAMERA.target);

  // Time of day (0 - 24 hours)
  private timeOfDay = 11.5;

  // Raycasting state
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverCheck = 0;

  // Animation loop state
  private clock = new THREE.Clock();
  private frameId = 0;
  private isDisposed = false;
  private elapsed = 0;
  private labelAnchors: { id: string; pos: THREE.Vector3 }[];
  private labelOut: Record<string, { x: number; y: number; visible: boolean }> = {};

  constructor(container: HTMLElement, callbacks: SchoolSceneCallbacks, initialTime = 11.5) {
    this.container = container;
    this.callbacks = callbacks;
    this.timeOfDay = initialTime;
    this.isSoftwareGl = detectSoftwareWebGL();

    // 1. Scene & Horizon Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87cefa);
    this.scene.fog = new THREE.Fog(0xc7e8ff, 95, 220);

    // 2. Camera
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 420);
    this.camera.position.set(...OVERVIEW_CAMERA.position);

    // 3. Renderer (ACESFilmic + SRGB + Software WebGL Guard)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // 4. Studio Environment Map via RoomEnvironment (consistent on all devices)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.45;
    pmrem.dispose();

    // 5. Balanced 3-Point Outdoor Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x7cc46b, 0.85);
    this.hemiLight.position.set(0, 60, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe7ba, 1.85);
    this.sunLight.position.set(45, 58, 36);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 180;
    const d = 54;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0xdbeafe, 0.4);
    this.fillLight.position.set(-40, 28, -32);
    this.scene.add(this.fillLight);

    // 6. OrbitControls (full 360° orbit, smooth zoom & pan)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.enableRotate = true;
    this.controls.enableZoom = true;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = false;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 128;
    this.controls.minPolarAngle = 0.16;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.06;
    this.controls.target.set(...OVERVIEW_CAMERA.target);
    this.controls.update();

    // Cancel scripted flight whenever the user grabs the camera
    this.controls.addEventListener('start', () => {
      this.isCameraTransitioning = false;
    });

    // 7. Build procedural Low-Poly School World
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.world = buildSchoolWorld(this.scene, maxAniso, this.isSoftwareGl);

    // 8. Ground Selection Ring Indicator
    const ringGeo = new THREE.RingGeometry(0.86, 1.0, 40);
    ringGeo.rotateX(-Math.PI / 2);
    this.selectionRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.selectionRing = new THREE.Mesh(ringGeo, this.selectionRingMat);
    this.selectionRing.position.y = 0.2;
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    // Pre-allocate label 3D anchors
    this.labelAnchors = SCHOOL_LOCATIONS.map((loc) => ({
      id: loc.id,
      pos: new THREE.Vector3(...loc.labelPosition),
    }));
    this.labelAnchors.forEach((a) => {
      this.labelOut[a.id] = { x: 0, y: 0, visible: false };
    });

    // Apply initial lighting & pre-warm shaders on GPU
    this.applyTimeOfDay(this.timeOfDay);
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    // Start loop
    this.clock.start();
    this.tick();
  }

  public focusLocation(locationId: string | null) {
    this.activeLocationId = locationId;
    if (!locationId) {
      this.desiredCamPos.set(...OVERVIEW_CAMERA.position);
      this.desiredTarget.set(...OVERVIEW_CAMERA.target);
      this.isCameraTransitioning = true;
      this.selectionRing.visible = false;
      return;
    }

    const loc: SchoolLocation | undefined = SCHOOL_LOCATIONS.find((l) => l.id === locationId);
    if (!loc) return;

    this.desiredCamPos.set(...loc.cameraPosition);
    this.desiredTarget.set(...loc.cameraTarget);
    this.isCameraTransitioning = true;

    this.selectionRing.position.set(loc.selectionCenter[0], 0.22, loc.selectionCenter[2]);
    this.selectionRing.scale.setScalar(loc.selectionRadius);
    this.selectionRing.visible = true;
  }

  public setTimeOfDay(hours: number) {
    this.timeOfDay = ((hours % 24) + 24) % 24;
    this.applyTimeOfDay(this.timeOfDay);
  }

  private applyTimeOfDay(hour: number) {
    // Sun angle: 06:00 = sunrise (0 rad), 12:00 = noon (PI/2), 18:00 = sunset (PI)
    const sunAngle = ((hour - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(sunAngle); // -1 at midnight, +1 at noon
    const sunHoriz = Math.cos(sunAngle);

    // Sun & Moon positions on a wide sky arc
    const arcRadius = 115;
    this.world.sunGroup.position.set(
      sunHoriz * arcRadius,
      sunElev * arcRadius * 0.85,
      -42,
    );
    this.world.sunGroup.visible = sunElev > -0.15;

    this.world.moonGroup.position.set(
      -sunHoriz * arcRadius,
      -sunElev * arcRadius * 0.85,
      -42,
    );
    this.world.moonGroup.visible = sunElev < 0.15;

    // Calculate sky, fog, and daylight factor smoothly across 4 phases
    // Night: <5.2 or >19.2 | Dawn: 5.2..7.5 | Day: 7.5..16.5 | Dusk: 16.5..19.2
    let nightFactor = 0; // 0 = full daylight, 1 = full night

    if (hour >= 7.5 && hour <= 16.5) {
      // Bright cheerful daytime
      _skyColor.copy(COLOR_SKY_DAY);
      _fogColor.copy(COLOR_FOG_DAY);
      _sunColor.copy(COLOR_SUN_WARM);
      nightFactor = 0;
    } else if (hour >= 5.0 && hour < 7.5) {
      // Dawn transition
      const t = (hour - 5.0) / 2.5;
      if (t < 0.45) {
        const k = t / 0.45;
        _skyColor.copy(COLOR_SKY_NIGHT).lerp(COLOR_SKY_DAWN, k);
        _fogColor.copy(COLOR_FOG_NIGHT).lerp(COLOR_FOG_DAWN, k);
      } else {
        const k = (t - 0.45) / 0.55;
        _skyColor.copy(COLOR_SKY_DAWN).lerp(COLOR_SKY_DAY, k);
        _fogColor.copy(COLOR_FOG_DAWN).lerp(COLOR_FOG_DAY, k);
      }
      _sunColor.copy(COLOR_SUN_GOLDEN).lerp(COLOR_SUN_WARM, t);
      nightFactor = THREE.MathUtils.clamp(1 - t * 1.4, 0, 1);
    } else if (hour > 16.5 && hour <= 19.5) {
      // Sunset / Golden Hour to Twilight
      const t = (hour - 16.5) / 3.0;
      if (t < 0.5) {
        const k = t / 0.5;
        _skyColor.copy(COLOR_SKY_DAY).lerp(COLOR_SKY_DUSK, k);
        _fogColor.copy(COLOR_FOG_DAY).lerp(COLOR_FOG_DUSK, k);
      } else {
        const k = (t - 0.5) / 0.5;
        _skyColor.copy(COLOR_SKY_DUSK).lerp(COLOR_SKY_NIGHT, k);
        _fogColor.copy(COLOR_FOG_DUSK).lerp(COLOR_FOG_NIGHT, k);
      }
      _sunColor.copy(COLOR_SUN_WARM).lerp(COLOR_SUN_GOLDEN, Math.min(1, t * 1.4));
      nightFactor = THREE.MathUtils.clamp((t - 0.35) / 0.55, 0, 1);
    } else {
      // Deep peaceful starry night
      _skyColor.copy(COLOR_SKY_NIGHT);
      _fogColor.copy(COLOR_FOG_NIGHT);
      _sunColor.copy(COLOR_MOON_COOL);
      nightFactor = 1;
    }

    (this.scene.background as THREE.Color).copy(_skyColor);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(_fogColor);
    }

    // Directional key light tracks sun during day, soft cool moonlight at night
    const isNightKey = sunElev <= 0.02;
    if (!isNightKey) {
      this.sunLight.position.set(
        sunHoriz * 68,
        Math.max(14, sunElev * 68),
        34,
      );
      this.sunLight.color.copy(_sunColor);
      this.sunLight.intensity = THREE.MathUtils.lerp(0.6, 1.95, Math.max(0, sunElev));
    } else {
      this.sunLight.position.set(-sunHoriz * 55, Math.max(24, -sunElev * 55), 28);
      this.sunLight.color.copy(COLOR_MOON_COOL);
      this.sunLight.intensity = 0.42;
    }

    // Hemisphere sky/ground fill & environment intensity
    _hemiSky.copy(COLOR_HEMI_SKY_DAY).lerp(COLOR_HEMI_SKY_NIGHT, nightFactor);
    _hemiGround.copy(COLOR_HEMI_GROUND_DAY).lerp(COLOR_HEMI_GROUND_NIGHT, nightFactor);
    this.hemiLight.color.copy(_hemiSky);
    this.hemiLight.groundColor.copy(_hemiGround);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.88, 0.36, nightFactor);
    this.fillLight.intensity = THREE.MathUtils.lerp(0.42, 0.14, nightFactor);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.46, 0.16, nightFactor);

    // Night Stars
    this.world.starMaterial.opacity = THREE.MathUtils.clamp((nightFactor - 0.3) / 0.65, 0, 0.92);

    // Night Lights: Building windows, streetlamps, dome floodlights, swimming pool glow, sign & car lights!
    const lampOn = THREE.MathUtils.smoothstep(nightFactor, 0.2, 0.82);
    const rig = this.world.nightRig;

    rig.windowMaterials.forEach(({ mat, baseEmissive }) => {
      mat.emissiveIntensity = lampOn * baseEmissive;
    });

    rig.streetLampBulbs.forEach((mat) => {
      mat.emissiveIntensity = lampOn * 2.2;
    });
    rig.streetPointLights.forEach((pt) => {
      pt.intensity = lampOn * 14;
    });

    rig.domeBulbMaterials.forEach((mat) => {
      mat.emissiveIntensity = lampOn * 2.0;
    });
    rig.domePointLights.forEach((pt) => {
      pt.intensity = lampOn * 22;
    });

    if (rig.poolGlowMaterial) {
      rig.poolGlowMaterial.emissiveIntensity = lampOn * 0.72;
    }
    if (rig.poolPointLight) {
      rig.poolPointLight.intensity = lampOn * 12;
    }
    if (rig.signLight) {
      rig.signLight.intensity = lampOn * 12;
    }
    if (rig.signBoardMaterial) {
      rig.signBoardMaterial.emissiveIntensity = 0.05 + lampOn * 0.62;
    }
    if (rig.lanternMaterial) {
      rig.lanternMaterial.emissiveIntensity = 0.15 + lampOn * 1.65;
    }
    if (rig.headlightMaterial) {
      rig.headlightMaterial.emissiveIntensity = lampOn * 2.5;
    }
    if (rig.taillightMaterial) {
      rig.taillightMaterial.emissiveIntensity = lampOn * 2.0;
    }
    if (rig.guardHouseWindowMat) {
      rig.guardHouseWindowMat.emissiveIntensity = lampOn * 1.25;
    }
    if (rig.buddhaLight) {
      rig.buddhaLight.intensity = lampOn * 15;
    }
    if (rig.buddhaHaloMaterial) {
      rig.buddhaHaloMaterial.emissiveIntensity = 0.22 + lampOn * 1.15;
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.isDisposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.isDisposed) return;

    const dt = Math.min(this.clock.getDelta(), 0.1);
    this.elapsed += dt;

    // 1. Smooth exponentially damped camera flight
    if (this.isCameraTransitioning) {
      const lambda = 4.5;
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        this.desiredCamPos.x,
        lambda,
        dt,
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        this.desiredCamPos.y,
        lambda,
        dt,
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        this.desiredCamPos.z,
        lambda,
        dt,
      );

      this.controls.target.x = THREE.MathUtils.damp(
        this.controls.target.x,
        this.desiredTarget.x,
        lambda,
        dt,
      );
      this.controls.target.y = THREE.MathUtils.damp(
        this.controls.target.y,
        this.desiredTarget.y,
        lambda,
        dt,
      );
      this.controls.target.z = THREE.MathUtils.damp(
        this.controls.target.z,
        this.desiredTarget.z,
        lambda,
        dt,
      );

      if (
        this.camera.position.distanceTo(this.desiredCamPos) < 0.08 &&
        this.controls.target.distanceTo(this.desiredTarget) < 0.08
      ) {
        this.isCameraTransitioning = false;
      }
    }

    this.controls.update();

    // 2. Animate waving Thai national flag
    const flagAttr = this.world.flagMesh.geometry.attributes.position as THREE.BufferAttribute;
    const orig = this.world.flagOriginalPositions;
    for (let i = 0; i < flagAttr.count; i++) {
      const ox = orig[i * 3];
      const oy = orig[i * 3 + 1];
      const factor = ox / 3.2; // 0 at pole, 1 at free trailing edge
      const wave =
        Math.sin(ox * 2.4 - this.elapsed * 5.2) * 0.22 * factor +
        Math.cos(oy * 2.1 - this.elapsed * 3.6) * 0.06 * factor;
      flagAttr.setZ(i, wave);
    }
    flagAttr.needsUpdate = true;

    // 3. Subtle swimming pool water shimmer
    this.world.poolWaterMesh.position.y = 0.56 + Math.sin(this.elapsed * 2.1) * 0.018;

    // 4. Drifting low-poly clouds
    for (let i = 0; i < this.world.clouds.length; i++) {
      const c = this.world.clouds[i];
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 85) c.group.position.x = -85;
      c.group.position.y = c.baseY + Math.sin(this.elapsed * 0.45 + c.phase) * 0.35;
    }

    // 5. Moving low-poly vehicles on the front road
    for (let i = 0; i < this.world.vehicles.length; i++) {
      const v = this.world.vehicles[i];
      v.group.position.x += v.speed * v.direction * dt;
      if (v.direction === 1 && v.group.position.x > v.limitX) {
        v.group.position.x = -v.limitX;
      } else if (v.direction === -1 && v.group.position.x < -v.limitX) {
        v.group.position.x = v.limitX;
      }
    }

    // 6. Gentle rotation on active ground selection ring
    if (this.selectionRing.visible) {
      this.selectionRing.rotation.z = this.elapsed * 0.45;
      this.selectionRingMat.opacity = 0.65 + Math.sin(this.elapsed * 3.0) * 0.2;
    }

    // 7. Render frame
    this.renderer.render(this.scene, this.camera);

    // 8. Project floating Thai labels to 2D viewport coordinates
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    for (let i = 0; i < this.labelAnchors.length; i++) {
      const anchor = this.labelAnchors[i];
      _projVec.copy(anchor.pos).project(this.camera);
      const isInFront = _projVec.z < 1 && _projVec.z > -1;
      const sx = ((_projVec.x + 1) / 2) * w;
      const sy = ((-_projVec.y + 1) / 2) * h;
      const out = this.labelOut[anchor.id];
      out.x = sx;
      out.y = sy;
      out.visible = isInFront && sx > -80 && sx < w + 80 && sy > -40 && sy < h + 40;
    }
    this.callbacks.onUpdateLabels(this.labelOut);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updatePointer(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private handlePointerUp = (e: PointerEvent) => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    // Ignore drag gestures; only trigger selection on deliberate tap/click
    if (dx * dx + dy * dy > 36) return;

    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.world.clickableTargets, false);
    if (hits.length > 0) {
      const id = hits[0].object.userData.locationId as string | undefined;
      if (id) {
        this.focusLocation(id);
        this.callbacks.onSelectLocation(id);
      }
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    const now = performance.now();
    if (now - this.lastHoverCheck < 70) return;
    this.lastHoverCheck = now;

    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.world.clickableTargets, false);
    this.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
  };

  private handleResize = () => {
    if (this.isDisposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.callbacks.onContextLost?.();
  };

  private handleContextRestored = () => {
    this.callbacks.onContextRestored?.();
    this.tick();
  };

  public dispose() {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored,
    );

    this.controls.dispose();
    this.envTexture.dispose();
    this.selectionRing.geometry.dispose();
    this.selectionRingMat.dispose();

    this.world.disposables.geometries.forEach((g) => g.dispose());
    this.world.disposables.materials.forEach((m) => m.dispose());
    this.world.disposables.textures.forEach((t) => t.dispose());

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
