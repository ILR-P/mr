<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import GameBoard from '@/components/game/GameBoard.vue';
import type {
    GameWorld,
    ViewPadding,
    WorldEvent,
    WorldTeam,
} from '@/game3d/world';

type Team3D = {
    id: number;
    name: string;
    color: string;
    piece: string;
    position: number;
    place: number | null;
    rank: number;
};

const props = withDefaults(
    defineProps<{
        finish: number;
        teams: Team3D[];
        /** Echipa acestui telefon: primește inel și camera o urmărește. */
        followId?: number | null;
        /** Telefon: camera pe piesa echipei (true) sau pe toată insula. */
        followMode?: boolean;
        /** Ecran mare: tur automat al camerei când nu se întâmplă nimic. */
        tour?: boolean;
        quality?: 'high' | 'low';
        /** Zone acoperite de panouri suprapuse, în pixeli. */
        padding?: Partial<ViewPadding>;
    }>(),
    {
        followId: null,
        followMode: true,
        tour: true,
        quality: 'high',
        padding: () => ({}),
    },
);

const emit = defineEmits<{
    event: [event: WorldEvent];
}>();

const container = ref<HTMLDivElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const world = shallowRef<GameWorld | null>(null);
const status = ref<'loading' | 'ready' | 'fallback'>('loading');

let resizeObserver: ResizeObserver | null = null;
let intersectionObserver: IntersectionObserver | null = null;
let unmounted = false;

function webglAvailable(): boolean {
    try {
        const probe = document.createElement('canvas');

        return Boolean(probe.getContext('webgl2') ?? probe.getContext('webgl'));
    } catch {
        return false;
    }
}

function toWorldTeams(teams: Team3D[]): WorldTeam[] {
    return teams.map((team) => ({
        id: team.id,
        name: team.name,
        color: team.color,
        piece: team.piece,
        position: team.position,
        place: team.place,
        rank: team.rank,
    }));
}

function resize(): void {
    if (!container.value || !world.value) {
        return;
    }

    world.value.resize(
        container.value.clientWidth,
        container.value.clientHeight,
        props.padding,
    );
}

onMounted(async () => {
    if (!canvas.value || !container.value || !webglAvailable()) {
        status.value = 'fallback';

        return;
    }

    try {
        // Three.js se încarcă separat, ca butoanele să apară imediat.
        const { GameWorld } = await import('@/game3d/world');

        if (unmounted || !canvas.value) {
            return;
        }

        const instance = new GameWorld(canvas.value, {
            finish: props.finish,
            quality: props.quality,
            followId: props.followId,
            tour: props.tour,
            onEvent: (event) => emit('event', event),
        });

        world.value = instance;
        instance.setFollowMode(props.followMode);
        resize();
        instance.setTeams(toWorldTeams(props.teams));
        status.value = 'ready';

        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(container.value);

        // Nu desenăm cât timp tabla nu e pe ecran (economie de baterie).
        intersectionObserver = new IntersectionObserver((entries) => {
            instance.setVisible(entries.some((entry) => entry.isIntersecting));
        });
        intersectionObserver.observe(container.value);
    } catch (error) {
        console.error('Tabla 3D nu a putut porni:', error);
        status.value = 'fallback';
    }
});

watch(
    () => props.teams,
    (teams) => world.value?.setTeams(toWorldTeams(teams)),
    { deep: true },
);

watch(
    () => props.followMode,
    (follow) => world.value?.setFollowMode(follow),
);

watch(
    () => props.tour,
    (tour) => world.value?.setTour(tour),
);

watch(() => props.padding, resize, { deep: true });

onBeforeUnmount(() => {
    unmounted = true;
    resizeObserver?.disconnect();
    intersectionObserver?.disconnect();
    world.value?.dispose();
    world.value = null;
});
</script>

<template>
    <div ref="container" class="relative h-full w-full overflow-hidden">
        <canvas
            v-show="status !== 'fallback'"
            ref="canvas"
            class="block h-full w-full touch-pan-y"
            aria-label="Tabla de joc 3D"
        />

        <div
            v-if="status === 'loading'"
            class="absolute inset-0 flex items-center justify-center bg-sky-300 text-lg font-bold text-white"
        >
            <span class="animate-pulse">🎲 Se încarcă tabla…</span>
        </div>

        <!-- Fără WebGL: tabla plată clasică. -->
        <div
            v-if="status === 'fallback'"
            class="flex h-full w-full items-center justify-center bg-gradient-to-br from-indigo-900 to-slate-900 p-2"
        >
            <GameBoard
                :finish="finish"
                :teams="teams"
                :highlight-id="followId"
            />
        </div>
    </div>
</template>
