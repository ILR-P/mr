import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { state as stateRoute } from '@/routes/api';
import type { GameState, GameStateResponse } from '@/types/game';

/**
 * Sincronizarea tablei prin polling (hostingul cPanel nu permite WebSockets).
 *
 * - interoghează /api/stare la intervalul primit de la server (game.poll_ms);
 * - trimite versiunea curentă, iar serverul răspunde cu {unchanged: true}
 *   dacă nu s-a schimbat nimic (răspuns minuscul, nicio redesenare);
 * - se oprește cât timp tab-ul nu este vizibil și reîncepe imediat după.
 */
export function useGameState(initial: GameState) {
    const state = shallowRef<GameState>(initial);
    const online = ref(true);
    /** Cât timp e true, rezultatele polling-ului sunt ignorate (ex. o mutare în curs). */
    const paused = ref(false);

    let timer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;
    let stopped = false;

    function apply(next: GameState): void {
        state.value = next;
    }

    async function refresh(): Promise<void> {
        if (inFlight) {
            return;
        }

        inFlight = true;

        try {
            const url = `${stateRoute.url()}?v=${encodeURIComponent(state.value.version)}`;
            const response = await fetch(url, {
                headers: { Accept: 'application/json' },
                cache: 'no-store',
            });

            if (!response.ok) {
                online.value = false;

                return;
            }

            const data = (await response.json()) as GameStateResponse;
            online.value = true;

            if (!('unchanged' in data) && !paused.value) {
                state.value = data;
            }
        } catch {
            online.value = false;
        } finally {
            inFlight = false;
        }
    }

    function schedule(): void {
        clear();

        if (stopped || document.hidden) {
            return;
        }

        timer = setTimeout(
            async () => {
                await refresh();
                schedule();
            },
            Math.max(500, state.value.game.poll_ms),
        );
    }

    function clear(): void {
        if (timer !== null) {
            clearTimeout(timer);
            timer = null;
        }
    }

    function onVisibility(): void {
        if (document.hidden) {
            clear();
        } else {
            void refresh().then(schedule);
        }
    }

    onMounted(() => {
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('online', onVisibility);
        schedule();
    });

    onBeforeUnmount(() => {
        stopped = true;
        clear();
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('online', onVisibility);
    });

    return { state, online, paused, refresh, apply };
}
