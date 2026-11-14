import {
    ConeGeometry,
    DoubleSide,
    Group,
    Mesh,
    MeshBasicMaterial,
    PlaneGeometry,
    SphereGeometry,
    Vector3,
} from 'three';
import { Batch, ball, cone, lerp, seededRandom } from './batch';
import { WATER_LEVEL } from './layout';
import type { Layout } from './layout';

/**
 * Detalii mici care fac insula vie: fum din hornuri, pești care sar din
 * apă, fluturi pe pajiște și raza farului (vizibilă mai ales seara).
 */

export type Ambient = {
    group: Group;
    update: (time: number, evening: number) => void;
    dispose: () => void;
};

export function createAmbient(
    layout: Layout,
    chimneys: Vector3[],
    lighthouseTop: Vector3,
): Ambient {
    const group = new Group();
    const random = seededRandom(4242);
    const disposables: { dispose: () => void }[] = [];
    const updaters: ((time: number, evening: number) => void)[] = [];

    /* ---------- Fum din hornuri ---------- */

    const puffGeometry = new SphereGeometry(0.3, 6, 5);
    disposables.push(puffGeometry);

    chimneys.forEach((chimney, c) => {
        for (let k = 0; k < 4; k++) {
            const material = new MeshBasicMaterial({
                color: '#f8fafc',
                transparent: true,
                opacity: 0,
                depthWrite: false,
            });
            const puff = new Mesh(puffGeometry, material);
            group.add(puff);
            disposables.push(material);

            updaters.push((time) => {
                const t = (time * 0.28 + k / 4 + c * 0.37) % 1;
                puff.position.set(
                    chimney.x + Math.sin(t * 3 + c) * 0.35 * t,
                    chimney.y + t * 2.4,
                    chimney.z + t * 0.5,
                );
                puff.scale.setScalar(0.45 + t * 1.1);
                material.opacity = 0.6 * Math.sin(Math.PI * t) ** 0.7;
            });
        }
    });

    /* ---------- Pești care sar din apă ---------- */

    const { bounds } = layout;
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cz = (bounds.minZ + bounds.maxZ) / 2;

    for (let i = 0; i < 3; i++) {
        const batch = new Batch();
        const color = ['#fb923c', '#e2e8f0', '#fbbf24'][i];
        batch.add(ball(0.34, 8, 6), color, { s: [1.5, 0.75, 0.5] });
        batch.add(cone(0.24, 0.4, 4), color, {
            p: [-0.62, 0, 0],
            r: [0, 0, -Math.PI / 2],
            s: [1, 1, 0.3],
        });
        const fish = batch.build(false);
        fish.visible = false;
        group.add(fish);

        const period = 5.5 + i * 2.1;
        const origin = new Vector3();
        let heading = 0;
        let cycle = -1;

        updaters.push((time) => {
            const local = time / period + i * 0.41;
            const index = Math.floor(local);
            const phase = local - index;

            if (index !== cycle) {
                // Alt loc pentru fiecare săritură, în apa din jurul insulei.
                cycle = index;
                const angle = random() * Math.PI * 2;
                origin.set(
                    cx +
                        Math.cos(angle) *
                            ((bounds.maxX - bounds.minX) / 2 +
                                5 +
                                random() * 7),
                    WATER_LEVEL,
                    cz +
                        Math.sin(angle) *
                            ((bounds.maxZ - bounds.minZ) / 2 +
                                4 +
                                random() * 6),
                );
                heading = random() * Math.PI * 2;
            }

            const jump = phase / 0.16;

            if (jump >= 1) {
                fish.visible = false;

                return;
            }

            fish.visible = true;
            const along = (jump - 0.5) * 3;
            fish.position.set(
                origin.x + Math.cos(heading) * along,
                origin.y - 0.25 + Math.sin(Math.PI * jump) * 1.7,
                origin.z - Math.sin(heading) * along,
            );
            // Peștele se înclină după arcul săriturii.
            fish.rotation.set(0, heading, Math.cos(Math.PI * jump) * 1.0);
        });
    }

    /* ---------- Fluturi ---------- */

    const wingGeometry = new PlaneGeometry(0.26, 0.2);
    wingGeometry.translate(0.13, 0, 0);
    disposables.push(wingGeometry);

    const butterflyColors = [
        '#f472b6',
        '#facc15',
        '#60a5fa',
        '#fb923c',
        '#c084fc',
        '#f8fafc',
    ];
    const homes = [1, 2, 3, 4, layout.finish, 11].map((stone, i) =>
        layout.spot(Math.min(stone, layout.finish), 3.4 + (i % 2), i - 2),
    );

    homes.forEach((home, i) => {
        const material = new MeshBasicMaterial({
            color: butterflyColors[i % butterflyColors.length],
            side: DoubleSide,
        });
        disposables.push(material);

        const body = new Group();
        const left = new Mesh(wingGeometry, material);
        const right = new Mesh(wingGeometry, material);
        right.rotation.y = Math.PI;
        body.add(left, right);
        body.rotation.x = -Math.PI / 2;
        group.add(body);

        const ground = layout.height(home.x, home.z);

        updaters.push((time) => {
            const t = time + i * 3.1;
            body.position.set(
                home.x + Math.sin(t * 0.7) * 1.6 + Math.sin(t * 2.3) * 0.3,
                ground + 0.9 + Math.sin(t * 1.3) * 0.4,
                home.z + Math.cos(t * 0.9) * 1.6,
            );
            const flap = Math.abs(Math.sin(t * 16)) * 1.15;
            left.rotation.y = -flap;
            right.rotation.y = Math.PI + flap;
        });
    });

    /* ---------- Raza farului ---------- */

    const beamGeometry = new ConeGeometry(1.7, 11, 14, 1, true);
    // Vârful conului în origine, corpul întins pe +x.
    beamGeometry.translate(0, -5.5, 0);
    beamGeometry.rotateZ(Math.PI / 2);
    const beamMaterial = new MeshBasicMaterial({
        color: '#fff3a3',
        transparent: true,
        opacity: 0.1,
        depthWrite: false,
        side: DoubleSide,
    });
    const beam = new Mesh(beamGeometry, beamMaterial);
    beam.position.copy(lighthouseTop);
    group.add(beam);
    disposables.push(beamGeometry, beamMaterial);

    updaters.push((time, evening) => {
        beam.rotation.y = time * 0.7;
        beamMaterial.opacity = lerp(0.07, 0.38, evening);
    });

    return {
        group,
        update: (time, evening) => {
            for (const updater of updaters) {
                updater(time, evening);
            }
        },
        dispose: () => {
            for (const item of disposables) {
                item.dispose();
            }

            group.traverse((object) => {
                if (object instanceof Mesh) {
                    const geometry = (object as Mesh).geometry;

                    if (!disposables.includes(geometry)) {
                        geometry.dispose();
                    }
                }
            });
        },
    };
}
