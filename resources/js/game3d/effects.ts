import {
    BufferAttribute,
    BufferGeometry,
    Color,
    Group,
    Mesh,
    MeshBasicMaterial,
    Points,
    PointsMaterial,
    RingGeometry,
    SphereGeometry,
    Vector3,
} from 'three';
import { seededRandom } from './batch';

/** Efecte: artificii la finish, praf la aterizare, ninsoare în zona de munte. */

const random = seededRandom(99);

/* ---------- Artificii ---------- */

const FIREWORK_COLORS = [
    '#ff5d5d',
    '#ffd23f',
    '#5dff9b',
    '#5db8ff',
    '#d77bff',
    '#ffffff',
    '#ff9a3d',
];

export class Fireworks {
    readonly object: Points;
    private readonly max = 900;
    private readonly positions: Float32Array;
    private readonly colors: Float32Array;
    private readonly base: Float32Array;
    private readonly velocities: Float32Array;
    private readonly life: Float32Array;
    private readonly duration: Float32Array;
    private cursor = 0;
    private pending: { at: number; origin: Vector3; color: Color }[] = [];
    private clock = 0;
    private alive = 0;

    constructor() {
        this.positions = new Float32Array(this.max * 3);
        // RGBA: canalul alfa stinge treptat fiecare scânteie.
        this.colors = new Float32Array(this.max * 4);
        this.base = new Float32Array(this.max * 3);
        this.velocities = new Float32Array(this.max * 3);
        this.life = new Float32Array(this.max);
        this.duration = new Float32Array(this.max);

        const geometry = new BufferGeometry();
        geometry.setAttribute(
            'position',
            new BufferAttribute(this.positions, 3),
        );
        geometry.setAttribute('color', new BufferAttribute(this.colors, 4));

        // Scena e luminoasă (zi), deci scânteile sunt opace și mari, nu aditive.
        this.object = new Points(
            geometry,
            new PointsMaterial({
                size: 0.9,
                vertexColors: true,
                transparent: true,
                depthWrite: false,
                depthTest: false,
            }),
        );
        this.object.renderOrder = 5;
        this.object.frustumCulled = false;
        this.object.visible = false;
    }

    /** Un foc de artificii întreg: mai multe explozii deasupra unui punct. */
    celebrate(center: Vector3, teamColor: string): void {
        const team = new Color(teamColor);

        for (let i = 0; i < 9; i++) {
            const color =
                i % 3 === 0
                    ? team
                    : new Color(
                          FIREWORK_COLORS[
                              Math.floor(random() * FIREWORK_COLORS.length)
                          ],
                      );

            this.pending.push({
                at: this.clock + i * 0.38 + random() * 0.15,
                origin: new Vector3(
                    center.x + (random() - 0.5) * 12,
                    7 + random() * 6,
                    center.z + (random() - 0.5) * 9,
                ),
                color,
            });
        }
    }

    private burst(origin: Vector3, color: Color): void {
        const count = 85;

        for (let n = 0; n < count; n++) {
            const i = this.cursor;
            this.cursor = (this.cursor + 1) % this.max;

            // Direcție aleatoare pe sferă.
            const theta = random() * Math.PI * 2;
            const phi = Math.acos(2 * random() - 1);
            const speed = 5 + random() * 4.5;

            this.positions[i * 3] = origin.x;
            this.positions[i * 3 + 1] = origin.y;
            this.positions[i * 3 + 2] = origin.z;
            this.velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
            this.velocities[i * 3 + 1] = Math.cos(phi) * speed;
            this.velocities[i * 3 + 2] =
                Math.sin(phi) * Math.sin(theta) * speed;
            this.base[i * 3] = color.r;
            this.base[i * 3 + 1] = color.g;
            this.base[i * 3 + 2] = color.b;
            this.duration[i] = 1.1 + random() * 0.7;
            this.life[i] = this.duration[i];
        }
    }

    update(dt: number): void {
        this.clock += dt;

        if (this.pending.length > 0) {
            const due = this.pending.filter((item) => item.at <= this.clock);
            this.pending = this.pending.filter((item) => item.at > this.clock);

            for (const item of due) {
                this.burst(item.origin, item.color);
            }

            this.alive = 1;
        }

        if (this.alive === 0) {
            this.object.visible = false;

            return;
        }

        this.object.visible = true;
        let alive = this.pending.length;

        for (let i = 0; i < this.max; i++) {
            if (this.life[i] <= 0) {
                continue;
            }

            this.life[i] -= dt;
            alive++;

            const drag = Math.exp(-1.6 * dt);
            this.velocities[i * 3] *= drag;
            this.velocities[i * 3 + 1] =
                this.velocities[i * 3 + 1] * drag - 4.5 * dt;
            this.velocities[i * 3 + 2] *= drag;

            this.positions[i * 3] += this.velocities[i * 3] * dt;
            this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt;
            this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;

            const fade = Math.max(this.life[i] / this.duration[i], 0);
            this.colors[i * 4] = this.base[i * 3];
            this.colors[i * 4 + 1] = this.base[i * 3 + 1];
            this.colors[i * 4 + 2] = this.base[i * 3 + 2];
            this.colors[i * 4 + 3] = Math.min(fade * 2.2, 1);
        }

        this.alive = alive;
        this.object.geometry.getAttribute('position').needsUpdate = true;
        this.object.geometry.getAttribute('color').needsUpdate = true;
    }

    dispose(): void {
        this.object.geometry.dispose();
        (this.object.material as PointsMaterial).dispose();
    }
}

/* ---------- Praf la aterizare ---------- */

type Puff = {
    mesh: Mesh;
    material: MeshBasicMaterial;
    velocity: Vector3;
    life: number;
};

export class Dust {
    readonly object = new Group();
    private readonly puffs: Puff[] = [];
    private readonly geometry = new SphereGeometry(0.2, 6, 5);
    private cursor = 0;

    constructor(count = 24) {
        for (let i = 0; i < count; i++) {
            const material = new MeshBasicMaterial({
                color: '#fff7e6',
                transparent: true,
                opacity: 0,
                depthWrite: false,
            });
            const mesh = new Mesh(this.geometry, material);
            mesh.visible = false;
            this.object.add(mesh);
            this.puffs.push({
                mesh,
                material,
                velocity: new Vector3(),
                life: 0,
            });
        }
    }

    puff(position: Vector3, strength = 1): void {
        const count = strength > 1 ? 8 : 5;

        for (let n = 0; n < count; n++) {
            const item = this.puffs[this.cursor];
            this.cursor = (this.cursor + 1) % this.puffs.length;

            const angle = (n / count) * Math.PI * 2 + random();
            item.mesh.position.set(position.x, position.y + 0.1, position.z);
            item.velocity.set(
                Math.cos(angle) * 1.6 * strength,
                0.7,
                Math.sin(angle) * 1.6 * strength,
            );
            item.life = 0.45;
            item.mesh.visible = true;
        }
    }

    update(dt: number): void {
        for (const item of this.puffs) {
            if (item.life <= 0) {
                continue;
            }

            item.life -= dt;

            if (item.life <= 0) {
                item.mesh.visible = false;

                continue;
            }

            const t = 1 - item.life / 0.45;
            item.mesh.position.addScaledVector(item.velocity, dt);
            item.velocity.multiplyScalar(Math.exp(-4 * dt));
            item.mesh.scale.setScalar(0.5 + t * 1.2);
            item.material.opacity = 0.75 * (1 - t);
        }
    }

    dispose(): void {
        this.geometry.dispose();

        for (const item of this.puffs) {
            item.material.dispose();
        }
    }
}

/* ---------- Ninsoare ---------- */

export class Snowfall {
    readonly object: Points;
    private readonly positions: Float32Array;
    private readonly speeds: Float32Array;

    constructor(
        private readonly center: Vector3,
        private readonly radius: number,
        count: number,
    ) {
        this.positions = new Float32Array(count * 3);
        this.speeds = new Float32Array(count);

        for (let i = 0; i < count; i++) {
            this.respawn(i, random() * 14);
            this.speeds[i] = 1.2 + random() * 1.4;
        }

        const geometry = new BufferGeometry();
        geometry.setAttribute(
            'position',
            new BufferAttribute(this.positions, 3),
        );

        this.object = new Points(
            geometry,
            new PointsMaterial({
                color: '#ffffff',
                size: 0.22,
                transparent: true,
                opacity: 0.9,
                depthWrite: false,
            }),
        );
        this.object.frustumCulled = false;
    }

    private respawn(i: number, y: number): void {
        const angle = random() * Math.PI * 2;
        const dist = Math.sqrt(random()) * this.radius;
        this.positions[i * 3] = this.center.x + Math.cos(angle) * dist;
        this.positions[i * 3 + 1] = y;
        this.positions[i * 3 + 2] = this.center.z + Math.sin(angle) * dist;
    }

    update(dt: number, time: number): void {
        for (let i = 0; i < this.speeds.length; i++) {
            this.positions[i * 3 + 1] -= this.speeds[i] * dt;
            this.positions[i * 3] += Math.sin(time * 0.9 + i) * 0.25 * dt;

            if (this.positions[i * 3 + 1] < 0.1) {
                this.respawn(i, 13 + random() * 2);
            }
        }

        this.object.geometry.getAttribute('position').needsUpdate = true;
    }

    dispose(): void {
        this.object.geometry.dispose();
        (this.object.material as PointsMaterial).dispose();
    }
}

/* ---------- Dâra de scântei din spatele piesei care se mișcă ---------- */

export class Sparkles {
    readonly object: Points;
    private readonly max = 260;
    private readonly positions: Float32Array;
    private readonly colors: Float32Array;
    private readonly velocities: Float32Array;
    private readonly life: Float32Array;
    private cursor = 0;
    private alive = 0;
    private readonly tint = new Color();

    constructor() {
        this.positions = new Float32Array(this.max * 3);
        this.colors = new Float32Array(this.max * 4);
        this.velocities = new Float32Array(this.max * 3);
        this.life = new Float32Array(this.max);

        const geometry = new BufferGeometry();
        geometry.setAttribute(
            'position',
            new BufferAttribute(this.positions, 3),
        );
        geometry.setAttribute('color', new BufferAttribute(this.colors, 4));

        this.object = new Points(
            geometry,
            new PointsMaterial({
                size: 0.42,
                vertexColors: true,
                transparent: true,
                depthWrite: false,
            }),
        );
        this.object.frustumCulled = false;
        this.object.visible = false;
    }

    /** Lasă câteva scântei în culoarea echipei. */
    emit(position: Vector3, color: string, count = 2): void {
        this.tint.set(color);

        for (let n = 0; n < count; n++) {
            const i = this.cursor;
            this.cursor = (this.cursor + 1) % this.max;

            // Alternăm culoarea echipei cu alb, ca dâra să sclipească.
            const white = n % 2 === 1;
            this.positions[i * 3] = position.x + (random() - 0.5) * 0.7;
            this.positions[i * 3 + 1] = position.y + 0.3 + random() * 1.1;
            this.positions[i * 3 + 2] = position.z + (random() - 0.5) * 0.7;
            this.velocities[i * 3] = (random() - 0.5) * 0.8;
            this.velocities[i * 3 + 1] = 0.4 + random() * 0.9;
            this.velocities[i * 3 + 2] = (random() - 0.5) * 0.8;
            this.colors[i * 4] = white ? 1 : this.tint.r;
            this.colors[i * 4 + 1] = white ? 1 : this.tint.g;
            this.colors[i * 4 + 2] = white ? 0.85 : this.tint.b;
            this.life[i] = 0.55 + random() * 0.35;
        }

        this.alive = 1;
    }

    update(dt: number): void {
        if (this.alive === 0) {
            this.object.visible = false;

            return;
        }

        this.object.visible = true;
        let alive = 0;

        for (let i = 0; i < this.max; i++) {
            if (this.life[i] <= 0) {
                continue;
            }

            this.life[i] -= dt;
            alive++;
            this.positions[i * 3] += this.velocities[i * 3] * dt;
            this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt;
            this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;
            this.colors[i * 4 + 3] = Math.max(
                Math.min(this.life[i] * 2.4, 1),
                0,
            );
        }

        this.alive = alive;
        this.object.geometry.getAttribute('position').needsUpdate = true;
        this.object.geometry.getAttribute('color').needsUpdate = true;
    }

    dispose(): void {
        this.object.geometry.dispose();
        (this.object.material as PointsMaterial).dispose();
    }
}

/* ---------- Inel care se lărgește pe piatra pe care aterizează o piesă ---------- */

type Ripple = { mesh: Mesh; material: MeshBasicMaterial; life: number };

export class Ripples {
    readonly object = new Group();
    private readonly items: Ripple[] = [];
    private readonly geometry = new RingGeometry(0.82, 1, 36);
    private cursor = 0;
    private static readonly DURATION = 0.7;

    constructor(count = 8) {
        this.geometry.rotateX(-Math.PI / 2);

        for (let i = 0; i < count; i++) {
            const material = new MeshBasicMaterial({
                transparent: true,
                opacity: 0,
                depthWrite: false,
            });
            const mesh = new Mesh(this.geometry, material);
            mesh.visible = false;
            this.object.add(mesh);
            this.items.push({ mesh, material, life: 0 });
        }
    }

    spawn(position: Vector3, color: string): void {
        const item = this.items[this.cursor];
        this.cursor = (this.cursor + 1) % this.items.length;
        item.mesh.position.set(position.x, position.y + 0.05, position.z);
        item.material.color.set(color);
        item.life = Ripples.DURATION;
        item.mesh.visible = true;
    }

    update(dt: number): void {
        for (const item of this.items) {
            if (item.life <= 0) {
                continue;
            }

            item.life -= dt;

            if (item.life <= 0) {
                item.mesh.visible = false;

                continue;
            }

            const t = 1 - item.life / Ripples.DURATION;
            item.mesh.scale.setScalar(0.8 + t * 2.6);
            item.material.opacity = 0.85 * (1 - t) ** 1.5;
        }
    }

    dispose(): void {
        this.geometry.dispose();

        for (const item of this.items) {
            item.material.dispose();
        }
    }
}
