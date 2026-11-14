<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import { useElementSize, useMediaQuery } from '@vueuse/core';
import { computed, ref } from 'vue';
import GameWorld3D from '@/components/game/GameWorld3D.vue';
import Standings from '@/components/game/Standings.vue';
import { useGameState } from '@/composables/useGameState';
import { positionLabel } from '@/lib/game';
import type { GameState } from '@/types/game';

const props = defineProps<{
    initialState: GameState;
}>();

const { state, online } = useGameState(props.initialState);

const finishedCount = computed(
    () => state.value.teams.filter((team) => team.finished).length,
);

const lastMove = computed(() => {
    const move = state.value.last_move;

    if (!move) {
        return null;
    }

    const verb =
        move.source === 'undo'
            ? 'a anulat o mutare'
            : move.to > move.from
              ? 'a avansat'
              : 'a dat înapoi';

    return {
        ...move,
        verb,
        fromLabel: positionLabel(move.from, state.value.finish),
        toLabel: positionLabel(move.to, state.value.finish),
    };
});

// Pe ecran lat, clasamentul plutește peste lume; insula se încadrează în zona liberă.
const wide = useMediaQuery('(min-width: 1024px)');
const panel = ref<HTMLElement | null>(null);
const { width: panelWidth } = useElementSize(panel);

const padding = computed(() =>
    wide.value ? { right: panelWidth.value + 32, top: 56 } : { top: 48 },
);
</script>

<template>
    <Head title="Tabla mare" />

    <div
        class="flex h-dvh w-full flex-col overflow-hidden bg-sky-300 text-white lg:block"
    >
        <div class="relative min-h-0 flex-1 lg:absolute lg:inset-0">
            <GameWorld3D
                :finish="state.finish"
                :teams="state.teams"
                :padding="padding"
                quality="high"
            />

            <header
                class="pointer-events-none absolute top-0 left-0 flex flex-wrap items-center gap-3 p-3 lg:p-5"
            >
                <h1
                    class="glass flex items-center gap-3 rounded-2xl px-4 py-2 text-2xl font-black tracking-tight lg:text-4xl"
                >
                    <span>🎲</span> Tabla de joc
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
                    v-if="finishedCount > 0"
                    class="rounded-full bg-yellow-400 px-3 py-1.5 text-sm font-black text-slate-900 shadow-lg"
                >
                    🏁 {{ finishedCount }} / {{ state.teams.length }} au
                    terminat
                </span>
            </header>
        </div>

        <aside
            ref="panel"
            class="glass z-10 flex max-h-[42dvh] shrink-0 flex-col gap-3 overflow-y-auto p-4 lg:absolute lg:top-4 lg:right-4 lg:bottom-4 lg:max-h-none lg:w-[380px] lg:rounded-3xl"
        >
            <h2 class="text-xl font-black tracking-wide uppercase">
                🏆 Clasament
            </h2>
            <Standings :teams="state.teams" :finish="state.finish" dark />

            <Transition
                enter-from-class="opacity-0 -translate-y-2"
                enter-active-class="transition duration-500"
                mode="out-in"
            >
                <div
                    v-if="lastMove"
                    :key="lastMove.id"
                    class="mt-auto rounded-2xl bg-white/10 p-3"
                >
                    <p
                        class="mb-1 text-xs font-bold tracking-wider uppercase opacity-70"
                    >
                        Ultima mutare
                    </p>
                    <p class="text-base">
                        <span
                            class="mr-1 inline-block size-3 rounded-full ring-2 ring-white/70"
                            :style="{ background: lastMove.color }"
                        />
                        <strong>{{ lastMove.team }}</strong>
                        {{ lastMove.verb }}: {{ lastMove.fromLabel }} →
                        <strong>{{ lastMove.toLabel }}</strong>
                    </p>
                </div>
            </Transition>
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
</style>
