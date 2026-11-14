import {
    BufferAttribute,
    BufferGeometry,
    CircleGeometry,
    Color,
    Group,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    PlaneGeometry,
} from 'three';
import { Batch, cyl, lowPolyMaterial, seededRandom, smoothstep } from './batch';
import { checkerTexture, numberTexture } from './labels';
import { STONE_TOP, WATER_LEVEL, ZONE_NAMES } from './layout';
import type { Layout, ZoneName } from './layout';

const ZONE_GROUND: Record<ZoneName, string> = {
    meadow: '#86d162',
    forest: '#4f9c50',
    river: '#72c765',
    desert: '#eccb7c',
    snow: '#f3f7fb',
    castle: '#9bd27c',
};

const STONE_COLORS = [
    '#f87171',
    '#fb923c',
    '#fbbf24',
    '#a3e635',
    '#34d399',
    '#22d3ee',
    '#60a5fa',
    '#a78bfa',
    '#f472b6',
];

export const START_RADIUS = 3.9;
export const FINISH_RADIUS = 3.9;
export const STONE_RADIUS = 1.85;

export type Terrain = {
    group: Group;
    /** Animă valurile (doar pe calitate mare). */
    update: (time: number) => void;
    dispose: () => void;
};

export function createTerrain(layout: Layout, animateWater: boolean): Terrain {
    const group = new Group();
    const disposables: { dispose: () => void }[] = [];

    group.add(buildIsland(layout));
    group.add(buildPath(layout));
    group.add(buildStones(layout));

    for (const decal of buildDecals(layout, disposables)) {
        group.add(decal);
    }

    /* ---------- Apa ---------- */

    const waterGeometry = new PlaneGeometry(
        360,
        360,
        animateWater ? 72 : 1,
        animateWater ? 72 : 1,
    );
    waterGeometry.rotateX(-Math.PI / 2);
    const waterMaterial = new MeshStandardMaterial({
        color: '#2aa3e6',
        transparent: true,
        opacity: 0.86,
        flatShading: true,
        roughness: 0.35,
        metalness: 0.1,
    });
    // Fundul mării, ca apa transparentă să aibă aceeași culoare peste tot.
    const floorGeometry = new PlaneGeometry(360, 360);
    floorGeometry.rotateX(-Math.PI / 2);
    const floorMaterial = new MeshBasicMaterial({ color: '#2f8fd3' });
    const floor = new Mesh(floorGeometry, floorMaterial);
    floor.position.y = -3.1;
    group.add(floor);
    disposables.push(floorGeometry, floorMaterial);

    const water = new Mesh(waterGeometry, waterMaterial);
    water.position.y = WATER_LEVEL;
    water.receiveShadow = true;
    group.add(water);
    disposables.push(waterGeometry, waterMaterial);

    const waterPositions = waterGeometry.getAttribute('position');
    const waterBase = Float32Array.from(waterPositions.array);

    function update(time: number): void {
        if (!animateWater) {
            return;
        }

        for (let i = 0; i < waterPositions.count; i++) {
            const x = waterBase[i * 3];
            const z = waterBase[i * 3 + 2];
            waterPositions.setY(
                i,
                Math.sin(x * 0.32 + time * 1.1) * 0.1 +
                    Math.cos(z * 0.27 + time * 0.8) * 0.1,
            );
        }

        waterPositions.needsUpdate = true;
    }

    return {
        group,
        update,
        dispose: () => {
            for (const item of disposables) {
                item.dispose();
            }

            group.traverse((object) => {
                if (object instanceof Mesh) {
                    (object.geometry as BufferGeometry).dispose();
                }
            });
        },
    };
}

/* ---------- Insula ---------- */

function buildIsland(layout: Layout): Mesh {
    const { bounds } = layout;
    const width = bounds.maxX - bounds.minX + 22;
    const depth = bounds.maxZ - bounds.minZ + 22;
    const plane = new PlaneGeometry(
        width,
        depth,
        Math.round(width / 0.85),
        Math.round(depth / 0.85),
    );
    plane.rotateX(-Math.PI / 2);
    plane.translate(
        (bounds.minX + bounds.maxX) / 2,
        0,
        (bounds.minZ + bounds.maxZ) / 2,
    );

    const grid = plane.getAttribute('position');

    for (let i = 0; i < grid.count; i++) {
        grid.setY(i, layout.height(grid.getX(i), grid.getZ(i)));
    }

    // Fețe separate: fiecare triunghi își ia culoarea din centrul lui (aspect low-poly).
    const geometry = plane.toNonIndexed();
    plane.dispose();

    const position = geometry.getAttribute('position');
    const colors = new Float32Array(position.count * 3);
    const random = seededRandom(7);
    const zoneColors = ZONE_NAMES.map((name) => new Color(ZONE_GROUND[name]));
    const sand = new Color('#ecdfae');
    const seabed = new Color('#2f8fd3');
    const rock = new Color('#a9b4c2');
    const mesa = new Color('#d6975a');
    const color = new Color();

    for (let i = 0; i < position.count; i += 3) {
        const x =
            (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) /
            3;
        const y =
            (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) /
            3;
        const z =
            (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) /
            3;

        const near = layout.nearest(x, z);
        const weights = layout.zoneWeights(near.u);
        color.setRGB(0, 0, 0);

        for (let w = 0; w < weights.length; w++) {
            if (weights[w] > 0) {
                color.r += zoneColors[w].r * weights[w];
                color.g += zoneColors[w].g * weights[w];
                color.b += zoneColors[w].b * weights[w];
            }
        }

        const zone = layout.zoneAt(near.u);

        if (zone === 'snow') {
            // Stâncă la mijlocul muntelui, zăpadă la bază și pe vârf.
            const band = smoothstep(1.2, 3, y) * (1 - smoothstep(5, 7, y));
            color.lerp(rock, band * 0.75);
        } else if (zone === 'desert') {
            color.lerp(mesa, smoothstep(0.9, 2.2, y));
        }

        // Plajă și fundul apei.
        color.lerp(sand, 1 - smoothstep(-0.25, 0.12, y));
        color.lerp(seabed, 1 - smoothstep(-2.6, -0.9, y));

        const shade = 0.93 + random() * 0.13;

        for (let k = 0; k < 3; k++) {
            colors[(i + k) * 3] = color.r * shade;
            colors[(i + k) * 3 + 1] = color.g * shade;
            colors[(i + k) * 3 + 2] = color.b * shade;
        }
    }

    geometry.deleteAttribute('uv');
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.computeVertexNormals();

    const mesh = new Mesh(geometry, lowPolyMaterial());
    mesh.receiveShadow = true;

    return mesh;
}

/* ---------- Poteca dintre pietre ---------- */

function buildPath(layout: Layout): Mesh {
    const points = layout.samples;
    const positions: number[] = [];
    const colors: number[] = [];
    const half = 0.95;
    const y = 0.05;
    const light = new Color('#f1e2bd');
    const dark = new Color('#e2cf9f');

    for (let i = 0; i < points.length - 1; i++) {
        const a = points[i];
        const b = points[i + 1];

        // Peste râu poteca e înlocuită de pod.
        if (layout.riverDistance(a.x, a.z) < 2.3) {
            continue;
        }

        const na = layout.normalAt(i / (points.length - 1));
        const nb = layout.normalAt((i + 1) / (points.length - 1));
        const a1 = [a.x + na.x * half, y, a.z + na.z * half];
        const a2 = [a.x - na.x * half, y, a.z - na.z * half];
        const b1 = [b.x + nb.x * half, y, b.z + nb.z * half];
        const b2 = [b.x - nb.x * half, y, b.z - nb.z * half];

        // Ordinea vârfurilor dă fețe orientate în sus.
        positions.push(...a1, ...a2, ...b1, ...a2, ...b2, ...b1);

        const tone = Math.floor(i / 6) % 2 === 0 ? light : dark;

        for (let k = 0; k < 6; k++) {
            colors.push(tone.r, tone.g, tone.b);
        }
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute(
        'position',
        new BufferAttribute(new Float32Array(positions), 3),
    );
    geometry.setAttribute(
        'color',
        new BufferAttribute(new Float32Array(colors), 3),
    );
    geometry.computeVertexNormals();

    const mesh = new Mesh(geometry, lowPolyMaterial());
    mesh.receiveShadow = true;

    return mesh;
}

/* ---------- Pietrele ---------- */

function buildStones(layout: Layout): Mesh {
    const batch = new Batch();
    const { stones, finish } = layout;

    stones.forEach((stone, index) => {
        const isStart = index === 0;
        const isFinish = index === finish;
        const radius = isStart
            ? START_RADIUS
            : isFinish
              ? FINISH_RADIUS
              : STONE_RADIUS;
        const color = isStart
            ? '#22c55e'
            : isFinish
              ? '#f8fafc'
              : STONE_COLORS[(index - 1) % STONE_COLORS.length];
        const rim = isFinish ? '#facc15' : '#ffffff';
        const segments = isStart || isFinish ? 28 : 18;

        batch.add(cyl(radius + 0.2, radius + 0.3, 0.18, segments), rim, {
            p: [stone.x, 0.09, stone.z],
        });
        batch.add(cyl(radius, radius + 0.06, STONE_TOP, segments), color, {
            p: [stone.x, STONE_TOP / 2, stone.z],
        });
    });

    return batch.build();
}

/** Numerele de pe pietre și tabla de șah de la finish. */
function buildDecals(
    layout: Layout,
    disposables: { dispose: () => void }[],
): Mesh[] {
    const decals: Mesh[] = [];
    const { stones, finish } = layout;

    const addDecal = (
        geometry: BufferGeometry,
        material: MeshBasicMaterial,
        x: number,
        z: number,
        lift: number,
    ) => {
        geometry.rotateX(-Math.PI / 2);
        const mesh = new Mesh(geometry, material);
        mesh.position.set(x, STONE_TOP + lift, z);
        decals.push(mesh);
        disposables.push(material);

        if (material.map) {
            disposables.push(material.map);
        }
    };

    stones.forEach((stone, index) => {
        if (index === 0) {
            return;
        }

        if (index === finish) {
            addDecal(
                new CircleGeometry(FINISH_RADIUS - 0.25, 32),
                new MeshBasicMaterial({ map: checkerTexture(8) }),
                stone.x,
                stone.z,
                0.012,
            );

            return;
        }

        addDecal(
            new CircleGeometry(STONE_RADIUS - 0.2, 20),
            new MeshBasicMaterial({
                map: numberTexture(String(index)),
                transparent: true,
                depthWrite: false,
            }),
            stone.x,
            stone.z,
            0.012,
        );
    });

    return decals;
}
