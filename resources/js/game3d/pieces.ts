import { Color, Group } from 'three';
import type { Mesh } from 'three';
import { Batch, ball, box, cone, cyl, dome, torus } from './batch';

/**
 * Cele 16 piese. Fiecare e construită din forme simple, în culoarea echipei,
 * și stă pe un soclu rotund. Încap într-un cilindru cu raza ~0.6 și înălțimea ~2.
 */

type Builder = (b: Batch, c: string, light: string, dark: string) => void;

const WHITE = '#f8fafc';
const BLACK = '#1f2937';
const GREY = '#9ca3af';
const ORANGE = '#fb923c';
const YELLOW = '#fde047';
const BROWN = '#92633a';

const eyes = (
    b: Batch,
    y: number,
    z: number,
    spread = 0.14,
    size = 0.05,
): void => {
    b.add(ball(size, 6, 4), BLACK, { p: [-spread, y, z] });
    b.add(ball(size, 6, 4), BLACK, { p: [spread, y, z] });
};

const BUILDERS: Record<string, Builder> = {
    rocket: (b, c, light) => {
        b.add(cyl(0.26, 0.32, 0.95, 10), WHITE, { p: [0, 0.85, 0] });
        b.add(cone(0.26, 0.5, 10), c, { p: [0, 1.57, 0] });
        b.add(cyl(0.2, 0.3, 0.14, 10), GREY, { p: [0, 0.34, 0] });
        b.add(cone(0.17, 0.34, 8), ORANGE, {
            p: [0, 0.14, 0],
            r: [Math.PI, 0, 0],
        });

        for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2;
            b.add(box(0.07, 0.5, 0.34), c, {
                p: [Math.sin(a) * 0.36, 0.52, Math.cos(a) * 0.36],
                r: [0, a, 0],
            });
        }

        b.add(ball(0.12, 8, 6), light, { p: [0, 1.05, 0.24] });
        b.add(torus(0.13, 0.03, 5, 10), GREY, { p: [0, 1.05, 0.25] });
    },

    duck: (b, c, light) => {
        b.add(ball(0.46, 10, 7), c, { p: [0, 0.6, -0.05], s: [1, 0.85, 1.2] });
        b.add(ball(0.3, 10, 7), c, { p: [0, 1.2, 0.2] });
        b.add(cone(0.13, 0.3, 6), ORANGE, {
            p: [0, 1.15, 0.52],
            r: [Math.PI / 2, 0, 0],
            s: [1.3, 1, 0.6],
        });
        b.add(cone(0.2, 0.36, 5), light, {
            p: [0, 0.82, -0.62],
            r: [-Math.PI / 2.6, 0, 0],
        });
        b.add(ball(0.22, 6, 5), light, {
            p: [-0.4, 0.62, -0.05],
            s: [0.4, 0.8, 1.3],
        });
        b.add(ball(0.22, 6, 5), light, {
            p: [0.4, 0.62, -0.05],
            s: [0.4, 0.8, 1.3],
        });
        eyes(b, 1.28, 0.43, 0.13);
    },

    robot: (b, c, light, dark) => {
        b.add(box(0.7, 0.62, 0.48), c, { p: [0, 0.78, 0] });
        b.add(box(0.5, 0.42, 0.42), light, { p: [0, 1.36, 0] });
        b.add(box(0.36, 0.12, 0.04), BLACK, { p: [0, 1.4, 0.22] });
        b.add(ball(0.045, 6, 4), YELLOW, { p: [-0.09, 1.4, 0.24] });
        b.add(ball(0.045, 6, 4), YELLOW, { p: [0.09, 1.4, 0.24] });
        b.add(cyl(0.02, 0.02, 0.24, 5), GREY, { p: [0, 1.69, 0] });
        b.add(ball(0.07, 6, 5), '#ef4444', { p: [0, 1.84, 0] });
        b.add(box(0.14, 0.5, 0.16), dark, { p: [-0.46, 0.78, 0] });
        b.add(box(0.14, 0.5, 0.16), dark, { p: [0.46, 0.78, 0] });
        b.add(box(0.2, 0.34, 0.24), dark, { p: [-0.18, 0.3, 0] });
        b.add(box(0.2, 0.34, 0.24), dark, { p: [0.18, 0.3, 0] });
        b.add(box(0.3, 0.2, 0.04), WHITE, { p: [0, 0.82, 0.25] });
    },

    ufo: (b, c, light) => {
        b.add(cone(0.42, 0.75, 10), '#fef9c3', {
            p: [0, 0.5, 0],
        });
        b.add(cyl(0.3, 0.62, 0.16, 14), GREY, { p: [0, 1.02, 0] });
        b.add(cyl(0.62, 0.3, 0.14, 14), '#6b7280', { p: [0, 0.88, 0] });
        b.add(dome(0.32, 10, 5), c, { p: [0, 1.08, 0] });

        for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            b.add(ball(0.06, 6, 4), i % 2 ? YELLOW : light, {
                p: [Math.sin(a) * 0.55, 0.95, Math.cos(a) * 0.55],
            });
        }
    },

    sailboat: (b, c, light) => {
        b.add(cyl(0.46, 0.26, 0.3, 8), BROWN, {
            p: [0, 0.38, 0],
            s: [0.62, 1, 1.5],
        });
        b.add(box(0.5, 0.05, 1.2), '#b98350', { p: [0, 0.54, 0] });
        b.add(cyl(0.035, 0.035, 1.3, 6), '#e5e7eb', { p: [0, 1.15, 0] });
        b.add(cone(0.5, 1.05, 3), c, {
            p: [0, 1.15, 0.26],
            r: [0, Math.PI / 6, 0],
            s: [0.12, 1, 1],
        });
        b.add(cone(0.34, 0.75, 3), light, {
            p: [0, 1.0, -0.26],
            r: [0, -Math.PI / 6 + Math.PI, 0],
            s: [0.12, 1, 1],
        });
        b.add(box(0.03, 0.14, 0.22), '#ef4444', { p: [0, 1.82, -0.1] });
    },

    crown: (b, c, light) => {
        b.add(cyl(0.5, 0.42, 0.42, 12), c, { p: [0, 0.5, 0] });
        b.add(cyl(0.53, 0.53, 0.1, 12), YELLOW, { p: [0, 0.32, 0] });

        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const x = Math.sin(a) * 0.44;
            const z = Math.cos(a) * 0.44;
            b.add(cone(0.15, 0.5, 4), c, { p: [x, 0.94, z], r: [0, a, 0] });
            b.add(ball(0.08, 6, 5), YELLOW, { p: [x, 1.24, z] });
            b.add(ball(0.07, 6, 4), light, {
                p: [Math.sin(a + 0.52) * 0.5, 0.52, Math.cos(a + 0.52) * 0.5],
            });
        }

        b.add(dome(0.38, 10, 4), '#b91c1c', {
            p: [0, 0.68, 0],
            s: [1, 0.7, 1],
        });
    },

    cat: (b, c, light) => {
        b.add(ball(0.4, 9, 7), c, {
            p: [0, 0.58, -0.05],
            s: [0.95, 1.05, 1.1],
        });
        b.add(ball(0.34, 9, 7), c, { p: [0, 1.2, 0.08] });
        b.add(cone(0.13, 0.26, 4), c, { p: [-0.2, 1.54, 0.08] });
        b.add(cone(0.13, 0.26, 4), c, { p: [0.2, 1.54, 0.08] });
        b.add(ball(0.2, 7, 5), light, { p: [0, 0.56, 0.3], s: [1, 1.2, 0.5] });
        b.add(ball(0.06, 6, 4), '#f472b6', { p: [0, 1.15, 0.41] });
        eyes(b, 1.27, 0.36, 0.14, 0.055);
        b.add(cyl(0.06, 0.08, 0.7, 6), c, {
            p: [0.26, 0.72, -0.44],
            r: [0.5, 0, -0.35],
        });
        b.add(ball(0.1, 6, 5), light, { p: [0.4, 1.02, -0.6] });
    },

    dino: (b, c, light) => {
        b.add(ball(0.42, 9, 7), c, {
            p: [0, 0.62, -0.08],
            s: [0.85, 0.95, 1.3],
        });
        b.add(cyl(0.16, 0.24, 0.6, 7), c, {
            p: [0, 1.06, 0.3],
            r: [0.35, 0, 0],
        });
        b.add(ball(0.26, 8, 6), c, {
            p: [0, 1.42, 0.46],
            s: [0.9, 0.85, 1.25],
        });
        b.add(cone(0.24, 0.75, 6), c, {
            p: [0, 0.5, -0.82],
            r: [-Math.PI / 2 + 0.25, 0, 0],
        });

        for (let i = 0; i < 5; i++) {
            b.add(cone(0.09, 0.22, 4), light, {
                p: [0, 1.04 - Math.abs(i - 1.5) * 0.09, 0.2 - i * 0.2],
            });
        }

        b.add(cyl(0.1, 0.12, 0.34, 6), c, { p: [-0.22, 0.28, 0.14] });
        b.add(cyl(0.1, 0.12, 0.34, 6), c, { p: [0.22, 0.28, 0.14] });
        eyes(b, 1.5, 0.66, 0.15, 0.05);
        b.add(box(0.26, 0.04, 0.05), WHITE, { p: [0, 1.32, 0.76] });
    },

    ghost: (b, c, light) => {
        b.add(dome(0.44, 12, 6), light, { p: [0, 1.15, 0] });
        b.add(cyl(0.44, 0.5, 0.78, 12), light, { p: [0, 0.77, 0] });

        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            b.add(cone(0.17, 0.3, 5), light, {
                p: [Math.sin(a) * 0.34, 0.26, Math.cos(a) * 0.34],
                r: [Math.PI, 0, 0],
            });
        }

        eyes(b, 1.18, 0.38, 0.16, 0.085);
        b.add(ball(0.09, 6, 5), BLACK, {
            p: [0, 0.94, 0.44],
            s: [1, 1.5, 0.5],
        });
        b.add(torus(0.45, 0.06, 5, 14), c, {
            p: [0, 0.7, 0],
            r: [Math.PI / 2, 0, 0],
        });
        b.add(ball(0.12, 6, 5), c, { p: [0.5, 0.9, 0.1] });
        b.add(ball(0.12, 6, 5), c, { p: [-0.5, 0.9, 0.1] });
    },

    snowman: (b, c, _light, dark) => {
        b.add(ball(0.46, 10, 7), WHITE, { p: [0, 0.55, 0] });
        b.add(ball(0.34, 10, 7), WHITE, { p: [0, 1.12, 0] });
        b.add(ball(0.25, 10, 7), WHITE, { p: [0, 1.56, 0] });
        b.add(torus(0.27, 0.08, 5, 12), c, {
            p: [0, 1.34, 0],
            r: [Math.PI / 2, 0, 0],
        });
        b.add(box(0.12, 0.34, 0.08), c, { p: [0.16, 1.16, 0.26] });
        b.add(cyl(0.3, 0.3, 0.05, 10), dark, { p: [0, 1.77, 0] });
        b.add(cyl(0.19, 0.19, 0.28, 10), dark, { p: [0, 1.92, 0] });
        b.add(cone(0.05, 0.24, 6), ORANGE, {
            p: [0, 1.56, 0.33],
            r: [Math.PI / 2, 0, 0],
        });
        eyes(b, 1.63, 0.21, 0.09, 0.035);
        b.add(ball(0.045, 6, 4), BLACK, { p: [0, 1.18, 0.33] });
        b.add(ball(0.045, 6, 4), BLACK, { p: [0, 1.02, 0.33] });
    },

    cactus: (b, c, light) => {
        b.add(cyl(0.34, 0.26, 0.4, 10), c, { p: [0, 0.34, 0] });
        b.add(cyl(0.38, 0.38, 0.08, 10), light, { p: [0, 0.56, 0] });
        b.add(cyl(0.2, 0.22, 1.0, 8), '#3f9d5a', { p: [0, 1.08, 0] });
        b.add(dome(0.2, 8, 4), '#3f9d5a', { p: [0, 1.58, 0] });
        b.add(cyl(0.1, 0.1, 0.3, 6), '#3f9d5a', {
            p: [0.3, 1.0, 0],
            r: [0, 0, Math.PI / 2],
        });
        b.add(cyl(0.1, 0.1, 0.36, 6), '#3f9d5a', { p: [0.42, 1.2, 0] });
        b.add(cyl(0.1, 0.1, 0.3, 6), '#3f9d5a', {
            p: [-0.3, 1.2, 0],
            r: [0, 0, Math.PI / 2],
        });
        b.add(cyl(0.1, 0.1, 0.3, 6), '#3f9d5a', { p: [-0.42, 1.36, 0] });
        b.add(ball(0.13, 6, 5), c, { p: [0, 1.82, 0] });
        b.add(ball(0.08, 6, 4), YELLOW, { p: [0, 1.93, 0] });
        eyes(b, 1.3, 0.21, 0.09, 0.04);
    },

    donut: (b, c) => {
        b.add(torus(0.42, 0.21, 8, 16), '#e0a76a', {
            p: [0, 0.9, 0],
            r: [0, 0, 0],
        });
        b.add(torus(0.42, 0.17, 8, 16), c, { p: [0, 0.9, 0.09] });

        const sprinkles = [WHITE, YELLOW, '#38bdf8', '#f472b6', '#a3e635'];

        for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2;
            b.add(box(0.035, 0.12, 0.035), sprinkles[i % sprinkles.length], {
                p: [Math.sin(a) * 0.42, 0.9 + Math.cos(a) * 0.42, 0.27],
                r: [0, 0, a * 2.3],
            });
        }
    },

    mushroom: (b, c) => {
        b.add(cyl(0.2, 0.28, 0.72, 9), '#fdf6e3', { p: [0, 0.56, 0] });
        b.add(dome(0.6, 12, 5), c, { p: [0, 0.86, 0], s: [1, 0.85, 1] });
        b.add(cyl(0.6, 0.5, 0.08, 12), '#fdf6e3', { p: [0, 0.84, 0] });

        const spots: [number, number, number][] = [
            [0, 1.36, 0],
            [0.34, 1.16, 0.22],
            [-0.3, 1.18, 0.26],
            [0.1, 1.14, -0.42],
            [-0.36, 1.1, -0.24],
            [0.44, 1.02, -0.18],
        ];

        for (const p of spots) {
            b.add(ball(0.1, 6, 4), WHITE, { p, s: [1, 0.5, 1] });
        }

        eyes(b, 0.62, 0.23, 0.09, 0.04);
    },

    balloon: (b, c, light) => {
        b.add(ball(0.5, 10, 8), c, { p: [0, 1.38, 0], s: [1, 1.12, 1] });

        for (let i = 0; i < 4; i++) {
            b.add(ball(0.505, 4, 8), light, {
                p: [0, 1.38, 0],
                r: [0, (i / 4) * Math.PI * 2, 0],
                s: [0.32, 1.125, 1.005],
            });
        }

        b.add(cone(0.2, 0.3, 8), c, { p: [0, 0.8, 0], r: [Math.PI, 0, 0] });
        b.add(box(0.3, 0.24, 0.3), BROWN, { p: [0, 0.38, 0] });

        for (const [x, z] of [
            [-0.13, -0.13],
            [0.13, -0.13],
            [-0.13, 0.13],
            [0.13, 0.13],
        ]) {
            b.add(cyl(0.012, 0.012, 0.3, 4), BLACK, { p: [x, 0.62, z] });
        }
    },

    car: (b, c, light) => {
        b.add(box(0.62, 0.28, 1.2), c, { p: [0, 0.5, 0] });
        b.add(box(0.52, 0.28, 0.6), light, { p: [0, 0.78, -0.08] });
        b.add(box(0.46, 0.2, 0.02), '#bae6fd', { p: [0, 0.78, 0.225] });
        b.add(box(0.46, 0.2, 0.02), '#bae6fd', { p: [0, 0.78, -0.385] });

        for (const [x, z] of [
            [-0.33, 0.38],
            [0.33, 0.38],
            [-0.33, -0.38],
            [0.33, -0.38],
        ]) {
            b.add(cyl(0.17, 0.17, 0.12, 10), BLACK, {
                p: [x, 0.34, z],
                r: [0, 0, Math.PI / 2],
            });
            b.add(cyl(0.08, 0.08, 0.13, 8), GREY, {
                p: [x, 0.34, z],
                r: [0, 0, Math.PI / 2],
            });
        }

        b.add(ball(0.06, 6, 4), YELLOW, { p: [-0.2, 0.52, 0.6] });
        b.add(ball(0.06, 6, 4), YELLOW, { p: [0.2, 0.52, 0.6] });
        b.add(box(0.5, 0.06, 0.06), GREY, { p: [0, 0.4, 0.62] });
    },

    penguin: (b, c) => {
        b.add(ball(0.42, 10, 8), BLACK, { p: [0, 0.78, 0], s: [1, 1.3, 0.95] });
        b.add(ball(0.33, 9, 7), WHITE, {
            p: [0, 0.72, 0.16],
            s: [0.95, 1.25, 0.8],
        });
        b.add(ball(0.28, 9, 7), BLACK, { p: [0, 1.44, 0] });
        b.add(ball(0.2, 8, 6), WHITE, { p: [0, 1.4, 0.13], s: [1, 0.9, 0.7] });
        b.add(cone(0.08, 0.2, 5), ORANGE, {
            p: [0, 1.38, 0.32],
            r: [Math.PI / 2, 0, 0],
        });
        eyes(b, 1.47, 0.24, 0.1, 0.04);
        b.add(torus(0.3, 0.075, 5, 12), c, {
            p: [0, 1.22, 0],
            r: [Math.PI / 2, 0, 0],
        });
        b.add(box(0.12, 0.3, 0.07), c, { p: [0.17, 1.06, 0.3] });
        b.add(ball(0.14, 6, 5), BLACK, {
            p: [-0.44, 0.84, 0],
            s: [0.4, 1.7, 0.9],
        });
        b.add(ball(0.14, 6, 5), BLACK, {
            p: [0.44, 0.84, 0],
            s: [0.4, 1.7, 0.9],
        });
        b.add(ball(0.13, 6, 4), ORANGE, {
            p: [-0.16, 0.26, 0.16],
            s: [1, 0.4, 1.5],
        });
        b.add(ball(0.13, 6, 4), ORANGE, {
            p: [0.16, 0.26, 0.16],
            s: [1, 0.4, 1.5],
        });
    },
};

export const PIECE_KEYS = Object.keys(BUILDERS);

/** Coroana aurie care plutește deasupra echipei de pe primul loc. */
export function createLeaderCrown(): Mesh {
    const gold = '#fbbf24';
    const batch = new Batch();
    batch.add(cyl(0.42, 0.36, 0.3, 12), gold, { p: [0, 0.15, 0] });
    batch.add(cyl(0.45, 0.45, 0.08, 12), '#f59e0b', { p: [0, 0.04, 0] });

    for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const x = Math.sin(a) * 0.36;
        const z = Math.cos(a) * 0.36;
        batch.add(cone(0.13, 0.38, 4), gold, { p: [x, 0.46, z], r: [0, a, 0] });
        batch.add(ball(0.07, 6, 5), i % 2 ? '#ef4444' : '#38bdf8', {
            p: [x, 0.68, z],
        });
    }

    return batch.build(false);
}

/**
 * Construiește piesa unei echipe. Grupul întors are originea la baza soclului;
 * `figure` e partea care se turtește/întinde în animații.
 */
export function createPiece(
    piece: string,
    color: string,
): { group: Group; figure: Mesh } {
    const base = new Color(color);
    const light = `#${base.clone().lerp(new Color('#ffffff'), 0.55).getHexString()}`;
    const dark = `#${base.clone().lerp(new Color('#000000'), 0.4).getHexString()}`;

    const batch = new Batch();

    // Soclul în culoarea echipei, cu margine albă.
    batch.add(cyl(0.66, 0.72, 0.1, 18), WHITE, { p: [0, 0.05, 0] });
    batch.add(cyl(0.58, 0.62, 0.16, 18), color, { p: [0, 0.11, 0] });

    const build = BUILDERS[piece] ?? BUILDERS.rocket;
    build(batch, color, light, dark);

    const figure = batch.build();
    const group = new Group();
    group.add(figure);

    return { group, figure };
}
