import {
    Color,
    DirectionalLight,
    Fog,
    Group,
    HemisphereLight,
    Mesh,
    MeshBasicMaterial,
    PCFSoftShadowMap,
    PerspectiveCamera,
    Scene,
    TorusGeometry,
    Vector3,
    WebGLRenderer,
} from 'three';
import type { Sprite } from 'three';
import { clamp, damp, lerp } from './batch';
import { Dust, Fireworks } from './effects';
import { nameTag } from './labels';
import { createLayout, STONE_TOP } from './layout';
import type { Layout } from './layout';
import { createPiece } from './pieces';
import { createScenery } from './scenery';
import type { Scenery } from './scenery';
import {
    createTerrain,
    FINISH_RADIUS,
    START_RADIUS,
    STONE_RADIUS,
} from './terrain';
import type { Terrain } from './terrain';

export type WorldTeam = {
    id: number;
    name: string;
    color: string;
    piece: string;
    position: number;
    place: number | null;
};

export type WorldOptions = {
    finish: number;
    quality: 'high' | 'low';
    /** Echipa urmărită de cameră (pe telefon). null = vedere de ansamblu. */
    followId: number | null;
};

export type ViewPadding = {
    top: number;
    right: number;
    bottom: number;
    left: number;
};

type Actor = {
    id: number;
    signature: string;
    color: string;
    place: number | null;
    /** grupul exterior: poziție + rotație */
    group: Group;
    /** piesa propriu-zisă: scară, turtire, legănare */
    body: Group;
    tag: Sprite;
    ring: Mesh | null;
    /** piatra pe care stă (sau de pe care tocmai a plecat) */
    stone: number;
    /** piatra spre care merge */
    target: number;
    home: Vector3;
    homeScale: number;
    tagLift: number;
    /** câte piese stau pe aceeași piatră (etichetele se ascund la aglomerație) */
    crowd: number;
    scale: number;
    hop: {
        from: Vector3;
        to: Vector3;
        t: number;
        duration: number;
        height: number;
        nextStone: number;
        last: boolean;
    } | null;
    squash: number;
    yaw: number;
    spawn: number;
    /** momentul ultimei mișcări (pentru cameră) */
    movedAt: number;
    phase: number;
};

const GOLDEN_ANGLE = 2.399963;
/** Piesele sunt mărite față de model, ca să se vadă bine de la distanță. */
const PIECE_SCALE = 1.45;
const ELEVATION = (52 * Math.PI) / 180;

export class GameWorld {
    private readonly renderer: WebGLRenderer;
    private readonly scene = new Scene();
    private readonly camera = new PerspectiveCamera(36, 1, 1, 500);
    private readonly layout: Layout;
    private readonly terrain: Terrain;
    private readonly scenery: Scenery;
    private readonly fireworks = new Fireworks();
    private readonly dust = new Dust();
    private readonly actors = new Map<number, Actor>();
    private readonly high: boolean;
    private readonly ringGeometry = new TorusGeometry(0.95, 0.07, 6, 28);

    private followId: number | null;
    private focusId: number | null = null;
    private focusUntil = 0;
    private celebrateUntil = 0;

    private width = 1;
    private height = 1;
    private padding: ViewPadding = { top: 0, right: 0, bottom: 0, left: 0 };
    private overviewDistance = 90;

    private readonly center: Vector3;
    private readonly look = new Vector3();
    private readonly lookGoal = new Vector3();
    private readonly eyeGoal = new Vector3();
    private cameraReady = false;

    private frame = 0;
    private last = 0;
    private time = 0;
    private running = false;
    private visible = true;
    private initialized = false;
    private skip = false;
    private disposed = false;

    constructor(
        private readonly canvas: HTMLCanvasElement,
        options: WorldOptions,
    ) {
        this.high = options.quality === 'high';
        this.followId = options.followId;
        this.layout = createLayout(options.finish);

        this.renderer = new WebGLRenderer({
            canvas,
            antialias: this.high,
            powerPreference: 'high-performance',
        });
        this.renderer.setPixelRatio(
            Math.min(window.devicePixelRatio || 1, this.high ? 2 : 1.5),
        );
        this.renderer.shadowMap.enabled = this.high;
        this.renderer.shadowMap.type = PCFSoftShadowMap;

        const sky = new Color('#8fd6ff');
        this.scene.background = sky;
        this.scene.fog = new Fog('#b4e4ff', 120, 300);

        const { bounds } = this.layout;
        this.center = new Vector3(
            (bounds.minX + bounds.maxX) / 2,
            0,
            (bounds.minZ + bounds.maxZ) / 2,
        );

        this.scene.add(new HemisphereLight('#e6f6ff', '#86b86a', 1.25));

        const sun = new DirectionalLight('#fff3d1', 2.3);
        sun.position.set(this.center.x - 34, 58, this.center.z + 26);
        sun.target.position.copy(this.center);
        this.scene.add(sun, sun.target);

        if (this.high) {
            sun.castShadow = true;
            sun.shadow.mapSize.set(2048, 2048);
            sun.shadow.camera.left = -52;
            sun.shadow.camera.right = 52;
            sun.shadow.camera.top = 40;
            sun.shadow.camera.bottom = -40;
            sun.shadow.camera.near = 10;
            sun.shadow.camera.far = 160;
            sun.shadow.bias = -0.0006;
            sun.shadow.normalBias = 0.04;
        }

        this.terrain = createTerrain(this.layout, this.high);
        this.scenery = createScenery(this.layout, this.high);
        this.scene.add(
            this.terrain.group,
            this.scenery.group,
            this.fireworks.object,
            this.dust.object,
        );

        document.addEventListener('visibilitychange', this.onVisibility);
        this.start();
    }

    /* ---------- API public ---------- */

    setTeams(teams: WorldTeam[]): void {
        const { finish } = this.layout;
        const seen = new Set<number>();

        for (const team of teams) {
            seen.add(team.id);
            const position = clamp(Math.round(team.position), 0, finish);
            const signature = `${team.name}|${team.color}|${team.piece}`;
            let actor = this.actors.get(team.id);

            if (actor && actor.signature !== signature) {
                // Nume, culoare sau piesă schimbată: reconstruim, păstrând locul.
                const previous = actor;
                this.removeActor(previous);
                actor = this.createActor(team, previous.stone);
                actor.group.position.copy(previous.group.position);
                actor.spawn = 1;
            }

            if (!actor) {
                actor = this.createActor(team, position);
                actor.spawn = this.initialized ? 0 : 1;
            }

            actor.target = position;
            actor.place = team.place;
        }

        for (const actor of this.actors.values()) {
            if (!seen.has(actor.id)) {
                this.removeActor(actor);
            }
        }

        this.assignHomes();

        if (!this.initialized) {
            // Prima afișare: piesele apar direct la locul lor, fără animație.
            for (const actor of this.actors.values()) {
                actor.group.position.copy(actor.home);
                actor.scale = actor.homeScale;
            }

            this.initialized = true;
        }
    }

    setFollow(id: number | null): void {
        this.followId = id;
    }

    resize(
        width: number,
        height: number,
        padding?: Partial<ViewPadding>,
    ): void {
        this.width = Math.max(1, width);
        this.height = Math.max(1, height);
        this.padding = { top: 0, right: 0, bottom: 0, left: 0, ...padding };

        this.renderer.setSize(this.width, this.height, false);
        this.camera.aspect = this.width / this.height;
        this.camera.clearViewOffset();
        this.camera.updateProjectionMatrix();
        this.fitOverview();

        // Mutăm centrul imaginii în zona liberă (fără panourile suprapuse).
        const { top, right, bottom, left } = this.padding;

        if (top || right || bottom || left) {
            this.camera.setViewOffset(
                this.width,
                this.height,
                (right - left) / 2,
                (bottom - top) / 2,
                this.width,
                this.height,
            );
        }
    }

    setVisible(visible: boolean): void {
        this.visible = visible;
        this.start();
    }

    dispose(): void {
        this.disposed = true;
        this.running = false;
        cancelAnimationFrame(this.frame);
        document.removeEventListener('visibilitychange', this.onVisibility);

        for (const actor of this.actors.values()) {
            this.removeActor(actor);
        }

        this.terrain.dispose();
        this.scenery.dispose();
        this.fireworks.dispose();
        this.dust.dispose();
        this.ringGeometry.dispose();
        this.renderer.dispose();
    }

    /* ---------- Piese ---------- */

    private createActor(team: WorldTeam, stone: number): Actor {
        const { group: body, figure } = createPiece(team.piece, team.color);
        const outer = new Group();
        outer.add(body);
        figure.castShadow = this.high;

        const tag = nameTag(team.name, team.color);
        outer.add(tag);

        let ring: Mesh | null = null;

        if (team.id === this.followId) {
            ring = new Mesh(
                this.ringGeometry,
                new MeshBasicMaterial({ color: '#fde047' }),
            );
            ring.rotation.x = Math.PI / 2;
            ring.position.y = 0.06;
            outer.add(ring);
        }

        this.scene.add(outer);

        const actor: Actor = {
            id: team.id,
            signature: `${team.name}|${team.color}|${team.piece}`,
            color: team.color,
            place: team.place,
            group: outer,
            body,
            tag,
            ring,
            stone,
            target: stone,
            home: this.layout.stones[stone].clone(),
            homeScale: 1,
            tagLift: 0,
            crowd: 1,
            scale: 1,
            hop: null,
            squash: 0,
            yaw: 0,
            spawn: 0,
            movedAt: -100,
            phase: (team.id * 1.37) % (Math.PI * 2),
        };

        this.actors.set(team.id, actor);

        return actor;
    }

    private removeActor(actor: Actor): void {
        this.scene.remove(actor.group);
        actor.body.traverse((object) => {
            if (object instanceof Mesh) {
                (object as Mesh).geometry.dispose();
            }
        });

        actor.tag.material.map?.dispose();
        actor.tag.material.dispose();

        if (actor.ring) {
            (actor.ring.material as MeshBasicMaterial).dispose();
        }

        this.actors.delete(actor.id);

        if (this.focusId === actor.id) {
            this.focusId = null;
        }
    }

    /**
     * Stabilește locul fiecărei piese pe piatra spre care merge. Piesele de
     * pe aceeași piatră se așază în cerc/spirală și se micșorează puțin.
     */
    private assignHomes(): void {
        const { finish, stones } = this.layout;
        const groups = new Map<number, Actor[]>();

        for (const actor of this.actors.values()) {
            const list = groups.get(actor.target) ?? [];
            list.push(actor);
            groups.set(actor.target, list);
        }

        for (const [stone, members] of groups) {
            members.sort((a, b) => a.id - b.id);
            let onStone = members;

            if (stone === finish) {
                // Primii trei urcă pe podium.
                onStone = [];

                for (const actor of members) {
                    const slot =
                        actor.place !== null && actor.place <= 3
                            ? this.scenery.podiumSlots[actor.place - 1]
                            : undefined;

                    if (slot) {
                        actor.home.copy(slot);
                        actor.homeScale = 1;
                        actor.tagLift = 0;
                        actor.crowd = 1;
                    } else {
                        onStone.push(actor);
                    }
                }
            }

            const center = stones[stone];
            const big = stone === 0 || stone === finish;
            const radius = big
                ? (stone === 0 ? START_RADIUS : FINISH_RADIUS) - 0.75
                : STONE_RADIUS;
            const n = onStone.length;
            const scale =
                n <= 1
                    ? 1
                    : big
                      ? clamp(2.6 / Math.sqrt(n), 0.5, 1)
                      : clamp(1.45 / Math.sqrt(n), 0.42, 0.88);

            onStone.forEach((actor, k) => {
                let dx = 0;
                let dz = 0;

                if (n === 2 && !big) {
                    dx = (k === 0 ? -1 : 1) * 0.86;
                } else if (n > 1) {
                    const spread = big ? radius : radius - 0.62 * scale;
                    const r = spread * Math.sqrt((k + 0.5) / n);
                    dx = Math.cos(k * GOLDEN_ANGLE) * r;
                    dz = Math.sin(k * GOLDEN_ANGLE) * r;
                }

                actor.home.set(center.x + dx, STONE_TOP, center.z + dz);
                actor.homeScale = scale;
                // Etichetele se eșalonează pe înălțime ca să nu se suprapună.
                actor.tagLift = n > 1 ? (k % 3) * 1.12 : 0;
                actor.crowd = n;
            });
        }
    }

    private startHop(
        actor: Actor,
        to: Vector3,
        nextStone: number,
        last: boolean,
        remaining: number,
    ): void {
        const from = actor.group.position.clone();
        const distance = from.distanceTo(to);
        const duration =
            clamp(2.5 / Math.max(remaining, 1), 0.17, 0.42) *
            clamp(distance / 6, 0.75, 1.5);

        actor.hop = {
            from,
            to: to.clone(),
            t: 0,
            duration,
            height: 0.8 + duration * 2.2 + Math.max(to.y - from.y, 0) * 0.5,
            nextStone,
            last,
        };

        if (distance > 0.05) {
            actor.yaw = Math.atan2(to.x - from.x, to.z - from.z);
        }

        actor.movedAt = this.time;
        this.noticeMovement(actor);
    }

    private updateActor(actor: Actor, dt: number): void {
        const { stones, finish } = this.layout;
        const position = actor.group.position;
        let stretch = 1;

        if (!actor.hop) {
            if (actor.stone !== actor.target) {
                const next =
                    actor.stone + Math.sign(actor.target - actor.stone);
                const last = next === actor.target;
                this.startHop(
                    actor,
                    last ? actor.home : stones[next],
                    next,
                    last,
                    Math.abs(actor.target - actor.stone),
                );
            } else if (position.distanceTo(actor.home) > 1.4) {
                // Locul s-a schimbat mult (ex. urcă pe podium): un salt scurt.
                this.startHop(actor, actor.home, actor.stone, true, 1);
            } else {
                position.lerp(actor.home, damp(9, dt));
            }
        }

        const hop = actor.hop;

        if (hop) {
            hop.t = Math.min(hop.t + dt / hop.duration, 1);
            const t = hop.t;
            position.lerpVectors(hop.from, hop.to, t);
            position.y += 4 * hop.height * t * (1 - t);
            stretch = 1 + Math.sin(Math.PI * t) * 0.2;
            actor.movedAt = this.time;

            if (t >= 1) {
                actor.stone = hop.nextStone;
                actor.hop = null;
                actor.squash = 1;
                this.dust.puff(position, hop.last ? 1.4 : 0.8);

                if (
                    hop.last &&
                    actor.stone === finish &&
                    actor.target === finish
                ) {
                    this.fireworks.celebrate(stones[finish], actor.color);
                    this.celebrateUntil = this.time + 4.5;
                }
            }
        }

        // Turtire la aterizare.
        if (actor.squash > 0) {
            actor.squash = Math.max(actor.squash - dt / 0.26, 0);
            stretch = 1 - Math.sin(Math.PI * actor.squash) * 0.3;
        }

        if (actor.spawn < 1) {
            actor.spawn = Math.min(actor.spawn + dt / 0.5, 1);
        }

        // Efect de „pop” la apariție.
        const pop =
            actor.spawn < 1
                ? actor.spawn * (1 + Math.sin(actor.spawn * Math.PI) * 0.35)
                : 1;

        actor.scale = lerp(actor.scale, actor.homeScale, damp(7, dt));
        const s = actor.scale * pop * PIECE_SCALE;
        actor.body.scale.set(
            s * (2 - stretch) ** 0.5,
            s * stretch,
            s * (2 - stretch) ** 0.5,
        );

        const idle = !actor.hop && actor.squash === 0;
        actor.body.position.y = idle
            ? Math.sin(this.time * 2.2 + actor.phase) * 0.045 + 0.045
            : 0;
        actor.body.rotation.z = idle
            ? Math.sin(this.time * 1.3 + actor.phase) * 0.035
            : 0;

        // Piesa se întoarce spre direcția de mers, apoi din nou spre cameră.
        const yawGoal = actor.hop ? actor.yaw : 0;
        let delta = yawGoal - actor.group.rotation.y;
        delta = Math.atan2(Math.sin(delta), Math.cos(delta));
        actor.group.rotation.y += delta * damp(actor.hop ? 14 : 5, dt);

        actor.tag.position.y = lerp(
            actor.tag.position.y,
            0.75 + 2.15 * actor.scale * PIECE_SCALE + actor.tagLift,
            damp(8, dt),
        );

        // Pe pietrele aglomerate etichetele s-ar suprapune: rămâne doar a
        // echipei urmărite și a celei care tocmai s-a mutat.
        const showTag =
            actor.crowd <= 3 ||
            actor.id === this.followId ||
            this.time - actor.movedAt < 6;
        const material = actor.tag.material;
        material.opacity = lerp(material.opacity, showTag ? 1 : 0, damp(6, dt));
        actor.tag.visible = material.opacity > 0.03;

        if (actor.ring) {
            const pulse = 1 + Math.sin(this.time * 4) * 0.08;
            actor.ring.scale.setScalar(actor.scale * pulse * PIECE_SCALE);
        }
    }

    /* ---------- Cameră ---------- */

    /** O piesă a început să se miște: poate camera merge după ea. */
    private noticeMovement(actor: Actor): void {
        if (this.followId !== null) {
            return;
        }

        if (this.focusId === null || this.time > this.focusUntil) {
            this.focusId = actor.id;
        }

        if (this.focusId === actor.id) {
            this.focusUntil = this.time + 1.6;
        }
    }

    /** Găsește distanța de la care toată insula încape în ecran. */
    private fitOverview(): void {
        const { bounds } = this.layout;
        const { top, right, bottom, left } = this.padding;
        const limitX = ((this.width - left - right) / this.width) * 0.97;
        const limitY = ((this.height - top - bottom) / this.height) * 0.96;
        const corners: Vector3[] = [];

        for (const x of [bounds.minX, bounds.maxX]) {
            for (const z of [bounds.minZ, bounds.maxZ]) {
                corners.push(new Vector3(x, 0, z), new Vector3(x, 4, z));
            }
        }

        const direction = this.overviewDirection(0);
        const probe = new Vector3();
        let low = 30;
        let high = 320;

        for (let i = 0; i < 22; i++) {
            const distance = (low + high) / 2;
            this.camera.position
                .copy(this.center)
                .addScaledVector(direction, distance);
            this.camera.lookAt(this.center);
            this.camera.updateMatrixWorld();

            const fits = corners.every((corner) => {
                probe.copy(corner).project(this.camera);

                return (
                    Math.abs(probe.x) <= limitX && Math.abs(probe.y) <= limitY
                );
            });

            if (fits) {
                high = distance;
            } else {
                low = distance;
            }
        }

        this.overviewDistance = high;
    }

    private overviewDirection(sway: number): Vector3 {
        return new Vector3(
            Math.sin(sway) * Math.cos(ELEVATION),
            Math.sin(ELEVATION),
            Math.cos(sway) * Math.cos(ELEVATION),
        );
    }

    private updateCamera(dt: number): void {
        let moving = 0;

        for (const actor of this.actors.values()) {
            if (actor.hop) {
                moving++;
            }
        }

        let subject: Actor | null = null;
        let distance = this.overviewDistance;
        let sway = Math.sin(this.time * 0.11) * 0.09;

        if (this.followId !== null) {
            // Telefon: camera stă mereu pe piesa echipei.
            subject = this.actors.get(this.followId) ?? null;
            const busy = subject ? this.time - subject.movedAt < 0.9 : false;
            distance = busy ? 17 : 25;
            sway = Math.sin(this.time * 0.25) * 0.12;
        } else {
            if (
                this.focusId !== null &&
                (this.time > this.focusUntil || moving >= 3)
            ) {
                this.focusId = null;
            }

            subject =
                this.focusId !== null
                    ? (this.actors.get(this.focusId) ?? null)
                    : null;

            if (subject) {
                if (subject.hop) {
                    this.focusUntil = this.time + 1.4;
                }

                distance = 22;
                sway = Math.sin(this.time * 0.5) * 0.18;
            }
        }

        const celebrating = this.time < this.celebrateUntil;

        if (subject) {
            this.lookGoal.copy(subject.group.position);
            this.lookGoal.y = 0.9;

            if (celebrating && subject.target === this.layout.finish) {
                // La finish dăm camera puțin înapoi ca să se vadă artificiile.
                distance = this.followId !== null ? 30 : 34;
                this.lookGoal.y = 3.2;
                this.focusUntil = Math.max(
                    this.focusUntil,
                    this.celebrateUntil,
                );
            }
        } else {
            this.lookGoal.copy(this.center);
            distance *= 1 + Math.sin(this.time * 0.17) * 0.012;
        }

        this.eyeGoal
            .copy(this.lookGoal)
            .addScaledVector(this.overviewDirection(sway), distance);

        if (!this.cameraReady) {
            this.look.copy(this.lookGoal);
            this.camera.position.copy(this.eyeGoal);
            this.cameraReady = true;
        } else {
            this.look.lerp(this.lookGoal, damp(3.2, dt));
            this.camera.position.lerp(this.eyeGoal, damp(2.4, dt));
        }

        this.camera.lookAt(this.look);
    }

    /* ---------- Bucla de animație ---------- */

    private readonly onVisibility = (): void => {
        this.start();
    };

    private start(): void {
        const shouldRun = !this.disposed && this.visible && !document.hidden;

        if (shouldRun && !this.running) {
            this.running = true;
            this.last = performance.now();
            this.frame = requestAnimationFrame(this.tick);
        } else if (!shouldRun && this.running) {
            this.running = false;
            cancelAnimationFrame(this.frame);
        }
    }

    private readonly tick = (now: number): void => {
        if (!this.running) {
            return;
        }

        this.frame = requestAnimationFrame(this.tick);

        let busy = this.time < this.celebrateUntil;

        for (const actor of this.actors.values()) {
            if (actor.hop || actor.squash > 0 || actor.stone !== actor.target) {
                busy = true;
            }
        }

        // Pe telefon, când nu se mișcă nimic, desenăm la jumătate de framerate.
        if (!this.high && !busy) {
            this.skip = !this.skip;

            if (this.skip) {
                return;
            }
        }

        const step = Math.min((now - this.last) / 1000, 0.1);
        this.last = now;
        this.time += step;

        // Pași mici pentru animații stabile chiar la framerate scăzut.
        const substeps = step > 0.05 ? 2 : 1;

        for (let i = 0; i < substeps; i++) {
            for (const actor of this.actors.values()) {
                this.updateActor(actor, step / substeps);
            }
        }

        this.terrain.update(this.time);
        this.scenery.update(this.time, step);
        this.fireworks.update(step);
        this.dust.update(step);
        this.updateCamera(step);

        this.renderer.render(this.scene, this.camera);
    };
}
