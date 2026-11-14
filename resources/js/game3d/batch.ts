import {
    BoxGeometry,
    BufferAttribute,
    Color,
    ConeGeometry,
    CylinderGeometry,
    Euler,
    Matrix4,
    Mesh,
    MeshStandardMaterial,
    Quaternion,
    SphereGeometry,
    TorusGeometry,
    Vector3,
} from 'three';
import type { BufferGeometry, ColorRepresentation } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Tot decorul este „low-poly” construit din forme simple. Ca să nu avem sute
 * de obiecte de desenat, formele se adună într-un Batch și devin UN singur
 * mesh cu culori pe vârfuri (un singur draw call).
 */

export type Vec3 = [number, number, number];

export type Placement = {
    /** poziție */
    p?: Vec3;
    /** rotație (Euler XYZ, radiani) */
    r?: Vec3;
    /** scară uniformă sau pe axe */
    s?: number | Vec3;
};

let sharedMaterial: MeshStandardMaterial | null = null;

/** Materialul comun: culori pe vârfuri, fețe plate. */
export function lowPolyMaterial(): MeshStandardMaterial {
    sharedMaterial ??= new MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.82,
        metalness: 0.02,
    });

    return sharedMaterial;
}

const tmpPos = new Vector3();
const tmpQuat = new Quaternion();
const tmpScale = new Vector3();
const tmpEuler = new Euler();
const tmpColor = new Color();

export function placementMatrix(placement: Placement = {}): Matrix4 {
    const [px, py, pz] = placement.p ?? [0, 0, 0];
    const [rx, ry, rz] = placement.r ?? [0, 0, 0];
    const s = placement.s ?? 1;

    tmpPos.set(px, py, pz);
    tmpQuat.setFromEuler(tmpEuler.set(rx, ry, rz));

    if (typeof s === 'number') {
        tmpScale.set(s, s, s);
    } else {
        tmpScale.set(s[0], s[1], s[2]);
    }

    return new Matrix4().compose(tmpPos, tmpQuat, tmpScale);
}

export class Batch {
    private parts: BufferGeometry[] = [];
    private stack: Matrix4[] = [new Matrix4()];

    private get current(): Matrix4 {
        return this.stack[this.stack.length - 1];
    }

    /** Rulează `fn` cu o transformare în plus (pentru a plasa un obiect compus). */
    at(placement: Placement, fn: () => void): this {
        this.stack.push(
            this.current.clone().multiply(placementMatrix(placement)),
        );
        fn();
        this.stack.pop();

        return this;
    }

    /** Adaugă o formă colorată. Geometria primită este consumată (nu o refolosi). */
    add(
        geometry: BufferGeometry,
        color: ColorRepresentation,
        placement: Placement = {},
    ): this {
        const geo = geometry.index ? geometry.toNonIndexed() : geometry;

        if (geo !== geometry) {
            geometry.dispose();
        }

        geo.applyMatrix4(
            this.current.clone().multiply(placementMatrix(placement)),
        );
        geo.deleteAttribute('uv');

        tmpColor.set(color);
        const count = geo.getAttribute('position').count;
        const colors = new Float32Array(count * 3);

        for (let i = 0; i < count; i++) {
            colors[i * 3] = tmpColor.r;
            colors[i * 3 + 1] = tmpColor.g;
            colors[i * 3 + 2] = tmpColor.b;
        }

        geo.setAttribute('color', new BufferAttribute(colors, 3));
        this.parts.push(geo);

        return this;
    }

    get isEmpty(): boolean {
        return this.parts.length === 0;
    }

    /** Unește totul într-un singur mesh. */
    build(shadows = true): Mesh {
        const merged = mergeGeometries(this.parts, false);

        for (const part of this.parts) {
            part.dispose();
        }

        this.parts = [];
        merged.computeVertexNormals();

        const mesh = new Mesh(merged, lowPolyMaterial());
        mesh.castShadow = shadows;
        mesh.receiveShadow = shadows;

        return mesh;
    }
}

/* ---------- Forme scurte ---------- */

export const box = (w: number, h: number, d: number) =>
    new BoxGeometry(w, h, d);

export const cyl = (top: number, bottom: number, h: number, seg = 8) =>
    new CylinderGeometry(top, bottom, h, seg);

export const cone = (r: number, h: number, seg = 7) =>
    new ConeGeometry(r, h, seg);

export const ball = (r: number, w = 8, h = 6) => new SphereGeometry(r, w, h);

/** Jumătatea de sus a unei sfere (cupolă). */
export const dome = (r: number, w = 8, h = 4) =>
    new SphereGeometry(r, w, h, 0, Math.PI * 2, 0, Math.PI / 2);

export const torus = (r: number, tube: number, radial = 6, tubular = 12) =>
    new TorusGeometry(r, tube, radial, tubular);

/* ---------- Diverse ---------- */

/** Generator pseudo-aleator determinist (aceeași insulă pe toate ecranele). */
export function seededRandom(seed: number): () => number {
    let a = seed >>> 0;

    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export const clamp = (v: number, min: number, max: number) =>
    Math.max(min, Math.min(max, v));

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);

    return t * t * (3 - 2 * t);
}

/** Factor de amortizare independent de framerate. */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
