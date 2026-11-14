<script setup lang="ts">
import confetti from 'canvas-confetti';
import { onBeforeUnmount, onMounted } from 'vue';
import { placeMedal } from '@/lib/game';

const props = defineProps<{
    teamName: string;
    color: string;
    place: number | null;
}>();

const emit = defineEmits<{
    close: [];
    undo: [];
}>();

let frame = 0;
let stop = false;

function burst(): void {
    const end = Date.now() + 3500;
    const colors = [props.color, '#facc15', '#ffffff', '#22c55e', '#3b82f6'];

    const tick = () => {
        if (stop) {
            return;
        }

        void confetti({
            particleCount: 6,
            angle: 60,
            spread: 70,
            origin: { x: 0, y: 0.7 },
            colors,
            disableForReducedMotion: true,
        });
        void confetti({
            particleCount: 6,
            angle: 120,
            spread: 70,
            origin: { x: 1, y: 0.7 },
            colors,
            disableForReducedMotion: true,
        });

        if (Date.now() < end) {
            frame = requestAnimationFrame(tick);
        }
    };

    void confetti({
        particleCount: 160,
        spread: 100,
        startVelocity: 45,
        origin: { y: 0.55 },
        colors,
        disableForReducedMotion: true,
    });
    tick();
}

onMounted(() => {
    burst();
    navigator.vibrate?.([120, 60, 120, 60, 300]);
});

onBeforeUnmount(() => {
    stop = true;
    cancelAnimationFrame(frame);
    confetti.reset();
});
</script>

<template>
    <div
        class="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 overflow-y-auto p-6 text-center text-white"
        role="dialog"
        aria-modal="true"
        aria-labelledby="finish-title"
        :style="{
            background: `radial-gradient(circle at 50% 35%, ${color} 0%, #0f172a 75%)`,
        }"
    >
        <div class="finish-flag text-8xl">🏁</div>
        <h1
            id="finish-title"
            class="finish-title text-5xl leading-tight font-black tracking-tight drop-shadow-lg sm:text-6xl"
        >
            WOW, AI TERMINAT! 🎉
        </h1>
        <p class="text-2xl font-bold opacity-90">{{ teamName }}</p>
        <div
            v-if="place"
            class="flex items-center gap-3 rounded-3xl bg-white/15 px-8 py-4 text-4xl font-black backdrop-blur"
        >
            <span class="text-5xl">{{ placeMedal(place) }}</span>
            Locul {{ place }}
        </div>

        <div class="mt-4 flex w-full max-w-sm flex-col gap-3">
            <button
                type="button"
                class="tap h-16 rounded-2xl bg-white text-xl font-black text-slate-900 shadow-lg active:scale-95"
                @click="emit('close')"
            >
                Vezi tabla
            </button>
            <button
                type="button"
                class="tap h-14 rounded-2xl border-2 border-white/60 text-base font-bold active:scale-95"
                @click="emit('undo')"
            >
                Am greșit — dă-mă înapoi 1 pătrățel
            </button>
        </div>
    </div>
</template>

<style scoped>
.finish-title {
    animation: pop 0.8s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.finish-flag {
    animation: wave 1.2s ease-in-out infinite;
    transform-origin: bottom left;
}

@keyframes pop {
    0% {
        transform: scale(0.3);
        opacity: 0;
    }
    100% {
        transform: scale(1);
        opacity: 1;
    }
}

@keyframes wave {
    0%,
    100% {
        transform: rotate(-8deg);
    }
    50% {
        transform: rotate(8deg);
    }
}
</style>
