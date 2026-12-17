import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChemCameraPreset,
  ChemExperimentId,
  ChemistryState,
  computeAutoprotolysisMetrics,
  computeConductivityMetrics,
  computeDilutionMetrics,
  fmtFr,
  fmtSciUnicode,
} from '../types/chemistry';
import { createFlaskLabelTexture, createPhMeterScreenTexture } from './chemTextures';
import {
  createBenchTexture,
  createBulbHaloTexture,
  createContactShadowTexture,
} from './textures';

const _vec3 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();

const CHEM_CAMERA_PRESETS: Record<
  ChemExperimentId,
  Record<ChemCameraPreset, { pos: [number, number, number]; target: [number, number, number] }>
> = {
  conductivity: {
    overview: { pos: [0.0, 2.75, 4.15], target: [0.0, 0.45, 0.05] },
    focus: { pos: [0.0, 1.35, 2.15], target: [0.0, 0.42, 0.35] },
    instrument: { pos: [0.0, 1.2, 1.45], target: [0.0, 0.45, -1.0] },
  },
  autoprotolysis: {
    overview: { pos: [0.35, 2.35, 3.65], target: [0.3, 0.58, 0.15] },
    focus: { pos: [-0.35, 1.25, 1.95], target: [-0.35, 0.62, 0.2] },
    instrument: { pos: [1.35, 1.15, 1.95], target: [1.35, 0.42, 0.25] },
  },
  dilution: {
    overview: { pos: [0.1, 2.35, 3.75], target: [0.1, 0.65, 0.2] },
    focus: { pos: [-0.2, 1.35, 2.05], target: [-0.2, 0.72, 0.25] },
    instrument: { pos: [1.35, 1.15, 1.95], target: [1.35, 0.42, 0.25] },
  },
};

const COND_ION_COUNT = 24;
const AUTO_ION_MAX = 36;
const STEAM_COUNT = 14;
const DILUTION_SOLUTE_COUNT = 24;

interface ChemistryLabSceneOptions {
  container: HTMLElement;
  initialState: ChemistryState;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export class ChemistryLabScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private state: ChemistryState;

  // Groupes des 3 manipulations
  private conductivityGroup = new THREE.Group();
  private autoprotolysisGroup = new THREE.Group();
  private dilutionGroup = new THREE.Group();

  // Manipulation 1 : Conductivité
  private condLiquidMat!: THREE.MeshPhysicalMaterial;
  private condBulbFilamentMat!: THREE.MeshStandardMaterial;
  private condBulbLight!: THREE.PointLight;
  private condBulbHalo!: THREE.Sprite;
  private condCationsMesh!: THREE.InstancedMesh;
  private condAnionsMesh!: THREE.InstancedMesh;
  private condSwitchPivot!: THREE.Group;
  private condMeterUpdater!: ReturnType<typeof createPhMeterScreenTexture>['update'];
  private currentSwitchAngle = 0;
  private currentCondBrightness = 0;
  private condPhase = 0;

  // Manipulation 2 : Autoprotolyse
  private autoHeaterMat!: THREE.MeshStandardMaterial;
  private autoCationsMesh!: THREE.InstancedMesh;
  private autoAnionsMesh!: THREE.InstancedMesh;
  private autoSteamMesh!: THREE.InstancedMesh;
  private autoMeterUpdater!: ReturnType<typeof createPhMeterScreenTexture>['update'];
  private autoPhase = 0;

  // Manipulation 3 : Dilution
  private dilLiquidGroup!: THREE.Group;
  private dilLiquidBulbMesh!: THREE.Mesh;
  private dilLiquidNeckMesh!: THREE.Mesh;
  private dilLiquidMat!: THREE.MeshPhysicalMaterial;
  private dilSoluteMesh!: THREE.InstancedMesh;
  private dilMeterUpdater!: ReturnType<typeof createPhMeterScreenTexture>['update'];
  private dilPhase = 0;
  private dilSoluteSeeds: Float32Array;

  private keyLight!: THREE.DirectionalLight;

  // Caméra & Boucle
  private cameraAnimating = false;
  private camTargetPos = new THREE.Vector3(0.0, 2.75, 4.15);
  private camTargetLook = new THREE.Vector3(0.0, 0.45, 0.05);
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private continuousRunning = false;
  private lastTime = performance.now();
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(options: ChemistryLabSceneOptions) {
    this.container = options.container;
    this.state = { ...options.initialState };
    this.currentSwitchAngle = this.state.circuitClosed ? 0 : 0.7;

    // Graines pseudo-aléatoires déterministes pour les particules de soluté
    this.dilSoluteSeeds = new Float32Array(DILUTION_SOLUTE_COUNT * 3);
    for (let i = 0; i < DILUTION_SOLUTE_COUNT; i++) {
      this.dilSoluteSeeds[i * 3] = ((i * 37) % 100) / 100;
      this.dilSoluteSeeds[i * 3 + 1] = ((i * 61 + 17) % 100) / 100;
      this.dilSoluteSeeds[i * 3 + 2] = ((i * 89 + 43) % 100) / 100;
    }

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

    const initialCam = CHEM_CAMERA_PRESETS[this.state.experiment].overview;
    const aspect = width / height;
    this.camera = new THREE.PerspectiveCamera(aspect < 1.05 ? 48 : 42, aspect, 0.1, 40);
    this.camera.position.set(...initialCam.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...initialCam.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.65;
    this.controls.maxDistance = 7.8;
    this.controls.minPolarAngle = 0.18;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.update();

    this.controls.addEventListener('start', () => {
      this.cameraAnimating = false;
    });
    this.controls.addEventListener('change', () => {
      if (!this.continuousRunning) {
        this.requestRender();
      }
    });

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

    this.scene.add(this.conductivityGroup);
    this.scene.add(this.autoprotolysisGroup);
    this.scene.add(this.dilutionGroup);

    this.buildConductivityApparatus();
    this.buildAutoprotolysisApparatus();
    this.buildDilutionApparatus();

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

    window.addEventListener('resize', this.handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }

    this.syncExperimentVisibility();
    this.syncStateVisuals();
    this.syncLoopMode();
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
    const hemi = new THREE.HemisphereLight(0xd6ebff, 0x1e293b, 0.8);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff5e4, 1.3);
    this.keyLight.position.set(3.2, 5.4, 3.8);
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

    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.55);
    rim.position.set(-3.4, 2.8, -3.8);
    this.scene.add(rim);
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
  }

  private createContactShadow(parent: THREE.Group, x: number, z: number, sx: number, sz: number) {
    const shadowTex = createContactShadowTexture();
    const mat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.44,
    });
    const geo = new THREE.PlaneGeometry(sx, sz);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.004, z);
    parent.add(mesh);
    this.disposables.push(shadowTex, mat, geo);
  }

  private createDigitalMeter(
    parent: THREE.Group,
    x: number,
    z: number,
    rotY: number
  ): ReturnType<typeof createPhMeterScreenTexture>['update'] {
    const meterGroup = new THREE.Group();
    meterGroup.position.set(x, 0, z);
    meterGroup.rotation.y = rotY;

    const bodyGeo = new THREE.BoxGeometry(0.95, 0.62, 0.42);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.48,
      metalness: 0.15,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.31;
    body.castShadow = true;
    body.receiveShadow = true;
    meterGroup.add(body);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const { texture, update } = createPhMeterScreenTexture(maxAniso);
    const screenGeo = new THREE.PlaneGeometry(0.84, 0.44);
    const screenMat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.3,
      metalness: 0.1,
    });
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.set(0, 0.34, 0.214);
    meterGroup.add(screen);

    // Socle caoutchouc
    const footGeo = new THREE.BoxGeometry(0.98, 0.04, 0.46);
    const footMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    const foot = new THREE.Mesh(footGeo, footMat);
    foot.position.y = 0.02;
    meterGroup.add(foot);

    parent.add(meterGroup);
    this.disposables.push(bodyGeo, bodyMat, texture, screenGeo, screenMat, footGeo, footMat);
    return update;
  }

  private createBeaker(
    parent: THREE.Group,
    x: number,
    yBase: number,
    z: number,
    radius: number,
    height: number
  ) {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(radius, 0.0),
      new THREE.Vector2(radius, height * 0.92),
      new THREE.Vector2(radius * 1.07, height),
    ];
    const glassGeo = new THREE.LatheGeometry(pts, 28);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.07,
      metalness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });
    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.position.set(x, yBase, z);
    glass.renderOrder = 2;
    parent.add(glass);

    // Anneau blanc de bord gradué
    const rimGeo = new THREE.TorusGeometry(radius * 1.03, 0.008, 8, 28);
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.55,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.set(x, yBase + height * 0.97, z);
    parent.add(rim);

    this.disposables.push(glassGeo, glassMat, rimGeo, rimMat);
  }

  // =========================================================================
  // MANIPULATION 1 : CONDUCTIVITÉ DES SOLUTIONS AQUEUSES
  // =========================================================================
  private buildConductivityApparatus() {
    const g = this.conductivityGroup;
    this.createContactShadow(g, -1.65, -0.35, 1.4, 1.1);
    this.createContactShadow(g, 0.0, 0.35, 1.3, 1.3);
    this.createContactShadow(g, 1.65, -0.35, 1.2, 1.1);
    this.createContactShadow(g, 0.0, -1.0, 1.3, 0.7);

    // 1. Générateur 6V à gauche (-1.65, 0, -0.35)
    const genGroup = new THREE.Group();
    genGroup.position.set(-1.65, 0, -0.35);
    const boxGeo = new THREE.BoxGeometry(0.95, 0.56, 0.65);
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0x263244,
      roughness: 0.5,
      metalness: 0.18,
    });
    const box = new THREE.Mesh(boxGeo, boxMat);
    box.position.y = 0.28;
    box.castShadow = true;
    genGroup.add(box);

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.24,
      metalness: 0.9,
    });
    const postGeo = new THREE.CylinderGeometry(0.036, 0.04, 0.09, 12);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 });

    for (const [px, mat] of [
      [-0.28, blueMat],
      [0.28, redMat],
    ] as const) {
      const collar = new THREE.Mesh(postGeo, mat);
      collar.position.set(px, 0.6, 0.18);
      genGroup.add(collar);
    }

    // Petit levier interrupteur sur le dessus du générateur
    this.condSwitchPivot = new THREE.Group();
    this.condSwitchPivot.position.set(-0.08, 0.6, 0.18);
    const leverGeo = new THREE.BoxGeometry(0.22, 0.03, 0.03);
    const lever = new THREE.Mesh(leverGeo, brassMat);
    lever.position.x = 0.11;
    this.condSwitchPivot.add(lever);
    genGroup.add(this.condSwitchPivot);

    g.add(genGroup);
    this.disposables.push(boxGeo, boxMat, brassMat, postGeo, redMat, blueMat, leverGeo);

    // 2. Micro-ampèremètre numérique en arrière-plan (0, 0, -1.0)
    this.condMeterUpdater = this.createDigitalMeter(g, 0.0, -1.0, 0);

    // 3. Bécher central + liquide + 2 électrodes de graphite (0, 0, 0.35)
    const liqGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.62, 24);
    this.condLiquidMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.12,
      metalness: 0.02,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const liq = new THREE.Mesh(liqGeo, this.condLiquidMat);
    liq.position.set(0, 0.32, 0.35);
    liq.renderOrder = 1;
    g.add(liq);
    this.createBeaker(g, 0.0, 0.01, 0.35, 0.49, 0.85);
    this.disposables.push(liqGeo, this.condLiquidMat);

    // Électrodes de graphite + porte-électrode isolant
    const holderGeo = new THREE.BoxGeometry(0.92, 0.06, 0.16);
    const holderMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
    const holder = new THREE.Mesh(holderGeo, holderMat);
    holder.position.set(0, 0.9, 0.35);
    g.add(holder);

    const elecGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.82, 12);
    const elecMat = new THREE.MeshStandardMaterial({
      color: 0x1e2028,
      roughness: 0.72,
      metalness: 0.25,
    });
    for (const ex of [-0.24, 0.24]) {
      const elec = new THREE.Mesh(elecGeo, elecMat);
      elec.position.set(ex, 0.52, 0.35);
      g.add(elec);
    }
    this.disposables.push(holderGeo, holderMat, elecGeo, elecMat);

    // 4. Ions mobiles dans le bécher (InstancedMesh)
    const ionGeo = new THREE.SphereGeometry(0.026, 10, 8);
    const catMat = new THREE.MeshBasicMaterial({ color: 0xf97316 }); // Cations (+)
    const aniMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 }); // Anions (-)
    this.condCationsMesh = new THREE.InstancedMesh(ionGeo, catMat, COND_ION_COUNT);
    this.condAnionsMesh = new THREE.InstancedMesh(ionGeo, aniMat, COND_ION_COUNT);
    this.condCationsMesh.frustumCulled = false;
    this.condAnionsMesh.frustumCulled = false;
    g.add(this.condCationsMesh, this.condAnionsMesh);
    this.disposables.push(ionGeo, catMat, aniMat);

    // 5. Ampoule témoin à droite (1.65, 0, -0.35)
    const bulbGroup = new THREE.Group();
    bulbGroup.position.set(1.65, 0, -0.35);

    const bBaseGeo = new THREE.CylinderGeometry(0.42, 0.46, 0.1, 20);
    const bBase = new THREE.Mesh(bBaseGeo, holderMat);
    bBase.position.y = 0.05;
    bulbGroup.add(bBase);

    const sockGeo = new THREE.CylinderGeometry(0.2, 0.22, 0.28, 20);
    const sock = new THREE.Mesh(sockGeo, brassMat);
    sock.position.y = 0.24;
    bulbGroup.add(sock);

    const filGeo = new THREE.TorusGeometry(0.08, 0.011, 6, 16, Math.PI);
    this.condBulbFilamentMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      emissive: new THREE.Color(0xff9900),
      emissiveIntensity: 0,
      roughness: 0.35,
      metalness: 0.8,
    });
    const fil = new THREE.Mesh(filGeo, this.condBulbFilamentMat);
    fil.position.y = 0.56;
    bulbGroup.add(fil);

    const globeGeo = new THREE.SphereGeometry(0.29, 20, 16);
    const globeMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2f1ff,
      roughness: 0.08,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });
    const globe = new THREE.Mesh(globeGeo, globeMat);
    globe.position.y = 0.62;
    globe.renderOrder = 2;
    bulbGroup.add(globe);

    this.condBulbLight = new THREE.PointLight(0xffb84d, 0, 5.2, 1.6);
    this.condBulbLight.position.set(0, 0.64, 0);
    bulbGroup.add(this.condBulbLight);

    const haloTex = createBulbHaloTexture();
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: 0xffd275,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.condBulbHalo = new THREE.Sprite(haloMat);
    this.condBulbHalo.position.set(0, 0.64, 0);
    this.condBulbHalo.scale.set(1.1, 1.1, 1);
    bulbGroup.add(this.condBulbHalo);

    g.add(bulbGroup);
    this.disposables.push(bBaseGeo, sockGeo, filGeo, this.condBulbFilamentMat, globeGeo, globeMat, haloTex, haloMat);

    // 6. Fils de connexion (TubeGeometry)
    const addWire = (pts: THREE.Vector3[], colorHex: number) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 24, 0.02, 7, false);
      const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 });
      g.add(new THREE.Mesh(geo, mat));
      this.disposables.push(geo, mat);
    };

    addWire(
      [
        new THREE.Vector3(-1.37, 0.62, -0.17),
        new THREE.Vector3(-1.0, 0.04, 0.15),
        new THREE.Vector3(-0.24, 0.94, 0.35),
      ],
      0xdc2626
    );
    addWire(
      [
        new THREE.Vector3(0.24, 0.94, 0.35),
        new THREE.Vector3(0.95, 0.04, 0.2),
        new THREE.Vector3(1.38, 0.12, -0.25),
      ],
      0xd97706
    );
    addWire(
      [
        new THREE.Vector3(1.65, 0.12, -0.7),
        new THREE.Vector3(0.45, 0.12, -1.0),
        new THREE.Vector3(-0.45, 0.12, -1.0),
        new THREE.Vector3(-1.93, 0.62, -0.17),
      ],
      0x2563eb
    );
  }

  // =========================================================================
  // MANIPULATION 2 : AUTOPROTOLYSE DE L'EAU & TEMPÉRATURE (Ke)
  // =========================================================================
  private buildAutoprotolysisApparatus() {
    const g = this.autoprotolysisGroup;
    this.createContactShadow(g, -0.35, 0.2, 1.5, 1.5);
    this.createContactShadow(g, 1.35, 0.25, 1.3, 0.85);

    // 1. Plaque chauffante réglable (-0.35, 0, 0.2)
    const hp = new THREE.Group();
    hp.position.set(-0.35, 0, 0.2);

    const chassisGeo = new THREE.BoxGeometry(1.18, 0.16, 1.18);
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x263244,
      roughness: 0.48,
      metalness: 0.25,
    });
    const chassis = new THREE.Mesh(chassisGeo, chassisMat);
    chassis.position.y = 0.08;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    hp.add(chassis);

    const plateGeo = new THREE.CylinderGeometry(0.46, 0.48, 0.04, 28);
    this.autoHeaterMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: new THREE.Color(0xef4444),
      emissiveIntensity: 0,
      roughness: 0.45,
      metalness: 0.3,
    });
    const plate = new THREE.Mesh(plateGeo, this.autoHeaterMat);
    plate.position.y = 0.18;
    hp.add(plate);

    // Bouton rotatif frontal
    const knobGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.06, 16);
    knobGeo.rotateX(Math.PI / 2);
    const knobMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 });
    const knob = new THREE.Mesh(knobGeo, knobMat);
    knob.position.set(0.38, 0.08, 0.6);
    hp.add(knob);

    g.add(hp);
    this.disposables.push(chassisGeo, chassisMat, plateGeo, this.autoHeaterMat, knobGeo, knobMat);

    // 2. Bécher d'eau pure posé sur la plaque (yBase = 0.20)
    const waterGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.66, 24);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      roughness: 0.08,
      clearcoat: 0.8,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.set(-0.35, 0.54, 0.2);
    water.renderOrder = 1;
    g.add(water);
    this.createBeaker(g, -0.35, 0.2, 0.2, 0.4, 0.86);
    this.disposables.push(waterGeo, waterMat);

    // 3. Potence + Sonde pH-métrique & Thermomètre plongée
    const rodGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.38, 12);
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.25,
      metalness: 0.85,
    });
    const rod = new THREE.Mesh(rodGeo, steelMat);
    rod.position.set(0.45, 0.69, -0.22);
    g.add(rod);

    const armGeo = new THREE.BoxGeometry(0.82, 0.03, 0.04);
    const arm = new THREE.Mesh(armGeo, steelMat);
    arm.position.set(0.08, 1.24, -0.02);
    arm.rotation.y = -0.45;
    g.add(arm);

    const probeGeo = new THREE.CylinderGeometry(0.022, 0.018, 0.92, 12);
    const probeMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35 });
    const probe = new THREE.Mesh(probeGeo, probeMat);
    probe.position.set(-0.22, 0.8, 0.16);
    g.add(probe);
    this.disposables.push(rodGeo, steelMat, armGeo, probeGeo, probeMat);

    // 4. Ions H3O+ (ambre) et OH- (bleu) produits par autoprotolyse
    const ionGeo = new THREE.SphereGeometry(0.024, 10, 8);
    const h3oMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const ohMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.autoCationsMesh = new THREE.InstancedMesh(ionGeo, h3oMat, AUTO_ION_MAX);
    this.autoAnionsMesh = new THREE.InstancedMesh(ionGeo, ohMat, AUTO_ION_MAX);
    this.autoCationsMesh.frustumCulled = false;
    this.autoAnionsMesh.frustumCulled = false;
    g.add(this.autoCationsMesh, this.autoAnionsMesh);
    this.disposables.push(ionGeo, h3oMat, ohMat);

    // Vapeur légère au-dessus du bécher quand T > 45 °C
    const steamGeo = new THREE.SphereGeometry(0.05, 8, 8);
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    this.autoSteamMesh = new THREE.InstancedMesh(steamGeo, steamMat, STEAM_COUNT);
    this.autoSteamMesh.frustumCulled = false;
    g.add(this.autoSteamMesh);
    this.disposables.push(steamGeo, steamMat);

    // 5. pH-mètre numérique 3D (1.35, 0, 0.25)
    this.autoMeterUpdater = this.createDigitalMeter(g, 1.35, 0.25, -0.24);
  }

  // =========================================================================
  // MANIPULATION 3 : DILUTION EN FIOLE JAUGÉE & ÉLECTRONEUTRALITÉ
  // =========================================================================
  private buildDilutionApparatus() {
    const g = this.dilutionGroup;
    this.createContactShadow(g, -0.2, 0.25, 1.35, 1.35);
    this.createContactShadow(g, -1.45, 0.3, 0.95, 0.95);
    this.createContactShadow(g, 1.35, 0.25, 1.3, 0.85);

    // 1. Fiole jaugée 100 mL (LatheGeometry) centrée à (-0.2, 0, 0.25)
    const flaskPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.28, 0.0),
      new THREE.Vector2(0.4, 0.14),
      new THREE.Vector2(0.43, 0.34),
      new THREE.Vector2(0.32, 0.56),
      new THREE.Vector2(0.11, 0.74),
      new THREE.Vector2(0.1, 1.38),
      new THREE.Vector2(0.135, 1.44),
    ];
    const flaskGeo = new THREE.LatheGeometry(flaskPts, 28);
    const flaskMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.07,
      metalness: 0.04,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });
    const flask = new THREE.Mesh(flaskGeo, flaskMat);
    flask.position.set(-0.2, 0.01, 0.25);
    flask.renderOrder = 2;
    g.add(flask);

    // Trait de jauge gravé à 100 mL (y = 1.15)
    const markGeo = new THREE.TorusGeometry(0.104, 0.008, 8, 24);
    markGeo.rotateX(Math.PI / 2);
    const markMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const mark = new THREE.Mesh(markGeo, markMat);
    mark.position.set(-0.2, 1.16, 0.25);
    g.add(mark);

    // Étiquette 100 mL sur le col/ventre
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const labelTex = createFlaskLabelTexture(maxAniso);
    const labelGeo = new THREE.PlaneGeometry(0.44, 0.44);
    const labelMat = new THREE.MeshBasicMaterial({
      map: labelTex,
      transparent: true,
      depthWrite: false,
    });
    const label = new THREE.Mesh(labelGeo, labelMat);
    label.position.set(-0.2, 0.36, 0.69);
    label.renderOrder = 3;
    g.add(label);

    this.disposables.push(flaskGeo, flaskMat, markGeo, markMat, labelTex, labelGeo, labelMat);

    // Liquide dynamique dans la fiole jaugée
    this.dilLiquidGroup = new THREE.Group();
    this.dilLiquidGroup.position.set(-0.2, 0.02, 0.25);
    this.dilLiquidMat = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      roughness: 0.14,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });

    const bulbLiqGeo = new THREE.CylinderGeometry(0.36, 0.27, 0.56, 22);
    bulbLiqGeo.translate(0, 0.28, 0);
    this.dilLiquidBulbMesh = new THREE.Mesh(bulbLiqGeo, this.dilLiquidMat);
    this.dilLiquidBulbMesh.renderOrder = 1;
    this.dilLiquidGroup.add(this.dilLiquidBulbMesh);

    const neckLiqGeo = new THREE.CylinderGeometry(0.088, 0.095, 0.52, 16);
    neckLiqGeo.translate(0, 0.26, 0);
    this.dilLiquidNeckMesh = new THREE.Mesh(neckLiqGeo, this.dilLiquidMat);
    this.dilLiquidNeckMesh.position.y = 0.62;
    this.dilLiquidNeckMesh.renderOrder = 1;
    this.dilLiquidGroup.add(this.dilLiquidNeckMesh);

    g.add(this.dilLiquidGroup);
    this.disposables.push(bulbLiqGeo, neckLiqGeo, this.dilLiquidMat);

    // Particules de soluté (nombre CONSTANT n = cte pour visualiser la dilution !)
    const solGeo = new THREE.SphereGeometry(0.024, 10, 8);
    const solMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    this.dilSoluteMesh = new THREE.InstancedMesh(solGeo, solMat, DILUTION_SOLUTE_COUNT);
    this.dilSoluteMesh.frustumCulled = false;
    this.dilSoluteMesh.renderOrder = 2;
    g.add(this.dilSoluteMesh);
    this.disposables.push(solGeo, solMat);

    // 2. Pissette d'eau distillée (-1.45, 0, 0.3)
    const wbGroup = new THREE.Group();
    wbGroup.position.set(-1.45, 0, 0.3);

    const wbBodyGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.68, 20);
    const wbMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      roughness: 0.35,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const wbBody = new THREE.Mesh(wbBodyGeo, wbMat);
    wbBody.position.y = 0.34;
    wbGroup.add(wbBody);

    const wbCapGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.12, 16);
    const wbCapMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 });
    const wbCap = new THREE.Mesh(wbCapGeo, wbCapMat);
    wbCap.position.y = 0.74;
    wbGroup.add(wbCap);

    const spoutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.8, 0),
      new THREE.Vector3(0.06, 0.96, 0),
      new THREE.Vector3(0.28, 0.92, 0),
    ]);
    const spoutGeo = new THREE.TubeGeometry(spoutCurve, 12, 0.014, 6, false);
    const spout = new THREE.Mesh(spoutGeo, wbCapMat);
    wbGroup.add(spout);

    g.add(wbGroup);
    this.disposables.push(wbBodyGeo, wbMat, wbCapGeo, wbCapMat, spoutGeo);

    // 3. pH-mètre numérique (1.35, 0, 0.25)
    this.dilMeterUpdater = this.createDigitalMeter(g, 1.35, 0.25, -0.24);
  }

  // =========================================================================
  // SYNCHRONISATION D'ÉTAT & ANIMATION
  // =========================================================================
  private syncExperimentVisibility() {
    this.conductivityGroup.visible = this.state.experiment === 'conductivity';
    this.autoprotolysisGroup.visible = this.state.experiment === 'autoprotolysis';
    this.dilutionGroup.visible = this.state.experiment === 'dilution';
  }

  private syncStateVisuals() {
    // 1. Conductivité
    const cond = computeConductivityMetrics(this.state.medium, this.state.circuitClosed);
    const condColorMap: Record<ChemistryState['medium'], number> = {
      distilled: 0xdbeafe,
      tap: 0xbae6fd,
      saline: 0x7dd3fc,
      acid: 0xfde68a,
    };
    this.condLiquidMat.color.setHex(condColorMap[this.state.medium]);
    this.condMeterUpdater({
      title: 'AMPÈREMÈTRE · CONDUCTIVITÉ',
      primaryLabel: cond.currentLabel,
      secondaryLabel: `${cond.label.slice(0, 22)} · pH ${fmtFr(cond.pH, 1)}`,
      accentColor: this.state.circuitClosed && cond.currentMa > 1 ? '#fbbf24' : '#38bdf8',
    });

    // 2. Autoprotolyse
    const auto = computeAutoprotolysisMetrics(this.state.temperatureC);
    const heatNorm = Math.max(0, Math.min(1, (this.state.temperatureC - 20) / 60));
    this.autoHeaterMat.emissiveIntensity = heatNorm * 2.2;
    this.autoMeterUpdater({
      title: 'pH-MÈTRE · AUTOPROTOLYSE',
      primaryLabel: `pH = ${fmtFr(auto.neutralPh, 2)}`,
      secondaryLabel: `T = ${Math.round(this.state.temperatureC)} °C · pKe = ${fmtFr(auto.pKe, 1)}`,
      accentColor:
        this.state.temperatureC >= 50
          ? '#f97316'
          : this.state.temperatureC <= 10
            ? '#38bdf8'
            : '#34d399',
    });

    // 3. Dilution
    const dil = computeDilutionMetrics(
      this.state.solute,
      this.state.cInitial,
      this.state.vInitialMl,
      this.state.vFinalMl
    );
    const fillRatio = Math.max(0.08, Math.min(1, this.state.vFinalMl / 100));
    // Remplissage progressif du ventre (jusqu'à 70 mL) puis du col (70 à 100 mL)
    if (fillRatio <= 0.72) {
      const bulbScale = Math.max(0.18, fillRatio / 0.72);
      this.dilLiquidBulbMesh.scale.set(1, bulbScale, 1);
      this.dilLiquidNeckMesh.visible = false;
    } else {
      this.dilLiquidBulbMesh.scale.set(1, 1.05, 1);
      this.dilLiquidNeckMesh.visible = true;
      const neckScale = Math.max(0.05, (fillRatio - 0.72) / 0.28);
      this.dilLiquidNeckMesh.scale.set(1, neckScale, 1);
    }

    const soluteBaseHex =
      this.state.solute === 'hcl'
        ? 0xf97316
        : this.state.solute === 'naoh'
          ? 0xec4899
          : 0x0ea5e9;
    this.dilLiquidMat.color.setHex(soluteBaseHex);
    // La teinte s'éclaircit nettement lors de la dilution (Beer-Lambert visuel)
    const concRatio = Math.min(1, dil.cFinal / Math.max(0.01, this.state.cInitial));
    this.dilLiquidMat.opacity = 0.16 + concRatio * 0.56;
    (this.dilSoluteMesh.material as THREE.MeshBasicMaterial).color.setHex(soluteBaseHex);

    this.dilMeterUpdater({
      title: 'pH-MÈTRE · DILUTION',
      primaryLabel: `pH = ${fmtFr(dil.pH, 2)}`,
      secondaryLabel: `C = ${fmtSciUnicode(dil.cFinal)} mol/L`,
      accentColor:
        this.state.solute === 'hcl'
          ? '#fb923c'
          : this.state.solute === 'naoh'
            ? '#f472b6'
            : '#38bdf8',
    });

    this.animateParticles(0);
  }

  private applyConductivityBulb(b: number) {
    if (b <= 0.01) {
      this.condBulbFilamentMat.color.setHex(0x475569);
      this.condBulbFilamentMat.emissiveIntensity = 0;
      this.condBulbLight.intensity = 0;
      this.condBulbHalo.material.opacity = 0;
      this.condBulbHalo.visible = false;
      return;
    }
    this.condBulbHalo.visible = true;
    _color.setHex(0xb45309).lerp(new THREE.Color(0xfff4c2), b);
    this.condBulbFilamentMat.color.copy(_color);
    this.condBulbFilamentMat.emissive.copy(_color);
    this.condBulbFilamentMat.emissiveIntensity = 0.8 + b * 4.0;
    this.condBulbLight.color.copy(_color);
    this.condBulbLight.intensity = b * 3.8;
    this.condBulbHalo.material.opacity = Math.min(0.8, b * 0.82);
    const s = 0.8 + b * 0.7;
    this.condBulbHalo.scale.set(s, s, 1);
  }

  private animateParticles(delta: number) {
    _quat.identity();

    if (this.state.experiment === 'conductivity') {
      const cond = computeConductivityMetrics(this.state.medium, this.state.circuitClosed);
      const activeCount = Math.max(3, Math.round(cond.ionDensity * COND_ION_COUNT));
      const speed = this.state.circuitClosed ? 0.15 + cond.bulbBrightness * 0.85 : 0.06;
      this.condPhase += delta * speed;

      _scale.setScalar(1);
      for (let i = 0; i < COND_ION_COUNT; i++) {
        if (i >= activeCount) {
          _scale.setScalar(0);
          _mat4.compose(_vec3.set(0, -10, 0), _quat, _scale);
          this.condCationsMesh.setMatrixAt(i, _mat4);
          this.condAnionsMesh.setMatrixAt(i, _mat4);
          continue;
        }
        _scale.setScalar(1);
        const row = (i % 6) / 6;
        const y = 0.12 + row * 0.45 + Math.sin(this.condPhase * 2 + i) * 0.025;
        const z = 0.35 + Math.cos(i * 1.7 + this.condPhase) * 0.22;

        // Cations (+) migrent vers l'électrode gauche (-) si fermé
        const drift = this.state.circuitClosed ? ((this.condPhase * 0.45 + i * 0.19) % 1) : 0.5;
        const xCat = this.state.circuitClosed
          ? THREE.MathUtils.lerp(0.24, -0.22, drift)
          : Math.sin(i * 2.1 + this.condPhase) * 0.24;
        _vec3.set(xCat, y, z);
        _mat4.compose(_vec3, _quat, _scale);
        this.condCationsMesh.setMatrixAt(i, _mat4);

        // Anions (-) migrent vers l'électrode droite (+) si fermé
        const xAni = this.state.circuitClosed
          ? THREE.MathUtils.lerp(-0.22, 0.24, drift)
          : Math.cos(i * 1.9 + this.condPhase) * 0.24;
        _vec3.set(xAni, y + 0.03, 0.7 - z);
        _mat4.compose(_vec3, _quat, _scale);
        this.condAnionsMesh.setMatrixAt(i, _mat4);
      }
      this.condCationsMesh.instanceMatrix.needsUpdate = true;
      this.condAnionsMesh.instanceMatrix.needsUpdate = true;
    } else if (this.state.experiment === 'autoprotolysis') {
      const tNorm = this.state.temperatureC / 80;
      const activeCount = Math.round(4 + tNorm * (AUTO_ION_MAX - 4));
      this.autoPhase += delta * (0.6 + tNorm * 2.4);

      for (let i = 0; i < AUTO_ION_MAX; i++) {
        if (i >= activeCount) {
          _scale.setScalar(0);
          _mat4.compose(_vec3.set(0, -10, 0), _quat, _scale);
          this.autoCationsMesh.setMatrixAt(i, _mat4);
          this.autoAnionsMesh.setMatrixAt(i, _mat4);
          continue;
        }
        _scale.setScalar(1);
        const angle = this.autoPhase + i * 1.3;
        const rad = 0.08 + ((i * 19) % 10) * 0.024;
        const y = 0.28 + ((i * 13) % 11) * 0.045 + Math.sin(angle * 1.5) * 0.03;

        _vec3.set(-0.35 + Math.cos(angle) * rad, y, 0.2 + Math.sin(angle) * rad);
        _mat4.compose(_vec3, _quat, _scale);
        this.autoCationsMesh.setMatrixAt(i, _mat4);

        _vec3.set(-0.35 - Math.cos(angle * 1.1) * rad, y + 0.02, 0.2 - Math.sin(angle * 1.1) * rad);
        _mat4.compose(_vec3, _quat, _scale);
        this.autoAnionsMesh.setMatrixAt(i, _mat4);
      }
      this.autoCationsMesh.instanceMatrix.needsUpdate = true;
      this.autoAnionsMesh.instanceMatrix.needsUpdate = true;

      // Vapeur au-dessus de 45 °C
      const showSteam = this.state.temperatureC >= 45;
      this.autoSteamMesh.visible = showSteam;
      if (showSteam) {
        const steamIntensity = (this.state.temperatureC - 45) / 35;
        for (let i = 0; i < STEAM_COUNT; i++) {
          const prog = (this.autoPhase * 0.35 + i / STEAM_COUNT) % 1;
          const s = (0.4 + prog * 1.1) * steamIntensity;
          _scale.setScalar(s);
          _vec3.set(
            -0.35 + Math.sin(i * 2.4 + prog * 4) * 0.16,
            1.08 + prog * 0.65,
            0.2 + Math.cos(i * 1.9 + prog * 3) * 0.14
          );
          _mat4.compose(_vec3, _quat, _scale);
          this.autoSteamMesh.setMatrixAt(i, _mat4);
        }
        this.autoSteamMesh.instanceMatrix.needsUpdate = true;
      }
    } else if (this.state.experiment === 'dilution') {
      this.dilPhase += delta * 0.7;
      const fillRatio = Math.max(0.08, Math.min(1, this.state.vFinalMl / 100));
      const maxLiquidY =
        fillRatio <= 0.72
          ? 0.06 + (fillRatio / 0.72) * 0.52
          : 0.62 + ((fillRatio - 0.72) / 0.28) * 0.5;

      _scale.setScalar(1);
      for (let i = 0; i < DILUTION_SOLUTE_COUNT; i++) {
        const s0 = this.dilSoluteSeeds[i * 3];
        const s1 = this.dilSoluteSeeds[i * 3 + 1];
        const s2 = this.dilSoluteSeeds[i * 3 + 2];

        const y = THREE.MathUtils.lerp(0.07, maxLiquidY, s1) + Math.sin(this.dilPhase + i) * 0.014;
        // Rayon admissible selon la hauteur dans la fiole (ventre large vs col étroit)
        const maxR = y < 0.62 ? 0.28 : 0.068;
        const r = s0 * maxR;
        const theta = s2 * Math.PI * 2 + this.dilPhase * 0.25;

        _vec3.set(-0.2 + Math.cos(theta) * r, y, 0.25 + Math.sin(theta) * r);
        _mat4.compose(_vec3, _quat, _scale);
        this.dilSoluteMesh.setMatrixAt(i, _mat4);
      }
      this.dilSoluteMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public updateState(nextState: ChemistryState) {
    const expChanged = nextState.experiment !== this.state.experiment;
    const ecoChanged = nextState.ecoMode !== this.state.ecoMode;

    this.state = { ...nextState };

    if (ecoChanged) {
      this.applyPixelRatioAndShadows();
      this.keyLight.castShadow = !this.isSoftwareGl && !this.state.ecoMode;
    }

    if (expChanged) {
      this.syncExperimentVisibility();
      this.focusPreset('overview');
    }

    this.syncStateVisuals();
    this.syncLoopMode();
    if (!this.continuousRunning) {
      this.requestRender();
    }
  }

  public focusPreset(preset: ChemCameraPreset) {
    const cfg = CHEM_CAMERA_PRESETS[this.state.experiment][preset];
    this.camTargetPos.set(...cfg.pos);
    this.camTargetLook.set(...cfg.target);
    this.cameraAnimating = true;
    this.syncLoopMode();
    if (!this.continuousRunning) {
      this.requestRender();
    }
  }

  private syncLoopMode() {
    // Dans le labo chimie, les particules/ions et la transition caméra tournent en continu sauf arrêt/disposition
    if (!this.continuousRunning && !this.disposed) {
      this.continuousRunning = true;
      this.lastTime = performance.now();
      this.frameId = requestAnimationFrame(this.tick);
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
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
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

    // Amortissement interrupteur & lampe manip 1
    if (this.state.experiment === 'conductivity') {
      const targetSw = this.state.circuitClosed ? 0 : 0.7;
      this.currentSwitchAngle = THREE.MathUtils.damp(this.currentSwitchAngle, targetSw, 14, delta);
      this.condSwitchPivot.rotation.z = this.currentSwitchAngle;

      const cond = computeConductivityMetrics(this.state.medium, this.state.circuitClosed);
      this.currentCondBrightness = THREE.MathUtils.damp(
        this.currentCondBrightness,
        cond.bulbBrightness,
        10,
        delta
      );
      this.applyConductivityBulb(this.currentCondBrightness);
    }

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

    this.animateParticles(delta);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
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
