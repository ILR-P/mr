/**
 * Utilitare pentru tabla de joc.
 */

/** Culoarea textului (alb/negru) care se citește bine peste o culoare de fundal. */
export function contrastText(hex: string): string {
    const value = hex.replace('#', '');
    const r = parseInt(value.slice(0, 2), 16) / 255;
    const g = parseInt(value.slice(2, 4), 16) / 255;
    const b = parseInt(value.slice(4, 6), 16) / 255;
    const lin = (c: number) =>
        c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);

    return luminance > 0.45 ? '#111827' : '#ffffff';
}

/** Inițiala pionului: ignoră cuvântul „Echipa” de la început. */
export function pawnLabel(name: string): string {
    const cleaned = name.replace(/^echipa\s+/i, '').trim();

    return (cleaned || name).charAt(0).toUpperCase();
}

/** Numele pieselor 3D, pentru panoul de admin. */
export const PIECE_LABELS: Record<string, string> = {
    rocket: '🚀 Rachetă',
    duck: '🦆 Rățușcă',
    robot: '🤖 Robot',
    ufo: '🛸 OZN',
    sailboat: '⛵ Barcă',
    crown: '👑 Coroană',
    cat: '🐱 Pisică',
    dino: '🦖 Dinozaur',
    ghost: '👻 Fantomă',
    snowman: '⛄ Om de zăpadă',
    cactus: '🌵 Cactus',
    donut: '🍩 Gogoașă',
    mushroom: '🍄 Ciupercă',
    balloon: '🎈 Balon',
    car: '🚗 Mașinuță',
    penguin: '🐧 Pinguin',
};

/** Emoji-ul piesei (ca echipele să se recunoască ușor în clasament). */
export function pieceEmoji(piece: string | undefined): string | null {
    const label = piece ? PIECE_LABELS[piece] : undefined;

    return label ? label.split(' ')[0] : null;
}

/** Durată în format m:ss sau h:mm:ss. */
export function formatDuration(totalSeconds: number): string {
    const seconds = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = String(seconds % 60).padStart(2, '0');

    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Text scurt pentru o poziție de pe tablă. */
export function positionLabel(position: number, finish: number): string {
    if (position <= 0) {
        return 'START';
    }

    if (position >= finish) {
        return 'FINISH';
    }

    return `Pătrățelul ${position}`;
}

export function placeMedal(place: number | null): string {
    switch (place) {
        case 1:
            return '🥇';
        case 2:
            return '🥈';
        case 3:
            return '🥉';
        default:
            return '🏅';
    }
}

/** Trimite un POST JSON către API-ul tablei (rute fără sesiune/CSRF). */
export async function postJson<T>(
    url: string,
    body: Record<string, unknown> = {},
): Promise<T> {
    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
        },
        body: JSON.stringify(body),
        cache: 'no-store',
    });

    const data = (await response.json().catch(() => ({}))) as T & {
        message?: string;
    };

    if (!response.ok) {
        throw new Error(
            data.message ??
                (response.status === 404
                    ? 'Linkul echipei nu mai este valid.'
                    : response.status === 429
                      ? 'Prea multe apăsări. Așteaptă puțin.'
                      : 'Nu s-a putut trimite mutarea.'),
        );
    }

    return data;
}
