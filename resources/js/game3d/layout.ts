import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp, lerp, smoothstep } from './batch';

/**
 * Geometria insulei: traseul șerpuit, pozițiile pietrelor, zonele tematice,
 * râul și funcția de înălțime a terenului. Totul este determinist.
 */

export const ZONE_NAMES = [
    'meadow',
    'forest',
    'river',
    'desert',
    'snow',
    'castle',
] as const;

export type ZoneName = (typeof ZONE_NAMES)[number];

/** Unde se termină fiecare zonă, ca fracțiune din lungimea traseului. */
const ZONE_ENDS = [0.214, 0.452, 0.643, 0.833, 0.965, 1.01];

/** Fracțiunea la care râul taie traseul (între două pietre). */
const RIVER_U = 0.643;

export const WATER_LEVEL = -0.45;
export const STONE_TOP = 0.3;

/** Punctele de control ale traseului (x, z). Camera privește dinspre +z. */
const CONTROL: [number, number][] = [
    [-27, 6],
    [-22, 11],
    [-15, 10],
    [-11, 3],
    [-14, -5],
    [-11, -11],
    [-4, -10],
    [0, -3],
    [-1, 5],
    [4, 11],
    [11, 10],
    [14, 3],
    [11, -4],
    [14, -10],
    [21, -11],
    [25, -5],
    [24, 3],
    [27, 9],
];

type Peak = { x: number; z: number; height: number; radius: number };

export type Nearest = {
    /** distanța până la traseu */
    d: number;
    /** poziția de-a lungul traseului, 0..1 */
    u: number;
};

export type Layout = ReturnType<typeof createLayout>;

export function createLayout(finish: number) {
    const curve = new CatmullRomCurve3(
        // Traseul e puțin mai îngust și mai adânc, ca insula să umple ecranul.
        CONTROL.map(([x, z]) => new Vector3(x * 0.94, 0, z * 1.3)),
        false,
        'catmullrom',
        0.5,
    );

    const SAMPLES = 420;
    const samples = curve.getSpacedPoints(SAMPLES);

    const pointAt = (u: number) => curve.getPointAt(clamp(u, 0, 1));
    const tangentAt = (u: number) =>
        curve
            .getTangentAt(clamp(u, 0, 1))
            .setY(0)
            .normalize();

    /** Normala la traseu în planul orizontal (spre „stânga” direcției de mers). */
    const normalAt = (u: number) => {
        const t = tangentAt(u);

        return new Vector3(t.z, 0, -t.x);
    };

    function nearest(x: number, z: number): Nearest {
        let best = Infinity;
        let index = 0;

        for (let i = 0; i <= SAMPLES; i++) {
            const dx = samples[i].x - x;
            const dz = samples[i].z - z;
            const dist = dx * dx + dz * dz;

            if (dist < best) {
                best = dist;
                index = i;
            }
        }

        return { d: Math.sqrt(best), u: index / SAMPLES };
    }

    /* ---------- Pietrele ---------- */

    const stones = Array.from({ length: finish + 1 }, (_, i) =>
        pointAt(i / finish).setY(STONE_TOP),
    );

    // START și FINISH sunt piețe mari: le împingem puțin în afară, ca să nu
    // acopere pietrele vecine.
    stones[0].addScaledVector(tangentAt(0), -1.7);
    stones[finish].addScaledVector(tangentAt(1), 1.7);

    /* ---------- Zonele ---------- */

    function zoneIndexAt(u: number): number {
        for (let i = 0; i < ZONE_ENDS.length; i++) {
            if (u < ZONE_ENDS[i]) {
                return i;
            }
        }

        return ZONE_ENDS.length - 1;
    }

    const zoneAt = (u: number): ZoneName => ZONE_NAMES[zoneIndexAt(u)];

    /** Zona unei pietre. */
    const zoneOfStone = (index: number): ZoneName => zoneAt(index / finish);

    /**
     * Cât de mult ține un punct de fiecare zonă (suma = 1), cu tranziții
     * line între zone. Folosit la culoarea terenului.
     */
    function zoneWeights(u: number): number[] {
        const weights = ZONE_NAMES.map(() => 0);
        const index = zoneIndexAt(u);
        const blend = 0.022;
        const start = index === 0 ? -1 : ZONE_ENDS[index - 1];
        const end = ZONE_ENDS[index];

        if (index > 0 && u - start < blend) {
            const t = 0.5 + (u - start) / (2 * blend);
            weights[index] = t;
            weights[index - 1] = 1 - t;
        } else if (index < ZONE_NAMES.length - 1 && end - u < blend) {
            const t = 0.5 + (end - u) / (2 * blend);
            weights[index] = t;
            weights[index + 1] = 1 - t;
        } else {
            weights[index] = 1;
        }

        return weights;
    }

    /* ---------- Râul ---------- */

    const crossing = pointAt(RIVER_U);
    const riverBase = crossing.x - 0.8 * Math.sin(crossing.z * 0.4);

    /** Coordonata x a râului la un z dat (râul curge pe direcția z). */
    const riverX = (z: number) => riverBase + 0.8 * Math.sin(z * 0.4);
    const riverDistance = (x: number, z: number) => Math.abs(x - riverX(z));

    const bridgeTangent = tangentAt(RIVER_U);
    const bridge = {
        position: new Vector3(crossing.x, 0, crossing.z),
        angle: Math.atan2(bridgeTangent.x, bridgeTangent.z),
    };

    /* ---------- Locuri lângă pietre ---------- */

    /**
     * Un loc lângă piatra `index`, la distanța `dist` de traseu. Alege partea
     * mai liberă a traseului (cea mai departe de alte bucle ale lui).
     */
    function spot(index: number, dist: number, along = 0, side = 0): Vector3 {
        const u = clamp(index / finish, 0, 1);
        const base = pointAt(u).add(tangentAt(u).multiplyScalar(along));
        const normal = normalAt(u);
        const candidates = (side === 0 ? [1, -1] : [side]).map((sign) =>
            base.clone().add(normal.clone().multiplyScalar(sign * dist)),
        );

        let best = candidates[0];
        let bestScore = -Infinity;

        for (const candidate of candidates) {
            const score =
                Math.min(nearest(candidate.x, candidate.z).d, 9) +
                Math.min(riverDistance(candidate.x, candidate.z), 3);

            if (score > bestScore) {
                bestScore = score;
                best = candidate;
            }
        }

        return best;
    }

    /* ---------- Relieful ---------- */

    const stoneAtFraction = (u: number) => Math.round(u * finish);

    // Munții din zona de zăpadă și stâncile din deșert.
    const peaks: Peak[] = [];
    const addPeak = (
        u: number,
        dist: number,
        height: number,
        radius: number,
        along = 0,
    ) => {
        const p = spot(stoneAtFraction(u), dist, along);
        peaks.push({ x: p.x, z: p.z, height, radius });
    };

    addPeak(0.86, 7.2, 8.5, 4.2);
    addPeak(0.9, 7.6, 10.5, 4.6, 2);
    addPeak(0.94, 7.0, 7.0, 3.6);
    addPeak(0.7, 7.0, 3.4, 3.0);
    addPeak(0.78, 7.4, 4.2, 3.2, 1);

    // Locuri speciale care trebuie să fie pe uscat, chiar dacă sunt mai departe de traseu.
    const finishStone = stones[finish];
    const castle = new Vector3(finishStone.x + 5.7, 0, finishStone.z - 5.7);
    const podium = new Vector3(finishStone.x - 6.7, 0, finishStone.z + 2.0);
    const plateaus = [
        { x: castle.x, z: castle.z, radius: 5.2 },
        { x: podium.x, z: podium.z, radius: 2.9 },
    ];

    const hills = (x: number, z: number) =>
        Math.sin(x * 0.35 + 1.3) * Math.cos(z * 0.31 + 0.7) * 0.5 +
        Math.sin(x * 0.13 - z * 0.21) * 0.5;

    /** Înălțimea terenului într-un punct. */
    function height(x: number, z: number, near: Nearest = nearest(x, z)) {
        const { u } = near;
        let d = near.d;

        for (const plateau of plateaus) {
            const inside = Math.hypot(x - plateau.x, z - plateau.z);
            d = Math.min(d, Math.max(inside - plateau.radius, 0) + 2.6);
        }

        const zone = zoneAt(u);
        const amplitude =
            zone === 'desert' ? 0.5 : zone === 'castle' ? 0.15 : 0.75;

        // Lângă traseu terenul e plat, ca pietrele să stea drept.
        const away = smoothstep(2.6, 6, d);
        let y = (hills(x, z) * 0.5 + 0.35) * amplitude * away;

        for (const peak of peaks) {
            const dist = Math.hypot(x - peak.x, z - peak.z);

            if (dist < peak.radius * 1.6) {
                const shape = Math.exp(-((dist / peak.radius) ** 2) * 2.2);
                y += peak.height * shape * smoothstep(2.4, 5, d);
            }
        }

        // Țărmul: terenul coboară sub apă departe de traseu.
        y = lerp(y, -3.2, smoothstep(7.4, 11.8, d));

        // Albia râului.
        const dr = riverDistance(x, z);

        if (dr < 2.6) {
            // Doar adâncim (în larg fundul e deja mai jos decât albia).
            y = Math.min(y, lerp(-1.4, y, smoothstep(1.0, 2.6, dr)));
        }

        return y;
    }

    /** Punct pe uscat? (nu în apă, nu pe plajă) */
    const isLand = (x: number, z: number) => height(x, z) > 0.02;

    // Limitele reale ale uscatului, pentru încadrarea camerei.
    const bounds = { minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 9 };

    for (let x = -60; x <= 60; x += 1.5) {
        for (let z = -40; z <= 40; z += 1.5) {
            if (height(x, z) > -0.3) {
                bounds.minX = Math.min(bounds.minX, x);
                bounds.maxX = Math.max(bounds.maxX, x);
                bounds.minZ = Math.min(bounds.minZ, z);
                bounds.maxZ = Math.max(bounds.maxZ, z);
            }
        }
    }

    return {
        finish,
        curve,
        samples,
        stones,
        pointAt,
        tangentAt,
        normalAt,
        nearest,
        zoneAt,
        zoneOfStone,
        zoneWeights,
        riverX,
        riverDistance,
        bridge,
        castle,
        podium,
        spot,
        height,
        isLand,
        peaks,
        bounds,
    };
}
