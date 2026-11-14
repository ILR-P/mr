<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import QrCode from '@/components/game/QrCode.vue';
import { contrastText, pawnLabel } from '@/lib/game';
import { index as adminIndex } from '@/routes/admin';

defineProps<{
    teams: {
        id: number;
        name: string;
        color: string;
        url: string;
    }[];
}>();

function print(): void {
    window.print();
}
</script>

<template>
    <Head title="Coduri QR" />

    <div class="min-h-dvh bg-white p-6 text-slate-900">
        <div
            class="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden"
        >
            <Link
                :href="adminIndex()"
                class="font-semibold text-slate-600 hover:text-slate-900"
                >← Înapoi la panou</Link
            >
            <button
                type="button"
                class="rounded-lg bg-slate-900 px-4 py-2 font-bold text-white"
                @click="print"
            >
                🖨️ Printează
            </button>
        </div>

        <div class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <article
                v-for="team in teams"
                :key="team.id"
                class="flex break-inside-avoid flex-col items-center gap-3 rounded-3xl border-4 p-6 text-center"
                :style="{ borderColor: team.color }"
            >
                <span
                    class="flex size-14 items-center justify-center rounded-full border-4 border-white text-2xl font-black shadow"
                    :style="{
                        background: team.color,
                        color: contrastText(team.color),
                    }"
                    >{{ pawnLabel(team.name) }}</span
                >
                <h2 class="text-2xl font-black">{{ team.name }}</h2>
                <QrCode :value="team.url" :size="220" />
                <p class="text-sm font-semibold">
                    Scanează cu telefonul ca să muți pionul echipei
                </p>
                <p class="text-[10px] break-all text-slate-500">
                    {{ team.url }}
                </p>
            </article>
        </div>

        <p v-if="teams.length === 0" class="text-center text-slate-500">
            Nu există echipe.
        </p>
    </div>
</template>
