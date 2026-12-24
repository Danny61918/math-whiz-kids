import * as THREE from 'three';
import type { PetId } from '../data/pets';
import type { PetStage } from '../utils/pets';
import { WORLD_SIZE, type Vec3 } from '../utils/blockWorld';
import { canStand, feetHeight, findPath, mainRegion, reachable, type WalkMap } from '../utils/walk';
import { buildPetBed, buildPetGeometry, emojiTexture } from './models';

export interface IslandPet {
    id: PetId;
    stage: PetStage;
    awake: boolean;
}

interface Walker {
    pet: IslandPet;
    group: THREE.Group;
    body: THREE.Mesh;
    bed: THREE.Mesh;
    bubble: THREE.Sprite;
    spot: Vec3;
    /** The way still to go: the animal left path[0] at `stepStart`. */
    path: Vec3[];
    stepStart: number;
    joyStart: number | null;
    /** Direction it looks when it is not spinning. */
    facing: number;
    nextWalk: number;
}

const STEP_MS = 300;
const JOY_MS = 1500;
const ROAM = 4; // cells around the animal, or around the child's figure
const SIZE: Record<PetStage, number> = { 0: 0.8, 1: 1.1, 2: 1.4 };
const HALF = WORLD_SIZE / 2;
const HOMES: Record<PetId, Vec3> = { chick: [6, 0, WORLD_SIZE - 2], cat: [9, 0, WORLD_SIZE - 2], bunny: [12, 0, WORLD_SIZE - 2] };
const far = (a: Vec3, b: Vec3) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[2] - b[2]));
const nearest = (spots: Vec3[], wish: Vec3): Vec3 | undefined => spots.reduce<Vec3 | undefined>((best, s) => (!best || Math.hypot(s[0] - wish[0], s[1] - wish[1], s[2] - wish[2]) < Math.hypot(best[0] - wish[0], best[1] - wish[1], best[2] - wish[2]) ? s : best), undefined);
const sameCell = (a: Vec3, b: Vec3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/**
 * The animals. They walk a little, then rest, so the island is only drawn while something moves.
 * `frame` is called for every picture; `wake` asks for the next one.
 */
export class PetPack {
    private readonly walkers = new Map<PetId, Walker>();
    private readonly root: THREE.Object3D;
    private readonly material: THREE.Material;
    private readonly wake: () => void;
    private readonly calm: boolean;
    private readonly heart = emojiTexture('❤️');
    private readonly dream = emojiTexture('💤');
    private map: WalkMap | null = null;
    private leader: Vec3 | null = null;
    private timer: number | undefined;

    constructor(root: THREE.Object3D, material: THREE.Material, calm: boolean, wake: () => void) {
        this.root = root;
        this.material = material;
        this.calm = calm;
        this.wake = wake;
    }

    setPets(pets: IslandPet[]): void {
        for (const [id, w] of this.walkers) {
            if (pets.some((p) => p.id === id)) continue;
            this.root.remove(w.group);
            w.body.geometry.dispose();
            w.bed.geometry.dispose();
            w.bubble.material.dispose();
            this.walkers.delete(id);
        }
        for (const pet of pets) {
            const old = this.walkers.get(pet.id);
            if (old) {
                if (old.pet.awake !== pet.awake) {
                    old.body.geometry.dispose();
                    old.body.geometry = buildPetGeometry(pet.id, pet.awake);
                    old.path = [];
                }
                old.pet = pet;
                this.dress(old);
                continue;
            }
            const group = new THREE.Group();
            const body = new THREE.Mesh(buildPetGeometry(pet.id, pet.awake), this.material);
            const bed = new THREE.Mesh(buildPetBed(), this.material);
            const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dream, alphaTest: 0.3 }));
            body.castShadow = true;
            bed.receiveShadow = true;
            group.add(body, bed, bubble);
            this.root.add(group);
            const walker: Walker = { pet, group, body, bed, bubble, spot: HOMES[pet.id], path: [], stepStart: 0, joyStart: null, facing: 0, nextWalk: performance.now() + 700 + Math.random() * 1500 };
            this.walkers.set(pet.id, walker);
            this.dress(walker);
        }
        this.settle();
    }

    /** New ways after building. An animal keeps its place unless something stands there now. */
    setMap(map: WalkMap): void {
        this.map = map;
        this.settle();
    }

    /** The child's figure, which awake animals like to stay near. */
    follow(spot: Vec3 | null): void {
        this.leader = spot;
        if (spot) for (const w of this.walkers.values()) w.nextWalk = Math.min(w.nextWalk, performance.now() + 400 + Math.random() * 600);
        this.wake();
    }

    joy(id: PetId): void {
        const w = this.walkers.get(id);
        if (!w?.pet.awake) return;
        w.joyStart = performance.now();
        this.wake();
    }

    /** The nearest animal the ray passes, with its distance. Generous, because fingers are wide and animals small. */
    hit(ray: THREE.Ray): { id: PetId; distance: number } | null {
        let best: { id: PetId; distance: number } | null = null;
        for (const [id, { group, pet }] of this.walkers) {
            if (!group.visible) continue;
            const size = SIZE[pet.stage];
            const center = new THREE.Vector3(group.position.x - HALF, group.position.y + size * 0.45, group.position.z - HALF);
            const distance = center.clone().sub(ray.origin).dot(ray.direction);
            if (distance > 0 && ray.distanceToPoint(center) < Math.max(0.65, size * 0.6) && (!best || distance < best.distance)) best = { id, distance };
        }
        return best;
    }

    /** Moves everybody. True while something still moves; otherwise a timer starts the next walk. */
    frame(now: number): boolean {
        window.clearTimeout(this.timer);
        let moving = false;
        let next = Infinity;
        for (const w of this.walkers.values()) {
            if (!w.group.visible) continue;
            const walks = w.pet.awake && !this.calm;
            if (walks && w.path.length <= 1 && w.joyStart === null && now >= w.nextWalk) this.planWalk(w, now);
            while (w.path.length > 1 && now - w.stepStart >= STEP_MS) {
                w.path.shift();
                w.spot = w.path[0];
                w.stepStart += STEP_MS;
                if (w.path.length <= 1) w.nextWalk = now + (this.leader && (far(this.leader, w.spot) > ROAM || this.leader[1] !== w.spot[1]) ? 300 : 2500 + Math.random() * 4500);
            }
            this.pose(w, now);
            if (w.path.length > 1 || w.joyStart !== null) moving = true;
            else if (walks) next = Math.min(next, w.nextWalk);
        }
        if (!moving && next < Infinity) this.timer = window.setTimeout(this.wake, Math.max(0, next - now));
        return moving;
    }

    dispose(): void {
        window.clearTimeout(this.timer);
        this.heart.dispose();
        this.dream.dispose();
    }

    private dress(w: Walker): void {
        w.body.scale.setScalar(SIZE[w.pet.stage]);
        w.bed.scale.setScalar(SIZE[w.pet.stage]);
        w.bed.visible = !w.pet.awake;
        this.wake();
    }

    private settle(): void {
        const map = this.map;
        if (!map) return;
        for (const w of this.walkers.values()) {
            w.path = [];
            const free = (spot: Vec3) => ![...this.walkers.values()].some((o) => o !== w && o.group.visible && sameCell(o.spot, spot));
            const spot = canStand(map, w.spot) && free(w.spot) ? w.spot : nearest(mainRegion(map).filter(free), w.spot);
            w.group.visible = spot !== undefined;
            if (spot) w.spot = spot;
        }
        this.wake();
    }

    private planWalk(w: Walker, now: number): void {
        const map = this.map;
        if (!map) return;
        const leader = this.leader;
        const others = [...this.walkers.values()].filter((o) => o !== w).map((o) => o.path.at(-1) ?? o.spot);
        if (leader) others.push(leader);
        const spots = [...reachable(map, w.spot).values()].map((v) => v.spot).filter((s) => !sameCell(s, w.spot) && !others.some((o) => sameCell(o, s)));
        // Beside the child also means as high as the child: up on the bridge, not under it.
        const near = spots.filter((s) => (leader ? far(s, leader) <= 2 && s[1] === leader[1] : far(s, w.spot) <= ROAM));
        const goal = near.length > 0 ? near[Math.floor(Math.random() * near.length)] : leader ? nearest(spots, leader) : undefined;
        if (!goal) {
            w.nextWalk = now + 5000;
            return;
        }
        w.path = findPath(map, w.spot, goal).path;
        w.stepStart = now;
        if (w.path.length <= 1) w.nextWalk = now + 3000;
    }

    private pose(w: Walker, now: number): void {
        const map = this.map;
        if (!map) return;
        const size = SIZE[w.pet.stage];
        const [a, b] = w.path;
        let y = feetHeight(map, w.spot);
        if (a && b) {
            const k = Math.min(1, Math.max(0, (now - w.stepStart) / STEP_MS));
            const from = feetHeight(map, a);
            const to = feetHeight(map, b);
            y = from + (to - from) * k + Math.sin(k * Math.PI) * (Math.abs(to - from) > 0.3 ? 0.5 : w.pet.id === 'bunny' ? 0.32 : 0.12);
            w.group.position.set(a[0] + (b[0] - a[0]) * k + 0.5, y, a[2] + (b[2] - a[2]) * k + 0.5);
            w.facing = Math.atan2(b[0] - a[0], b[2] - a[2]);
        } else w.group.position.set(w.spot[0] + 0.5, y, w.spot[2] + 0.5);

        const joy = w.joyStart === null ? 1 : Math.min(1, (now - w.joyStart) / JOY_MS);
        if (joy >= 1) w.joyStart = null;
        w.body.position.y = w.pet.awake ? (this.calm ? 0 : Math.abs(Math.sin(joy * Math.PI * 3)) * 0.45 * (1 - joy)) : 0.12 * size;
        w.body.rotation.y = w.facing + (w.pet.stage === 2 && !this.calm ? Math.PI * 2 * joy : 0); // grown animals spin while they jump
        w.bubble.visible = !w.pet.awake || joy < 1;
        w.bubble.material.map = w.pet.awake ? this.heart : this.dream;
        w.bubble.scale.setScalar(0.75);
        w.bubble.position.set(w.pet.awake ? 0 : 0.45 * size, size * 1.05 + 0.4 + (w.pet.awake ? joy * 0.5 : 0), 0);
    }
}
