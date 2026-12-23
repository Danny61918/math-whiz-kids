import * as THREE from 'three';
import { getBlockPiece } from '../data/blocks';
import { WORLD_SIZE, buildOccupancy, fits, landingSpot, raycastWorld, rotatedSize, type CellHit, type Occupancy, type PlacedBlock, type Rotation, type Vec3 } from '../utils/blockWorld';
import { addLights, buildPieceGeometry, createPieceMaterial } from './models';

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
}

const TAP_SLOP = 10; // px; a finger that moved further is turning the camera
const HALF = WORLD_SIZE / 2;
const VIEW = { theta: Math.PI / 4, phi: 0.95, distance: 29 };
const POP_MS = 260;
const MAX_DISTANCE = 84;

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
    private zoomed = false;
    private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
        sun.position.set(-11, 24, 14);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        sun.shadow.normalBias = 0.04;
        sun.shadow.radius = 4;
        Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 18, bottom: -15, near: 1, far: 60 });

        this.root.position.set(-HALF, 0, -HALF);
        this.scene.add(this.root);
        this.buildIsland();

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
            mesh.castShadow = mesh.receiveShadow = true;
            this.position(mesh, b.piece, b.r, [b.x, b.y, b.z]);
            if (!old) this.root.add(mesh);
            this.meshes.set(b.id, { mesh, block: b });
            if (animate && !this.calm) this.pops.set(b.id, performance.now());
        }
        this.blocks = blocks;
        this.rest = null; // just placed: do not cover it with another preview
        this.refresh();
        this.showGhost(null);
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
        this.zoomed = false;
        this.target.set(0, 1, 0);
        this.fit();
        this.invalidate();
    }

    dispose(): void {
        cancelAnimationFrame(this.frame);
        this.abort.abort();
        this.observer.disconnect();
        this.ghost.geometry = new THREE.BufferGeometry();
        this.geometries.forEach((g) => g.dispose());
        this.scene.traverse((o) => {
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
        this.occupancy = buildOccupancy(this.blocks, moving);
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
        const key = `${piece}:${getBlockPiece(piece)?.tint ? color : 0}`;
        let g = this.geometries.get(key);
        if (!g) {
            g = buildPieceGeometry(piece, color);
            this.geometries.set(key, g);
        }
        return g;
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
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = WORLD_SIZE * 16;
        const ctx = canvas.getContext('2d');
        if (ctx) {
            for (let i = 0; i < WORLD_SIZE; i++) {
                for (let j = 0; j < WORLD_SIZE; j++) {
                    ctx.fillStyle = (i + j) % 2 ? '#86d36b' : '#93dd78';
                    ctx.fillRect(i * 16, j * 16, 16, 16);
                }
            }
        }
        const map = new THREE.CanvasTexture(canvas);
        map.colorSpace = THREE.SRGBColorSpace;
        map.magFilter = THREE.NearestFilter;
        map.anisotropy = 4;
        const lawn = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 0.95 }));
        lawn.receiveShadow = true;

        const solid = (g: THREE.BufferGeometry, color: string, flat = false) => {
            const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: flat }));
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
        solid(slab(HALF + 1, 0.5, 0.3), '#6fbf57').position.y = -0.32;
        solid(slab(HALF + 0.6, 1.4, 0.2), '#b98252').position.y = -1.2;
        const rock = solid(new THREE.CylinderGeometry(HALF * 1.05, HALF * 0.25, 6, 11, 3), '#9a6a43', true);
        rock.position.y = -5.8;
        rock.rotation.y = 0.35;

        const cloudParts: [number, number, number, number][] = [[-22, -4, -8, 2.4], [20, -6, -16, 3], [-14, -8, 20, 2.6], [23, -5, 9, 2], [-5, -9, -25, 3]];
        for (const [x, y, z, s] of cloudParts) {
            const cloud = new THREE.Group();
            for (const [dx, dy, r] of [[-1.1, 0, 0.75], [0, 0.25, 1.1], [1.15, 0, 0.8], [0.5, -0.1, 0.9]]) {
                const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14).scale(1, 0.72, 1).translate(dx, dy, 0), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92 }));
                cloud.add(puff);
            }
            cloud.position.set(x, y, z);
            cloud.scale.setScalar(s);
            this.scene.add(cloud);
        }
        lawn.position.y = 0;
        this.scene.add(lawn);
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
        const sin = Math.sin(this.phi);
        this.camera.position.set(
            this.target.x + this.distance * sin * Math.sin(this.theta),
            this.target.y + this.distance * Math.cos(this.phi),
            this.target.z + this.distance * sin * Math.cos(this.theta),
        );
        this.camera.lookAt(this.target);
        this.renderer.render(this.scene, this.camera);
        if (this.pops.size > 0) this.invalidate();
    };

    private pick(x: number, y: number): CellHit | null {
        const rect = this.renderer.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2);
        const ray = new THREE.Raycaster();
        this.camera.updateMatrixWorld();
        ray.setFromCamera(ndc, this.camera);
        const o = ray.ray.origin;
        const d = ray.ray.direction;
        return raycastWorld([o.x + HALF, o.y, o.z + HALF], [d.x, d.y, d.z], this.occupancy);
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
