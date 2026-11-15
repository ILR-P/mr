import { Vector3 } from 'three';
import type { PerspectiveCamera } from 'three';
import { clamp, damp } from './batch';

/**
 * Regizorul camerei. În fiecare cadru alege un „plan” (țintă, distanță,
 * unghiuri) în funcție de ce se întâmplă pe tablă, iar camera alunecă lin
 * spre el:
 *   - intrare: camera coboară spre insulă la pornire;
 *   - ansamblu: toată insula, cu un balans ușor;
 *   - urmărire: aproape de piesa care se mișcă, puțin înaintea ei;
 *   - finish: plan jos, rotit în jurul castelului, cât țin artificiile;
 *   - final: orbită în jurul podiumului când toate echipele au terminat;
 *   - tur: când nu se întâmplă nimic, camera vizitează liderul și traseul.
 */

export type ViewPadding = {
    top: number;
    right: number;
    bottom: number;
    left: number;
};

export type CameraSubject = {
    position: Vector3;
    /** direcția de mers (normalizată) sau null dacă stă pe loc */
    heading: Vector3 | null;
    /** de cât timp nu s-a mai mișcat, în secunde */
    idleFor: number;
    atFinish: boolean;
};

export type CameraContext = {
    time: number;
    /** telefon: piesa echipei (camera stă pe ea cât timp `followMode` e activ) */
    follow: CameraSubject | null;
    followMode: boolean;
    /** ecran mare: piesa care se mișcă acum */
    focus: CameraSubject | null;
    leader: CameraSubject | null;
    /** artificii în curs */
    celebrating: boolean;
    /** toate echipele au terminat */
    finale: boolean;
    /** secunde de la ultima mișcare de pe tablă */
    idleFor: number;
    tour: boolean;
};

type Shot = {
    target: Vector3;
    distance: number;
    elevation: number;
    azimuth: number;
    /** cât de repede ajunge camera la acest plan */
    pace: number;
};

const DEG = Math.PI / 180;
const OVERVIEW_ELEVATION = 52 * DEG;
const TOUR_AFTER = 18;

export class CameraDirector {
    private width = 1;
    private height = 1;
    private padding: ViewPadding = { top: 0, right: 0, bottom: 0, left: 0 };
    private overviewDistance = 90;

    private readonly look = new Vector3();
    private readonly eye = new Vector3();
    private readonly shot: Shot;
    private ready = false;
    private shakeAmount = 0;
    private celebrateStart = -1;
    private finaleStart = -1;
    private readonly scratch = new Vector3();

    constructor(
        private readonly camera: PerspectiveCamera,
        private readonly center: Vector3,
        private readonly corners: Vector3[],
        private readonly scene: {
            finish: Vector3;
            podium: Vector3;
            pathPoint: (u: number) => Vector3;
        },
    ) {
        this.shot = {
            target: center.clone(),
            distance: 90,
            elevation: OVERVIEW_ELEVATION,
            azimuth: 0,
            pace: 1,
        };
    }

    resize(width: number, height: number, padding: ViewPadding): void {
        this.width = Math.max(1, width);
        this.height = Math.max(1, height);
        this.padding = padding;

        this.camera.aspect = this.width / this.height;
        this.camera.clearViewOffset();
        this.camera.updateProjectionMatrix();
        this.fitOverview();

        // Mutăm centrul imaginii în zona liberă (fără panourile suprapuse).
        const { top, right, bottom, left } = padding;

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

    /** O zguduitură scurtă (aterizări mari, finish). */
    shake(amount: number): void {
        this.shakeAmount = Math.max(this.shakeAmount, amount);
    }

    update(dt: number, context: CameraContext): void {
        this.chooseShot(context);

        const { target, distance, elevation, azimuth, pace } = this.shot;
        const goal = this.scratch
            .copy(target)
            .addScaledVector(direction(azimuth, elevation), distance);

        if (!this.ready) {
            // Intrarea: pornim de sus și din lateral, apoi coborâm spre insulă.
            this.look.copy(this.center).setY(6);
            this.eye
                .copy(this.center)
                .addScaledVector(
                    direction(-1.15, 24 * DEG),
                    this.overviewDistance * 1.55,
                );
            this.ready = true;
        }

        // În primele secunde mișcarea e lentă, ca un plan de deschidere.
        const intro = clamp(context.time / 3.2, 0, 1);
        const speed = pace * (0.35 + 0.65 * intro * intro);

        this.look.lerp(target, damp(3.2 * speed, dt));
        this.eye.lerp(goal, damp(2.4 * speed, dt));
        this.camera.position.copy(this.eye);

        if (this.shakeAmount > 0.001) {
            const t = context.time * 47;
            this.camera.position.x += Math.sin(t) * this.shakeAmount;
            this.camera.position.y += Math.cos(t * 1.3) * this.shakeAmount;
            this.shakeAmount *= Math.exp(-7 * dt);
        }

        this.camera.lookAt(this.look);
    }

    private chooseShot(context: CameraContext): void {
        const { time } = context;
        const shot = this.shot;
        shot.pace = 1;

        this.celebrateStart = context.celebrating
            ? this.celebrateStart < 0
                ? time
                : this.celebrateStart
            : -1;
        this.finaleStart = context.finale
            ? this.finaleStart < 0
                ? time
                : this.finaleStart
            : -1;

        /* --- Telefon: camera stă pe piesa echipei --- */
        if (context.followMode && context.follow) {
            const subject = context.follow;
            const busy = subject.idleFor < 0.9;
            this.aimAt(subject, 1.4);

            if (context.celebrating && subject.atFinish) {
                shot.target.y = 2.6;
                shot.distance = 30;
                shot.elevation = 32 * DEG;
                shot.azimuth = swing(time - this.celebrateStart, 0.55, 0.6);
            } else {
                shot.distance = busy ? 17 : 25;
                shot.elevation = (busy ? 42 : 50) * DEG;
                shot.azimuth =
                    Math.sin(time * 0.25) * 0.12 +
                    (busy ? Math.sin(time * 0.8) * 0.22 : 0);
            }

            return;
        }

        /* --- Finalul jocului: orbită în jurul podiumului --- */
        if (context.finale && !context.focus) {
            shot.target.copy(this.scene.podium).setY(1.8);
            shot.distance = 27;
            shot.elevation = 30 * DEG;
            shot.azimuth = swing(time - this.finaleStart, 0.28, 0.85);
            shot.pace = 0.6;

            return;
        }

        /* --- Ecran mare: piesa care se mișcă --- */
        if (context.focus) {
            const subject = context.focus;

            if (context.celebrating && subject.atFinish) {
                // Plan jos, rotit în jurul castelului, ca să se vadă artificiile.
                shot.target
                    .copy(this.scene.finish)
                    .lerp(this.scene.podium, 0.35)
                    .setY(2.8);
                shot.distance = 32;
                shot.elevation = 27 * DEG;
                shot.azimuth = swing(time - this.celebrateStart, 0.5, 0.65);
                shot.pace = 0.8;
            } else {
                this.aimAt(subject, 1.7);
                shot.distance = 21;
                shot.elevation = 40 * DEG;
                shot.azimuth = Math.sin(time * 0.45) * 0.35;
            }

            return;
        }

        /* --- Nimic nu se mișcă: tur automat --- */
        if (context.tour && context.idleFor > TOUR_AFTER) {
            const t = (context.idleFor - TOUR_AFTER) % 46;
            shot.pace = 0.45;

            if (t >= 14 && t < 23 && context.leader) {
                // Prim-plan pe lider.
                shot.target.copy(context.leader.position).setY(1.1);
                shot.distance = 19;
                shot.elevation = 34 * DEG;
                shot.azimuth = (t - 14) * 0.22 - 1.0;

                return;
            }

            if (t >= 29) {
                // Zbor de-a lungul traseului, de la START la FINISH.
                const u = (t - 29) / 17;
                shot.target.copy(this.scene.pathPoint(u)).setY(0.8);
                shot.distance = 30;
                shot.elevation = 38 * DEG;
                shot.azimuth = Math.sin(u * Math.PI * 2) * 0.5;

                return;
            }
        }

        /* --- Vedere de ansamblu --- */
        shot.target.copy(this.center);
        shot.distance =
            this.overviewDistance * (1 + Math.sin(time * 0.17) * 0.012);
        shot.elevation = OVERVIEW_ELEVATION;
        shot.azimuth = Math.sin(time * 0.11) * 0.09;
    }

    /** Țintește o piesă, puțin înaintea ei pe direcția de mers. */
    private aimAt(subject: CameraSubject, lead: number): void {
        this.shot.target.copy(subject.position);
        this.shot.target.y = 0.9;

        if (subject.heading) {
            this.shot.target.addScaledVector(subject.heading, lead);
        }
    }

    /** Găsește distanța de la care toată insula încape în ecran. */
    private fitOverview(): void {
        const { top, right, bottom, left } = this.padding;
        const limitX = ((this.width - left - right) / this.width) * 0.97;
        const limitY = ((this.height - top - bottom) / this.height) * 0.96;
        const along = direction(0, OVERVIEW_ELEVATION);
        const probe = new Vector3();
        const savedPosition = this.camera.position.clone();
        const savedRotation = this.camera.quaternion.clone();
        let low = 30;
        let high = 320;

        for (let i = 0; i < 22; i++) {
            const distance = (low + high) / 2;
            this.camera.position
                .copy(this.center)
                .addScaledVector(along, distance);
            this.camera.lookAt(this.center);
            this.camera.updateMatrixWorld();

            const fits = this.corners.every((corner) => {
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
        this.camera.position.copy(savedPosition);
        this.camera.quaternion.copy(savedRotation);
    }
}

/**
 * Balans stânga–dreapta în jurul țintei: pornește din stânga și oscilează
 * cu amplitudinea dată (radiani), fără să treacă prin spatele insulei.
 */
function swing(elapsed: number, speed: number, amplitude: number): number {
    return -Math.cos(elapsed * speed) * amplitude;
}

const directionScratch = new Vector3();

/** Direcția de la țintă spre cameră, pentru un azimut și o elevație date. */
function direction(azimuth: number, elevation: number): Vector3 {
    return directionScratch.set(
        Math.sin(azimuth) * Math.cos(elevation),
        Math.sin(elevation),
        Math.cos(azimuth) * Math.cos(elevation),
    );
}
