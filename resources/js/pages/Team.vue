<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import { computed, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import FinishCelebration from '@/components/game/FinishCelebration.vue';
import GameWorld3D from '@/components/game/GameWorld3D.vue';
import Standings from '@/components/game/Standings.vue';
import { Toaster } from '@/components/ui/sonner';
import { useGameState } from '@/composables/useGameState';
import {
    contrastText,
    pawnLabel,
    pieceEmoji,
    placeMedal,
    postJson,
} from '@/lib/game';
import { move as moveRoute, undo as undoRoute } from '@/routes/api/team';
import type { BoardTeam, GameState } from '@/types/game';

const props = defineProps<{
    team: {
        id: number;
        name: string;
        color: string;
        piece: string;
        position: number;
        finished: boolean;
        finished_at: string | null;
        place: number | null;
        can_undo: boolean;
    };
    token: string;
    initialState: GameState;
}>();

const game = useGameState(props.initialState);
const state = game.state;

/** Echipa mea, așa cum o vede serverul (sursa adevărului). */
const me = computed<BoardTeam | null>(
    () => state.value.teams.find((team) => team.id === props.team.id) ?? null,
);

/** Organizatorul a pus jocul pe pauză: nu se poate muta. */
const locked = computed(() => state.value.game.locked);
const announcement = computed(() => state.value.game.announcement);

/** Există o mutare de anulat? (vine de la server la fiecare răspuns) */
const canUndo = ref(props.team.can_undo);

/** Insigna cu poziția acoperă colțul de jos al lumii 3D: ridicăm puțin imaginea. */
const worldPadding = { bottom: 96 };

/** Camera 3D: pe piesa mea sau pe toată insula. */
const followMode = ref(true);

type MoveResponse = { state: GameState; team: { can_undo: boolean } };

const finish = computed(() => state.value.finish);
const squares = computed(() => state.value.squares);
const confirmed = computed(() => me.value?.position ?? 0);

/**
 * Poziția „optimistă”: se actualizează instant la apăsare, apoi se trimite
 * diferența la server. Apăsările rapide se cumulează într-o singură cerere.
 */
const optimistic = ref<number | null>(null);
const sending = ref(false);
const undoing = ref(false);
const display = computed(() => optimistic.value ?? confirmed.value);

/** Echipele pentru lumea 3D; piesa mea se mișcă imediat, fără să aștepte serverul. */
const worldTeams = computed(() =>
    state.value.teams.map((team) =>
        team.id === props.team.id ? { ...team, position: display.value } : team,
    ),
);

const clamp = (value: number) => Math.max(0, Math.min(finish.value, value));

const steps = ref(1);
const quickSteps = [1, 2, 3, 4, 5, 6];

function queue(delta: number): void {
    if (!me.value) {
        return;
    }

    if (locked.value) {
        toast.info('Jocul este în pauză. Așteaptă semnalul organizatorului.');

        return;
    }

    // Ca să se vadă săritura, camera revine pe piesa mea.
    followMode.value = true;
    optimistic.value = clamp(display.value + delta);
    navigator.vibrate?.(15);
    void flush();
}

async function flush(): Promise<void> {
    if (sending.value) {
        return;
    }

    sending.value = true;
    game.paused.value = true;

    try {
        while (
            optimistic.value !== null &&
            optimistic.value !== confirmed.value
        ) {
            const delta = optimistic.value - confirmed.value;
            const response = await postJson<MoveResponse>(
                moveRoute.url(props.token),
                { delta },
            );
            game.apply(response.state);
            canUndo.value = response.team.can_undo;
        }
    } catch (error) {
        toast.error(
            error instanceof Error
                ? error.message
                : 'Nu s-a putut trimite mutarea.',
        );
        void game.refresh();
    } finally {
        optimistic.value = null;
        sending.value = false;
        game.paused.value = false;
    }
}

async function undo(): Promise<void> {
    if (sending.value || undoing.value) {
        return;
    }

    undoing.value = true;
    game.paused.value = true;

    try {
        const response = await postJson<MoveResponse>(
            undoRoute.url(props.token),
        );
        game.apply(response.state);
        canUndo.value = response.team.can_undo;
        followMode.value = true;
        toast.success('Ultima mutare a fost anulată.');
    } catch (error) {
        toast.error(
            error instanceof Error
                ? error.message
                : 'Nu s-a putut anula mutarea.',
        );
    } finally {
        undoing.value = false;
        game.paused.value = false;
    }
}

/* ---------- Ecranul de finish ---------- */

const celebrate = ref(false);
const dismissKey = computed(() => `finish-seen:${props.team.id}`);

function seenFinish(): string | null {
    try {
        return sessionStorage.getItem(dismissKey.value);
    } catch {
        return null;
    }
}

function rememberFinish(value: string | null): void {
    try {
        if (value) {
            sessionStorage.setItem(dismissKey.value, value);
        } else {
            sessionStorage.removeItem(dismissKey.value);
        }
    } catch {
        // stocarea poate lipsi (mod privat) – nu e grav
    }
}

watch(
    () => me.value?.finished_at ?? null,
    (finishedAt) => {
        if (finishedAt && seenFinish() !== finishedAt) {
            celebrate.value = true;
        }

        if (!finishedAt) {
            celebrate.value = false;
            rememberFinish(null);
        }
    },
    { immediate: true },
);

function closeCelebration(): void {
    celebrate.value = false;
    rememberFinish(me.value?.finished_at ?? null);
}

function undoFromFinish(): void {
    celebrate.value = false;
    queue(-1);
}

/* ---------- Afișare ---------- */

const headerColor = computed(() => me.value?.color ?? props.team.color);
const headerText = computed(() => contrastText(headerColor.value));
const busy = computed(() => sending.value || undoing.value);

const positionTitle = computed(() => {
    if (display.value <= 0) {
        return 'START';
    }

    if (display.value >= finish.value) {
        return '🏁';
    }

    return String(display.value);
});
</script>

<template>
    <Head :title="me?.name ?? team.name" />
    <Toaster position="top-center" rich-colors />

    <div class="team-page min-h-dvh bg-slate-100 text-slate-900">
        <header
            class="sticky top-0 z-30 flex items-center gap-3 px-4 py-3 shadow-md"
            :style="{ background: headerColor, color: headerText }"
        >
            <span
                class="flex size-11 shrink-0 items-center justify-center rounded-full border-[3px] border-white text-xl font-black shadow"
                :style="{ background: headerColor, color: headerText }"
            >
                {{
                    pieceEmoji(me?.piece ?? team.piece) ??
                    pawnLabel(me?.name ?? team.name)
                }}
            </span>
            <div class="min-w-0 flex-1">
                <p class="text-xs font-semibold uppercase opacity-80">
                    Echipa ta
                </p>
                <p class="truncate text-xl leading-tight font-black">
                    {{ me?.name ?? team.name }}
                </p>
            </div>
            <span
                class="flex items-center gap-1.5 rounded-full bg-black/20 px-2.5 py-1 text-xs font-bold text-white"
            >
                <span
                    class="size-2 rounded-full"
                    :class="game.online.value ? 'bg-green-400' : 'bg-red-500'"
                />
                {{ game.online.value ? 'Live' : 'Offline' }}
            </span>
        </header>

        <div v-if="!me" class="p-6 text-center">
            <p class="mt-10 text-2xl font-black">Echipa nu mai există.</p>
            <p class="mt-2 text-slate-600">Cere organizatorului un link nou.</p>
        </div>

        <main v-else class="mx-auto flex max-w-md flex-col gap-4 p-4 pb-10">
            <!-- Anunțul organizatorului și pauza -->
            <p
                v-if="announcement"
                :key="announcement.at"
                class="announce rounded-2xl bg-amber-400 px-4 py-3 text-center text-lg font-black text-slate-900 shadow"
            >
                📣 {{ announcement.text }}
            </p>
            <p
                v-if="locked"
                class="rounded-2xl bg-rose-500 px-4 py-3 text-center text-base font-black text-white shadow"
            >
                ⏸ Jocul este în pauză. Așteaptă semnalul organizatorului.
            </p>

            <!-- Lumea 3D cu poziția curentă peste ea -->
            <section
                class="relative h-[40dvh] max-h-96 min-h-64 overflow-hidden rounded-3xl bg-sky-300 shadow-sm"
            >
                <GameWorld3D
                    :finish="finish"
                    :teams="worldTeams"
                    :follow-id="me.id"
                    :follow-mode="followMode"
                    :padding="worldPadding"
                    quality="low"
                />

                <div
                    class="pointer-events-none absolute bottom-3 left-3 rounded-2xl bg-white/90 px-4 py-2 text-left shadow-lg backdrop-blur"
                >
                    <p
                        class="text-[11px] font-bold tracking-wider text-slate-500 uppercase"
                    >
                        {{
                            me.finished
                                ? 'Ai ajuns la FINISH'
                                : display === 0
                                  ? 'Ești la'
                                  : 'Ești pe pătrățelul'
                        }}
                    </p>
                    <p
                        :key="display"
                        class="position-number leading-none font-black tabular-nums"
                        :class="display === 0 ? 'text-4xl' : 'text-6xl'"
                        :style="{ color: headerColor }"
                    >
                        {{ positionTitle }}
                    </p>
                    <p class="text-xs font-semibold text-slate-500">
                        <template v-if="me.finished">
                            {{ placeMedal(me.place) }} Locul {{ me.place }}
                        </template>
                        <template v-else>
                            din {{ squares }} · mai ai {{ finish - display }}
                        </template>
                    </p>
                </div>

                <button
                    type="button"
                    class="tap absolute top-3 right-3 rounded-full bg-slate-900/70 px-3 py-2 text-sm font-bold text-white shadow-lg backdrop-blur active:scale-95"
                    @click="followMode = !followMode"
                >
                    {{ followMode ? '🗺 Toată insula' : '📍 Piesa mea' }}
                </button>

                <span
                    v-if="busy"
                    class="absolute top-4 left-4 size-2.5 animate-ping rounded-full bg-white"
                />

                <div class="absolute inset-x-0 bottom-0 h-1.5 bg-black/20">
                    <div
                        class="h-full transition-all duration-500"
                        :style="{
                            width: `${(display / finish) * 100}%`,
                            background: headerColor,
                        }"
                    />
                </div>
            </section>

            <!-- −1 / +1 -->
            <section class="grid grid-cols-2 gap-3">
                <button
                    type="button"
                    class="tap h-28 rounded-3xl bg-rose-500 text-5xl font-black text-white shadow-[0_6px_0_#be123c] active:translate-y-1 active:shadow-[0_2px_0_#be123c] disabled:opacity-40"
                    :disabled="locked || display <= 0"
                    aria-label="Înapoi un pătrățel"
                    @click="queue(-1)"
                >
                    −1
                </button>
                <button
                    type="button"
                    class="tap h-28 rounded-3xl bg-emerald-500 text-5xl font-black text-white shadow-[0_6px_0_#047857] active:translate-y-1 active:shadow-[0_2px_0_#047857] disabled:opacity-40"
                    :disabled="locked || display >= finish"
                    aria-label="Înainte un pătrățel"
                    @click="queue(1)"
                >
                    +1
                </button>
            </section>

            <!-- Mută X pătrățele -->
            <section class="rounded-3xl bg-white p-4 shadow-sm">
                <p class="mb-3 text-center text-lg font-black">
                    Mută mai multe pătrățele
                </p>
                <div class="flex items-center justify-center gap-3">
                    <button
                        type="button"
                        class="tap size-14 rounded-2xl bg-slate-200 text-3xl font-black active:scale-95 disabled:opacity-40"
                        :disabled="steps <= 1"
                        aria-label="Mai puține pătrățele"
                        @click="steps = Math.max(1, steps - 1)"
                    >
                        −
                    </button>
                    <span
                        class="w-20 text-center text-6xl font-black tabular-nums"
                        aria-live="polite"
                        >{{ steps }}</span
                    >
                    <button
                        type="button"
                        class="tap size-14 rounded-2xl bg-slate-200 text-3xl font-black active:scale-95 disabled:opacity-40"
                        :disabled="steps >= finish"
                        aria-label="Mai multe pătrățele"
                        @click="steps = Math.min(finish, steps + 1)"
                    >
                        +
                    </button>
                </div>
                <div class="mt-3 grid grid-cols-6 gap-2">
                    <button
                        v-for="n in quickSteps"
                        :key="n"
                        type="button"
                        class="tap h-11 rounded-xl text-lg font-black active:scale-95"
                        :class="
                            steps === n
                                ? 'bg-slate-900 text-white'
                                : 'bg-slate-100 text-slate-700'
                        "
                        @click="steps = n"
                    >
                        {{ n }}
                    </button>
                </div>
                <div class="mt-4 grid grid-cols-2 gap-3">
                    <button
                        type="button"
                        class="tap h-16 rounded-2xl bg-rose-100 text-lg font-black text-rose-700 active:scale-95 disabled:opacity-40"
                        :disabled="locked || display <= 0"
                        @click="queue(-steps)"
                    >
                        ◀ Înapoi {{ steps }}
                    </button>
                    <button
                        type="button"
                        class="tap h-16 rounded-2xl bg-emerald-100 text-lg font-black text-emerald-700 active:scale-95 disabled:opacity-40"
                        :disabled="locked || display >= finish"
                        @click="queue(steps)"
                    >
                        Înainte {{ steps }} ▶
                    </button>
                </div>
            </section>

            <button
                type="button"
                class="tap h-14 rounded-2xl border-2 border-slate-300 bg-white text-base font-bold text-slate-700 active:scale-[0.98] disabled:opacity-40"
                :disabled="busy || locked || !canUndo"
                @click="undo"
            >
                ↶ Anulează ultima mutare
            </button>

            <section class="rounded-3xl bg-white p-4 shadow-sm">
                <p class="mb-3 text-lg font-black">🏆 Clasament</p>
                <Standings
                    :teams="state.teams"
                    :finish="finish"
                    :highlight-id="me.id"
                />
            </section>
        </main>
    </div>

    <Transition
        enter-from-class="opacity-0 scale-95"
        enter-active-class="transition duration-300"
        leave-to-class="opacity-0"
        leave-active-class="transition duration-200"
    >
        <FinishCelebration
            v-if="celebrate && me?.finished"
            :team-name="me.name"
            :color="me.color"
            :place="me.place"
            @close="closeCelebration"
            @undo="undoFromFinish"
        />
    </Transition>
</template>

<style scoped>
.team-page {
    -webkit-user-select: none;
    user-select: none;
}

.announce {
    animation: bump 0.5s ease-out;
}

.position-number {
    animation: bump 0.35s ease-out;
}

@keyframes bump {
    0% {
        transform: scale(0.85);
    }
    60% {
        transform: scale(1.08);
    }
    100% {
        transform: scale(1);
    }
}
</style>
