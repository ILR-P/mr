<script setup lang="ts">
import {
    contrastText,
    formatDuration,
    pawnLabel,
    pieceEmoji,
    placeMedal,
} from '@/lib/game';
import type { BoardTeam } from '@/types/game';

withDefaults(
    defineProps<{
        teams: BoardTeam[];
        finish: number;
        highlightId?: number | null;
        dark?: boolean;
    }>(),
    { highlightId: null, dark: false },
);
</script>

<template>
    <ol class="flex flex-col gap-2">
        <li
            v-for="team in teams"
            :key="team.id"
            class="flex items-center gap-3 rounded-2xl px-3 py-2 transition-all duration-500"
            :class="[
                dark ? 'bg-white/10 text-white' : 'bg-slate-100 text-slate-900',
                team.id === highlightId ? 'ring-4 ring-yellow-400' : '',
                team.finished
                    ? dark
                        ? 'bg-yellow-300/20'
                        : 'bg-yellow-100'
                    : '',
            ]"
        >
            <span
                class="w-8 shrink-0 text-center text-lg font-black tabular-nums"
                :class="dark ? 'text-white/70' : 'text-slate-500'"
            >
                {{ team.finished ? placeMedal(team.place) : `${team.rank}.` }}
            </span>
            <span
                class="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-white text-sm font-black shadow"
                :style="{
                    background: team.color,
                    color: contrastText(team.color),
                }"
            >
                {{ pieceEmoji(team.piece) ?? pawnLabel(team.name) }}
            </span>
            <span class="min-w-0 flex-1">
                <span class="block truncate font-bold">{{ team.name }}</span>
                <span
                    class="mt-1 block h-1.5 overflow-hidden rounded-full"
                    :class="dark ? 'bg-white/15' : 'bg-slate-200'"
                >
                    <span
                        class="block h-full rounded-full transition-all duration-700"
                        :style="{
                            width: `${(team.position / finish) * 100}%`,
                            background: team.color,
                        }"
                    />
                </span>
            </span>
            <span class="shrink-0 text-right font-black tabular-nums">
                <template v-if="team.finished">
                    <span class="block text-base leading-tight"
                        >Locul {{ team.place }}</span
                    >
                    <span
                        v-if="team.finish_seconds !== null"
                        class="block text-xs font-semibold opacity-70"
                        >⏱ {{ formatDuration(team.finish_seconds) }}</span
                    >
                </template>
                <template v-else-if="team.position === 0">
                    <span class="text-sm opacity-70">START</span>
                </template>
                <template v-else>
                    <span class="text-xl">{{ team.position }}</span>
                    <span class="text-xs opacity-60">/{{ finish }}</span>
                </template>
            </span>
        </li>
        <li
            v-if="teams.length === 0"
            class="rounded-2xl px-3 py-6 text-center"
            :class="dark ? 'text-white/60' : 'text-slate-500'"
        >
            Încă nu există echipe.
        </li>
    </ol>
</template>
