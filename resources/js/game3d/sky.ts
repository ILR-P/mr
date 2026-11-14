import { Color, Vector3 } from 'three';
import type { DirectionalLight, Fog, HemisphereLight, Scene } from 'three';
import { damp, lerp, smoothstep } from './batch';

/**
 * Cerul urmărește jocul: dimineață senină la început, iar pe măsură ce
 * echipele se apropie de finish lumina devine aurie, de apus.
 */

const DAY = {
    sky: new Color('#8fd6ff'),
    fog: new Color('#b4e4ff'),
    hemiSky: new Color('#e6f6ff'),
    hemiGround: new Color('#86b86a'),
    sun: new Color('#fff3d1'),
};

const EVENING = {
    sky: new Color('#ffb98a'),
    fog: new Color('#ffd3ad'),
    hemiSky: new Color('#ffe6cc'),
    hemiGround: new Color('#9c8a68'),
    sun: new Color('#ffb46e'),
};

export class Environment {
    /** 0 = zi, 1 = apus. */
    evening = 0;
    private target = 0;
    private readonly sky = new Color();
    private readonly sunDay: Vector3;
    private readonly sunEvening: Vector3;

    constructor(
        private readonly scene: Scene,
        private readonly fog: Fog,
        private readonly hemi: HemisphereLight,
        private readonly sun: DirectionalLight,
        center: Vector3,
    ) {
        this.sunDay = new Vector3(center.x - 34, 58, center.z + 26);
        this.sunEvening = new Vector3(center.x + 44, 30, center.z + 22);
        this.scene.background = this.sky;
        this.apply();
    }

    /** `progress` = cât de departe a ajuns liderul (0..1). */
    setProgress(progress: number, immediate = false): void {
        this.target = smoothstep(0.5, 1, progress);

        if (immediate) {
            this.evening = this.target;
            this.apply();
        }
    }

    update(dt: number): void {
        if (Math.abs(this.target - this.evening) < 0.0005) {
            return;
        }

        this.evening = lerp(this.evening, this.target, damp(0.5, dt));
        this.apply();
    }

    private apply(): void {
        const e = this.evening;

        this.sky.copy(DAY.sky).lerp(EVENING.sky, e);
        this.fog.color.copy(DAY.fog).lerp(EVENING.fog, e);
        this.hemi.color.copy(DAY.hemiSky).lerp(EVENING.hemiSky, e);
        this.hemi.groundColor.copy(DAY.hemiGround).lerp(EVENING.hemiGround, e);
        this.hemi.intensity = lerp(1.25, 1.1, e);
        this.sun.color.copy(DAY.sun).lerp(EVENING.sun, e);
        this.sun.intensity = lerp(2.3, 2.05, e);
        this.sun.position.lerpVectors(this.sunDay, this.sunEvening, e);
    }
}
