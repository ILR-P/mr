<script setup lang="ts">
import { Head, Link, router, useForm, usePoll } from '@inertiajs/vue3';
import {
    Check,
    Copy,
    Download,
    ExternalLink,
    Megaphone,
    MonitorPlay,
    Pause,
    Pencil,
    Play,
    Plus,
    QrCode as QrIcon,
    RefreshCw,
    RotateCcw,
    Trash2,
} from '@lucide/vue';
import { computed, ref } from 'vue';
import GameBoard from '@/components/game/GameBoard.vue';
import QrCode from '@/components/game/QrCode.vue';
import Standings from '@/components/game/Standings.vue';
import InputError from '@/components/InputError.vue';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    contrastText,
    pawnLabel,
    PIECE_LABELS,
    pieceEmoji,
    positionLabel,
} from '@/lib/game';
import { home } from '@/routes';
import {
    index as adminIndex,
    qr as qrRoute,
    reset as resetRoute,
    settings as settingsRoute,
} from '@/routes/admin';
import { csv as historyCsv } from '@/routes/admin/history';
import {
    destroy as destroyTeam,
    position as positionRoute,
    store as storeTeam,
    token as tokenRoute,
    update as updateTeam,
} from '@/routes/admin/teams';
import type { GameState } from '@/types/game';

type AdminTeam = {
    id: number;
    name: string;
    color: string;
    piece: string;
    position: number;
    finished: boolean;
    url: string;
};

type MoveRow = {
    id: number;
    team: string | null;
    color: string | null;
    from: number;
    to: number;
    source: 'team' | 'admin' | 'undo';
    undone: boolean;
    at: string | null;
};

const props = defineProps<{
    state: GameState;
    teams: AdminTeam[];
    moves: MoveRow[];
    movesTotal: number;
    pieces: string[];
}>();

defineOptions({
    layout: {
        breadcrumbs: [{ title: 'Panou joc', href: adminIndex() }],
    },
});

// Panoul se reîmprospătează singur (poziții, istoric).
usePoll(3000, { only: ['state', 'teams', 'moves', 'movesTotal'] });

// Admin-ul păstrează tabla plată: aici contează controlul, nu spectacolul.

const finish = computed(() => props.state.finish);

const standingsById = computed(
    () => new Map(props.state.teams.map((team) => [team.id, team])),
);

const PRESET_COLORS = [
    '#e53935',
    '#1e88e5',
    '#43a047',
    '#fdd835',
    '#8e24aa',
    '#fb8c00',
    '#00acc1',
    '#d81b60',
    '#6d4c41',
    '#546e7a',
    '#7cb342',
    '#3949ab',
];

function suggestColor(): string {
    const used = new Set(props.teams.map((team) => team.color.toLowerCase()));

    return (
        PRESET_COLORS.find((color) => !used.has(color)) ??
        PRESET_COLORS[props.teams.length % PRESET_COLORS.length]
    );
}

/* ---------- Setările jocului: titlu, pauză, anunț ---------- */

const game = computed(() => props.state.game);
const titleForm = useForm({ title: props.state.game.title });
const announceForm = useForm({
    announcement: props.state.game.announcement?.text ?? '',
});

function saveTitle(): void {
    titleForm.submit(settingsRoute(), { preserveScroll: true });
}

function togglePause(): void {
    router.post(
        settingsRoute.url(),
        { locked: !game.value.locked },
        { preserveScroll: true },
    );
}

function sendAnnouncement(): void {
    announceForm.submit(settingsRoute(), { preserveScroll: true });
}

function clearAnnouncement(): void {
    announceForm.announcement = '';
    sendAnnouncement();
}

/* ---------- Adăugare echipă ---------- */

const createForm = useForm({ name: '', color: suggestColor() });

function createTeam(): void {
    createForm.submit(storeTeam(), {
        preserveScroll: true,
        onSuccess: () => {
            createForm.reset('name');
            createForm.color = suggestColor();
        },
    });
}

/* ---------- Editare echipă ---------- */

const editing = ref<AdminTeam | null>(null);
const editForm = useForm({ name: '', color: '#000000', piece: '' });

function openEdit(team: AdminTeam): void {
    editing.value = team;
    editForm.clearErrors();
    editForm.name = team.name;
    editForm.color = team.color;
    editForm.piece = team.piece;
}

function saveEdit(): void {
    if (!editing.value) {
        return;
    }

    editForm.submit(updateTeam(editing.value.id), {
        preserveScroll: true,
        onSuccess: () => (editing.value = null),
    });
}

/* ---------- Mutări manuale ---------- */

function nudge(team: AdminTeam, delta: number): void {
    router.post(
        positionRoute.url(team.id),
        { delta },
        { preserveScroll: true, only: ['state', 'teams', 'moves'] },
    );
}

function setPosition(team: AdminTeam, event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    router.post(
        positionRoute.url(team.id),
        { position: value },
        { preserveScroll: true, only: ['state', 'teams', 'moves'] },
    );
}

/* ---------- QR, link, token ---------- */

const qrTeam = ref<AdminTeam | null>(null);
const copiedId = ref<number | null>(null);

async function copyLink(team: AdminTeam): Promise<void> {
    try {
        await navigator.clipboard.writeText(team.url);
        copiedId.value = team.id;
        setTimeout(() => (copiedId.value = null), 1500);
    } catch {
        window.prompt('Copiază linkul:', team.url);
    }
}

const confirmAction = ref<{
    title: string;
    description: string;
    button: string;
    run: () => void;
} | null>(null);

function askRegenerate(team: AdminTeam): void {
    confirmAction.value = {
        title: `Link nou pentru ${team.name}?`,
        description:
            'Linkul și codul QR vechi nu vor mai funcționa. Echipa va trebui să scaneze noul cod.',
        button: 'Generează link nou',
        run: () =>
            router.post(tokenRoute.url(team.id), {}, { preserveScroll: true }),
    };
}

function askDelete(team: AdminTeam): void {
    confirmAction.value = {
        title: `Ștergi ${team.name}?`,
        description:
            'Echipa și tot istoricul ei de mutări vor fi șterse definitiv.',
        button: 'Șterge echipa',
        run: () =>
            router.delete(destroyTeam.url(team.id), { preserveScroll: true }),
    };
}

function askReset(): void {
    confirmAction.value = {
        title: 'Resetezi jocul?',
        description:
            'Toate echipele revin la START și istoricul mutărilor se șterge. Echipele și linkurile lor rămân.',
        button: 'Resetează jocul',
        run: () => router.post(resetRoute.url(), {}, { preserveScroll: true }),
    };
}

function runConfirm(): void {
    confirmAction.value?.run();
    confirmAction.value = null;
}

/* ---------- Istoric ---------- */

const SOURCE_LABELS: Record<MoveRow['source'], string> = {
    team: 'Echipă',
    admin: 'Admin',
    undo: 'Anulare',
};

function formatTime(iso: string | null): string {
    if (!iso) {
        return '—';
    }

    return new Date(iso).toLocaleTimeString('ro-RO', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });
}
</script>

<template>
    <Head title="Panou joc" />

    <div class="flex flex-col gap-6 p-4 lg:p-6">
        <!-- Antet -->
        <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
                <h1 class="text-2xl font-black">🎲 Panou joc</h1>
                <p class="text-sm text-muted-foreground">
                    {{ teams.length }} echipe · tabla are
                    {{ state.squares }} pătrățele + FINISH ({{ finish }})
                </p>
            </div>
            <div class="flex flex-wrap gap-2">
                <Button as-child variant="outline">
                    <a :href="home().url" target="_blank" rel="noopener">
                        <MonitorPlay /> Tabla mare
                    </a>
                </Button>
                <Button as-child variant="outline">
                    <Link :href="qrRoute()"><QrIcon /> Printează QR-uri</Link>
                </Button>
                <Button variant="destructive" @click="askReset">
                    <RotateCcw /> Resetează jocul
                </Button>
            </div>
        </div>

        <div class="grid gap-6 xl:grid-cols-[1fr_360px]">
            <div
                class="rounded-2xl bg-gradient-to-br from-indigo-900 to-slate-900 p-3"
            >
                <GameBoard :finish="finish" :teams="state.teams" />
            </div>
            <div class="rounded-2xl border p-4">
                <h2 class="mb-3 font-bold">🏆 Clasament live</h2>
                <Standings :teams="state.teams" :finish="finish" />
            </div>
        </div>

        <!-- Setările jocului -->
        <section class="grid gap-4 rounded-2xl border p-4 lg:grid-cols-3">
            <form class="grid content-start gap-2" @submit.prevent="saveTitle">
                <Label for="game-title">Titlul de pe ecranul mare</Label>
                <div class="flex gap-2">
                    <Input
                        id="game-title"
                        v-model="titleForm.title"
                        maxlength="40"
                    />
                    <Button
                        type="submit"
                        variant="outline"
                        :disabled="titleForm.processing"
                        >Salvează</Button
                    >
                </div>
                <InputError :message="titleForm.errors.title" />
            </form>

            <div class="grid content-start gap-2">
                <Label>Pauză</Label>
                <Button
                    :variant="game.locked ? 'default' : 'outline'"
                    class="justify-start"
                    @click="togglePause"
                >
                    <Play v-if="game.locked" />
                    <Pause v-else />
                    {{ game.locked ? 'Reia jocul' : 'Pune jocul pe pauză' }}
                </Button>
                <p class="text-xs text-muted-foreground">
                    {{
                        game.locked
                            ? 'Echipele NU pot muta acum. Tu poți muta din acest panou.'
                            : 'În pauză, echipele nu își pot muta pionul.'
                    }}
                </p>
            </div>

            <form
                class="grid content-start gap-2"
                @submit.prevent="sendAnnouncement"
            >
                <Label for="announcement">Anunț pe toate ecranele</Label>
                <div class="flex gap-2">
                    <Input
                        id="announcement"
                        v-model="announceForm.announcement"
                        maxlength="140"
                        placeholder="ex. Pauză 10 minute!"
                    />
                    <Button
                        type="submit"
                        variant="outline"
                        :disabled="announceForm.processing"
                    >
                        <Megaphone /> Trimite
                    </Button>
                </div>
                <InputError :message="announceForm.errors.announcement" />
                <p
                    v-if="game.announcement"
                    class="flex items-center justify-between gap-2 rounded-md bg-amber-100 px-3 py-1.5 text-sm text-amber-900"
                >
                    <span class="truncate"
                        >📣 Afișat acum: {{ game.announcement.text }}</span
                    >
                    <button
                        type="button"
                        class="shrink-0 font-bold underline"
                        @click="clearAnnouncement"
                    >
                        Șterge
                    </button>
                </p>
            </form>
        </section>

        <!-- Echipe -->
        <section class="rounded-2xl border">
            <div
                class="flex flex-wrap items-end justify-between gap-4 border-b p-4"
            >
                <h2 class="text-lg font-bold">Echipe</h2>
                <form
                    class="flex flex-wrap items-end gap-2"
                    @submit.prevent="createTeam"
                >
                    <div class="grid gap-1">
                        <Label for="new-name">Nume echipă nouă</Label>
                        <Input
                            id="new-name"
                            v-model="createForm.name"
                            placeholder="ex. Echipa Galbenă"
                            maxlength="40"
                            class="w-56"
                        />
                    </div>
                    <div class="grid gap-1">
                        <Label for="new-color">Culoare</Label>
                        <input
                            id="new-color"
                            v-model="createForm.color"
                            type="color"
                            class="h-9 w-14 cursor-pointer rounded-md border"
                        />
                    </div>
                    <Button type="submit" :disabled="createForm.processing">
                        <Plus /> Adaugă
                    </Button>
                    <div class="basis-full">
                        <InputError
                            :message="
                                createForm.errors.name ??
                                createForm.errors.color
                            "
                        />
                    </div>
                </form>
            </div>

            <ul class="divide-y">
                <li
                    v-for="team in teams"
                    :key="team.id"
                    class="flex flex-col gap-3 p-4 lg:flex-row lg:items-center"
                >
                    <div class="flex min-w-0 flex-1 items-center gap-3">
                        <span
                            class="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-white font-black shadow"
                            :style="{
                                background: team.color,
                                color: contrastText(team.color),
                            }"
                        >
                            {{ pieceEmoji(team.piece) ?? pawnLabel(team.name) }}
                        </span>
                        <div class="min-w-0">
                            <p class="truncate font-bold">
                                {{ team.name }}
                                <span
                                    v-if="standingsById.get(team.id)?.finished"
                                    class="ml-1 rounded-full bg-yellow-300 px-2 py-0.5 text-xs font-bold text-slate-900"
                                >
                                    🏁 Locul
                                    {{ standingsById.get(team.id)?.place }}
                                </span>
                            </p>
                            <p
                                class="truncate text-xs text-muted-foreground"
                                :title="team.url"
                            >
                                {{ team.url }}
                            </p>
                        </div>
                    </div>

                    <!-- Poziție -->
                    <div class="flex items-center gap-1">
                        <Button
                            size="icon"
                            variant="outline"
                            :disabled="team.position <= 0"
                            aria-label="Înapoi 1"
                            @click="nudge(team, -1)"
                            >−</Button
                        >
                        <select
                            class="h-9 rounded-md border bg-background px-2 text-sm font-semibold"
                            :value="team.position"
                            aria-label="Poziția"
                            @change="setPosition(team, $event)"
                        >
                            <option
                                v-for="p in finish + 1"
                                :key="p - 1"
                                :value="p - 1"
                            >
                                {{ positionLabel(p - 1, finish) }}
                            </option>
                        </select>
                        <Button
                            size="icon"
                            variant="outline"
                            :disabled="team.position >= finish"
                            aria-label="Înainte 1"
                            @click="nudge(team, 1)"
                            >+</Button
                        >
                    </div>

                    <!-- Acțiuni -->
                    <div class="flex flex-wrap gap-1">
                        <Button
                            size="sm"
                            variant="outline"
                            @click="copyLink(team)"
                        >
                            <Check v-if="copiedId === team.id" />
                            <Copy v-else />
                            {{ copiedId === team.id ? 'Copiat' : 'Link' }}
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            @click="qrTeam = team"
                        >
                            <QrIcon /> QR
                        </Button>
                        <Button as-child size="icon-sm" variant="ghost">
                            <a
                                :href="team.url"
                                target="_blank"
                                rel="noopener"
                                aria-label="Deschide pagina echipei"
                                ><ExternalLink
                            /></a>
                        </Button>
                        <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Editează"
                            @click="openEdit(team)"
                        >
                            <Pencil />
                        </Button>
                        <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Link nou"
                            @click="askRegenerate(team)"
                        >
                            <RefreshCw />
                        </Button>
                        <Button
                            size="icon-sm"
                            variant="ghost"
                            class="text-destructive"
                            aria-label="Șterge"
                            @click="askDelete(team)"
                        >
                            <Trash2 />
                        </Button>
                    </div>
                </li>
                <li
                    v-if="teams.length === 0"
                    class="p-8 text-center text-muted-foreground"
                >
                    Nicio echipă încă. Adaugă prima echipă mai sus.
                </li>
            </ul>
        </section>

        <!-- Istoric -->
        <section class="rounded-2xl border">
            <div
                class="flex flex-wrap items-center justify-between gap-2 border-b p-4"
            >
                <h2 class="text-lg font-bold">
                    Istoricul mutărilor
                    <span class="text-sm font-normal text-muted-foreground"
                        >(ultimele 150 din {{ movesTotal }})</span
                    >
                </h2>
                <Button as-child size="sm" variant="outline">
                    <a :href="historyCsv().url"><Download /> Exportă CSV</a>
                </Button>
            </div>
            <div class="max-h-[480px] overflow-auto">
                <table class="w-full text-sm">
                    <thead
                        class="sticky top-0 bg-background text-left text-xs text-muted-foreground uppercase"
                    >
                        <tr>
                            <th class="px-4 py-2">Ora</th>
                            <th class="px-4 py-2">Echipa</th>
                            <th class="px-4 py-2">Mutare</th>
                            <th class="px-4 py-2">Sursă</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y">
                        <tr
                            v-for="move in moves"
                            :key="move.id"
                            :class="move.undone ? 'opacity-50' : ''"
                        >
                            <td class="px-4 py-2 tabular-nums">
                                {{ formatTime(move.at) }}
                            </td>
                            <td class="px-4 py-2">
                                <span
                                    class="mr-2 inline-block size-2.5 rounded-full"
                                    :style="{
                                        background: move.color ?? '#999',
                                    }"
                                />{{ move.team ?? '—' }}
                            </td>
                            <td
                                class="px-4 py-2 font-semibold"
                                :class="move.undone ? 'line-through' : ''"
                            >
                                {{ positionLabel(move.from, finish) }} →
                                {{ positionLabel(move.to, finish) }}
                                <span
                                    class="ml-1 text-xs"
                                    :class="
                                        move.to > move.from
                                            ? 'text-emerald-600'
                                            : 'text-rose-600'
                                    "
                                    >({{ move.to > move.from ? '+' : ''
                                    }}{{ move.to - move.from }})</span
                                >
                            </td>
                            <td class="px-4 py-2 text-muted-foreground">
                                {{ SOURCE_LABELS[move.source] }}
                                <span v-if="move.undone">· anulată</span>
                            </td>
                        </tr>
                        <tr v-if="moves.length === 0">
                            <td
                                colspan="4"
                                class="px-4 py-8 text-center text-muted-foreground"
                            >
                                Nicio mutare încă.
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </section>
    </div>

    <!-- Dialog QR -->
    <Dialog
        :open="qrTeam !== null"
        @update:open="(open: boolean) => !open && (qrTeam = null)"
    >
        <DialogContent v-if="qrTeam" class="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>{{ qrTeam.name }}</DialogTitle>
                <DialogDescription>
                    Scanează codul cu telefonul echipei. Nu e nevoie de cont.
                </DialogDescription>
            </DialogHeader>
            <div class="flex flex-col items-center gap-3">
                <QrCode :value="qrTeam.url" :size="280" />
                <code class="w-full rounded bg-muted p-2 text-xs break-all">{{
                    qrTeam.url
                }}</code>
            </div>
            <DialogFooter>
                <Button variant="outline" @click="copyLink(qrTeam)">
                    <Copy /> Copiază linkul
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>

    <!-- Dialog editare -->
    <Dialog
        :open="editing !== null"
        @update:open="(open: boolean) => !open && (editing = null)"
    >
        <DialogContent class="sm:max-w-md">
            <form class="grid gap-4" @submit.prevent="saveEdit">
                <DialogHeader>
                    <DialogTitle>Editează echipa</DialogTitle>
                    <DialogDescription
                        >Schimbă numele sau culoarea
                        pionului.</DialogDescription
                    >
                </DialogHeader>
                <div class="grid gap-2">
                    <Label for="edit-name">Nume</Label>
                    <Input
                        id="edit-name"
                        v-model="editForm.name"
                        maxlength="40"
                    />
                    <InputError :message="editForm.errors.name" />
                </div>
                <div class="grid gap-2">
                    <Label for="edit-color">Culoare</Label>
                    <input
                        id="edit-color"
                        v-model="editForm.color"
                        type="color"
                        class="h-10 w-20 cursor-pointer rounded-md border"
                    />
                    <InputError :message="editForm.errors.color" />
                </div>
                <div class="grid gap-2">
                    <Label for="edit-piece">Piesa 3D</Label>
                    <select
                        id="edit-piece"
                        v-model="editForm.piece"
                        class="h-10 rounded-md border bg-background px-2 text-sm"
                    >
                        <option
                            v-for="piece in pieces"
                            :key="piece"
                            :value="piece"
                        >
                            {{ PIECE_LABELS[piece] ?? piece }}
                        </option>
                    </select>
                    <InputError :message="editForm.errors.piece" />
                </div>
                <DialogFooter class="gap-2">
                    <DialogClose as-child>
                        <Button type="button" variant="secondary"
                            >Renunță</Button
                        >
                    </DialogClose>
                    <Button type="submit" :disabled="editForm.processing"
                        >Salvează</Button
                    >
                </DialogFooter>
            </form>
        </DialogContent>
    </Dialog>

    <!-- Dialog confirmare -->
    <Dialog
        :open="confirmAction !== null"
        @update:open="(open: boolean) => !open && (confirmAction = null)"
    >
        <DialogContent v-if="confirmAction" class="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>{{ confirmAction.title }}</DialogTitle>
                <DialogDescription>{{
                    confirmAction.description
                }}</DialogDescription>
            </DialogHeader>
            <DialogFooter class="gap-2">
                <DialogClose as-child>
                    <Button variant="secondary">Renunță</Button>
                </DialogClose>
                <Button variant="destructive" @click="runConfirm">{{
                    confirmAction.button
                }}</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
</template>
