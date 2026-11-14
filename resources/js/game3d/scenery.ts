import {
    BoxGeometry,
    Group,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    PlaneGeometry,
    PointLight,
    Vector3,
} from 'three';
import type { Object3D } from 'three';
import { Batch, ball, box, cone, cyl, dome, lerp, seededRandom } from './batch';
import { Snowfall } from './effects';
import { bannerTexture, numberTexture } from './labels';
import { WATER_LEVEL } from './layout';
import type { Layout, ZoneName } from './layout';
import { FINISH_RADIUS, START_RADIUS } from './terrain';

/**
 * Decorul insulei: sat, pădure, râu cu pod, deșert, munte înzăpezit și
 * castelul de la finish, plus tot ce se mișcă (moara, norii, balonul...).
 */

export type Scenery = {
    group: Group;
    update: (time: number, dt: number) => void;
    /** Locurile de pe podium pentru primele 3 echipe. */
    podiumSlots: Vector3[];
    /** Vârfurile hornurilor (de unde iese fumul). */
    chimneys: Vector3[];
    /** Lampa farului (de unde pleacă raza). */
    lighthouseTop: Vector3;
    dispose: () => void;
};

const BROWN = '#8a5a34';
const WOOD = '#b98350';
const STONE = '#cbd5e1';
const ROCK = '#9aa5b1';

type Updater = (time: number, dt: number) => void;

/* ---------- Obiecte prefabricate (se adaugă în originea Batch-ului curent) ---------- */

function pine(b: Batch, snowy: boolean): void {
    b.add(cyl(0.12, 0.17, 0.6, 6), '#7a5230', { p: [0, 0.3, 0] });
    b.add(cone(0.8, 1.1, 7), snowy ? '#3f8a6a' : '#2f8148', { p: [0, 1.0, 0] });
    b.add(cone(0.62, 0.95, 7), snowy ? '#eef4f8' : '#3a9454', {
        p: [0, 1.6, 0],
    });
    b.add(cone(0.42, 0.8, 7), snowy ? '#ffffff' : '#48a862', {
        p: [0, 2.15, 0],
    });
}

function roundTree(b: Batch, dark: string, light: string): void {
    b.add(cyl(0.13, 0.18, 0.9, 6), '#7a5230', { p: [0, 0.45, 0] });
    b.add(ball(0.72, 7, 5), dark, { p: [0, 1.35, 0] });
    b.add(ball(0.5, 7, 5), light, { p: [0.35, 1.75, 0.1] });
    b.add(ball(0.45, 7, 5), light, { p: [-0.35, 1.15, 0.25] });
}

function cottage(b: Batch, roof: string): void {
    b.add(box(1.5, 1.0, 1.3), '#f6e7c8', { p: [0, 0.5, 0] });
    b.add(cone(1.28, 0.85, 4), roof, {
        p: [0, 1.42, 0],
        r: [0, Math.PI / 4, 0],
    });
    b.add(box(0.32, 0.55, 0.06), BROWN, { p: [-0.25, 0.28, 0.66] });
    b.add(box(0.32, 0.3, 0.06), '#bae6fd', { p: [0.4, 0.6, 0.66] });
    b.add(box(0.2, 0.5, 0.2), '#b45f4a', { p: [0.42, 1.5, -0.2] });
}

function cactus(b: Batch): void {
    const green = '#4c9c5a';
    b.add(cyl(0.2, 0.23, 1.3, 7), green, { p: [0, 0.65, 0] });
    b.add(dome(0.2, 7, 3), green, { p: [0, 1.3, 0] });
    b.add(cyl(0.1, 0.1, 0.36, 5), green, {
        p: [0.32, 0.7, 0],
        r: [0, 0, Math.PI / 2],
    });
    b.add(cyl(0.1, 0.1, 0.42, 5), green, { p: [0.46, 0.92, 0] });
    b.add(cyl(0.1, 0.1, 0.34, 5), green, {
        p: [-0.3, 0.92, 0],
        r: [0, 0, Math.PI / 2],
    });
    b.add(cyl(0.1, 0.1, 0.3, 5), green, { p: [-0.44, 1.08, 0] });
}

function palm(b: Batch): void {
    b.add(cyl(0.11, 0.15, 0.8, 6), '#a9793f', { p: [0, 0.4, 0] });
    b.add(cyl(0.09, 0.11, 0.8, 6), '#a9793f', {
        p: [0.08, 1.15, 0],
        r: [0, 0, -0.18],
    });
    b.add(cyl(0.08, 0.09, 0.7, 6), '#a9793f', {
        p: [0.24, 1.82, 0],
        r: [0, 0, -0.3],
    });

    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        b.add(box(1.0, 0.05, 0.3), i % 2 ? '#3fa05a' : '#52b56b', {
            p: [0.34 + Math.cos(a) * 0.42, 2.08, Math.sin(a) * 0.42],
            r: [0, -a, -0.45],
        });
    }
}

function rockArch(b: Batch): void {
    b.add(box(0.7, 2.2, 0.8), '#cf8a4f', { p: [-1.05, 1.1, 0] });
    b.add(box(0.7, 2.0, 0.8), '#d99a5b', { p: [1.05, 1.0, 0] });
    b.add(box(3.0, 0.6, 0.9), '#c98148', { p: [0, 2.4, 0], r: [0, 0, 0.05] });
}

function igloo(b: Batch): void {
    b.add(dome(1.05, 10, 5), '#eef6fb', {});
    b.add(box(0.6, 0.55, 0.7), '#e2edf5', { p: [0, 0.27, 1.0] });
    b.add(box(0.32, 0.38, 0.05), '#334155', { p: [0, 0.2, 1.36] });
}

function lighthouse(b: Batch): void {
    b.add(cyl(0.55, 0.75, 1.0, 10), '#f8fafc', { p: [0, 0.5, 0] });
    b.add(cyl(0.47, 0.55, 0.9, 10), '#ef4444', { p: [0, 1.45, 0] });
    b.add(cyl(0.4, 0.47, 0.9, 10), '#f8fafc', { p: [0, 2.35, 0] });
    b.add(cyl(0.52, 0.52, 0.1, 10), '#64748b', { p: [0, 2.85, 0] });
    b.add(cyl(0.28, 0.28, 0.45, 8), '#fde047', { p: [0, 3.12, 0] });
    b.add(cone(0.46, 0.45, 10), '#ef4444', { p: [0, 3.57, 0] });
}

function tent(b: Batch): void {
    b.add(cone(1.0, 1.2, 4), '#f97316', {
        p: [0, 0.6, 0],
        r: [0, Math.PI / 4, 0],
    });
    b.add(cone(0.34, 0.7, 3), '#7c2d12', {
        p: [0, 0.35, 0.56],
        r: [0, Math.PI / 6, 0],
        s: [1, 1, 0.3],
    });
}

/* ---------- Decorul ---------- */

export function createScenery(layout: Layout, highQuality: boolean): Scenery {
    const group = new Group();
    const updaters: Updater[] = [];
    const disposables: { dispose: () => void }[] = [];
    const random = seededRandom(2026);
    const { finish } = layout;

    const fixed = new Batch();
    const ground = (x: number, z: number) => layout.height(x, z);

    /** Zone ocupate de obiecte mari, ca să nu răsară copaci prin ele. */
    const keepOut: { x: number; z: number; r: number }[] = [];
    const reserve = (p: Vector3, r: number) =>
        keepOut.push({ x: p.x, z: p.z, r });
    const isFree = (x: number, z: number, r: number) =>
        keepOut.every((k) => Math.hypot(x - k.x, z - k.z) > k.r + r);

    /** Piatra aflată la fracțiunea `u` din traseu. */
    const stoneAt = (u: number) => Math.round(u * finish);

    /** Pune un obiect prefabricat pe sol. */
    const place = (
        p: Vector3,
        build: () => void,
        rotation = 0,
        scale = 1,
        lift = 0,
    ) => {
        fixed.at(
            {
                p: [p.x, ground(p.x, p.z) + lift, p.z],
                r: [0, rotation, 0],
                s: scale,
            },
            build,
        );
    };

    /** Unghiul cu care un obiect din `from` privește spre `to`. */
    const facing = (from: Vector3, to: Vector3) =>
        Math.atan2(to.x - from.x, to.z - from.z);

    const addAnimated = (object: Object3D) => {
        group.add(object);

        return object;
    };

    const buildMesh = (fill: (b: Batch) => void, shadows = true): Mesh => {
        const b = new Batch();
        fill(b);

        return b.build(shadows);
    };

    /* ===== START: arcadă cu banner ===== */

    const start = layout.stones[0];
    reserve(start, START_RADIUS + 1.2);

    {
        const z = start.z - START_RADIUS - 0.3;
        const colors = ['#ef4444', '#facc15', '#3b82f6', '#22c55e'];

        for (const side of [-1, 1]) {
            const x = start.x + side * 2.9;
            fixed.add(cyl(0.13, 0.15, 3.3, 8), '#f8fafc', { p: [x, 1.65, z] });
            fixed.add(cyl(0.16, 0.16, 0.5, 8), '#22c55e', { p: [x, 0.9, z] });

            colors.forEach((color, i) => {
                fixed.add(ball(0.3, 8, 6), color, {
                    p: [
                        x + Math.cos(i * 1.7) * 0.3,
                        3.5 + i * 0.22,
                        z + Math.sin(i * 1.7) * 0.3,
                    ],
                    s: [1, 1.15, 1],
                });
            });
        }

        const banner = new Mesh(
            new PlaneGeometry(5.6, 1.15),
            new MeshBasicMaterial({
                map: bannerTexture('START', '#16a34a', '#ffffff'),
            }),
        );
        banner.position.set(start.x, 2.75, z + 0.02);
        group.add(banner);
    }

    /* ===== Pajiștea cu satul (pietrele din prima zonă) ===== */

    const windmillSpot = layout.spot(stoneAt(0.095), 5.2);
    reserve(windmillSpot, 2.2);
    place(windmillSpot, () => {
        fixed.add(cyl(0.5, 0.88, 2.8, 8), '#f5efe0', { p: [0, 1.4, 0] });
        fixed.add(cone(0.66, 0.75, 8), '#c2410c', { p: [0, 3.17, 0] });
        fixed.add(box(0.34, 0.6, 0.06), BROWN, { p: [0, 0.3, 0.86] });
        fixed.add(cyl(0.1, 0.1, 0.5, 6), '#57534e', {
            p: [0, 2.55, 0.6],
            r: [Math.PI / 2, 0, 0],
        });
    });

    const blades = buildMesh((b) => {
        for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2;
            b.add(box(0.26, 1.9, 0.05), '#fffbeb', {
                p: [Math.sin(a) * 1.05, Math.cos(a) * 1.05, 0],
                r: [0, 0, -a],
            });
            b.add(box(0.06, 2.0, 0.06), WOOD, {
                p: [Math.sin(a) * 1.0, Math.cos(a) * 1.0, -0.02],
                r: [0, 0, -a],
            });
        }

        b.add(ball(0.16, 6, 5), '#57534e', {});
    });
    blades.position.set(
        windmillSpot.x,
        ground(windmillSpot.x, windmillSpot.z) + 2.55,
        windmillSpot.z + 0.86,
    );
    addAnimated(blades);
    updaters.push((time) => {
        blades.rotation.z = -time * 0.9;
    });

    const chimneys: Vector3[] = [];
    const roofs = ['#dc2626', '#2563eb', '#d97706', '#7c3aed'];
    [0.03, 0.14, 0.18].forEach((u, i) => {
        const spot = layout.spot(stoneAt(u), 4.6 + (i % 2), i === 1 ? 2 : -1);
        reserve(spot, 1.7);
        const turn = facing(spot, layout.pointAt(u));
        place(spot, () => cottage(fixed, roofs[i % roofs.length]), turn);

        // Hornul e la (0.42, 1.75, -0.2) în reperul casei.
        chimneys.push(
            new Vector3(
                spot.x + 0.42 * Math.cos(turn) - 0.2 * Math.sin(turn),
                ground(spot.x, spot.z) + 1.85,
                spot.z - 0.42 * Math.sin(turn) - 0.2 * Math.cos(turn),
            ),
        );
    });

    // Gard de-a lungul potecii, între primele pietre.
    for (const side of [-1, 1]) {
        const posts: Vector3[] = [];

        for (let u = 0.055; u <= 0.135; u += 0.008) {
            posts.push(
                layout
                    .pointAt(u)
                    .add(layout.normalAt(u).multiplyScalar(side * 2.35)),
            );
        }

        posts.forEach((post, i) => {
            const y = ground(post.x, post.z);
            fixed.add(box(0.1, 0.5, 0.1), '#f5f5f4', {
                p: [post.x, y + 0.25, post.z],
            });

            const next = posts[i + 1];

            if (next) {
                const length = post.distanceTo(next);

                for (const railY of [0.16, 0.36]) {
                    fixed.add(box(0.05, 0.05, length), '#e7e5e4', {
                        p: [
                            (post.x + next.x) / 2,
                            y + railY,
                            (post.z + next.z) / 2,
                        ],
                        r: [0, facing(post, next), 0],
                    });
                }
            }
        });
    }

    /* ===== Pădurea: foc de tabără și cort ===== */

    const camp = layout.spot(stoneAt(0.33), 4.4);
    reserve(camp, 2.6);
    place(camp, () => {
        for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            fixed.add(ball(0.13, 5, 4), ROCK, {
                p: [Math.cos(a) * 0.42, 0.08, Math.sin(a) * 0.42],
            });
        }

        fixed.add(cyl(0.06, 0.06, 0.7, 5), '#5b3a1e', {
            p: [0, 0.1, 0],
            r: [Math.PI / 2, 0, 0.6],
        });
        fixed.add(cyl(0.06, 0.06, 0.7, 5), '#5b3a1e', {
            p: [0, 0.14, 0],
            r: [Math.PI / 2, 0, -0.6],
        });
        fixed.at({ p: [1.6, 0, -0.6], r: [0, -0.6, 0] }, () => tent(fixed));
        fixed.add(cyl(0.2, 0.2, 0.9, 6), '#7a5230', {
            p: [-1.2, 0.2, 0.5],
            r: [0, 0.5, Math.PI / 2],
        });
    });

    const flame = buildMesh((b) => {
        b.add(cone(0.24, 0.7, 5), '#f97316', { p: [0, 0.35, 0] });
        b.add(cone(0.14, 0.46, 5), '#fde047', { p: [0, 0.26, 0.02] });
    }, false);
    const campY = ground(camp.x, camp.z);
    flame.position.set(camp.x, campY + 0.12, camp.z);
    addAnimated(flame);

    let fireLight: PointLight | null = null;

    if (highQuality) {
        fireLight = new PointLight('#ff9a3c', 14, 9, 1.6);
        fireLight.position.set(camp.x, campY + 0.9, camp.z);
        group.add(fireLight);
    }

    updaters.push((time) => {
        const flicker =
            1 + Math.sin(time * 13) * 0.12 + Math.sin(time * 7.3) * 0.1;
        flame.scale.set(1, flicker, 1);
        flame.rotation.y = time * 2;

        if (fireLight) {
            fireLight.intensity = 14 * flicker;
        }
    });

    /* ===== Râul: pod, far, barcă ===== */

    reserve(layout.bridge.position, 3.2);
    fixed.at(
        {
            p: [layout.bridge.position.x, 0, layout.bridge.position.z],
            r: [0, layout.bridge.angle, 0],
        },
        () => {
            const half = 2.9;
            const arch = (z: number) => 0.12 + 0.5 * (1 - (z / half) ** 2);

            for (let i = 0; i <= 10; i++) {
                const z = lerp(-half, half, i / 10);
                fixed.add(box(2.1, 0.1, 0.54), i % 2 ? WOOD : '#a8713f', {
                    p: [0, arch(z), z],
                });

                if (i % 2 === 0) {
                    for (const x of [-1.0, 1.0]) {
                        fixed.add(box(0.1, 0.6, 0.1), '#7a5230', {
                            p: [x, arch(z) + 0.3, z],
                        });
                    }
                }
            }

            for (const x of [-1.0, 1.0]) {
                fixed.add(box(0.07, 0.07, half * 2), '#7a5230', {
                    p: [x, 0.98, 0],
                });
            }
        },
    );

    const lighthouseSpot = layout.spot(stoneAt(0.55), 6.6);
    reserve(lighthouseSpot, 1.8);
    place(lighthouseSpot, () => lighthouse(fixed), 0, 1.15, 0.05);

    const boat = buildMesh((b) => {
        b.add(cyl(0.6, 0.34, 0.4, 8), '#b45309', {
            p: [0, 0.1, 0],
            s: [0.6, 1, 1.7],
        });
        b.add(cyl(0.04, 0.04, 1.7, 5), '#f8fafc', { p: [0, 1.0, 0] });
        b.add(cone(0.66, 1.35, 3), '#f8fafc', {
            p: [0, 1.05, 0.34],
            r: [0, Math.PI / 6, 0],
            s: [0.1, 1, 1],
        });
        b.add(cone(0.44, 0.95, 3), '#fca5a5', {
            p: [0, 0.9, -0.3],
            r: [0, Math.PI * 1.17, 0],
            s: [0.1, 1, 1],
        });
    });
    addAnimated(boat);
    updaters.push((time) => {
        const a = time * 0.07;
        boat.position.set(
            1 + Math.cos(a) * 48,
            WATER_LEVEL + 0.12 + Math.sin(time * 1.3) * 0.08,
            Math.sin(a) * 29,
        );
        boat.rotation.set(
            Math.sin(time * 1.1) * 0.06,
            Math.atan2(-Math.sin(a) * 48, Math.cos(a) * 29),
            Math.sin(time * 0.9) * 0.05,
        );
    });

    /* ===== Deșertul: piramidă, arcade de stâncă, tumbleweed ===== */

    const pyramidSpot = layout.spot(stoneAt(0.73), 5.4, 1);
    reserve(pyramidSpot, 2.8);
    place(pyramidSpot, () => {
        fixed.add(cone(2.3, 2.5, 4), '#e9bf6b', {
            p: [0, 1.25, 0],
            r: [0, Math.PI / 4, 0],
        });
        fixed.add(cone(0.6, 0.66, 4), '#fde68a', {
            p: [0, 2.2, 0],
            r: [0, Math.PI / 4, 0],
        });
    });

    [0.68, 0.8].forEach((u, i) => {
        const spot = layout.spot(stoneAt(u), 4.6, i ? -1.5 : 1.5);
        reserve(spot, 2.2);
        place(spot, () => rockArch(fixed), random() * Math.PI, 0.8);
    });

    const tumbleA = layout.spot(stoneAt(0.71), 3.2, -2);
    const tumbleB = layout.spot(stoneAt(0.76), 3.2, 2);
    const tumbleweed = buildMesh((b) => {
        b.add(ball(0.32, 6, 4), '#b08955', {});
        b.add(ball(0.24, 5, 3), '#8f6c3f', { p: [0.1, 0.08, 0.05] });
    });
    addAnimated(tumbleweed);
    updaters.push((time) => {
        const t = (Math.sin(time * 0.35) + 1) / 2;
        const x = lerp(tumbleA.x, tumbleB.x, t);
        const z = lerp(tumbleA.z, tumbleB.z, t);
        tumbleweed.position.set(
            x,
            ground(x, z) + 0.32 + Math.abs(Math.sin(time * 3)) * 0.35,
            z,
        );
        tumbleweed.rotation.set(time * 3, time * 0.7, time * 2);
    });

    /* ===== Muntele: iglu, telecabină, ninsoare ===== */

    const iglooSpot = layout.spot(stoneAt(0.905), 4.2, -1);
    reserve(iglooSpot, 1.9);
    place(
        iglooSpot,
        () => igloo(fixed),
        facing(iglooSpot, layout.pointAt(0.905)),
    );

    const summit = layout.peaks[1];
    const cableBottom = layout.spot(stoneAt(0.86), 3.6, -2.5);
    const cableA = new Vector3(
        cableBottom.x,
        ground(cableBottom.x, cableBottom.z) + 2.2,
        cableBottom.z,
    );
    const cableB = new Vector3(
        summit.x,
        ground(summit.x, summit.z) + 1.4,
        summit.z,
    );
    reserve(cableBottom, 1.2);

    for (const [end, postHeight] of [
        [cableA, 2.2],
        [cableB, 1.4],
    ] as const) {
        fixed.add(cyl(0.09, 0.13, postHeight, 6), '#64748b', {
            p: [end.x, end.y - postHeight / 2, end.z],
        });
        fixed.add(box(0.7, 0.1, 0.1), '#64748b', { p: [end.x, end.y, end.z] });
    }

    {
        const length = cableA.distanceTo(cableB);
        const direction = cableB.clone().sub(cableA).normalize();
        const middle = cableA.clone().add(cableB).multiplyScalar(0.5);
        const cable = new Mesh(
            new BoxGeometry(0.04, 0.04, length),
            new MeshStandardMaterial({ color: '#334155' }),
        );
        cable.position.copy(middle);
        cable.lookAt(middle.clone().add(direction));
        group.add(cable);
    }

    const cabin = buildMesh((b) => {
        b.add(box(0.03, 0.4, 0.03), '#334155', { p: [0, -0.2, 0] });
        b.add(box(0.6, 0.5, 0.5), '#ef4444', { p: [0, -0.65, 0] });
        b.add(box(0.62, 0.2, 0.42), '#bae6fd', { p: [0, -0.58, 0] });
        b.add(box(0.66, 0.06, 0.56), '#f8fafc', { p: [0, -0.38, 0] });
    });
    addAnimated(cabin);
    updaters.push((time) => {
        const t = (1 - Math.cos(time * 0.3)) / 2;
        cabin.position.lerpVectors(cableA, cableB, 0.06 + t * 0.88);
    });

    const snowCenter = layout.pointAt(0.9);
    const snowfall = new Snowfall(
        new Vector3(snowCenter.x, 0, snowCenter.z),
        11,
        highQuality ? 320 : 150,
    );
    group.add(snowfall.object);
    updaters.push((time, dt) => snowfall.update(dt, time));

    /* ===== Castelul și podiumul ===== */

    const finishStone = layout.stones[finish];
    reserve(finishStone, FINISH_RADIUS + 1.2);
    reserve(layout.castle, 4.6);
    reserve(layout.podium, 2.8);

    const castle = new Group();
    castle.position.set(layout.castle.x, 0, layout.castle.z);
    castle.rotation.y = facing(layout.castle, finishStone);
    group.add(castle);

    const towers: [number, number, number, string][] = [
        [-2.1, 1.6, 3.8, '#dc2626'],
        [2.1, 1.6, 3.8, '#dc2626'],
        [-2.1, -1.6, 4.4, '#2563eb'],
        [2.1, -1.6, 4.4, '#2563eb'],
        [0, -0.5, 6.0, '#7c3aed'],
    ];

    castle.add(
        buildMesh((b) => {
            b.add(box(4.2, 2.4, 3.2), STONE, { p: [0, 1.2, 0] });

            for (let i = -3; i <= 3; i++) {
                b.add(box(0.36, 0.4, 0.36), '#e2e8f0', {
                    p: [i * 0.6, 2.6, 1.42],
                });
            }

            // Poarta
            b.add(box(1.2, 1.5, 0.12), '#5b3a1e', { p: [0, 0.75, 1.62] });
            b.add(cyl(0.6, 0.6, 0.12, 10), '#5b3a1e', {
                p: [0, 1.5, 1.62],
                r: [Math.PI / 2, 0, 0],
            });
            b.add(box(1.5, 0.14, 0.16), '#94a3b8', { p: [0, 2.16, 1.62] });

            for (const [x, z, towerHeight, roof] of towers) {
                b.add(cyl(0.72, 0.84, towerHeight, 10), '#dbe3ec', {
                    p: [x, towerHeight / 2, z],
                });
                b.add(cyl(0.86, 0.72, 0.3, 10), '#cbd5e1', {
                    p: [x, towerHeight - 0.05, z],
                });
                b.add(cone(0.94, 1.3, 10), roof, {
                    p: [x, towerHeight + 0.72, z],
                });
                b.add(cyl(0.03, 0.03, 0.9, 5), '#f8fafc', {
                    p: [x, towerHeight + 1.8, z],
                });
                b.add(box(0.2, 0.34, 0.06), '#334155', {
                    p: [x, towerHeight * 0.62, z + 0.78],
                });
            }
        }),
    );

    const finishBanner = new Mesh(
        new PlaneGeometry(2.9, 0.72),
        new MeshBasicMaterial({
            map: bannerTexture('FINISH', '#facc15', '#111827'),
        }),
    );
    finishBanner.position.set(0, 2.72, 1.66);
    castle.add(finishBanner);

    const flagColors = ['#facc15', '#facc15', '#f8fafc', '#f8fafc', '#facc15'];
    towers.forEach(([x, z, towerHeight], i) => {
        const flag = buildMesh((b) => {
            b.add(box(0.7, 0.4, 0.03), flagColors[i], { p: [0.35, 0, 0] });
        }, false);
        flag.position.set(x, towerHeight + 2.02, z);
        castle.add(flag);
        updaters.push((time) => {
            flag.rotation.y = Math.sin(time * 2.6 + i * 1.3) * 0.55;
        });
    });

    // Podiumul
    const podium = layout.podium;
    const steps: [number, number, string, string][] = [
        [0, 1.25, '#facc15', '1'],
        [-1.4, 0.9, '#cbd5e1', '2'],
        [1.4, 0.6, '#d08a4e', '3'],
    ];
    const podiumSlots: Vector3[] = [];

    for (const [dx, stepHeight, color, label] of steps) {
        fixed.add(box(1.36, stepHeight, 1.36), color, {
            p: [podium.x + dx, stepHeight / 2, podium.z],
        });
        podiumSlots.push(new Vector3(podium.x + dx, stepHeight, podium.z));

        const digit = new Mesh(
            new PlaneGeometry(0.62, 0.62),
            new MeshBasicMaterial({
                map: numberTexture(label),
                transparent: true,
                depthWrite: false,
            }),
        );
        digit.position.set(
            podium.x + dx,
            Math.max(stepHeight / 2, 0.34),
            podium.z + 0.69,
        );
        group.add(digit);
    }

    /* ===== Vegetație și pietre împrăștiate pe zone ===== */

    const { bounds } = layout;

    const scatter = (
        zone: ZoneName,
        count: number,
        minDistance: number,
        maxDistance: number,
        radius: number,
        build: (x: number, y: number, z: number) => void,
        maxHeight = 1.6,
    ) => {
        let placed = 0;

        for (
            let attempt = 0;
            attempt < count * 60 && placed < count;
            attempt++
        ) {
            const x = lerp(bounds.minX, bounds.maxX, random());
            const z = lerp(bounds.minZ, bounds.maxZ, random());
            const near = layout.nearest(x, z);

            if (
                layout.zoneAt(near.u) !== zone ||
                near.d < minDistance ||
                near.d > maxDistance ||
                !isFree(x, z, radius)
            ) {
                continue;
            }

            const y = layout.height(x, z, near);

            if (y < 0.06 || y > maxHeight) {
                continue;
            }

            keepOut.push({ x, z, r: radius });
            build(x, y, z);
            placed++;
        }
    };

    const prop = (
        x: number,
        y: number,
        z: number,
        build: () => void,
        minScale = 0.85,
        maxScale = 1.25,
    ) => {
        fixed.at(
            {
                p: [x, y - 0.03, z],
                r: [0, random() * Math.PI * 2, 0],
                s: lerp(minScale, maxScale, random()),
            },
            build,
        );
    };

    const rock = (color: string) => () => {
        fixed.add(ball(0.45, 5, 3), color, {
            p: [0, 0.18, 0],
            s: [1, 0.65, 0.85],
        });
    };

    const flowerColors = [
        '#f472b6',
        '#facc15',
        '#f8fafc',
        '#fb7185',
        '#a78bfa',
    ];
    const flower = () => {
        fixed.add(cyl(0.02, 0.02, 0.24, 4), '#3f9142', { p: [0, 0.12, 0] });
        fixed.add(
            ball(0.1, 5, 3),
            flowerColors[Math.floor(random() * flowerColors.length)],
            { p: [0, 0.28, 0] },
        );
    };

    // Pajiște
    scatter('meadow', 9, 3.4, 7.2, 1.0, (x, y, z) =>
        prop(x, y, z, () => roundTree(fixed, '#5cbf4d', '#78d466')),
    );
    scatter('meadow', 12, 2.8, 7.4, 0.5, (x, y, z) =>
        prop(x, y, z, () =>
            fixed.add(ball(0.42, 6, 4), '#4fae45', {
                p: [0, 0.25, 0],
                s: [1, 0.7, 1],
            }),
        ),
    );
    scatter('meadow', 55, 2.3, 7.6, 0.25, (x, y, z) => prop(x, y, z, flower));

    // Pădure
    scatter(
        'forest',
        60,
        3.0,
        7.8,
        0.75,
        (x, y, z) => prop(x, y, z, () => pine(fixed, false), 0.85, 1.5),
        2.4,
    );
    scatter('forest', 12, 2.6, 7.2, 0.4, (x, y, z) =>
        prop(x, y, z, () => {
            fixed.add(cyl(0.08, 0.1, 0.26, 6), '#fdf6e3', { p: [0, 0.13, 0] });
            fixed.add(dome(0.24, 7, 3), '#ef4444', {
                p: [0, 0.24, 0],
                s: [1, 0.8, 1],
            });
        }),
    );
    scatter('forest', 9, 2.6, 7.4, 0.5, (x, y, z) => prop(x, y, z, rock(ROCK)));

    // Zona râului
    scatter('river', 16, 3.2, 7.4, 1.0, (x, y, z) =>
        prop(x, y, z, () => roundTree(fixed, '#3fa863', '#63c57c')),
    );
    scatter('river', 26, 2.4, 7.6, 0.25, (x, y, z) => prop(x, y, z, flower));
    scatter('river', 8, 2.6, 7.4, 0.5, (x, y, z) => prop(x, y, z, rock(ROCK)));

    // Trestii pe malurile râului.
    for (let z = bounds.minZ; z <= bounds.maxZ; z += 1.3) {
        for (const side of [-1, 1]) {
            const x = layout.riverX(z) + side * (2.5 + random() * 0.5);
            const y = ground(x, z);

            if (y > -0.2 && y < 0.5 && isFree(x, z, 0.3) && random() > 0.35) {
                fixed.at({ p: [x, y, z], r: [0, random() * 6, 0] }, () => {
                    for (let i = 0; i < 3; i++) {
                        fixed.add(cyl(0.025, 0.035, 0.8, 4), '#5f9d3e', {
                            p: [i * 0.12 - 0.12, 0.4, (i % 2) * 0.1],
                            r: [0, 0, (i - 1) * 0.12],
                        });
                        fixed.add(cyl(0.05, 0.05, 0.2, 5), '#7a5230', {
                            p: [i * 0.15 - 0.15, 0.78, (i % 2) * 0.1],
                        });
                    }
                });
            }
        }
    }

    // Deșert
    scatter('desert', 18, 2.8, 7.4, 0.7, (x, y, z) =>
        prop(x, y, z, () => cactus(fixed)),
    );
    scatter('desert', 5, 3.2, 7, 1.1, (x, y, z) =>
        prop(x, y, z, () => palm(fixed)),
    );
    scatter(
        'desert',
        12,
        2.6,
        7.6,
        0.5,
        (x, y, z) => prop(x, y, z, rock('#c98a55'), 0.7, 1.6),
        3,
    );

    // Munte
    scatter(
        'snow',
        26,
        2.9,
        7.8,
        0.75,
        (x, y, z) => prop(x, y, z, () => pine(fixed, true), 0.8, 1.35),
        3.2,
    );
    scatter(
        'snow',
        9,
        2.6,
        7.4,
        0.5,
        (x, y, z) => prop(x, y, z, rock('#dbe7f1'), 0.7, 1.4),
        3,
    );

    // Lângă castel
    scatter('castle', 6, 3.6, 8, 1.0, (x, y, z) =>
        prop(x, y, z, () => roundTree(fixed, '#5cbf4d', '#78d466')),
    );
    scatter('castle', 14, 3.6, 8, 0.25, (x, y, z) => prop(x, y, z, flower));

    group.add(fixed.build());

    /* ===== Viață în jurul insulei: nori, balon, păsări ===== */

    const clouds: { mesh: Mesh; speed: number }[] = [];

    for (let i = 0; i < 9; i++) {
        const mesh = buildMesh((b) => {
            const parts = 3 + Math.floor(random() * 3);

            for (let k = 0; k < parts; k++) {
                b.add(ball(1.5 + random() * 1.2, 7, 5), '#ffffff', {
                    p: [k * 1.9 - parts, random() * 0.7, random() * 1.2],
                    s: [1, 0.62, 0.85],
                });
            }
        }, false);

        // Norii stau în jurul insulei, nu deasupra ei (ca să nu acopere jocul).
        const behind = i % 3 !== 0;
        mesh.position.set(
            lerp(-70, 70, random()),
            lerp(7, 13, random()),
            behind ? lerp(-52, -30, random()) : lerp(30, 40, random()),
        );
        mesh.scale.setScalar(lerp(0.8, 1.5, random()));
        addAnimated(mesh);
        clouds.push({ mesh, speed: lerp(0.5, 1.2, random()) });
    }

    updaters.push((_time, dt) => {
        for (const cloud of clouds) {
            cloud.mesh.position.x += cloud.speed * dt;

            if (cloud.mesh.position.x > 80) {
                cloud.mesh.position.x = -80;
            }
        }
    });

    const balloon = buildMesh((b) => {
        const stripes = ['#ef4444', '#facc15', '#3b82f6', '#22c55e'];
        b.add(ball(1.5, 12, 9), '#f8fafc', { s: [1, 1.15, 1] });

        for (let i = 0; i < 8; i++) {
            b.add(ball(1.52, 4, 9), stripes[i % stripes.length], {
                r: [0, (i / 8) * Math.PI * 2, 0],
                s: [0.2, 1.16, 1.0],
            });
        }

        b.add(cone(0.6, 0.9, 8), '#ef4444', {
            p: [0, -1.9, 0],
            r: [Math.PI, 0, 0],
        });
        b.add(box(0.7, 0.55, 0.7), WOOD, { p: [0, -3.0, 0] });

        for (const [x, z] of [
            [-0.3, -0.3],
            [0.3, -0.3],
            [-0.3, 0.3],
            [0.3, 0.3],
        ]) {
            b.add(cyl(0.02, 0.02, 0.8, 4), '#44403c', { p: [x, -2.4, z] });
        }
    });
    addAnimated(balloon);
    updaters.push((time) => {
        const a = time * 0.05 + 2;
        // Zboară în jurul insulei, destul de departe ca să nu acopere jocul.
        balloon.position.set(
            Math.cos(a) * 56,
            8 + Math.sin(time * 0.5) * 1.2,
            -4 + Math.sin(a) * 40,
        );
        balloon.rotation.y = time * 0.15;
    });

    const birds: { body: Group; left: Mesh; right: Mesh; offset: number }[] =
        [];
    const wingGeometry = new BoxGeometry(0.75, 0.04, 0.3);
    wingGeometry.translate(0.375, 0, 0);
    const birdMaterial = new MeshStandardMaterial({
        color: '#f8fafc',
        flatShading: true,
    });
    disposables.push(wingGeometry, birdMaterial);

    for (let i = 0; i < 6; i++) {
        const body = new Group();
        const left = new Mesh(wingGeometry, birdMaterial);
        const right = new Mesh(wingGeometry, birdMaterial);
        right.rotation.y = Math.PI;
        body.add(left, right);
        addAnimated(body);
        birds.push({
            body,
            left,
            right,
            offset: (i % 3) * 0.16 + Math.floor(i / 3) * 3,
        });
    }

    updaters.push((time) => {
        for (const bird of birds) {
            const a = time * 0.22 + bird.offset;
            bird.body.position.set(
                Math.cos(a) * (34 + bird.offset),
                10 + Math.sin(a * 2.3) * 1.2 + (bird.offset % 1) * 3,
                -4 + Math.sin(a) * 21,
            );
            bird.body.rotation.y =
                Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI / 2;

            const flap = Math.sin(time * 9 + bird.offset * 5) * 0.6;
            bird.left.rotation.z = flap;
            bird.right.rotation.z = flap;
        }
    });

    return {
        group,
        podiumSlots,
        chimneys,
        lighthouseTop: new Vector3(
            lighthouseSpot.x,
            ground(lighthouseSpot.x, lighthouseSpot.z) + 3.65,
            lighthouseSpot.z,
        ),
        update: (time, dt) => {
            for (const updater of updaters) {
                updater(time, dt);
            }
        },
        dispose: () => {
            snowfall.dispose();

            for (const item of disposables) {
                item.dispose();
            }

            group.traverse((object) => {
                if (object instanceof Mesh) {
                    const mesh = object as Mesh;
                    mesh.geometry.dispose();
                    const material = mesh.material;

                    if (
                        material instanceof MeshBasicMaterial ||
                        (material instanceof MeshStandardMaterial &&
                            !material.vertexColors)
                    ) {
                        material.map?.dispose();
                        material.dispose();
                    }
                }
            });
        },
    };
}
