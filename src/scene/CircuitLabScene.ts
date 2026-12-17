import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CameraPreset, CircuitState, computeCircuitMetrics } from '../types/circuit';
import {
  createBatteryFaceTexture,
  createBenchTexture,
  createBulbHaloTexture,
  createContactShadowTexture,
} from './textures';

// Réutilisation d'objets mathématiques hors boucle de rendu (zéro GC)
const _vec3 = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _color = new THREE.Color();
const _pointer = new THREE.Vector2();

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { pos: [0.0, 3.05, 4.35], target: [0.0, 0.25, 0.15] },
  bulb: { pos: [1.55, 1.35, 1.45], target: [1.5, 0.55, -0.45] },
  switch: { pos: [0.0, 1.15, 2.55], target: [0.0, 0.2, 1.1] },
  battery: { pos: [-1.5, 1.35, 1.55], target: [-1.5, 0.35, -0.45] },
};

const PARTICLE_COUNT = 28;
const LOOP_SAMPLES = 256;

interface CircuitLabSceneOptions {
  container: HTMLElement;
  initialState: CircuitState;
  onToggleSwitch: () => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export class CircuitLabScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private state: CircuitState;
  private onToggleSwitch: () => void;

  // Éléments animés et interactifs
  private switchPivot!: THREE.Group;
  private switchClickTargets: THREE.Object3D[] = [];
  private filamentMat!: THREE.MeshStandardMaterial;
  private bulbLight!: THREE.PointLight;
  private bulbHalo!: THREE.Sprite;
  private keyLight!: THREE.DirectionalLight;
  private batteryFaceUpdater!: (voltage: number, isClosed: boolean) => void;

  // Particules de courant (InstancedMesh)
  private flowMesh!: THREE.InstancedMesh;
  private loopPositions = new Float32Array(LOOP_SAMPLES * 3);
  private loopTangents = new Float32Array(LOOP_SAMPLES * 3);
  private flowPhase = 0;

  // Transitions amorties
  private currentSwitchAngle = 0.72; // ouvert par défaut
  private currentBrightness = 0;
  private cameraAnimating = false;
  private camTargetPos = new THREE.Vector3(...CAMERA_PRESETS.overview.pos);
  private camTargetLook = new THREE.Vector3(...CAMERA_PRESETS.overview.target);

  // Boucle de rendu
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private continuousRunning = false;
  private lastTime = performance.now();
  private disposed = false;

  // Interaction tactile / souris
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };
  private resizeObserver: ResizeObserver | null = null;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(options: CircuitLabSceneOptions) {
    this.container = options.container;
    this.state = { ...options.initialState };
    this.onToggleSwitch = options.onToggleSwitch;
    this.currentSwitchAngle = this.state.isClosed ? 0 : 0.72;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.state.ecoMode,
      powerPreference: this.state.ecoMode ? 'low-power' : 'high-performance',
    });
    this.isSoftwareGl = this.detectSoftwareWebGL(this.renderer.getContext());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.applyPixelRatioAndShadows();

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c1320);
    this.scene.fog = new THREE.FogExp2(0x0c1320, 0.055);

    const aspect = width / height;
    this.camera = new THREE.PerspectiveCamera(aspect < 1.05 ? 48 : 42, aspect, 0.1, 40);
    this.camera.position.set(...CAMERA_PRESETS.overview.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...CAMERA_PRESETS.overview.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.85;
    this.controls.maxDistance = 8.2;
    this.controls.minPolarAngle = 0.2;
    this.controls.maxPolarAngle = Math.PI * 0.455;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.cameraAnimating = false;
    });
    this.controls.addEventListener('change', () => {
      if (!this.continuousRunning) {
        this.requestRender();
      }
    });

    // Environnement studio (RoomEnvironment) pour reflets réalistes sur laiton/cuivre/verre
    if (!this.renderer.getContext().isContextLost()) {
      const roomEnv = new RoomEnvironment();
      const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      const pmremTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      this.scene.environment = pmremTarget.texture;
      this.disposables.push(pmremTarget);
      roomEnv.dispose();
      pmremGenerator.dispose();
    }

    this.setupLighting();
    this.buildBench();
    this.buildBattery();
    this.buildSwitch();
    this.buildBulb();
    this.buildWiresAndLoop();

    // Gestion perte/restauration de contexte WebGL
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      this.stopLoops();
      this.continuousRunning = false;
      options.onContextLost?.();
    };
    const handleContextRestored = () => {
      options.onContextRestored?.();
      this.syncLoopMode();
      this.requestRender();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);
    this.disposables.push({
      dispose: () => {
        this.renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        this.renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      },
    });

    this.bindPointerEvents();
    window.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }

    this.syncVisualStateImmediate();
    this.syncLoopMode();
    this.requestRender();
  }

  private detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
    if (!gl) return true;
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Mesa/i.test(gpu);
    } catch {
      return false;
    }
  }

  private applyPixelRatioAndShadows() {
    const maxDpr = this.state.ecoMode ? 1.0 : 1.5;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, maxDpr)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !this.state.ecoMode;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  private setupLighting() {
    // Éclairage 3 points équilibré (chaud/froid)
    const hemi = new THREE.HemisphereLight(0xcbe4ff, 0x1e293b, 0.75);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff4e0, 1.35);
    this.keyLight.position.set(3.2, 5.4, 3.6);
    this.keyLight.castShadow = !this.isSoftwareGl && !this.state.ecoMode;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -3.4;
    this.keyLight.shadow.camera.right = 3.4;
    this.keyLight.shadow.camera.top = 3.4;
    this.keyLight.shadow.camera.bottom = -3.4;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 14;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.55);
    rimLight.position.set(-3.5, 2.8, -4.0);
    this.scene.add(rimLight);
  }

  private buildBench() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const benchTex = createBenchTexture(maxAniso);
    this.disposables.push(benchTex);

    const benchGeo = new THREE.CylinderGeometry(5.6, 5.8, 0.18, 48);
    const benchMat = new THREE.MeshStandardMaterial({
      map: benchTex,
      roughness: 0.78,
      metalness: 0.08,
    });
    const bench = new THREE.Mesh(benchGeo, benchMat);
    bench.position.set(0, -0.09, 0.1);
    bench.receiveShadow = true;
    this.scene.add(bench);
    this.disposables.push(benchGeo, benchMat);

    // Ombres de contact légères sous les 3 appareils
    const shadowTex = createContactShadowTexture();
    this.disposables.push(shadowTex);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    });
    this.disposables.push(shadowMat);

    const addContactShadow = (x: number, z: number, sx: number, sz: number) => {
      const geo = new THREE.PlaneGeometry(sx, sz);
      const mesh = new THREE.Mesh(geo, shadowMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.004, z);
      this.scene.add(mesh);
      this.disposables.push(geo);
    };

    addContactShadow(-1.5, -0.5, 1.9, 1.5);
    addContactShadow(0.0, 1.1, 1.45, 0.9);
    addContactShadow(1.5, -0.45, 1.5, 1.4);
  }

  private buildBattery() {
    const group = new THREE.Group();
    group.position.set(-1.5, 0, -0.5);

    // Boîtier principal chanfreiné (ExtrudeGeometry)
    const w = 1.25;
    const d = 0.78;
    const r = 0.06;
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 + r, -d / 2);
    shape.lineTo(w / 2 - r, -d / 2);
    shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
    shape.lineTo(w / 2, d / 2 - r);
    shape.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
    shape.lineTo(-w / 2 + r, d / 2);
    shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
    shape.lineTo(-w / 2, -d / 2 + r);
    shape.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);

    const bodyGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.56,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    bodyGeo.rotateX(-Math.PI / 2);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x263244,
      roughness: 0.52,
      metalness: 0.15,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.03;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    this.disposables.push(bodyGeo, bodyMat);

    // Pieds caoutchouc posés sur y = 0
    const footGeo = new THREE.CylinderGeometry(0.055, 0.06, 0.035, 12);
    const footMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.9,
      metalness: 0.0,
    });
    this.disposables.push(footGeo, footMat);
    for (const [fx, fz] of [
      [-0.5, -0.28],
      [0.5, -0.28],
      [-0.5, 0.28],
      [0.5, 0.28],
    ]) {
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(fx, 0.0175, fz);
      group.add(foot);
    }

    // Façade avant avec écran LCD dynamique
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const { texture: faceTex, update: updateFace } = createBatteryFaceTexture(maxAniso);
    this.batteryFaceUpdater = updateFace;
    this.disposables.push(faceTex);

    const faceGeo = new THREE.PlaneGeometry(1.12, 0.52);
    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      roughness: 0.35,
      metalness: 0.1,
    });
    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    faceMesh.position.set(0, 0.32, d / 2 + 0.022);
    group.add(faceMesh);
    this.disposables.push(faceGeo, faceMat);

    // Capot supérieur métallique brossé
    const capGeo = new THREE.BoxGeometry(1.22, 0.04, 0.74);
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.32,
      metalness: 0.75,
    });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 0.625;
    cap.castShadow = true;
    group.add(cap);
    this.disposables.push(capGeo, capMat);

    // Bornes banane (-) à gauche et (+) à droite
    const addTerminal = (x: number, colorHex: number) => {
      const collarGeo = new THREE.CylinderGeometry(0.065, 0.072, 0.08, 16);
      const collarMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.42,
        metalness: 0.08,
      });
      const collar = new THREE.Mesh(collarGeo, collarMat);
      collar.position.set(x, 0.68, 0.24);
      collar.castShadow = true;
      group.add(collar);

      const postGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.1, 14);
      const postMat = new THREE.MeshStandardMaterial({
        color: 0xd4af37,
        roughness: 0.22,
        metalness: 0.92,
      });
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(x, 0.72, 0.24);
      group.add(post);
      this.disposables.push(collarGeo, collarMat, postGeo, postMat);
    };

    addTerminal(-0.45, 0x2563eb); // Borne négative (-)
    addTerminal(0.45, 0xdc2626); // Borne positive (+)

    this.scene.add(group);
  }

  private buildSwitch() {
    const group = new THREE.Group();
    group.position.set(0.0, 0, 1.1);

    // Socle isolant en bakélite noire
    const baseGeo = new THREE.BoxGeometry(1.18, 0.09, 0.64);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x181c24,
      roughness: 0.58,
      metalness: 0.05,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.045;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);
    this.disposables.push(baseGeo, baseMat);

    // Matériau laiton et cuivre
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.24,
      metalness: 0.92,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.28,
      metalness: 0.88,
    });
    this.disposables.push(brassMat, copperMat);

    // Bornes de raccordement gauche & droite
    const termGeo = new THREE.CylinderGeometry(0.048, 0.052, 0.08, 14);
    this.disposables.push(termGeo);
    for (const tx of [-0.46, 0.46]) {
      const term = new THREE.Mesh(termGeo, brassMat);
      term.position.set(tx, 0.13, 0);
      term.castShadow = true;
      group.add(term);
    }

    // Support charnière (à gauche)
    const hingeGeo = new THREE.BoxGeometry(0.09, 0.14, 0.1);
    const hinge = new THREE.Mesh(hingeGeo, brassMat);
    hinge.position.set(-0.34, 0.15, 0);
    hinge.castShadow = true;
    group.add(hinge);
    this.disposables.push(hingeGeo);

    // Mâchoire de contact fixe (à droite)
    const jawGeo = new THREE.BoxGeometry(0.08, 0.14, 0.032);
    this.disposables.push(jawGeo);
    for (const zOff of [-0.028, 0.028]) {
      const jaw = new THREE.Mesh(jawGeo, copperMat);
      jaw.position.set(0.34, 0.15, zOff);
      jaw.castShadow = true;
      group.add(jaw);
    }

    // Bras mobile de l'interrupteur à couteau
    this.switchPivot = new THREE.Group();
    this.switchPivot.position.set(-0.34, 0.19, 0);

    const bladeGeo = new THREE.BoxGeometry(0.74, 0.045, 0.024);
    const blade = new THREE.Mesh(bladeGeo, copperMat);
    blade.position.set(0.37, 0, 0);
    blade.castShadow = true;
    this.switchPivot.add(blade);

    // Poignée isolante rouge ergonomique
    const handleGeo = new THREE.CylinderGeometry(0.036, 0.042, 0.22, 16);
    handleGeo.rotateZ(-Math.PI / 2);
    const handleMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.42,
      metalness: 0.05,
    });
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.set(0.84, 0.01, 0);
    handle.castShadow = true;
    this.switchPivot.add(handle);

    group.add(this.switchPivot);
    this.disposables.push(bladeGeo, handleGeo, handleMat);

    // Zone de clic invisible généreuse pour toucher facilement sur téléphone
    const hitGeo = new THREE.BoxGeometry(1.35, 0.75, 0.85);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitBox = new THREE.Mesh(hitGeo, hitMat);
    hitBox.position.set(0, 0.35, 0);
    group.add(hitBox);
    this.switchClickTargets.push(hitBox, blade, handle, base);
    this.disposables.push(hitGeo, hitMat);

    this.scene.add(group);
  }

  private buildBulb() {
    const group = new THREE.Group();
    group.position.set(1.5, 0, -0.45);

    // Socle céramique/bakélite de la douille
    const baseGeo = new THREE.CylinderGeometry(0.46, 0.5, 0.1, 24);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.58,
      metalness: 0.1,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = 0.05;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);
    this.disposables.push(baseGeo, baseMat);

    // Bornes latérales de la douille
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.24,
      metalness: 0.9,
    });
    const postGeo = new THREE.CylinderGeometry(0.044, 0.048, 0.08, 14);
    this.disposables.push(brassMat, postGeo);

    for (const [px, pz] of [
      [-0.38, 0.24],
      [0.38, -0.2],
    ]) {
      const post = new THREE.Mesh(postGeo, brassMat);
      post.position.set(px, 0.13, pz);
      post.castShadow = true;
      group.add(post);
    }

    // Douille filetée en laiton (LatheGeometry)
    const socketPoints = [
      new THREE.Vector2(0.0, 0.1),
      new THREE.Vector2(0.24, 0.1),
      new THREE.Vector2(0.24, 0.28),
      new THREE.Vector2(0.21, 0.3),
      new THREE.Vector2(0.23, 0.33),
      new THREE.Vector2(0.21, 0.36),
      new THREE.Vector2(0.22, 0.4),
      new THREE.Vector2(0.18, 0.42),
    ];
    const socketGeo = new THREE.LatheGeometry(socketPoints, 24);
    const socket = new THREE.Mesh(socketGeo, brassMat);
    socket.castShadow = true;
    group.add(socket);
    this.disposables.push(socketGeo);

    // Tige interne de support du filament
    const stemGeo = new THREE.CylinderGeometry(0.035, 0.055, 0.26, 12);
    const stemMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.25,
      metalness: 0.4,
    });
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.y = 0.54;
    group.add(stem);

    // 2 électrodes internes portant le filament
    const leadGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.24, 8);
    const leadMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.25,
      metalness: 0.9,
    });
    for (const lx of [-0.085, 0.085]) {
      const lead = new THREE.Mesh(leadGeo, leadMat);
      lead.position.set(lx, 0.72, 0);
      lead.rotation.z = lx < 0 ? 0.16 : -0.16;
      group.add(lead);
    }
    this.disposables.push(stemGeo, stemMat, leadGeo, leadMat);

    // Filament de tungstène en arche spiralée
    const filPoints: THREE.Vector3[] = [];
    const steps = 22;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = THREE.MathUtils.lerp(-0.105, 0.105, t);
      const arch = Math.sin(t * Math.PI) * 0.13;
      const coil = Math.sin(t * Math.PI * 10) * 0.015;
      filPoints.push(new THREE.Vector3(x, 0.82 + arch + coil, Math.cos(t * Math.PI * 10) * 0.015));
    }
    const filCurve = new THREE.CatmullRomCurve3(filPoints);
    const filGeo = new THREE.TubeGeometry(filCurve, 36, 0.011, 6, false);
    this.filamentMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      emissive: new THREE.Color(0xff9900),
      emissiveIntensity: 0,
      roughness: 0.35,
      metalness: 0.8,
    });
    const filament = new THREE.Mesh(filGeo, this.filamentMat);
    group.add(filament);
    this.disposables.push(filGeo, this.filamentMat);

    // Globe en verre (LatheGeometry, rendu single-pass rapide pour Android bas de gamme)
    const globePoints = [
      new THREE.Vector2(0.18, 0.42),
      new THREE.Vector2(0.21, 0.56),
      new THREE.Vector2(0.32, 0.72),
      new THREE.Vector2(0.35, 0.88),
      new THREE.Vector2(0.31, 1.04),
      new THREE.Vector2(0.19, 1.17),
      new THREE.Vector2(0.0, 1.22),
    ];
    const globeGeo = new THREE.LatheGeometry(globePoints, 24);
    const globeMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2f1ff,
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const globe = new THREE.Mesh(globeGeo, globeMat);
    globe.renderOrder = 2;
    group.add(globe);
    this.disposables.push(globeGeo, globeMat);

    // Lumière ponctuelle émise par l'ampoule
    this.bulbLight = new THREE.PointLight(0xffb84d, 0, 5.5, 1.6);
    this.bulbLight.position.set(0, 0.88, 0);
    group.add(this.bulbLight);

    // Halo doux sprite (zéro coût de post-traitement)
    const haloTex = createBulbHaloTexture();
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: 0xffd275,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.bulbHalo = new THREE.Sprite(haloMat);
    this.bulbHalo.position.set(0, 0.88, 0);
    this.bulbHalo.scale.set(1.25, 1.25, 1);
    this.bulbHalo.renderOrder = 3;
    group.add(this.bulbHalo);
    this.disposables.push(haloTex, haloMat);

    this.scene.add(group);
  }

  private buildWiresAndLoop() {
    // Points clés exacts des bornes dans l'espace monde
    const pBatPlus = new THREE.Vector3(-1.05, 0.72, -0.26);
    const pSwIn = new THREE.Vector3(-0.46, 0.14, 1.1);
    const pSwOut = new THREE.Vector3(0.46, 0.14, 1.1);
    const pBulbIn = new THREE.Vector3(1.12, 0.14, -0.21);
    const pBulbOut = new THREE.Vector3(1.88, 0.14, -0.65);
    const pBatMinus = new THREE.Vector3(-1.95, 0.72, -0.26);

    // Fil 1 : Pile (+) -> Interrupteur entrée (rouge)
    const wire1Pts = [
      pBatPlus,
      new THREE.Vector3(-0.98, 0.35, 0.12),
      new THREE.Vector3(-0.92, 0.036, 0.56),
      new THREE.Vector3(-0.75, 0.036, 1.02),
      pSwIn,
    ];
    // Fil 2 : Interrupteur sortie -> Ampoule entrée (orange / cuivre)
    const wire2Pts = [
      pSwOut,
      new THREE.Vector3(0.75, 0.036, 1.02),
      new THREE.Vector3(1.0, 0.036, 0.45),
      new THREE.Vector3(1.08, 0.036, -0.02),
      pBulbIn,
    ];
    // Fil 3 : Ampoule sortie -> Pile (-) (bleu)
    const wire3Pts = [
      pBulbOut,
      new THREE.Vector3(2.12, 0.036, -0.95),
      new THREE.Vector3(1.1, 0.036, -1.35),
      new THREE.Vector3(-0.85, 0.036, -1.35),
      new THREE.Vector3(-2.05, 0.036, -0.85),
      new THREE.Vector3(-2.02, 0.38, -0.35),
      pBatMinus,
    ];

    const buildWireMesh = (pts: THREE.Vector3[], colorHex: number) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 36, 0.024, 8, false);
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.48,
        metalness: 0.08,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.disposables.push(geo, mat);
    };

    buildWireMesh(wire1Pts, 0xdc2626);
    buildWireMesh(wire2Pts, 0xd97706);
    buildWireMesh(wire3Pts, 0x2563eb);

    // Boucle fermée complète pour l'animation des particules de courant
    const fullLoopPts: THREE.Vector3[] = [
      ...wire1Pts,
      new THREE.Vector3(0.0, 0.19, 1.1),
      ...wire2Pts,
      new THREE.Vector3(1.5, 0.35, -0.45),
      ...wire3Pts,
      new THREE.Vector3(-1.5, 0.65, -0.26),
    ];
    const loopCurve = new THREE.CatmullRomCurve3(fullLoopPts, true, 'catmullrom', 0.2);

    // Table de correspondance rapide (O(1) sans allocation dans la boucle de rendu)
    for (let i = 0; i < LOOP_SAMPLES; i++) {
      const u = i / LOOP_SAMPLES;
      loopCurve.getPointAt(u, _vec3);
      loopCurve.getTangentAt(u, _tangent);
      this.loopPositions[i * 3] = _vec3.x;
      this.loopPositions[i * 3 + 1] = _vec3.y + 0.015;
      this.loopPositions[i * 3 + 2] = _vec3.z;
      this.loopTangents[i * 3] = _tangent.x;
      this.loopTangents[i * 3 + 1] = _tangent.y;
      this.loopTangents[i * 3 + 2] = _tangent.z;
    }

    // Cônes directionnels instanciés pour indiquer le sens du courant
    const pGeo = new THREE.ConeGeometry(0.042, 0.11, 8);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.92,
    });
    this.flowMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_COUNT);
    this.flowMesh.frustumCulled = false;
    this.flowMesh.renderOrder = 4;
    this.scene.add(this.flowMesh);
    this.disposables.push(pGeo, pMat);
  }

  private bindPointerEvents() {
    const dom = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      this.pointerDownPos.x = e.clientX;
      this.pointerDownPos.y = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      // N'active l'interrupteur que si c'est un appui court (pas un glissement de caméra)
      if (dx * dx + dy * dy > 64) return;

      const rect = dom.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(_pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.switchClickTargets, false);
      if (hits.length > 0) {
        this.onToggleSwitch();
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointerup', onPointerUp);

    this.disposables.push({
      dispose: () => {
        dom.removeEventListener('pointerdown', onPointerDown);
        dom.removeEventListener('pointerup', onPointerUp);
      },
    });
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1.05 ? 48 : 42;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (!this.continuousRunning) {
      this.requestRender();
    }
  };

  public updateState(nextState: CircuitState) {
    const ecoChanged = nextState.ecoMode !== this.state.ecoMode;
    const lcdChanged =
      nextState.voltage !== this.state.voltage || nextState.isClosed !== this.state.isClosed;

    this.state = { ...nextState };

    if (ecoChanged) {
      this.applyPixelRatioAndShadows();
      this.keyLight.castShadow = !this.isSoftwareGl && !this.state.ecoMode;
    }

    if (lcdChanged) {
      this.batteryFaceUpdater(this.state.voltage, this.state.isClosed);
    }

    this.syncLoopMode();
    if (!this.continuousRunning) {
      this.requestRender();
    }
  }

  public focusPreset(preset: CameraPreset) {
    const cfg = CAMERA_PRESETS[preset];
    this.camTargetPos.set(...cfg.pos);
    this.camTargetLook.set(...cfg.target);
    this.cameraAnimating = true;
    this.syncLoopMode();
    if (!this.continuousRunning) {
      this.requestRender();
    }
  }

  private syncVisualStateImmediate() {
    this.batteryFaceUpdater(this.state.voltage, this.state.isClosed);
    const metrics = computeCircuitMetrics(
      this.state.isClosed,
      this.state.voltage,
      this.state.resistance
    );
    this.currentBrightness = metrics.brightness;
    this.applyBulbVisuals(this.currentBrightness);
    this.switchPivot.rotation.z = this.currentSwitchAngle;
    this.updateFlowParticles(0);
  }

  private applyBulbVisuals(b: number) {
    // Filament : gris froid -> rouge cerise -> ambre -> blanc chaud incandescent
    if (b <= 0.01) {
      this.filamentMat.color.setHex(0x475569);
      this.filamentMat.emissive.setHex(0x000000);
      this.filamentMat.emissiveIntensity = 0;
      this.bulbLight.intensity = 0;
      this.bulbHalo.material.opacity = 0;
      this.bulbHalo.visible = false;
      return;
    }

    this.bulbHalo.visible = true;
    if (b < 0.4) {
      _color.setHex(0x991b1b).lerp(new THREE.Color(0xf59e0b), b / 0.4);
    } else {
      _color.setHex(0xf59e0b).lerp(new THREE.Color(0xfff6d1), (b - 0.4) / 0.6);
    }

    this.filamentMat.color.copy(_color);
    this.filamentMat.emissive.copy(_color);
    this.filamentMat.emissiveIntensity = 0.6 + b * 4.2;

    this.bulbLight.color.copy(_color);
    this.bulbLight.intensity = b * 4.2;

    this.bulbHalo.material.opacity = Math.min(0.82, b * 0.85);
    const s = 0.85 + b * 0.75;
    this.bulbHalo.scale.set(s, s, 1);
  }

  private updateFlowParticles(delta: number) {
    const metrics = computeCircuitMetrics(
      this.state.isClosed,
      this.state.voltage,
      this.state.resistance
    );
    const showFlow =
      this.state.flowMode !== 'hidden' && this.state.isClosed && metrics.i > 0.001;

    this.flowMesh.visible = showFlow;
    if (!showFlow) return;

    const isElectrons = this.state.flowMode === 'electrons';
    const mat = this.flowMesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(isElectrons ? 0x38bdf8 : 0xfbbf24);

    // Vitesse proportionnelle à l'intensité I (bornée pour la lisibilité)
    const speed = Math.min(0.42, 0.04 + metrics.i * 0.22);
    const dir = isElectrons ? -1 : 1;
    this.flowPhase = (this.flowPhase + dir * speed * delta + 10) % 1;

    const scaleScalar = isElectrons ? 0.78 : 0.92;
    _scale.set(scaleScalar, scaleScalar, scaleScalar);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const u = (i / PARTICLE_COUNT + this.flowPhase) % 1;
      const idxFloat = u * LOOP_SAMPLES;
      const idx0 = Math.floor(idxFloat) % LOOP_SAMPLES;
      const idx1 = (idx0 + 1) % LOOP_SAMPLES;
      const frac = idxFloat - Math.floor(idxFloat);

      _vec3.set(
        THREE.MathUtils.lerp(this.loopPositions[idx0 * 3], this.loopPositions[idx1 * 3], frac),
        THREE.MathUtils.lerp(
          this.loopPositions[idx0 * 3 + 1],
          this.loopPositions[idx1 * 3 + 1],
          frac
        ),
        THREE.MathUtils.lerp(
          this.loopPositions[idx0 * 3 + 2],
          this.loopPositions[idx1 * 3 + 2],
          frac
        )
      );

      _tangent
        .set(
          this.loopTangents[idx0 * 3] * dir,
          this.loopTangents[idx0 * 3 + 1] * dir,
          this.loopTangents[idx0 * 3 + 2] * dir
        )
        .normalize();

      _quat.setFromUnitVectors(_upAxis, _tangent);
      _mat4.compose(_vec3, _quat, _scale);
      this.flowMesh.setMatrixAt(i, _mat4);
    }
    this.flowMesh.instanceMatrix.needsUpdate = true;
  }

  private needsContinuousTick(): boolean {
    const metrics = computeCircuitMetrics(
      this.state.isClosed,
      this.state.voltage,
      this.state.resistance
    );
    const targetAngle = this.state.isClosed ? 0 : 0.72;
    const switchSettling = Math.abs(this.currentSwitchAngle - targetAngle) > 0.004;
    const bulbSettling = Math.abs(this.currentBrightness - metrics.brightness) > 0.004;
    const flowActive = this.state.flowMode !== 'hidden' && this.state.isClosed && metrics.i > 0.001;
    return flowActive || switchSettling || bulbSettling || this.cameraAnimating;
  }

  private syncLoopMode() {
    const shouldRun = this.needsContinuousTick();
    if (shouldRun && !this.continuousRunning && !this.disposed) {
      this.continuousRunning = true;
      this.lastTime = performance.now();
      this.frameId = requestAnimationFrame(this.tick);
    } else if (!shouldRun && this.continuousRunning) {
      this.continuousRunning = false;
      this.stopLoops();
    }
  }

  private stopLoops() {
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || gl.isContextLost()) return;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || gl.isContextLost()) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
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
    if (this.disposed) return;
    const gl = this.renderer.getContext();
    if (!gl || gl.isContextLost()) return;

    const now = performance.now();
    const delta = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    // 1. Animation amortie du levier de l'interrupteur
    const targetAngle = this.state.isClosed ? 0 : 0.72;
    this.currentSwitchAngle = THREE.MathUtils.damp(
      this.currentSwitchAngle,
      targetAngle,
      14,
      delta
    );
    this.switchPivot.rotation.z = this.currentSwitchAngle;

    // 2. Animation inertie thermique du filament de l'ampoule
    const metrics = computeCircuitMetrics(
      this.state.isClosed,
      this.state.voltage,
      this.state.resistance
    );
    this.currentBrightness = THREE.MathUtils.damp(
      this.currentBrightness,
      metrics.brightness,
      10,
      delta
    );
    this.applyBulbVisuals(this.currentBrightness);

    // 3. Transition douce de caméra vers le preset choisi
    if (this.cameraAnimating) {
      const alpha = 1 - Math.exp(-7 * delta);
      this.camera.position.lerp(this.camTargetPos, alpha);
      this.controls.target.lerp(this.camTargetLook, alpha);
      if (
        this.camera.position.distanceToSquared(this.camTargetPos) < 0.0004 &&
        this.controls.target.distanceToSquared(this.camTargetLook) < 0.0004
      ) {
        this.camera.position.copy(this.camTargetPos);
        this.controls.target.copy(this.camTargetLook);
        this.cameraAnimating = false;
      }
    }

    // 4. Particules de courant
    this.updateFlowParticles(delta);

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.needsContinuousTick()) {
      if (this.isSoftwareGl) {
        this.afterDraw(this.tick);
      } else {
        this.frameId = requestAnimationFrame(this.tick);
      }
    } else {
      this.continuousRunning = false;
    }
  };

  public requestRender() {
    if (this.disposed || this.continuousRunning) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      const gl = this.renderer.getContext();
      if (!gl || gl.isContextLost()) {
        this.renderBusy = false;
        return;
      }
      this.renderDirty = false;
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      const done = () => {
        this.renderBusy = false;
        if (this.renderDirty && !this.continuousRunning) {
          this.requestRender();
        }
      };
      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  public dispose() {
    this.disposed = true;
    this.stopLoops();
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.controls.dispose();
    for (const item of this.disposables) {
      item.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
