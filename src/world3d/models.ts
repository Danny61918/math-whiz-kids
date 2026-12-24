import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BLOCK_COLORS, getBlockPiece } from '../data/blocks';
import type { PetId } from '../data/pets';

/** All pieces share one material; colours are baked into the vertices, so every piece is a single mesh. */
type Part = THREE.BufferGeometry;

const GAP = 0.02; // thin seam between neighbours

function paint(geometry: THREE.BufferGeometry, color: string | THREE.Color): Part {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    g.deleteAttribute('uv');
    const c = new THREE.Color(color);
    const n = g.getAttribute('position').count;
    const data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) data.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(data, 3));
    return g;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string | THREE.Color, radius = 0.07): Part =>
    paint(new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2.01, h / 2.01, d / 2.01)).translate(x, y + h / 2, z), color);
const cyl = (rTop: number, rBottom: number, h: number, x: number, y: number, z: number, color: string | THREE.Color, sides = 20): Part =>
    paint(new THREE.CylinderGeometry(rTop, rBottom, h, sides).translate(x, y + h / 2, z), color);
const ball = (r: number, x: number, y: number, z: number, color: string | THREE.Color, sy = 1): Part =>
    paint(new THREE.SphereGeometry(r, 18, 14).scale(1, sy, 1).translate(x, y, z), color);
/** A wheel: a cylinder lying along z. */
const wheel = (r: number, width: number, x: number, y: number, z: number, color: string): Part =>
    paint(new THREE.CylinderGeometry(r, r, width, 20).rotateX(Math.PI / 2).translate(x, y, z), color);
/** A flat outline (x, y) pushed along z, centred on z. */
function prism(points: [number, number][], depth: number, color: string | THREE.Color, z = 0): Part {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 0.08, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 });
    return paint(g.translate(0, 0, z - depth / 2 + 0.04), color);
}

const shade = (hex: string, amount: number) => new THREE.Color(hex).lerp(new THREE.Color(amount < 0 ? '#1e293b' : '#ffffff'), Math.abs(amount));

const WOOD = '#92400e';
const DARK = '#334155';
const GLASS = '#bae6fd';
const CREAM = '#fef3c7';

function brick(w: number, d: number, color: string, h = 1): Part[] {
    const parts = [box(w - GAP, h - GAP, d - GAP, 0, 0, 0, color)];
    for (let i = 0; i < w; i++) {
        for (let j = 0; j < d; j++) parts.push(cyl(0.27, 0.27, 0.1, i - w / 2 + 0.5, h - GAP, j - d / 2 + 0.5, shade(color, 0.12)));
    }
    return parts;
}

const builders: Record<string, (color: string) => Part[]> = {
    brick1: (c) => brick(1, 1, c),
    brick2: (c) => brick(2, 1, c),
    brick4: (c) => brick(2, 2, c),
    beam: (c) => brick(4, 1, c),
    floor: (c) => brick(4, 4, c),
    wall: (c) => {
        const parts: Part[] = [box(3 - GAP, 2 - GAP, 0.8, 0, 0, 0, shade(c, -0.18), 0.04)];
        for (let row = 0; row < 4; row++) {
            const offset = row % 2 ? 0.5 : 0;
            for (let i = -1; i < 3; i++) {
                const left = Math.max(-1.49, i - 1.5 + offset + 0.03);
                const right = Math.min(1.49, i - 0.5 + offset - 0.03);
                if (right - left > 0.1) parts.push(box(right - left, 0.44, 0.96, (left + right) / 2, row * 0.5 + 0.03, 0, c, 0.04));
            }
        }
        return parts;
    },
    window: (c) => [
        box(3 - GAP, 0.5, 0.94, 0, 0, 0, c), box(3 - GAP, 0.3, 0.94, 0, 1.68, 0, c),
        box(0.7, 1.96, 0.94, -1.14, 0, 0, c), box(0.7, 1.96, 0.94, 1.14, 0, 0, c),
        box(1.7, 1.26, 0.2, 0, 0.46, 0, GLASS, 0.02),
        box(0.1, 1.26, 0.34, 0, 0.46, 0, '#ffffff', 0.03), box(1.66, 0.1, 0.34, 0, 1.02, 0, '#ffffff', 0.03),
        box(1.8, 0.14, 1, 0, 0.44, 0, '#ffffff', 0.04),
    ],
    door: (c) => [
        box(2 - GAP, 2 - GAP, 0.7, 0, 0, 0, CREAM), box(1.4, 1.76, 0.86, 0, 0, 0, c),
        box(0.5, 0.62, 0.94, -0.32, 0.98, 0, shade(c, 0.35), 0.04), box(0.5, 0.62, 0.94, 0.32, 0.98, 0, shade(c, 0.35), 0.04),
        box(0.5, 0.62, 0.94, -0.32, 0.2, 0, shade(c, 0.2), 0.04), box(0.5, 0.62, 0.94, 0.32, 0.2, 0, shade(c, 0.2), 0.04),
        ball(0.09, 0.56, 0.9, 0.48, '#facc15'), ball(0.09, 0.56, 0.9, -0.48, '#facc15'),
    ],
    /** Shown while somebody walks around: the leaves stand open and the way is free. */
    doorOpen: (c) => [
        box(0.22, 2 - GAP, 0.7, -0.88, 0, 0, CREAM), box(0.22, 2 - GAP, 0.7, 0.88, 0, 0, CREAM), box(2 - GAP, 0.16, 0.7, 0, 1.82, 0, CREAM),
        box(0.12, 1.76, 0.74, -0.72, 0, 0.62, c, 0.04), box(0.12, 1.76, 0.74, 0.72, 0, 0.62, c, 0.04),
        ball(0.08, -0.62, 0.9, 0.86, '#facc15'), ball(0.08, 0.62, 0.9, 0.86, '#facc15'),
    ],
    arch: (c) => {
        const shape = new THREE.Shape();
        shape.moveTo(-1.95, 0.04).lineTo(-1, 0.04).lineTo(-1, 1.1).absarc(0, 1.1, 1, Math.PI, 0, true).lineTo(1, 0.04).lineTo(1.95, 0.04).lineTo(1.95, 2.84).lineTo(-1.95, 2.84);
        const g = new THREE.ExtrudeGeometry(shape, { depth: 0.88, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 16 });
        return [paint(g.translate(0, 0, -0.44), c), box(3.98, 0.16, 1, 0, 2.82, 0, shade(c, 0.3), 0.04)];
    },
    pillar: (c) => [box(0.96, 0.24, 0.96, 0, 0, 0, shade(c, -0.12)), cyl(0.34, 0.38, 1.56, 0, 0.22, 0, c, 24), box(0.96, 0.24, 0.96, 0, 1.74, 0, shade(c, -0.12))],
    slope: (c) => [prism([[-0.95, 0.04], [0.95, 0.04], [0.95, 0.94], [0.75, 0.94]], 1.98, c)],
    roof: (c) => {
        const parts: Part[] = [prism([[-1.7, 0.04], [1.7, 0.04], [0, 1.72]], 2.7, CREAM)];
        const slab = (side: 1 | -1) => {
            const g = new RoundedBoxGeometry(2.72, 0.2, 2.98, 2, 0.06);
            g.rotateZ(side * -Math.atan2(1.8, 1.96)).translate(side * 0.99, 0.98, 0);
            return paint(g, c);
        };
        parts.push(slab(1), slab(-1), box(0.34, 0.24, 2.98, 0, 1.75, 0, shade(c, -0.15)), paint(new THREE.CylinderGeometry(0.3, 0.3, 2.76, 20).rotateX(Math.PI / 2).translate(0, 0.72, 0), GLASS));
        return parts;
    },
    spire: (c) => [
        cyl(0.8, 0.8, 0.8, 0, 0, 0, '#e2e8f0', 28), cyl(0.95, 0.95, 0.14, 0, 0.72, 0, shade(c, -0.15), 28), cyl(0.02, 0.96, 1.7, 0, 0.84, 0, c, 28),
        cyl(0.03, 0.03, 0.6, 0, 2.38, 0, DARK, 8), box(0.5, 0.26, 0.04, 0.26, 2.7, 0, '#facc15', 0.01),
        box(0.3, 0.42, 1.64, 0, 0.18, 0, DARK, 0.1), box(1.64, 0.42, 0.3, 0, 0.18, 0, DARK, 0.1),
    ],
    tree: () => [
        cyl(0.16, 0.26, 1.3, 0, 0, 0, WOOD, 10), ball(0.82, 0, 1.75, 0, '#22c55e', 0.9), ball(0.5, -0.45, 1.5, 0.3, '#16a34a'), ball(0.5, 0.45, 1.55, -0.25, '#16a34a'), ball(0.5, 0.15, 2.42, 0.1, '#4ade80'),
        ball(0.11, 0.5, 1.95, 0.52, '#ef4444'), ball(0.11, -0.2, 1.5, 0.8, '#ef4444'), ball(0.11, -0.55, 2.15, -0.45, '#ef4444'), ball(0.11, 0.3, 1.5, -0.72, '#ef4444'),
    ],
    pine: () => [cyl(0.12, 0.16, 0.6, 0, 0, 0, WOOD, 10), cyl(0.12, 0.49, 1, 0, 0.45, 0, '#15803d', 12), cyl(0.08, 0.42, 0.95, 0, 1.15, 0, '#16a34a', 12), cyl(0, 0.33, 0.95, 0, 1.9, 0, '#22c55e', 12)],
    flowers: (c) => {
        const parts: Part[] = [box(1.94, 0.26, 0.9, 0, 0, 0, WOOD), box(1.78, 0.08, 0.74, 0, 0.22, 0, '#451a03', 0.02)];
        [[-0.7, 0.15], [-0.35, -0.2], [0, 0.18], [0.35, -0.16], [0.7, 0.14]].forEach(([x, z], i) => {
            const top = 0.62 + (i % 2) * 0.16;
            parts.push(cyl(0.035, 0.035, top - 0.25, x, 0.25, z, '#16a34a', 6), ball(0.09, x, top, z, '#fde047'));
            for (let k = 0; k < 5; k++) {
                const a = (k / 5) * Math.PI * 2;
                parts.push(ball(0.09, x + Math.cos(a) * 0.13, top - 0.01, z + Math.sin(a) * 0.13, i % 2 ? shade(c, 0.45) : c, 0.7));
            }
        });
        return parts;
    },
    fence: (c) => {
        const parts: Part[] = [box(2.98, 0.13, 0.1, 0, 0.24, 0, shade(c, -0.08), 0.03), box(2.98, 0.13, 0.1, 0, 0.6, 0, shade(c, -0.08), 0.03)];
        for (let i = 0; i < 6; i++) {
            const x = i * 0.5 - 1.25;
            parts.push(prism([[x - 0.11, 0.04], [x + 0.11, 0.04], [x + 0.11, 0.78], [x, 0.92], [x - 0.11, 0.78]], 0.2, c));
        }
        return parts;
    },
    lamp: () => [
        cyl(0.24, 0.32, 0.2, 0, 0, 0, DARK), cyl(0.06, 0.08, 2.1, 0, 0.18, 0, DARK, 12), cyl(0.3, 0.2, 0.5, 0, 2.24, 0, '#fef08a', 6), cyl(0.06, 0.4, 0.22, 0, 2.72, 0, DARK, 6),
    ],
    car: (c) => [
        box(2.9, 0.62, 1.6, 0, 0.3, 0, c, 0.22), box(1.6, 0.66, 1.4, -0.15, 0.86, 0, GLASS, 0.2), box(1.4, 0.14, 1.42, -0.15, 1.44, 0, c, 0.06), box(0.14, 0.6, 1.44, -0.15, 0.88, 0, c, 0.03),
        ...[-0.88, 0.88].flatMap((x) => [-0.72, 0.72].flatMap((z) => [wheel(0.36, 0.34, x, 0.36, z, '#1e293b'), wheel(0.17, 0.38, x, 0.36, z, '#e2e8f0')])),
        ball(0.14, 1.4, 0.68, 0.48, '#fef08a'), ball(0.14, 1.4, 0.68, -0.48, '#fef08a'), box(0.14, 0.16, 1.5, 1.42, 0.34, 0, '#e2e8f0', 0.05),
    ],
    train: (c) => [
        box(3.8, 0.34, 1.5, 0, 0.42, 0, DARK), paint(new THREE.CylinderGeometry(0.66, 0.66, 2.3, 26).rotateZ(Math.PI / 2).translate(0.6, 1.36, 0), c),
        paint(new THREE.CylinderGeometry(0.7, 0.7, 0.16, 26).rotateZ(Math.PI / 2).translate(1.7, 1.36, 0), '#facc15'), ball(0.17, 1.82, 1.36, 0, '#fef9c3'),
        box(1.3, 1.62, 1.56, -1.1, 0.72, 0, c), box(1.6, 0.18, 1.86, -1.1, 2.3, 0, shade(c, -0.3)), box(0.7, 0.6, 1.62, -1.1, 1.44, 0, GLASS, 0.04),
        cyl(0.3, 0.2, 0.8, 1.15, 1.95, 0, DARK), ball(0.24, 0.3, 2.02, 0, '#facc15'), prism([[1.7, 0.2], [1.94, 0.2], [1.7, 0.6]], 1.3, '#facc15'),
        ...[-1.3, -0.3, 0.7, 1.4].flatMap((x) => [-0.72, 0.72].flatMap((z) => [wheel(0.38, 0.22, x, 0.38, z, '#dc2626'), wheel(0.13, 0.26, x, 0.38, z, '#fde047')])),
    ],
    rocket: (c) => [
        cyl(0.6, 0.5, 2, 0, 0.6, 0, '#f8fafc', 28), cyl(0.02, 0.6, 1.2, 0, 2.6, 0, c, 28), cyl(0.62, 0.62, 0.14, 0, 2.5, 0, shade(c, -0.15), 28),
        cyl(0.36, 0.48, 0.34, 0, 0.3, 0, DARK), wheel(0.32, 0.3, 0, 1.85, 0.48, c), wheel(0.22, 0.34, 0, 1.85, 0.49, GLASS),
        ...[0, 1, 2, 3].map((i) => {
            const fin = prism([[0.42, 0.7], [0.42, 1.5], [0.92, 0.7], [0.92, 0.05]], 0.16, c);
            return fin.rotateY(Math.PI / 4 + (i * Math.PI) / 2);
        }),
    ],
    dino: (c) => {
        const belly = shade(c, 0.45);
        return [
            paint(new THREE.SphereGeometry(0.82, 22, 16).scale(1.25, 0.85, 0.85).translate(-0.2, 1.1, 0), c),
            paint(new THREE.SphereGeometry(0.7, 20, 14).scale(1.2, 0.7, 0.84).translate(-0.15, 0.92, 0), belly),
            paint(new THREE.CylinderGeometry(0.26, 0.4, 1.3, 16).rotateZ(-0.42).translate(0.82, 1.75, 0), c),
            paint(new THREE.SphereGeometry(0.42, 20, 16).scale(1.25, 0.95, 0.95).translate(1.3, 2.42, 0), c),
            paint(new THREE.ConeGeometry(0.4, 1.3, 16).rotateZ(1.75).translate(-1.35, 0.95, 0), c),
            ball(0.12, 1.42, 2.56, 0.34, '#ffffff'), ball(0.12, 1.42, 2.56, -0.34, '#ffffff'), ball(0.065, 1.48, 2.57, 0.43, '#0f172a'), ball(0.065, 1.48, 2.57, -0.43, '#0f172a'),
            ...[-0.75, 0.35].flatMap((x) => [-0.42, 0.42].map((z) => cyl(0.2, 0.23, 0.7, x, 0, z, shade(c, -0.1), 14))),
            ...[[-0.95, 1.55], [-0.5, 1.78], [0, 1.8], [0.42, 1.72]].map(([x, y]) => paint(new THREE.ConeGeometry(0.16, 0.36, 4).translate(x, y + 0.08, 0), '#facc15')),
        ];
    },
};

/** Single geometry for a piece in the given colour. Origin: centre of the bottom face. */
export function buildPieceGeometry(pieceId: string, colorIndex: number): THREE.BufferGeometry {
    const parts = builders[pieceId](BLOCK_COLORS[colorIndex] ?? BLOCK_COLORS[0]);
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return merged;
}

/** The parts of a piece that shine at night, slightly larger than the real ones. Null when nothing does. */
export function buildGlowGeometry(pieceId: string): THREE.BufferGeometry | null {
    const light = '#ffe9a8';
    const glows: Record<string, () => Part[]> = {
        lamp: () => [cyl(0.32, 0.22, 0.52, 0, 2.23, 0, light, 6)],
        window: () => [box(1.7, 1.26, 0.24, 0, 0.46, 0, light, 0.02)],
        roof: () => [paint(new THREE.CylinderGeometry(0.31, 0.31, 2.8, 20).rotateX(Math.PI / 2).translate(0, 0.72, 0), light)],
        car: () => [box(1.62, 0.56, 1.42, -0.15, 0.88, 0, light, 0.2), ball(0.16, 1.4, 0.68, 0.48, light), ball(0.16, 1.4, 0.68, -0.48, light)],
        train: () => [box(0.72, 0.6, 1.64, -1.1, 1.44, 0, light, 0.04), ball(0.19, 1.82, 1.36, 0, light)],
        rocket: () => [wheel(0.23, 0.36, 0, 1.85, 0.49, light)],
    };
    const parts = glows[pieceId]?.();
    if (!parts) return null;
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return merged;
}

export function emojiTexture(emoji: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.font = '100px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(emoji, 64, 70);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
}

/** An ellipsoid, turned around z (ears) when `tilt` is given. */
const blob = (rx: number, ry: number, rz: number, x: number, y: number, z: number, color: string, tilt = 0): Part =>
    paint(new THREE.SphereGeometry(1, 20, 16).scale(rx, ry, rz).rotateZ(tilt).translate(x, y, z), color);
const cone = (r: number, h: number, x: number, y: number, z: number, color: string, tiltX = 0, tiltZ = 0): Part =>
    paint(new THREE.ConeGeometry(r, h, 18).rotateX(tiltX).rotateZ(tiltZ).translate(x, y, z), color);

const INK = '#1e1b2e';
const BLUSH = '#fda4af';
/** Two eyes on the front of the head: round and shiny, or closed. */
const eyes = (awake: boolean, dx: number, y: number, z: number, r: number): Part[] =>
    [-dx, dx].flatMap((x) => (awake ? [blob(r, r * 1.2, r * 0.7, x, y, z, INK), blob(r * 0.36, r * 0.36, r * 0.3, x + r * 0.3, y + r * 0.45, z + r * 0.6, '#ffffff')] : [blob(r * 1.25, r * 0.22, r * 0.5, x, y - r * 0.3, z, INK)]));

/** Big heads and small bodies, about 1 cell tall, looking along +z. */
const petBuilders: Record<PetId, (awake: boolean) => Part[]> = {
    chick: (awake) => [
        blob(0.34, 0.31, 0.34, 0, 0.33, -0.02, '#facc15'), blob(0.29, 0.28, 0.28, 0, 0.7, 0.04, '#fde047'), blob(0.2, 0.17, 0.1, 0, 0.3, 0.25, '#fef9c3'),
        cone(0.075, 0.16, 0, 0.67, 0.37, '#f97316', Math.PI / 2), ...eyes(awake, 0.13, 0.75, 0.27, 0.05), blob(0.05, 0.03, 0.02, -0.2, 0.64, 0.24, BLUSH), blob(0.05, 0.03, 0.02, 0.2, 0.64, 0.24, BLUSH),
        blob(0.07, 0.18, 0.17, -0.33, 0.36, -0.02, '#eab308', -0.35), blob(0.07, 0.18, 0.17, 0.33, 0.36, -0.02, '#eab308', 0.35), cone(0.12, 0.24, 0, 0.44, -0.36, '#eab308', -2.1),
        blob(0.03, 0.09, 0.03, 0, 1.02, 0.02, '#eab308'), blob(0.03, 0.08, 0.03, 0.05, 1, 0.02, '#eab308', -0.6), blob(0.03, 0.08, 0.03, -0.05, 1, 0.02, '#eab308', 0.6),
        blob(0.09, 0.035, 0.13, -0.13, 0.035, 0.08, '#f97316'), blob(0.09, 0.035, 0.13, 0.13, 0.035, 0.08, '#f97316'),
    ],
    cat: (awake) => [
        blob(0.26, 0.25, 0.36, 0, 0.32, -0.12, '#fb923c'), blob(0.17, 0.18, 0.12, 0, 0.28, 0.16, '#fff7ed'), blob(0.34, 0.29, 0.29, 0, 0.7, 0.12, '#fb923c'),
        blob(0.17, 0.11, 0.1, 0, 0.62, 0.36, '#fff7ed'), blob(0.035, 0.025, 0.025, 0, 0.67, 0.46, '#f472b6'), ...eyes(awake, 0.15, 0.75, 0.37, 0.055),
        cone(0.12, 0.24, -0.2, 0.98, 0.1, '#fb923c', 0, 0.28), cone(0.12, 0.24, 0.2, 0.98, 0.1, '#fb923c', 0, -0.28), cone(0.065, 0.14, -0.2, 0.96, 0.17, '#fbcfe8', 0, 0.28), cone(0.065, 0.14, 0.2, 0.96, 0.17, '#fbcfe8', 0, -0.28),
        ...[-0.09, 0, 0.09].map((x) => blob(0.022, 0.09, 0.04, x, 0.95, 0.24, '#c2410c')), ...[-0.1, -0.28].map((z) => blob(0.2, 0.05, 0.035, 0, 0.54, z, '#c2410c')),
        ...[-0.15, 0.15].flatMap((x) => [blob(0.085, 0.13, 0.1, x, 0.12, 0.12, '#fff7ed'), blob(0.085, 0.13, 0.1, x, 0.12, -0.32, '#fb923c')]),
        ...[0, 1, 2, 3, 4].map((i) => blob(0.065, 0.075, 0.065, 0.05 * i, 0.36 + i * 0.1, -0.48 - Math.sin(i * 0.8) * 0.06, i === 4 ? '#fff7ed' : '#fb923c')),
    ],
    bunny: (awake) => [
        blob(0.29, 0.29, 0.34, 0, 0.32, -0.08, '#f8fafc'), blob(0.29, 0.27, 0.27, 0, 0.72, 0.1, '#f8fafc'), blob(0.13, 0.09, 0.08, 0, 0.65, 0.33, '#ffffff'),
        blob(0.035, 0.028, 0.025, 0, 0.7, 0.4, '#f472b6'), ...eyes(awake, 0.14, 0.77, 0.32, 0.052), blob(0.05, 0.03, 0.02, -0.2, 0.67, 0.31, BLUSH), blob(0.05, 0.03, 0.02, 0.2, 0.67, 0.31, BLUSH),
        ...[-1, 1].flatMap((s) => (awake ? [blob(0.085, 0.3, 0.06, s * 0.14, 1.18, 0.05, '#f8fafc', -s * 0.16), blob(0.045, 0.22, 0.03, s * 0.14, 1.17, 0.1, '#fbcfe8', -s * 0.16)] : [blob(0.085, 0.28, 0.06, s * 0.36, 0.74, 0.02, '#f1f5f9', s * 0.35)])),
        blob(0.12, 0.12, 0.12, 0, 0.36, -0.43, '#ffffff'), ...[-0.15, 0.15].flatMap((x) => [blob(0.09, 0.06, 0.17, x, 0.06, 0.12, '#e2e8f0'), blob(0.08, 0.13, 0.13, x * 1.4, 0.18, -0.16, '#f1f5f9')]),
    ],
};

/** Merged model of an animal. Origin: between the feet. */
export function buildPetGeometry(id: PetId, awake: boolean): THREE.BufferGeometry {
    const parts = petBuilders[id](awake);
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return merged;
}

/** The cushion a sleeping animal lies on. */
export function buildPetBed(): THREE.BufferGeometry {
    const parts = [blob(0.6, 0.1, 0.6, 0, 0.1, -0.05, '#be185d'), blob(0.48, 0.08, 0.48, 0, 0.15, -0.05, '#fbcfe8')];
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return merged;
}

/** The child's avatar on a small body. Origin: between the feet; about 1.7 cells tall. */
export function buildFigure(avatar: string, color: string): THREE.Group {
    const group = new THREE.Group();
    const parts = [
        paint(new THREE.CapsuleGeometry(0.24, 0.26, 6, 16).translate(0, 0.52, 0), color),
        ball(0.11, -0.12, 0.11, 0.04, DARK), ball(0.11, 0.12, 0.11, 0.04, DARK),
        ball(0.09, -0.29, 0.56, 0, color), ball(0.09, 0.29, 0.56, 0, color),
    ];
    const body = new THREE.Mesh(mergeGeometries(parts), createPieceMaterial());
    parts.forEach((p) => p.dispose());
    body.castShadow = true;
    group.add(body);

    const map = emojiTexture(avatar);
    const head = (options: THREE.SpriteMaterialParameters) => {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, ...options }));
        sprite.scale.setScalar(1.05);
        sprite.position.y = 1.2;
        group.add(sprite);
        return sprite;
    };
    head({ alphaTest: 0.4 });
    head({ depthTest: false, transparent: true, opacity: 0.4 }).renderOrder = 5; // still visible behind walls
    return group;
}

export function createPieceMaterial(): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
}

export function addLights(scene: THREE.Scene): THREE.DirectionalLight {
    scene.add(new THREE.HemisphereLight('#f0f9ff', '#b5c9a4', 2.1));
    const sun = new THREE.DirectionalLight('#fff4d6', 2.3);
    scene.add(sun, sun.target);
    return sun;
}

const thumbs = new Map<string, string>();

interface Sitter {
    key: string;
    geometry: () => THREE.BufferGeometry;
    size: [number, number, number];
}

/** Pictures of real models, rendered once per page load. */
function portraits(sitters: Sitter[], from: [number, number, number]): Map<string, string> {
    const missing = sitters.filter((s) => !thumbs.has(s.key));
    if (missing.length === 0) return thumbs;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(192, 192, false);
    const scene = new THREE.Scene();
    addLights(scene).position.set(3, 7, 5);
    const material = createPieceMaterial();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    for (const { key, geometry, size } of missing) {
        const mesh = new THREE.Mesh(geometry(), material);
        scene.add(mesh);
        const reach = Math.hypot(...size) * 0.5;
        camera.left = camera.bottom = -reach;
        camera.right = camera.top = reach;
        camera.position.set(from[0], from[1] + size[1] / 2, from[2]);
        camera.lookAt(0, size[1] / 2, 0);
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        thumbs.set(key, renderer.domElement.toDataURL('image/png'));
        scene.remove(mesh);
        mesh.geometry.dispose();
    }
    material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    return thumbs;
}

/** Pictures for the tray and the shop. */
export function pieceThumbnails(pieceIds: string[]): Map<string, string> {
    const sitters = pieceIds.flatMap((id): Sitter[] => {
        const piece = getBlockPiece(id);
        return piece ? [{ key: id, geometry: () => buildPieceGeometry(id, piece.color), size: piece.size }] : [];
    });
    return portraits(sitters, [12, 10, 18]);
}

export const petPicture = (id: PetId, awake: boolean): string => `pet:${id}:${awake ? 'awake' : 'asleep'}`;
/** Pictures of the animals, awake and asleep, under the keys of `petPicture`. */
export function petThumbnails(ids: PetId[]): Map<string, string> {
    const sitters = ids.flatMap((id) => [true, false].map((awake): Sitter => ({ key: petPicture(id, awake), geometry: () => buildPetGeometry(id, awake), size: [0.8, id === 'bunny' ? 1.4 : 1.1, 0.7] })));
    return portraits(sitters, [7, 4, 18]);
}
