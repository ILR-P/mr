<script setup lang="ts">
import { computed } from 'vue';
import { contrastText, pawnLabel } from '@/lib/game';

type PawnTeam = {
    id: number;
    name: string;
    color: string;
    position: number;
};

const props = withDefaults(
    defineProps<{
        finish: number;
        teams: PawnTeam[];
        /** Echipa evidențiată (pe telefonul echipei). */
        highlightId?: number | null;
        cols?: number;
        compact?: boolean;
    }>(),
    { highlightId: null, cols: 6, compact: false },
);

const PALETTE = [
    '#f87171',
    '#fb923c',
    '#fbbf24',
    '#a3e635',
    '#34d399',
    '#22d3ee',
    '#60a5fa',
    '#a78bfa',
    '#f472b6',
];

const total = computed(() => props.finish + 1); // START + pătrățele + FINISH
const rows = computed(() => Math.ceil(total.value / props.cols));

/** Coordonatele (rând, coloană) ale unei poziții pe traseul în zigzag. */
function cellAt(index: number): { row: number; col: number } {
    const row = Math.floor(index / props.cols);
    const offset = index % props.cols;
    const col = row % 2 === 0 ? offset : props.cols - 1 - offset;

    return { row, col };
}

const cells = computed(() =>
    Array.from({ length: total.value }, (_, index) => {
        const { row, col } = cellAt(index);
        const kind =
            index === 0
                ? 'start'
                : index === props.finish
                  ? 'finish'
                  : 'square';

        return {
            index,
            row,
            col,
            kind,
            color: PALETTE[(index - 1) % PALETTE.length],
        };
    }),
);

/** Traseul care unește centrele pătrățelelor (desenat în spatele lor). */
const pathPoints = computed(() =>
    cells.value
        .map((cell) => `${cell.col * 100 + 50},${cell.row * 100 + 50}`)
        .join(' '),
);

const pawns = computed(() => {
    const groups = new Map<number, PawnTeam[]>();

    for (const team of props.teams) {
        const position = Math.max(0, Math.min(props.finish, team.position));
        const group = groups.get(position) ?? [];
        group.push(team);
        groups.set(position, group);
    }

    const cellWidth = 100 / props.cols;
    const cellHeight = 100 / rows.value;

    return props.teams.map((team) => {
        const position = Math.max(0, Math.min(props.finish, team.position));
        const group = groups.get(position) ?? [team];
        const n = group.length;
        const k = group.findIndex((t) => t.id === team.id);
        const perRow = Math.ceil(Math.sqrt(n));
        const gridRows = Math.ceil(n / perRow);
        const step = 0.78 / perRow;
        const { row, col } = cellAt(position);

        const dx = ((k % perRow) - (perRow - 1) / 2) * step;
        const dy = (Math.floor(k / perRow) - (gridRows - 1) / 2) * step;
        // Diametrul pionului, în procente din lățimea tablei.
        const size = n === 1 ? cellWidth * 0.52 : cellWidth * step * 0.92;

        return {
            team,
            position,
            left: (col + 0.5 + dx) * cellWidth,
            // Pătrățelele sunt pătrate, deci decalajul (în unități de pătrățel) e același pe ambele axe.
            top: (row + 0.5 + dy) * cellHeight,
            size,
            label: pawnLabel(team.name),
            text: contrastText(team.color),
            highlighted: team.id === props.highlightId,
        };
    });
});
</script>

<template>
    <div
        class="board relative w-full select-none"
        :class="compact ? 'board--compact' : ''"
        :style="{ aspectRatio: `${cols} / ${rows}` }"
    >
        <svg
            class="pointer-events-none absolute inset-0 h-full w-full"
            :viewBox="`0 0 ${cols * 100} ${rows * 100}`"
            preserveAspectRatio="none"
            aria-hidden="true"
        >
            <polyline
                :points="pathPoints"
                fill="none"
                stroke="rgba(255,255,255,0.55)"
                stroke-width="34"
                stroke-linecap="round"
                stroke-linejoin="round"
            />
            <polyline
                :points="pathPoints"
                fill="none"
                stroke="rgba(15,23,42,0.35)"
                stroke-width="6"
                stroke-dasharray="14 14"
                stroke-linecap="round"
                stroke-linejoin="round"
            />
        </svg>

        <div
            class="absolute inset-0 grid"
            :style="{
                gridTemplateColumns: `repeat(${cols}, 1fr)`,
                gridTemplateRows: `repeat(${rows}, 1fr)`,
            }"
        >
            <div
                v-for="cell in cells"
                :key="cell.index"
                class="cell"
                :class="`cell--${cell.kind}`"
                :style="{
                    gridRow: cell.row + 1,
                    gridColumn: cell.col + 1,
                    '--cell-color': cell.color,
                }"
            >
                <template v-if="cell.kind === 'start'">
                    <span class="cell__icon">🚩</span>
                    <span class="cell__word">START</span>
                </template>
                <template v-else-if="cell.kind === 'finish'">
                    <span class="cell__word cell__word--finish">FINISH</span>
                </template>
                <span v-else class="cell__number">{{ cell.index }}</span>
            </div>
        </div>

        <div class="pointer-events-none absolute inset-0">
            <div
                v-for="pawn in pawns"
                :key="pawn.team.id"
                class="pawn"
                :class="{ 'pawn--me': pawn.highlighted }"
                :title="pawn.team.name"
                :style="{
                    left: `${pawn.left}%`,
                    top: `${pawn.top}%`,
                    width: `${pawn.size}%`,
                    '--pawn-size': `${pawn.size}cqw`,
                    '--pawn-color': pawn.team.color,
                    color: pawn.text,
                    zIndex: pawn.highlighted ? 20 : 10,
                }"
            >
                <span :key="pawn.position" class="pawn__body">{{
                    pawn.label
                }}</span>
            </div>
        </div>
    </div>
</template>

<style scoped>
.board {
    container-type: inline-size;
}

.cell {
    position: relative;
    margin: 0.9cqw;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    border-radius: 1.6cqw;
    background: var(--cell-color);
    box-shadow:
        inset 0 -0.7cqw 0 rgba(0, 0, 0, 0.18),
        0 0.5cqw 1.2cqw rgba(15, 23, 42, 0.25);
    border: 0.35cqw solid rgba(255, 255, 255, 0.85);
    overflow: hidden;
}

.cell__number {
    font-weight: 800;
    font-size: 5.2cqw;
    line-height: 1;
    color: rgba(255, 255, 255, 0.95);
    text-shadow: 0 0.3cqw 0 rgba(0, 0, 0, 0.25);
    position: absolute;
    top: 0.8cqw;
    left: 1.2cqw;
}

.cell--start {
    background: linear-gradient(135deg, #16a34a, #22c55e);
}

.cell--finish {
    background: repeating-conic-gradient(#111827 0 25%, #ffffff 0 50%) 0 0 /
        3.2cqw 3.2cqw;
    border-color: #facc15;
    box-shadow:
        0 0 0 0.5cqw #facc15,
        0 0.5cqw 1.6cqw rgba(15, 23, 42, 0.35);
}

.cell__icon {
    font-size: 3.4cqw;
    line-height: 1;
}

.cell__word {
    font-weight: 900;
    font-size: 2.6cqw;
    letter-spacing: 0.08em;
    color: #fff;
    text-shadow: 0 0.25cqw 0 rgba(0, 0, 0, 0.3);
}

.cell__word--finish {
    background: #facc15;
    color: #111827;
    padding: 0.4cqw 1cqw;
    border-radius: 0.8cqw;
    text-shadow: none;
    box-shadow: 0 0.3cqw 0 rgba(0, 0, 0, 0.3);
}

.pawn {
    position: absolute;
    aspect-ratio: 1 / 1;
    transform: translate(-50%, -50%);
    transition:
        left 0.7s cubic-bezier(0.34, 1.4, 0.64, 1),
        top 0.7s cubic-bezier(0.34, 1.4, 0.64, 1),
        width 0.4s ease;
}

.pawn__body {
    display: flex;
    width: 100%;
    height: 100%;
    align-items: center;
    justify-content: center;
    border-radius: 9999px;
    background: radial-gradient(
        circle at 35% 30%,
        color-mix(in srgb, var(--pawn-color) 55%, white),
        var(--pawn-color) 60%,
        color-mix(in srgb, var(--pawn-color) 70%, black)
    );
    border: max(2px, calc(var(--pawn-size) * 0.08)) solid #fff;
    box-shadow: 0 calc(var(--pawn-size) * 0.12) calc(var(--pawn-size) * 0.2)
        rgba(0, 0, 0, 0.4);
    font-weight: 900;
    font-size: calc(var(--pawn-size) * 0.48);
    line-height: 1;
    animation: pawn-hop 0.7s ease-out;
}

.pawn--me .pawn__body {
    outline: calc(var(--pawn-size) * 0.1) solid #facc15;
    outline-offset: calc(var(--pawn-size) * 0.04);
    animation:
        pawn-hop 0.7s ease-out,
        pawn-pulse 1.6s ease-in-out 0.7s infinite;
}

@keyframes pawn-hop {
    0% {
        transform: scale(1);
    }
    35% {
        transform: scale(1.35) translateY(-18%);
    }
    70% {
        transform: scale(0.92);
    }
    100% {
        transform: scale(1);
    }
}

@keyframes pawn-pulse {
    0%,
    100% {
        transform: scale(1);
    }
    50% {
        transform: scale(1.12);
    }
}

.board--compact .cell__word {
    font-size: 2.4cqw;
}

@media (prefers-reduced-motion: reduce) {
    .pawn,
    .pawn__body {
        transition: none;
        animation: none;
    }
}
</style>
