import {
    CircleGeometry,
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
import { createAmbient } from './ambient';
import type { Ambient } from './ambient';
import { clamp, damp, lerp } from './batch';
import { CameraDirector } from './camera';
import type { CameraSubject, ViewPadding } from './camera';
import { Dust, Fireworks, Ripples, Sparkles } from './effects';
import { nameTag } from './labels';
import { createLayout, STONE_TOP } from './layout';
import type { Layout } from './layout';
import { createLeaderCrown, createPiece } from './pieces';
import { createScenery } from './scenery';
import type { Scenery } from './scenery';
import { Environment } from './sky';
import {
    createTerrain,
    FINISH_RADIUS,
    START_RADIUS,
    STONE_RADIUS,
} from './terrain';
import type { Terrain } from './terrain';

export type { ViewPadding } from './camera';

export type WorldTeam = {
    id: number;
    name: string;
    color: string;
    piece: string;
    position: number;
    place: number | null;
    /** locul în clasament (1 = primul) */
    rank: number;
};

/** Ce se întâmplă pe tablă, pentru sunete. */
export type WorldEvent =
    | { type: 'hop'; step: number }
    | { type: 'land' }
    | { type: 'finish' };

export type WorldOptions = {
    finish: number;
    quality: 'high' | 'low';
    /** Echipa acestui telefon (primește inel și camera o urmărește). */
    followId: number | null;
    /** Tur automat al camerei când nu se întâmplă nimic (ecranul mare). */
    tour?: boolean;
    onEvent?: (event: WorldEvent) => void;
};

type Hop = {
    from: Vector3;
    to: Vector3;
    t: number;
    duration: number;
    height: number;
    nextStone: number;
    last: boolean;
    /** câte piruete face piesa în aer */
    turns: number;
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
    /** umbră simplă sub piesă (doar pe calitate mică, fără umbre reale) */
    shadow: Mesh | null;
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
    hop: Hop | null;
    /** lungimea mutării curente, în pietre (negativ = înapoi) */
    steps: number;
    hopIndex: number;
    heading: Vector3;
    squash: number;
    yaw: number;
    spawn: number;
    /** intrarea în scenă: secunde până la cădere, apoi progresul căderii */
    dropDelay: number;
    drop: number;
    /** momentul ultimei mișcări (pentru cameră) */
    movedAt: number;
    phase: number;
    /** înălțimea modelului (pentru coroana liderului) */
    height: number;
    /** piesele rotunde se învârt încet pe loc */
    spins: boolean;
    spinAngle: number;
    trail: number;
};

const GOLDEN_ANGLE = 2.399963;
/** Piesele sunt mărite față de model, ca să se vadă bine de la distanță. */
const PIECE_SCALE = 1.45;
const SPINNING_PIECES = new Set(['ufo', 'donut', 'crown', 'balloon']);

function bounceOut(t: number): number {
    const n = 7.5625;
    const d = 2.75;

    if (t < 1 / d) {
        return n * t * t;
    }

    if (t < 2 / d) {
        return n * (t -= 1.5 / d) * t + 0.75;
    }

    if (t < 2.5 / d) {
        return n * (t -= 2.25 / d) * t + 0.9375;
    }

    return n * (t -= 2.625 / d) * t + 0.984375;
}

const easeInOut = (t: number) => t * t * (3 - 2 * t);

export class GameWorld {
    private readonly renderer: WebGLRenderer;
    private readonly scene = new Scene();
    private readonly camera = new PerspectiveCamera(36, 1, 1, 500);
    private readonly layout: Layout;
    private readonly terrain: Terrain;
    private readonly scenery: Scenery;
    private readonly ambient: Ambient;
    private readonly environment: Environment;
    private readonly director: CameraDirector;
    private readonly fireworks = new Fireworks();
    private readonly sparkles = new Sparkles();
    private readonly ripples = new Ripples();
    private readonly dust = new Dust();
    private readonly actors = new Map<number, Actor>();
    private readonly high: boolean;
    private readonly ringGeometry = new TorusGeometry(0.95, 0.07, 6, 28);
    private readonly shadowGeometry = new CircleGeometry(0.85, 20);
    private readonly shadowMaterial = new MeshBasicMaterial({
        color: '#0f172a',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
    });
    private readonly crown: Mesh;
    private readonly onEvent: (event: WorldEvent) => void;

    private readonly followId: number | null;
    private followMode: boolean;
    private tour: boolean;
    private focusId: number | null = null;
    private focusUntil = 0;
    private celebrateUntil = 0;
    private leaderId: number | null = null;
    private crownScale = 0;
    private finale = false;
    private nextFinaleShow = 0;
    private lastActivity = 0;

    private frame = 0;
    private last = 0;
    private time = 0;
    private running = false;
    private visible = true;
    private initialized = false;
    private skip = false;
    private disposed = false;

    constructor(canvas: HTMLCanvasElement, options: WorldOptions) {
        this.high = options.quality === 'high';
        this.followId = options.followId;
        this.followMode = options.followId !== null;
        this.tour = options.tour ?? options.followId === null;
        this.onEvent = options.onEvent ?? (() => {});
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

        const fog = new Fog('#b4e4ff', 120, 300);
        this.scene.fog = fog;

        const { bounds } = this.layout;
        const center = new Vector3(
            (bounds.minX + bounds.maxX) / 2,
            0,
            (bounds.minZ + bounds.maxZ) / 2,
        );

        const hemi = new HemisphereLight('#e6f6ff', '#86b86a', 1.25);
        const sun = new DirectionalLight('#fff3d1', 2.3);
        sun.target.position.copy(center);
        this.scene.add(hemi, sun, sun.target);

        if (this.high) {
            sun.castShadow = true;
            sun.shadow.mapSize.set(2048, 2048);
            sun.shadow.camera.left = -56;
            sun.shadow.camera.right = 56;
            sun.shadow.camera.top = 44;
            sun.shadow.camera.bottom = -44;
            sun.shadow.camera.near = 8;
            sun.shadow.camera.far = 170;
            sun.shadow.bias = -0.0006;
            sun.shadow.normalBias = 0.04;
        }

        this.environment = new Environment(this.scene, fog, hemi, sun, center);

        this.terrain = createTerrain(this.layout, this.high);
        this.scenery = createScenery(this.layout, this.high);
        this.ambient = createAmbient(
            this.layout,
            this.scenery.chimneys,
            this.scenery.lighthouseTop,
        );

        this.crown = createLeaderCrown();
        this.crown.visible = false;
        this.shadowGeometry.rotateX(-Math.PI / 2);

        this.scene.add(
            this.terrain.group,
            this.scenery.group,
            this.ambient.group,
            this.fireworks.object,
            this.sparkles.object,
            this.ripples.object,
            this.dust.object,
            this.crown,
        );

        const corners: Vector3[] = [];

        for (const x of [bounds.minX, bounds.maxX]) {
            for (const z of [bounds.minZ, bounds.maxZ]) {
                corners.push(new Vector3(x, 0, z), new Vector3(x, 4, z));
            }
        }

        this.director = new CameraDirector(this.camera, center, corners, {
            finish: this.layout.stones[options.finish],
            podium: this.layout.podium,
            pathPoint: (u) => this.layout.pointAt(u),
        });

        document.addEventListener('visibilitychange', this.onVisibility);
        this.start();
    }

    /* ---------- API public ---------- */

    setTeams(teams: WorldTeam[]): void {
        const { finish } = this.layout;
        const seen = new Set<number>();
        let furthest = 0;
        let leader: WorldTeam | null = null;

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

            if (actor.target !== position && !actor.hop) {
                actor.steps = position - actor.stone;
                actor.hopIndex = 0;
            }

            actor.target = position;
            actor.place = team.place;
            furthest = Math.max(furthest, position);

            // Liderul: locul 1 la finish, altfel cel mai avansat de pe traseu.
            if (
                position > 0 &&
                (leader === null ||
                    (team.place ?? 99) < (leader.place ?? 99) ||
                    (team.place === leader.place && team.rank < leader.rank))
            ) {
                leader = team;
            }
        }

        for (const actor of this.actors.values()) {
            if (!seen.has(actor.id)) {
                this.removeActor(actor);
            }
        }

        this.leaderId = leader?.id ?? null;
        let allFinished = this.actors.size > 0;

        for (const actor of this.actors.values()) {
            if (actor.target !== finish) {
                allFinished = false;
            }
        }

        this.finale = allFinished;
        this.environment.setProgress(furthest / finish, !this.initialized);
        this.assignHomes();

        if (!this.initialized) {
            // Prima afișare: piesele cad pe rând din cer, la locul lor.
            let index = 0;

            for (const actor of this.actors.values()) {
                actor.group.position.copy(actor.home);
                actor.scale = actor.homeScale;
                actor.dropDelay = 0.9 + index * 0.14;
                actor.drop = 0;
                index++;
            }

            this.initialized = true;
        }
    }

    /** Telefon: camera pe piesa echipei (true) sau pe toată insula (false). */
    setFollowMode(follow: boolean): void {
        this.followMode = follow && this.followId !== null;
    }

    setTour(enabled: boolean): void {
        this.tour = enabled;
    }

    resize(
        width: number,
        height: number,
        padding?: Partial<ViewPadding>,
    ): void {
        this.renderer.setSize(Math.max(1, width), Math.max(1, height), false);
        this.director.resize(width, height, {
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            ...padding,
        });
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
        this.ambient.dispose();
        this.fireworks.dispose();
        this.sparkles.dispose();
        this.ripples.dispose();
        this.dust.dispose();
        this.crown.geometry.dispose();
        this.ringGeometry.dispose();
        this.shadowGeometry.dispose();
        this.shadowMaterial.dispose();
        this.renderer.dispose();
    }

    /* ---------- Piese ---------- */

    private createActor(team: WorldTeam, stone: number): Actor {
        const { group: body, figure } = createPiece(team.piece, team.color);
        const outer = new Group();
        outer.add(body);
        figure.castShadow = this.high;
        figure.geometry.computeBoundingBox();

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

        let shadow: Mesh | null = null;

        if (!this.high) {
            shadow = new Mesh(this.shadowGeometry, this.shadowMaterial);
            this.scene.add(shadow);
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
            shadow,
            stone,
            target: stone,
            home: this.layout.stones[stone].clone(),
            homeScale: 1,
            tagLift: 0,
            crowd: 1,
            scale: 1,
            hop: null,
            steps: 0,
            hopIndex: 0,
            heading: new Vector3(0, 0, 1),
            squash: 0,
            yaw: 0,
            spawn: 0,
            dropDelay: 0,
            drop: 1,
            movedAt: -100,
            phase: (team.id * 1.37) % (Math.PI * 2),
            height: figure.geometry.boundingBox?.max.y ?? 1.8,
            spins: SPINNING_PIECES.has(team.piece),
            spinAngle: 0,
            trail: 0,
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

        if (actor.shadow) {
            this.scene.remove(actor.shadow);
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
        const forward = actor.steps > 0;
        const toFinish = last && nextStone === this.layout.finish;

        actor.hop = {
            from,
            to: to.clone(),
            t: 0,
            duration: toFinish ? duration * 1.5 : duration,
            height:
                0.8 +
                duration * 2.2 +
                Math.max(to.y - from.y, 0) * 0.5 +
                (toFinish ? 1.6 : 0),
            nextStone,
            last,
            // Piruetă la ultimul salt al unei mutări lungi; două la finish.
            turns:
                last && forward
                    ? toFinish
                        ? 2
                        : Math.abs(actor.steps) >= 3
                          ? 1
                          : 0
                    : 0,
        };

        if (distance > 0.05) {
            actor.heading.set(to.x - from.x, 0, to.z - from.z).normalize();
            actor.yaw = Math.atan2(actor.heading.x, actor.heading.z);
        }

        actor.hopIndex++;
        actor.movedAt = this.time;
        this.noticeMovement(actor);
        this.onEvent({ type: 'hop', step: actor.hopIndex });
    }

    private updateActor(actor: Actor, dt: number): void {
        const { stones, finish } = this.layout;
        const position = actor.group.position;
        let stretch = 1;
        let spin = 0;

        /* --- Intrarea în scenă: piesa cade din cer --- */
        if (actor.dropDelay > 0) {
            actor.dropDelay -= dt;
            actor.group.visible = false;

            if (actor.shadow) {
                actor.shadow.visible = false;
            }

            return;
        }

        actor.group.visible = true;

        if (actor.drop < 1) {
            actor.drop = Math.min(actor.drop + dt / 0.85, 1);
            position.copy(actor.home);
            position.y += (1 - bounceOut(actor.drop)) * 16;

            if (actor.drop >= 1) {
                actor.squash = 1;
                this.dust.puff(position, 1.2);
                this.ripples.spawn(position, actor.color);
                this.onEvent({ type: 'land' });
            }
        } else if (!actor.hop) {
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
            spin = easeInOut(t) * Math.PI * 2 * hop.turns;
            actor.movedAt = this.time;
            this.lastActivity = this.time;

            // Dâra de scântei în culoarea echipei.
            actor.trail += dt;
            const every = this.high ? 0.03 : 0.07;

            while (actor.trail > every) {
                actor.trail -= every;
                this.sparkles.emit(
                    position,
                    actor.color,
                    hop.turns > 0 ? 3 : 2,
                );
            }

            if (t >= 1) {
                actor.stone = hop.nextStone;
                actor.hop = null;
                actor.squash = 1;
                this.dust.puff(position, hop.last ? 1.4 : 0.8);

                if (hop.last) {
                    const mine = actor.id === this.followId;
                    const watched =
                        this.followId === null
                            ? this.focusId === actor.id
                            : mine;
                    this.ripples.spawn(position, actor.color);
                    this.onEvent({ type: 'land' });

                    if (actor.stone === finish && actor.target === finish) {
                        this.fireworks.celebrate(stones[finish], actor.color);
                        this.celebrateUntil = this.time + 5;
                        this.onEvent({ type: 'finish' });

                        if (watched) {
                            this.director.shake(0.28);
                        }
                    } else if (watched && Math.abs(actor.steps) >= 4) {
                        this.director.shake(0.12);
                    }

                    actor.steps = 0;
                    actor.hopIndex = 0;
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

        const idle = !actor.hop && actor.squash === 0 && actor.drop >= 1;
        actor.body.position.y = idle
            ? Math.sin(this.time * 2.2 + actor.phase) * 0.045 + 0.045
            : 0;
        actor.body.rotation.z = idle
            ? Math.sin(this.time * 1.3 + actor.phase) * 0.035
            : 0;

        // Piesele rotunde se învârt încet pe loc; piruetele se adaugă peste.
        if (actor.spins && idle) {
            actor.spinAngle += dt * 0.9;
        }

        actor.body.rotation.y = (actor.spins ? actor.spinAngle : 0) + spin;

        // Piesa se întoarce spre direcția de mers, apoi din nou spre cameră.
        const yawGoal = actor.hop ? actor.yaw : 0;
        let delta = yawGoal - actor.group.rotation.y;
        delta = Math.atan2(Math.sin(delta), Math.cos(delta));
        actor.group.rotation.y += delta * damp(actor.hop ? 14 : 5, dt);

        const isLeader = actor.id === this.leaderId;
        actor.tag.position.y = lerp(
            actor.tag.position.y,
            0.75 +
                2.15 * actor.scale * PIECE_SCALE +
                actor.tagLift +
                (isLeader ? 1.15 : 0),
            damp(8, dt),
        );

        // Pe pietrele aglomerate etichetele s-ar suprapune: rămâne doar a
        // echipei urmărite, a liderului și a celei care tocmai s-a mutat.
        const showTag =
            actor.crowd <= 3 ||
            actor.id === this.followId ||
            isLeader ||
            this.time - actor.movedAt < 6;
        const material = actor.tag.material;
        material.opacity = lerp(material.opacity, showTag ? 1 : 0, damp(6, dt));
        actor.tag.visible = material.opacity > 0.03;

        if (actor.ring) {
            const pulse = 1 + Math.sin(this.time * 4) * 0.08;
            actor.ring.scale.setScalar(actor.scale * pulse * PIECE_SCALE);
        }

        if (actor.shadow) {
            // Umbra rămâne pe sol și se micșorează când piesa e în aer.
            const ground = hop
                ? lerp(hop.from.y, hop.to.y, hop.t)
                : actor.home.y;
            const lift = Math.max(position.y - ground, 0);
            actor.shadow.visible = lift < 12;
            actor.shadow.position.set(position.x, ground + 0.03, position.z);
            actor.shadow.scale.setScalar(
                actor.scale * PIECE_SCALE * clamp(1 - lift * 0.12, 0.35, 1),
            );
        }
    }

    /** Coroana aurie zboară deasupra echipei de pe primul loc. */
    private updateCrown(dt: number): void {
        const leader =
            this.leaderId !== null ? this.actors.get(this.leaderId) : undefined;
        const shown = leader !== undefined && leader.drop >= 1;

        this.crownScale = lerp(this.crownScale, shown ? 1 : 0, damp(5, dt));
        this.crown.visible = this.crownScale > 0.02;

        if (!leader) {
            return;
        }

        const goal = leader.group.position;
        // Coroana stă pe capul piesei (eticheta liderului e ridicată mai sus).
        const height =
            leader.height * leader.scale * PIECE_SCALE +
            0.18 +
            Math.sin(this.time * 2.4) * 0.08;

        if (this.crownScale < 0.05) {
            this.crown.position.set(goal.x, goal.y + height, goal.z);
        } else {
            this.crown.position.x = lerp(
                this.crown.position.x,
                goal.x,
                damp(6, dt),
            );
            this.crown.position.z = lerp(
                this.crown.position.z,
                goal.z,
                damp(6, dt),
            );
            this.crown.position.y = lerp(
                this.crown.position.y,
                goal.y + height,
                damp(6, dt),
            );
        }

        this.crown.rotation.y = this.time * 1.2;
        this.crown.scale.setScalar(this.crownScale * 1.15 * leader.scale);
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

    private subject(actor: Actor | undefined): CameraSubject | null {
        if (!actor || actor.drop < 1) {
            return null;
        }

        return {
            position: actor.group.position,
            heading: actor.hop ? actor.heading : null,
            idleFor: this.time - actor.movedAt,
            atFinish: actor.target === this.layout.finish,
        };
    }

    private updateCamera(dt: number): void {
        let moving = 0;

        for (const actor of this.actors.values()) {
            if (actor.hop) {
                moving++;
            }
        }

        const celebrating = this.time < this.celebrateUntil;

        if (this.focusId !== null) {
            const focused = this.actors.get(this.focusId);

            if (focused?.hop) {
                this.focusUntil = this.time + 1.4;
            }

            if (celebrating && focused?.target === this.layout.finish) {
                // La finish camera rămâne până se termină artificiile.
                this.focusUntil = Math.max(
                    this.focusUntil,
                    this.celebrateUntil,
                );
            }

            if (this.time > this.focusUntil || moving >= 3) {
                this.focusId = null;
            }
        }

        this.director.update(dt, {
            time: this.time,
            follow:
                this.followId !== null
                    ? this.subject(this.actors.get(this.followId))
                    : null,
            followMode: this.followMode,
            focus:
                this.focusId !== null
                    ? this.subject(this.actors.get(this.focusId))
                    : null,
            leader:
                this.leaderId !== null
                    ? this.subject(this.actors.get(this.leaderId))
                    : null,
            celebrating,
            finale: this.finale,
            idleFor: this.time - this.lastActivity,
            tour: this.tour,
        });
    }

    /** Când toate echipele au terminat: artificii din când în când. */
    private updateFinale(): void {
        if (!this.finale || this.time < this.nextFinaleShow) {
            return;
        }

        const actors = Array.from(this.actors.values());
        const pick = actors[Math.floor(this.time * 7) % actors.length];
        this.fireworks.celebrate(
            this.layout.stones[this.layout.finish],
            pick.color,
        );
        this.nextFinaleShow = this.time + 3.6;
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

        let busy = this.time < this.celebrateUntil || this.finale;

        for (const actor of this.actors.values()) {
            if (
                actor.hop ||
                actor.squash > 0 ||
                actor.drop < 1 ||
                actor.stone !== actor.target
            ) {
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

        this.updateCrown(step);
        this.updateFinale();
        this.environment.update(step);
        this.terrain.update(this.time);
        this.scenery.update(this.time, step);
        this.ambient.update(this.time, this.environment.evening);
        this.fireworks.update(step);
        this.sparkles.update(step);
        this.ripples.update(step);
        this.dust.update(step);
        this.updateCamera(step);

        this.renderer.render(this.scene, this.camera);
    };
}
