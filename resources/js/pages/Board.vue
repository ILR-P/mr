<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import {
    useElementSize,
    useFullscreen,
    useLocalStorage,
    useMediaQuery,
    useNow,
} from '@vueuse/core';
import { computed, onMounted, ref, watch } from 'vue';
import GameWorld3D from '@/components/game/GameWorld3D.vue';
import Standings from '@/components/game/Standings.vue';
import { useGameSounds } from '@/composables/useGameSounds';
import { useGameState } from '@/composables/useGameState';
import { formatDuration, pieceEmoji, positionLabel } from '@/lib/game';
import type { GameMove, GameState } from '@/types/game';

const props = defineProps<{
    initialState: GameState;
}>();

const { state, online } = useGameState(props.initialState);

/**
 * În dezvoltare pagina e randată și pe server. Tot ce depinde de browser
 * (ora curentă, lățimea ecranului, localStorage) apare abia după montare,
 * ca HTML-ul de pe server să coincidă cu cel din browser.
 */
const mounted = ref(false);
onMounted(() => (mounted.value = true));
const game = computed(() => state.value.game);

const finishedCount = computed(
    () => state.value.teams.filter((team) => team.finished).length,
);

/* ---------- Cronometrul jocului ---------- */

const now = useNow({ interval: 1000 });

const elapsed = computed<number | null>(() => {
    if (!mounted.value || !game.value.started_at) {
        return null;
    }

    if (game.value.all_finished) {
        // Jocul s-a terminat: cronometrul rămâne la timpul ultimei echipe.
        return Math.max(
            0,
            ...state.value.teams.map((team) => team.finish_seconds ?? 0),
        );
    }

    return (
        (now.value.getTime() - new Date(game.value.started_at).getTime()) / 1000
    );
});

/* ---------- Ultimele mutări ---------- */

function describe(move: GameMove) {
    const delta = move.to - move.from;

    return {
        ...move,
        emoji: pieceEmoji(move.piece) ?? '●',
        delta: `${delta > 0 ? '+' : ''}${delta}`,
        forward: delta > 0,
        undo: move.source === 'undo',
        toLabel: positionLabel(move.to, state.value.finish),
    };
}

const activity = computed(() =>
    state.value.recent_moves.slice(0, 4).map(describe),
);

/* ---------- Anunț când se schimbă liderul ---------- */

const leader = computed(
    () => state.value.teams.find((team) => team.position > 0) ?? null,
);
const overtake = ref<{ text: string; color: string; key: number } | null>(null);
let overtakeTimer: ReturnType<typeof setTimeout> | null = null;

watch(
    () => leader.value?.id ?? null,
    (id, previous) => {
        const team = leader.value;

        // Doar depășirile adevărate: exista deja un lider și nu e la finish.
        if (!team || id === null || previous === null || team.finished) {
            return;
        }

        overtake.value = {
            text: `${pieceEmoji(team.piece) ?? ''} ${team.name} a trecut pe primul loc!`,
            color: team.color,
            key: Date.now(),
        };

        if (overtakeTimer) {
            clearTimeout(overtakeTimer);
        }

        overtakeTimer = setTimeout(() => (overtake.value = null), 4500);
    },
);

/* ---------- Butoane: ecran complet, sunet, tur automat ---------- */

const {
    isFullscreen,
    toggle: toggleFullscreen,
    isSupported: canFullscreen,
} = useFullscreen();
const sounds = useGameSounds();
const tour = useLocalStorage('tabla-tur', true);

// Pe ecran lat, clasamentul plutește peste lume; insula se încadrează în zona liberă.
const isWide = useMediaQuery('(min-width: 1024px)');
const wide = computed(() => mounted.value && isWide.value);
const panel = ref<HTMLElement | null>(null);
const { width: panelWidth } = useElementSize(panel);

const padding = computed(() =>
    wide.value ? { right: panelWidth.value + 32, top: 56 } : { top: 48 },
);
</script>

<template>
    <Head :title="game.title" />

    <div
        class="flex h-dvh w-full flex-col overflow-hidden bg-sky-300 text-white lg:block"
    >
        <div class="relative min-h-0 flex-1 lg:absolute lg:inset-0">
            <GameWorld3D
                :finish="state.finish"
                :teams="state.teams"
                :padding="padding"
                :tour="tour"
                quality="high"
                @event="sounds.play"
            />

            <header
                class="pointer-events-none absolute top-0 left-0 flex flex-wrap items-center gap-2 p-3 lg:gap-3 lg:p-5"
            >
                <h1
                    class="glass flex items-center gap-3 rounded-2xl px-4 py-2 text-2xl font-black tracking-tight lg:text-4xl"
                >
                    <span>🎲</span> {{ game.title }}
                </h1>
                <span
                    class="glass flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold"
                >
                    <span
                        class="size-2.5 rounded-full"
                        :class="
                            online ? 'animate-pulse bg-green-400' : 'bg-red-500'
                        "
                    />
                    {{ online ? 'Live' : 'Fără conexiune' }}
                </span>
                <span
                    v-if="elapsed !== null"
                    class="glass rounded-full px-3 py-1.5 text-sm font-black tabular-nums"
                >
                    ⏱ {{ formatDuration(elapsed) }}
                </span>
                <span
                    v-if="game.locked"
                    class="animate-pulse rounded-full bg-rose-500 px-3 py-1.5 text-sm font-black shadow-lg"
                >
                    ⏸ Pauză
                </span>
                <span
                    v-if="finishedCount > 0"
                    class="rounded-full bg-yellow-400 px-3 py-1.5 text-sm font-black text-slate-900 shadow-lg"
                >
                    🏁 {{ finishedCount }} / {{ state.teams.length }} au
                    terminat
                </span>
            </header>

            <!-- Anunțul organizatorului -->
            <Transition
                enter-from-class="opacity-0 -translate-y-6"
                enter-active-class="transition duration-500"
                leave-to-class="opacity-0 -translate-y-6"
                leave-active-class="transition duration-300"
            >
                <div
                    v-if="game.announcement"
                    :key="game.announcement.at"
                    class="pointer-events-none absolute inset-x-0 top-20 flex justify-center px-4 lg:top-24"
                    :style="
                        wide ? { paddingRight: `${panelWidth + 32}px` } : {}
                    "
                >
                    <p
                        class="max-w-3xl rounded-3xl bg-amber-400 px-6 py-3 text-center text-xl font-black text-slate-900 shadow-2xl ring-4 ring-white/60 lg:text-3xl"
                    >
                        📣 {{ game.announcement.text }}
                    </p>
                </div>
            </Transition>

            <!-- Schimbare de lider -->
            <Transition
                enter-from-class="opacity-0 scale-75"
                enter-active-class="transition duration-300"
                leave-to-class="opacity-0 scale-110"
                leave-active-class="transition duration-500"
            >
                <div
                    v-if="overtake"
                    :key="overtake.key"
                    class="pointer-events-none absolute inset-x-0 bottom-16 flex justify-center px-4"
                    :style="
                        wide ? { paddingRight: `${panelWidth + 32}px` } : {}
                    "
                >
                    <p
                        class="rounded-full px-6 py-3 text-center text-lg font-black text-white shadow-2xl ring-4 ring-white lg:text-2xl"
                        :style="{ background: overtake.color }"
                    >
                        <span class="drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">{{
                            overtake.text
                        }}</span>
                    </p>
                </div>
            </Transition>

            <!-- Butoane -->
            <div
                v-if="mounted"
                class="absolute bottom-3 left-3 flex gap-2 lg:bottom-5 lg:left-5"
            >
                <button
                    v-if="canFullscreen"
                    type="button"
                    class="glass control"
                    :title="
                        isFullscreen
                            ? 'Ieși din ecran complet'
                            : 'Ecran complet'
                    "
                    @click="toggleFullscreen"
                >
                    {{ isFullscreen ? '🗗' : '⛶' }}
                </button>
                <button
                    type="button"
                    class="glass control"
                    :title="
                        sounds.enabled.value
                            ? 'Oprește sunetul'
                            : 'Pornește sunetul'
                    "
                    @click="sounds.toggle"
                >
                    {{ sounds.enabled.value ? '🔊' : '🔇' }}
                </button>
                <button
                    type="button"
                    class="glass control"
                    :class="tour ? '' : 'opacity-50'"
                    :title="
                        tour
                            ? 'Oprește turul automat al camerei'
                            : 'Pornește turul automat al camerei'
                    "
                    @click="tour = !tour"
                >
                    🎬
                </button>
            </div>
        </div>

        <aside
            ref="panel"
            class="glass z-10 flex max-h-[42dvh] shrink-0 flex-col gap-3 overflow-y-auto p-4 lg:absolute lg:top-4 lg:right-4 lg:bottom-4 lg:max-h-none lg:w-[380px] lg:rounded-3xl"
        >
            <h2 class="text-xl font-black tracking-wide uppercase">
                🏆 Clasament
            </h2>
            <Standings :teams="state.teams" :finish="state.finish" dark />

            <div
                v-if="activity.length"
                class="mt-auto rounded-2xl bg-white/10 p-3"
            >
                <p
                    class="mb-2 text-xs font-bold tracking-wider uppercase opacity-70"
                >
                    Ultimele mutări
                </p>
                <TransitionGroup
                    tag="ul"
                    class="flex flex-col gap-1.5"
                    enter-from-class="opacity-0 -translate-x-4"
                    enter-active-class="transition duration-500"
                    move-class="transition duration-500"
                >
                    <li
                        v-for="(move, index) in activity"
                        :key="move.id"
                        class="flex items-center gap-2 text-sm"
                        :class="index === 0 ? 'font-bold' : 'opacity-70'"
                    >
                        <span
                            class="flex size-6 shrink-0 items-center justify-center rounded-full text-xs ring-2 ring-white/70"
                            :style="{ background: move.color }"
                            >{{ move.emoji }}</span
                        >
                        <span class="min-w-0 flex-1 truncate">{{
                            move.team
                        }}</span>
                        <span
                            class="shrink-0 rounded-md px-1.5 py-0.5 text-xs font-black tabular-nums"
                            :class="
                                move.undo
                                    ? 'bg-slate-500/60'
                                    : move.forward
                                      ? 'bg-emerald-500/80'
                                      : 'bg-rose-500/80'
                            "
                            >{{ move.undo ? '↶' : move.delta }}</span
                        >
                        <span
                            class="w-16 shrink-0 text-right text-xs tabular-nums"
                            >→
                            {{ move.toLabel.replace('Pătrățelul ', '') }}</span
                        >
                    </li>
                </TransitionGroup>
            </div>
        </aside>
    </div>
</template>

<style scoped>
.glass {
    background: rgba(15, 23, 42, 0.62);
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    box-shadow:
        0 10px 30px rgba(15, 23, 42, 0.25),
        inset 0 0 0 1px rgba(255, 255, 255, 0.14);
}

.control {
    display: flex;
    width: 2.75rem;
    height: 2.75rem;
    align-items: center;
    justify-content: center;
    border-radius: 9999px;
    font-size: 1.15rem;
    transition:
        transform 0.15s ease,
        opacity 0.2s ease;
}

.control:hover {
    transform: scale(1.1);
}
</style>
