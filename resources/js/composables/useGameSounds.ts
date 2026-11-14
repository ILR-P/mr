import { ref } from 'vue';
import type { WorldEvent } from '@/game3d/world';

/**
 * Efecte sonore sintetizate (fără fișiere audio): un „blip” la fiecare salt,
 * o bufnitură la aterizare și o fanfară la finish. Sunt oprite implicit;
 * browserul permite sunetul doar după ce utilizatorul apasă un buton.
 */

const STORAGE_KEY = 'tabla-sunet';

type AudioContextConstructor = typeof AudioContext;

export function useGameSounds() {
    const enabled = ref(false);
    let context: AudioContext | null = null;

    try {
        enabled.value = localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
        // fără localStorage rămâne oprit
    }

    function audio(): AudioContext | null {
        if (context) {
            return context;
        }

        const Constructor: AudioContextConstructor | undefined =
            window.AudioContext ??
            (
                window as unknown as {
                    webkitAudioContext?: AudioContextConstructor;
                }
            ).webkitAudioContext;

        if (!Constructor) {
            return null;
        }

        context = new Constructor();

        return context;
    }

    function tone(
        frequency: number,
        duration: number,
        type: OscillatorType,
        volume: number,
        delay = 0,
        slideTo?: number,
    ): void {
        const ctx = audio();

        if (!ctx) {
            return;
        }

        const start = ctx.currentTime + delay;
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();

        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, start);

        if (slideTo) {
            oscillator.frequency.exponentialRampToValueAtTime(
                slideTo,
                start + duration,
            );
        }

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

        oscillator.connect(gain).connect(ctx.destination);
        oscillator.start(start);
        oscillator.stop(start + duration + 0.02);
    }

    function play(event: WorldEvent): void {
        if (!enabled.value) {
            return;
        }

        switch (event.type) {
            case 'hop':
                // Fiecare salt urcă puțin în ton, ca o scară.
                tone(
                    440 * 2 ** (Math.min(event.step, 14) / 12),
                    0.09,
                    'triangle',
                    0.12,
                );
                break;
            case 'land':
                tone(190, 0.16, 'sine', 0.22, 0, 70);
                break;
            case 'finish':
                [523, 659, 784, 1047, 784, 1047].forEach((note, i) => {
                    tone(note, i === 5 ? 0.5 : 0.16, 'square', 0.1, i * 0.13);
                });
                break;
        }
    }

    function toggle(): void {
        enabled.value = !enabled.value;

        try {
            localStorage.setItem(STORAGE_KEY, enabled.value ? '1' : '0');
        } catch {
            // nu e grav
        }

        if (enabled.value) {
            // Pornirea contextului trebuie să vină dintr-un gest al utilizatorului.
            void audio()?.resume();
            tone(660, 0.12, 'triangle', 0.12);
        }
    }

    return { enabled, play, toggle };
}
