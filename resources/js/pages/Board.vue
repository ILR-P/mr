<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import { computed } from 'vue';
import GameBoard from '@/components/game/GameBoard.vue';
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
</script>

<template>
    <Head title="Tabla mare" />

    <div
        class="min-h-dvh bg-[radial-gradient(circle_at_20%_10%,#1e3a8a_0%,#0f172a_55%,#020617_100%)] text-white"
    >
        <div
            class="mx-auto flex min-h-dvh max-w-[1800px] flex-col gap-4 p-4 lg:p-6"
        >
            <header class="flex flex-wrap items-center justify-between gap-3">
                <h1
                    class="flex items-center gap-3 text-3xl font-black tracking-tight lg:text-5xl"
                >
                    <span>🎲</span> Tabla de joc
                </h1>
                <div class="flex items-center gap-3 text-sm lg:text-base">
                    <span
                        v-if="finishedCount > 0"
                        class="rounded-full bg-yellow-400 px-3 py-1 font-bold text-slate-900"
                    >
                        🏁 {{ finishedCount }} / {{ state.teams.length }} au
                        terminat
                    </span>
                    <span
                        class="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1"
                    >
                        <span
                            class="size-2.5 rounded-full"
                            :class="
                                online
                                    ? 'animate-pulse bg-green-400'
                                    : 'bg-red-500'
                            "
                        />
                        {{ online ? 'Live' : 'Fără conexiune' }}
                    </span>
                </div>
            </header>

            <main class="flex flex-1 flex-col gap-4 xl:flex-row xl:items-start">
                <section
                    class="board-wrap mx-auto w-full rounded-[2rem] bg-white/5 p-3 shadow-2xl ring-1 ring-white/10 lg:p-5"
                >
                    <GameBoard :finish="state.finish" :teams="state.teams" />
                </section>

                <aside
                    class="flex w-full flex-col gap-4 xl:w-[400px] xl:shrink-0"
                >
                    <div
                        class="rounded-3xl bg-white/5 p-4 ring-1 ring-white/10"
                    >
                        <h2
                            class="mb-3 text-xl font-black tracking-wide uppercase opacity-80"
                        >
                            🏆 Clasament
                        </h2>
                        <Standings
                            :teams="state.teams"
                            :finish="state.finish"
                            dark
                        />
                    </div>

                    <Transition
                        enter-from-class="opacity-0 -translate-y-2"
                        enter-active-class="transition duration-500"
                        mode="out-in"
                    >
                        <div
                            v-if="lastMove"
                            :key="lastMove.id"
                            class="rounded-3xl bg-white/5 p-4 ring-1 ring-white/10"
                        >
                            <p
                                class="mb-1 text-xs font-bold tracking-wider uppercase opacity-60"
                            >
                                Ultima mutare
                            </p>
                            <p class="text-lg">
                                <span
                                    class="mr-1 inline-block size-3 rounded-full"
                                    :style="{ background: lastMove.color }"
                                />
                                <strong>{{ lastMove.team }}</strong>
                                {{ lastMove.verb }}: {{ lastMove.fromLabel }} →
                                <strong>{{ lastMove.toLabel }}</strong>
                            </p>
                        </div>
                    </Transition>
                </aside>
            </main>
        </div>
    </div>
</template>

<style scoped>
/* Tabla încape mereu pe înălțimea ecranului (proiector / TV). */
.board-wrap {
    max-width: calc((100dvh - 9rem) * 1.5);
}
</style>
