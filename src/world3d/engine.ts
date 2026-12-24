import * as THREE from 'three';
import { getBlockPiece } from '../data/blocks';
import { NIGHT_SKY, islandThemes, type IslandTheme } from '../data/islands';
import { buildWalkMap, feetHeight, findPath, standingSpot, startSpot, type WalkMap } from '../utils/walk';
import { WORLD_SIZE, buildOccupancy, fits, landingSpot, raycastWorld, rotatedSize, type CellHit, type Occupancy, type PlacedBlock, type Rotation, type Vec3 } from '../utils/blockWorld';
import { addLights, buildFigure, buildGlowGeometry, buildPieceGeometry, createPieceMaterial } from './models';
import { PetPack, type IslandPet } from './pets';
import type { PetId } from '../data/pets';

/** The piece in the player's hand. */
export interface HeldPiece {
    piece: string;
    color: number;
    r: Rotation;
    /** Set while an already placed block is being moved. */
    movingId?: number;
}

export interface EngineCallbacks {
    onPlace: (spot: Vec3) => void;
    onBlocked: () => void;
    onSelect: (id: number | null) => void;
    /** Walking: false when the figure had to stop somewhere else than asked. */
    onWalk: (arrived: boolean) => void;
    onPet: (id: PetId) => void;
}

const TAP_SLOP = 10; // px; a finger that moved further is turning the camera
const HALF = WORLD_SIZE / 2;
const VIEW = { theta: Math.PI / 4, phi: 0.95, distance: 29 };
const POP_MS = 260;
const MAX_DISTANCE = 84;
const STEP_MS = 210;
const NIGHT_LAMPS = 5; // real lights; every other lamp only glows

const sameBlock = (a: PlacedBlock, b: PlacedBlock) => a.x === b.x && a.y === b.y && a.z === b.z && a.r === b.r && a.c === b.c && a.piece === b.piece;

/** three.js scene of the island. Renders only when something changed. */
export class WorldEngine {
    private readonly renderer: THREE.WebGLRenderer;
    private readonly scene = new THREE.Scene();
    private readonly camera = new THREE.PerspectiveCamera(38, 1, 1, 200);
    private readonly material = createPieceMaterial();
    private readonly ghostMaterial: THREE.MeshStandardMaterial;
    private readonly geometries = new Map<string, THREE.BufferGeometry>();
    private readonly meshes = new Map<number, { mesh: THREE.Mesh; block: PlacedBlock }>();
    private readonly pops = new Map<number, number>();
    private readonly root = new THREE.Group(); // origin = corner of cell (0,0,0)
    private readonly ghost: THREE.Mesh;
    private readonly footprint: THREE.Mesh;
    private readonly marker: THREE.LineSegments;
    private readonly observer: ResizeObserver;
    private readonly abort = new AbortController();
    private readonly pointers = new Map<number, { x: number; y: number }>();
    private readonly container: HTMLElement;
    private readonly callbacks: EngineCallbacks;

    private blocks: PlacedBlock[] = [];
    private occupancy: Occupancy = new Map();
    private held: HeldPiece | null = null;
    private selected: number | null = null;
    /** Where the held piece waits while no finger or mouse points at the island (touch screens have no hover). */
    private rest: Vec3 | null = null;
    private theta = VIEW.theta;
    private phi = VIEW.phi;
    private distance = VIEW.distance;
    private readonly target = new THREE.Vector3(0, 1, 0);
    private tap: { id: number; x: number; y: number } | null = null;
    private frame = 0;

    private theme: IslandTheme = islandThemes[0];
    private night = false;
    private readonly sun: THREE.DirectionalLight;
    private readonly sky: THREE.HemisphereLight | undefined;
    private readonly lamps: THREE.PointLight[] = [];
    private readonly glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
    private readonly glowGeometries = new Map<string, THREE.BufferGeometry | null>();
    private readonly cloudMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92 });
    private readonly lawnMap = new THREE.CanvasTexture(document.createElement('canvas'));
    private readonly land: { material: THREE.MeshStandardMaterial; part: 'rim' | 'soil' | 'rock' }[] = [];

    private figure: THREE.Group | null = null;
    private walking = false;
    private walkMap: WalkMap = buildWalkMap([]);
    private spot: Vec3 = [Math.floor(HALF), 0, WORLD_SIZE - 2];
    /** The way still to go: the figure left path[0] at `stepStart`. */
    private path: Vec3[] = [];
    private stepStart = 0;
    private following = false;
    private zoomed = false;
    private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    private readonly pets: PetPack;

    constructor(container: HTMLElement, callbacks: EngineCallbacks) {
        this.container = container;
        this.callbacks = callbacks;
        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        const canvas = this.renderer.domElement;
        canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none';
        container.appendChild(canvas);

        const sun = addLights(this.scene);
        this.sun = sun;
        this.sky = this.scene.children.find((o) => o instanceof THREE.HemisphereLight);
        sun.position.set(-11, 24, 14);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        sun.shadow.normalBias = 0.04;
        sun.shadow.radius = 4;
        Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 18, bottom: -15, near: 1, far: 60 });

        this.root.position.set(-HALF, 0, -HALF);
        this.scene.add(this.root);
        this.buildIsland();
        this.pets = new PetPack(this.root, this.material, this.calm, () => this.invalidate());

        this.ghostMaterial = createPieceMaterial();
        this.ghostMaterial.transparent = true;
        this.ghostMaterial.opacity = 0.65;
        this.ghost = new THREE.Mesh(new THREE.BufferGeometry(), this.ghostMaterial);
        this.footprint = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false }));
        const cube = new THREE.BoxGeometry(1, 1, 1);
        this.marker = new THREE.LineSegments(new THREE.EdgesGeometry(cube), new THREE.LineBasicMaterial({ color: '#ffffff', depthTest: false }));
        const glow = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.35, depthWrite: false }));
        this.marker.add(glow);
        this.ghost.visible = this.footprint.visible = this.marker.visible = false;
        this.root.add(this.ghost, this.footprint, this.marker);

        const opts = { signal: this.abort.signal };
        canvas.addEventListener('pointerdown', this.onDown, opts);
        canvas.addEventListener('pointermove', this.onMove, opts);
        canvas.addEventListener('pointerup', this.onUp, opts);
        canvas.addEventListener('pointercancel', this.onCancel, opts);
        canvas.addEventListener('pointerleave', () => this.showGhost(null), opts);
        canvas.addEventListener('contextmenu', (e) => e.preventDefault(), opts);
        canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.001)); }, { ...opts, passive: false });
        this.observer = new ResizeObserver(() => this.resize());
        this.observer.observe(container);
        this.resize();
    }

    setBlocks(blocks: PlacedBlock[], animate = true): void {
        const keep = new Set(blocks.map((b) => b.id));
        for (const [id, entry] of this.meshes) {
            if (keep.has(id)) continue;
            this.root.remove(entry.mesh);
            this.meshes.delete(id);
            this.pops.delete(id);
        }
        for (const b of blocks) {
            const old = this.meshes.get(b.id);
            if (old && sameBlock(old.block, b)) continue;
            const mesh = old?.mesh ?? new THREE.Mesh(undefined, this.material);
            mesh.geometry = this.geometry(b.piece, b.c);
            if (!old) this.addGlow(mesh, b.piece);
            mesh.castShadow = mesh.receiveShadow = true;
            this.position(mesh, b.piece, b.r, [b.x, b.y, b.z]);
            if (!old) this.root.add(mesh);
            this.meshes.set(b.id, { mesh, block: b });
            if (animate && !this.calm) this.pops.set(b.id, performance.now());
        }
        this.blocks = blocks;
        this.pets.setMap(buildWalkMap(blocks, this.walking));
        this.placeLamps();
        this.rest = null; // just placed: do not cover it with another preview
        this.refresh();
        this.showGhost(null);
    }

    setPets(pets: IslandPet[]): void {
        this.pets.setPets(pets);
    }

    /** Jumps and a heart. */
    petJoy(id: PetId): void {
        this.pets.joy(id);
    }

    setHeld(held: HeldPiece | null): void {
        this.held = held;
        this.refresh();
        this.rest = held ? this.restSpot(held) : null;
        this.showGhost(null);
    }

    setSelected(id: number | null): void {
        this.selected = id;
        this.refresh();
    }

    setTheme(theme: IslandTheme): void {
        this.theme = theme;
        const canvas = this.lawnMap.image as HTMLCanvasElement;
        canvas.width = canvas.height = WORLD_SIZE * 16;
        const ctx = canvas.getContext('2d');
        if (ctx) {
            for (let i = 0; i < WORLD_SIZE; i++) {
                for (let j = 0; j < WORLD_SIZE; j++) {
                    ctx.fillStyle = theme.ground[(i + j) % 2];
                    ctx.fillRect(i * 16, j * 16, 16, 16);
                }
            }
        }
        this.lawnMap.needsUpdate = true;
        for (const { material, part } of this.land) material.color.set(theme[part]);
        this.invalidate();
    }

    setNight(night: boolean): void {
        this.night = night;
        this.sun.intensity = night ? 0.7 : 2.3;
        this.sun.color.set(night ? '#a5b8ff' : '#fff4d6');
        if (this.sky) this.sky.intensity = night ? 0.75 : 2.1;
        this.sky?.color.set(night ? '#8ea2e8' : '#f0f9ff');
        this.cloudMaterial.color.set(night ? '#56639a' : '#ffffff');
        for (const { mesh } of this.meshes.values()) for (const glow of mesh.children) glow.visible = night;
        if (night && this.lamps.length === 0) {
            for (let i = 0; i < NIGHT_LAMPS; i++) {
                const lamp = new THREE.PointLight('#ffd27a', 0, 9, 1.6);
                this.lamps.push(lamp);
                this.root.add(lamp);
            }
        }
        this.placeLamps();
        this.invalidate();
    }

    /** Puts the child's figure on the island. False when there is no free spot at all. */
    startWalking(avatar: string, color: string): boolean {
        this.walkMap = buildWalkMap(this.blocks);
        const spot = startSpot(this.walkMap, this.spot);
        if (!spot) return false;
        this.figure ??= buildFigure(avatar, color);
        this.root.add(this.figure);
        this.figure.visible = true;
        this.walking = true;
        this.spot = spot;
        this.path = [];
        this.showDoors(true);
        this.pets.setMap(this.walkMap);
        this.pets.follow(spot);
        this.refresh();
        this.putFigure(spot[0], feetHeight(this.walkMap, spot), spot[2]);
        this.distance = this.walkDistance();
        this.zoomed = true;
        this.following = true;
        this.invalidate();
        return true;
    }

    stopWalking(): void {
        if (!this.walking) return;
        this.walking = this.following = false;
        this.path = [];
        if (this.figure) this.figure.visible = false;
        this.showDoors(false);
        this.pets.setMap(buildWalkMap(this.blocks, false));
        this.pets.follow(null);
        this.refresh();
        this.resetView();
    }

    /** The view as a picture with the sky behind it and a caption. Rendered and read in one go, before the buffer is cleared. */
    photo(caption: string): Promise<Blob | null> {
        const marker = this.marker.visible;
        this.ghost.visible = this.footprint.visible = this.marker.visible = false;
        this.renderer.render(this.scene, this.camera);
        const gl = this.renderer.domElement;
        const canvas = document.createElement('canvas');
        canvas.width = gl.width;
        canvas.height = gl.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
            const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
            (this.night ? NIGHT_SKY : this.theme.sky).forEach((color, i) => sky.addColorStop(i / 2, color));
            ctx.fillStyle = sky;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            if (this.night || this.theme.stars) {
                ctx.fillStyle = '#ffffff';
                for (let i = 0; i < 90; i++) ctx.fillRect((i * 0.61803 % 1) * canvas.width, (i * 0.7548 % 1) * canvas.height * 0.8, 1 + (i % 3), 1 + (i % 3));
            }
            ctx.drawImage(gl, 0, 0);
            const size = Math.max(18, Math.round(canvas.width * 0.035));
            ctx.font = `800 ${size}px system-ui, sans-serif`;
            const w = ctx.measureText(caption).width + size * 1.4;
            ctx.fillStyle = 'rgba(255,255,255,0.88)';
            ctx.beginPath();
            ctx.roundRect(size, canvas.height - size * 3, w, size * 2, size);
            ctx.fill();
            ctx.fillStyle = '#451a03';
            ctx.textBaseline = 'middle';
            ctx.fillText(caption, size * 1.7, canvas.height - size * 1.95);
        }
        this.marker.visible = marker;
        this.invalidate();
        return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    }

    zoom(factor: number): void {
        this.distance = THREE.MathUtils.clamp(this.distance * factor, 9, MAX_DISTANCE);
        this.zoomed = true;
        this.invalidate();
    }

    turn(angle: number): void {
        this.theta += angle;
        this.invalidate();
    }

    resetView(): void {
        this.phi = VIEW.phi;
        if (this.walking) {
            this.distance = this.walkDistance();
            this.following = true;
            this.invalidate();
            return;
        }
        this.zoomed = false;
        this.target.set(0, 1, 0);
        this.fit();
        this.invalidate();
    }

    dispose(): void {
        cancelAnimationFrame(this.frame);
        this.abort.abort();
        this.observer.disconnect();
        this.pets.dispose();
        this.ghost.geometry = new THREE.BufferGeometry();
        this.geometries.forEach((g) => g.dispose());
        this.glowGeometries.forEach((g) => g?.dispose());
        if (this.figure) this.root.add(this.figure);
        this.scene.traverse((o) => {
            if (o instanceof THREE.Sprite) {
                o.material.map?.dispose();
                o.material.dispose();
            }
            if (!(o instanceof THREE.Mesh || o instanceof THREE.LineSegments)) return;
            o.geometry.dispose();
            const m = o.material as THREE.Material & { map?: THREE.Texture | null };
            m.map?.dispose();
            m.dispose();
        });
        this.material.dispose();
        this.renderer.dispose();
        this.renderer.forceContextLoss();
        this.renderer.domElement.remove();
    }

    private refresh(): void {
        const moving = this.held?.movingId;
        // While walking the doors stand open, so taps go through them.
        this.occupancy = buildOccupancy(this.walking ? this.blocks.filter((b) => b.piece !== 'door') : this.blocks, moving);
        for (const [id, { mesh }] of this.meshes) mesh.visible = id !== moving;
        const block = this.selected === null ? undefined : this.meshes.get(this.selected)?.block;
        const piece = block && getBlockPiece(block.piece);
        this.marker.visible = Boolean(piece);
        if (block && piece) {
            const [w, h, d] = rotatedSize(piece, block.r);
            this.marker.scale.set(w + 0.14, h + 0.14, d + 0.14);
            this.marker.position.set(block.x + w / 2, block.y + h / 2, block.z + d / 2);
        }
        this.invalidate();
    }

    private geometry(piece: string, color: number): THREE.BufferGeometry {
        const key = `${piece}:${piece === 'doorOpen' || getBlockPiece(piece)?.tint ? color : 0}`;
        let g = this.geometries.get(key);
        if (!g) {
            g = buildPieceGeometry(piece, color);
            this.geometries.set(key, g);
        }
        return g;
    }

    private addGlow(mesh: THREE.Mesh, piece: string): void {
        if (!this.glowGeometries.has(piece)) this.glowGeometries.set(piece, buildGlowGeometry(piece));
        const geometry = this.glowGeometries.get(piece);
        if (!geometry) return;
        const glow = new THREE.Mesh(geometry, this.glowMaterial);
        glow.visible = this.night;
        mesh.add(glow);
    }

    /** Hands the few real lights to street lamps first, then to windows. */
    private placeLamps(): void {
        const order = ['lamp', 'window', 'car', 'train'];
        const sources = this.blocks.filter((b) => order.includes(b.piece)).sort((a, b) => order.indexOf(a.piece) - order.indexOf(b.piece));
        this.lamps.forEach((lamp, i) => {
            const b = sources[i];
            const piece = b && getBlockPiece(b.piece);
            lamp.intensity = this.night && piece ? (b.piece === 'lamp' ? 20 : 7) : 0;
            if (!piece) return;
            const [w, h, d] = rotatedSize(piece, b.r);
            lamp.position.set(b.x + w / 2, b.y + (b.piece === 'lamp' ? 2.5 : h / 2), b.z + d / 2);
        });
    }

    private showDoors(open: boolean): void {
        for (const { mesh, block } of this.meshes.values()) if (block.piece === 'door') mesh.geometry = this.geometry(open ? 'doorOpen' : 'door', block.c);
    }

    private putFigure(x: number, y: number, z: number): void {
        this.figure?.position.set(x + 0.5, y, z + 0.5);
    }

    /** Close enough to feel like being there, far enough on narrow screens to see where to go. */
    private walkDistance(): number {
        return this.camera.aspect < 0.9 ? 25 : 18;
    }

    private walkTo(hit: CellHit): void {
        // A new tap on the way: finish the current step first, so the figure never jumps.
        const from = this.path.length > 1 ? this.path[1] : this.spot;
        const { path, arrived } = findPath(this.walkMap, from, standingSpot(this.walkMap, hit.cell));
        if (this.path.length > 1) this.path = [this.path[0], ...path];
        else {
            this.path = path;
            this.stepStart = performance.now();
        }
        this.following = true;
        this.pets.follow(path[path.length - 1]);
        this.callbacks.onWalk(arrived);
        this.invalidate();
    }

    /** Moves the figure along its way and the camera after it. True while something still moves. */
    private walkFrame(now: number): boolean {
        const figure = this.figure;
        if (!figure) return false;
        if (this.calm && this.path.length > 1) this.path = [this.path[this.path.length - 1]];
        while (this.path.length > 1 && now - this.stepStart >= STEP_MS) {
            this.path.shift();
            this.stepStart += STEP_MS;
        }
        if (this.path.length > 0) this.spot = this.path[0];
        const [a, b] = this.path;
        if (a && b) {
            const k = Math.max(0, (now - this.stepStart) / STEP_MS);
            const from = feetHeight(this.walkMap, a);
            const to = feetHeight(this.walkMap, b);
            const hop = Math.sin(k * Math.PI) * (Math.abs(to - from) > 0.3 ? 0.55 : 0.1);
            this.putFigure(a[0] + (b[0] - a[0]) * k, from + (to - from) * k + hop, a[2] + (b[2] - a[2]) * k);
            figure.rotation.y = Math.atan2(b[0] - a[0], b[2] - a[2]);
        } else {
            this.putFigure(this.spot[0], feetHeight(this.walkMap, this.spot), this.spot[2]);
        }
        if (!this.following) return this.path.length > 1;
        const goal = new THREE.Vector3(figure.position.x - HALF, figure.position.y + 1, figure.position.z - HALF);
        this.target.lerp(goal, this.calm ? 1 : 0.12);
        const settled = this.path.length <= 1 && this.target.distanceTo(goal) < 0.02;
        if (settled) this.following = false;
        return !settled;
    }

    private position(mesh: THREE.Object3D, pieceId: string, r: Rotation, [x, y, z]: Vec3): void {
        const piece = getBlockPiece(pieceId);
        if (!piece) return;
        const [w, , d] = rotatedSize(piece, r);
        mesh.position.set(x + w / 2, y, z + d / 2);
        mesh.rotation.y = (r * Math.PI) / 2;
    }

    private buildIsland(): void {
        // Grass with a soft checkerboard, so children can see where a piece will line up.
        const map = this.lawnMap;
        map.colorSpace = THREE.SRGBColorSpace;
        map.magFilter = THREE.NearestFilter;
        map.anisotropy = 4;
        const lawn = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 0.95 }));
        lawn.receiveShadow = true;

        const solid = (g: THREE.BufferGeometry, part: 'rim' | 'soil' | 'rock', flat = false) => {
            const material = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: flat });
            this.land.push({ material, part });
            const m = new THREE.Mesh(g, material);
            m.receiveShadow = true;
            this.scene.add(m);
            return m;
        };
        const slab = (half: number, height: number, bevel: number) => {
            const r = 2.2;
            const s = new THREE.Shape();
            s.moveTo(-half + r, -half).lineTo(half - r, -half).quadraticCurveTo(half, -half, half, -half + r).lineTo(half, half - r).quadraticCurveTo(half, half, half - r, half);
            s.lineTo(-half + r, half).quadraticCurveTo(-half, half, -half, half - r).lineTo(-half, -half + r).quadraticCurveTo(-half, -half, -half + r, -half);
            return new THREE.ExtrudeGeometry(s, { depth: height, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 8 }).rotateX(Math.PI / 2);
        };
        solid(slab(HALF + 1, 0.5, 0.3), 'rim').position.y = -0.32;
        solid(slab(HALF + 0.6, 1.4, 0.2), 'soil').position.y = -1.2;
        const rock = solid(new THREE.CylinderGeometry(HALF * 1.05, HALF * 0.25, 6, 11, 3), 'rock', true);
        rock.position.y = -5.8;
        rock.rotation.y = 0.35;

        const cloudParts: [number, number, number, number][] = [[-22, -4, -8, 2.4], [20, -6, -16, 3], [-14, -8, 20, 2.6], [23, -5, 9, 2], [-5, -9, -25, 3]];
        for (const [x, y, z, s] of cloudParts) {
            const cloud = new THREE.Group();
            for (const [dx, dy, r] of [[-1.1, 0, 0.75], [0, 0.25, 1.1], [1.15, 0, 0.8], [0.5, -0.1, 0.9]]) {
                const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14).scale(1, 0.72, 1).translate(dx, dy, 0), this.cloudMaterial);
                cloud.add(puff);
            }
            cloud.position.set(x, y, z);
            cloud.scale.setScalar(s);
            this.scene.add(cloud);
        }
        lawn.position.y = 0;
        this.scene.add(lawn);
        this.setTheme(this.theme);
    }

    private resize(): void {
        const { clientWidth: w, clientHeight: h } = this.container;
        if (w === 0 || h === 0) return;
        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / h;
        this.camera.setViewOffset(w, h, 0, Math.min(44, h * 0.06), w, h); // keeps the front corner above the tray
        this.fit();
        this.invalidate();
    }

    /** Until the player zooms, keep the whole island in view; portrait screens look at it straight on. */
    private fit(): void {
        if (this.zoomed) return;
        const portrait = this.camera.aspect < 0.9;
        this.theta = portrait ? 0.3 : VIEW.theta;
        this.distance = portrait ? Math.min(MAX_DISTANCE, 36 / this.camera.aspect) : VIEW.distance;
    }

    private invalidate(): void {
        if (!this.frame) this.frame = requestAnimationFrame(this.render);
    }

    private readonly render = (now: number): void => {
        this.frame = 0;
        for (const [id, start] of this.pops) {
            const entry = this.meshes.get(id);
            const k = Math.min(1, Math.max(0, (now - start) / POP_MS));
            if (entry) {
                const bounce = Math.sin(k * Math.PI * 2) * (1 - k) * 0.22;
                entry.mesh.scale.set(1 + bounce * 0.5, 1 - bounce, 1 + bounce * 0.5);
                entry.mesh.position.y = entry.block.y + (1 - k) ** 2 * 0.9;
            }
            if (k >= 1) this.pops.delete(id);
        }
        const walking = this.walking && this.walkFrame(now);
        const moving = this.pets.frame(now) || walking;
        const sin = Math.sin(this.phi);
        this.camera.position.set(
            this.target.x + this.distance * sin * Math.sin(this.theta),
            this.target.y + this.distance * Math.cos(this.phi),
            this.target.z + this.distance * sin * Math.cos(this.theta),
        );
        this.camera.lookAt(this.target);
        this.renderer.render(this.scene, this.camera);
        if (this.pops.size > 0 || moving) this.invalidate();
    };

    private ray(x: number, y: number): THREE.Ray {
        const rect = this.renderer.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2);
        const ray = new THREE.Raycaster();
        this.camera.updateMatrixWorld();
        ray.setFromCamera(ndc, this.camera);
        return ray.ray;
    }

    private pick(x: number, y: number): CellHit | null {
        const { origin: o, direction: d } = this.ray(x, y);
        return raycastWorld([o.x + HALF, o.y, o.z + HALF], [d.x, d.y, d.z], this.occupancy);
    }

    /** The animal under the finger, unless a block stands in front of it. */
    private petAt(x: number, y: number): PetId | null {
        const ray = this.ray(x, y);
        const pet = this.pets.hit(ray);
        const block = pet && this.pick(x, y);
        if (!pet || !block) return pet?.id ?? null;
        const [bx, by, bz] = block.point;
        return ray.origin.distanceTo(new THREE.Vector3(bx - HALF, by, bz - HALF)) > pet.distance - 0.8 ? pet.id : null;
    }

    private spotAt(x: number, y: number): Vec3 | null {
        const piece = this.held && getBlockPiece(this.held.piece);
        const hit = piece ? this.pick(x, y) : null;
        return this.held && piece && hit ? landingSpot(this.occupancy, piece, this.held.r, hit) : null;
    }

    /** A moved block waits where it stands (if the turned piece still fits); a new one in the middle of the view. */
    private restSpot(held: HeldPiece): Vec3 | null {
        const piece = getBlockPiece(held.piece);
        if (!piece) return null;
        const block = held.movingId === undefined ? undefined : this.meshes.get(held.movingId)?.block;
        if (block && fits(this.occupancy, piece, held.r, [block.x, block.y, block.z])) return [block.x, block.y, block.z];
        const x = block ? block.x + 0.5 : THREE.MathUtils.clamp(this.target.x + HALF, 0, WORLD_SIZE - 0.01);
        const z = block ? block.z + 0.5 : THREE.MathUtils.clamp(this.target.z + HALF, 0, WORLD_SIZE - 0.01);
        return landingSpot(this.occupancy, piece, held.r, { point: [x, 0, z], cell: [Math.floor(x), 0, Math.floor(z)], normal: [0, 1, 0], blockId: null });
    }

    private showGhost(pointed: Vec3 | null): void {
        const held = this.held;
        const spot = pointed ?? this.rest;
        const piece = held && getBlockPiece(held.piece);
        const visible = Boolean(spot && piece);
        if (!visible && !this.ghost.visible) return;
        this.ghost.visible = this.footprint.visible = visible;
        if (spot && held && piece) {
            this.ghost.geometry = this.geometry(held.piece, held.color);
            this.position(this.ghost, held.piece, held.r, spot);
            const [w, , d] = rotatedSize(piece, held.r);
            this.footprint.scale.set(w, 1, d);
            this.footprint.position.set(spot[0] + w / 2, spot[1] + 0.03, spot[2] + d / 2);
        }
        this.invalidate();
    }

    private readonly onDown = (e: PointerEvent): void => {
        this.renderer.domElement.setPointerCapture(e.pointerId);
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        this.tap = this.pointers.size === 1 && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
        this.showGhost(this.tap ? this.spotAt(e.clientX, e.clientY) : null);
    };

    private readonly onMove = (e: PointerEvent): void => {
        const prev = this.pointers.get(e.pointerId);
        if (!prev) {
            if (e.pointerType === 'mouse') this.showGhost(this.spotAt(e.clientX, e.clientY));
            return;
        }
        if (this.tap) {
            if (Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) <= TAP_SLOP) return;
            this.tap = null;
            this.showGhost(null);
        }
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        const other = [...this.pointers].find(([id]) => id !== e.pointerId)?.[1];
        if (other) {
            const before = Math.hypot(prev.x - other.x, prev.y - other.y);
            const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
            if (before > 0 && after > 0) this.zoom(before / after);
            this.pan(dx / 2, dy / 2);
        } else if (e.buttons & 2) {
            this.pan(dx, dy);
        } else {
            this.theta -= dx * 0.007;
            this.phi = THREE.MathUtils.clamp(this.phi - dy * 0.006, 0.12, 1.42);
        }
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        this.invalidate();
    };

    private readonly onUp = (e: PointerEvent): void => {
        const tapped = this.tap?.id === e.pointerId;
        this.pointers.delete(e.pointerId);
        this.tap = null;
        this.showGhost(null);
        if (!tapped) return;
        const pet = this.held ? null : this.petAt(e.clientX, e.clientY);
        if (pet) return this.callbacks.onPet(pet);
        if (this.walking) {
            const hit = this.pick(e.clientX, e.clientY);
            if (hit) this.walkTo(hit);
            return;
        }
        if (this.held) {
            const spot = this.spotAt(e.clientX, e.clientY);
            if (spot) this.callbacks.onPlace(spot);
            else this.callbacks.onBlocked();
        } else {
            this.callbacks.onSelect(this.pick(e.clientX, e.clientY)?.blockId ?? null);
        }
    };

    private readonly onCancel = (e: PointerEvent): void => {
        this.pointers.delete(e.pointerId);
        this.tap = null;
        this.showGhost(null);
    };

    private pan(dx: number, dy: number): void {
        const k = (this.distance * 0.7) / Math.max(1, this.container.clientHeight);
        const cos = Math.cos(this.theta);
        const sin = Math.sin(this.theta);
        this.target.x = THREE.MathUtils.clamp(this.target.x - (dx * cos + dy * sin) * k, -HALF, HALF);
        this.target.z = THREE.MathUtils.clamp(this.target.z - (-dx * sin + dy * cos) * k, -HALF, HALF);
    }
}
