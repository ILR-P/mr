<?php

namespace App\Services;

use App\Models\Move;
use App\Models\Team;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Toată logica tablei de joc: mutări atomice, limitare 0..FINISH,
 * detectarea finish-ului, anulare și clasament.
 */
class GameBoard
{
    public const START = 0;

    public const STATE_CACHE_KEY = 'game.state';

    public function __construct(private readonly GameSettings $settings) {}

    public function squares(): int
    {
        return max(1, (int) config('game.squares', 20));
    }

    public function finish(): int
    {
        return $this->squares() + 1;
    }

    public function clamp(int $position): int
    {
        return max(self::START, min($this->finish(), $position));
    }

    /**
     * Mută pionul cu $delta pătrățele (pozitiv = înainte, negativ = înapoi).
     */
    public function move(Team $team, int $delta, string $source = Move::SOURCE_TEAM): Team
    {
        return $this->transition($team, fn (Team $locked) => $locked->position + $delta, $source);
    }

    /**
     * Pune pionul direct pe o poziție (folosit din admin).
     */
    public function setPosition(Team $team, int $position, string $source = Move::SOURCE_ADMIN): Team
    {
        return $this->transition($team, fn () => $position, $source);
    }

    /**
     * Anulează ultima mutare a echipei care nu a fost deja anulată.
     * Returnează null dacă nu există nimic de anulat.
     */
    public function undoLast(Team $team): ?Team
    {
        $result = DB::transaction(function () use ($team): ?Team {
            /** @var Team $locked */
            $locked = Team::query()->lockForUpdate()->findOrFail($team->id);

            /** @var Move|null $last */
            $last = $locked->moves()
                ->where('undone', false)
                ->where('source', '!=', Move::SOURCE_UNDO)
                ->latest('id')
                ->lockForUpdate()
                ->first();

            if ($last === null) {
                return null;
            }

            $last->update(['undone' => true]);

            $this->apply($locked, $this->clamp($last->from_position), Move::SOURCE_UNDO);

            return $locked;
        });

        $this->forgetState();

        return $result;
    }

    /**
     * Toți la START, istoric șters.
     */
    public function reset(): void
    {
        DB::transaction(function (): void {
            Move::query()->delete();
            Team::query()->update([
                'position' => self::START,
                'finished_at' => null,
                'updated_at' => now(),
            ]);
        });

        // Cronometrul repornește la prima mutare de după reset.
        $this->settings->clearStart();
        $this->forgetState();
    }

    /**
     * Starea e ținută în cache: aproape toate cererile de polling primesc
     * „nimic nou”, deci nu are rost să interogăm baza de date de fiecare dată.
     * Orice modificare golește cache-ul; expirarea scurtă e doar plasă de siguranță.
     */
    public function forgetState(): void
    {
        Cache::forget(self::STATE_CACHE_KEY);
    }

    /**
     * Starea completă a jocului, așa cum o primesc ecranele prin polling.
     *
     * @return array{version: string, squares: int, finish: int, game: array<string, mixed>, teams: array<int, array<string, mixed>>, last_move: array<string, mixed>|null, recent_moves: array<int, array<string, mixed>>}
     */
    public function state(): array
    {
        /** @var array{version: string, squares: int, finish: int, game: array<string, mixed>, teams: array<int, array<string, mixed>>, last_move: array<string, mixed>|null, recent_moves: array<int, array<string, mixed>>} $state */
        $state = Cache::remember(self::STATE_CACHE_KEY, now()->addSeconds(2), fn () => $this->buildState());

        return $state;
    }

    /**
     * @return array{version: string, squares: int, finish: int, game: array<string, mixed>, teams: array<int, array<string, mixed>>, last_move: array<string, mixed>|null, recent_moves: array<int, array<string, mixed>>}
     */
    private function buildState(): array
    {
        $startedAt = $this->settings->startedAt();
        $standings = $this->standings();

        $teams = $standings->map(fn (Team $team, int $index) => [
            'id' => $team->id,
            'name' => $team->name,
            'color' => $team->color,
            'piece' => $team->piece,
            'position' => $team->position,
            'finished' => $team->isFinished(),
            'finished_at' => $team->finished_at?->toIso8601String(),
            // Timpul până la finish, în secunde (de la prima mutare a jocului).
            'finish_seconds' => $startedAt !== null && $team->finished_at !== null
                ? max(0, (int) $startedAt->diffInSeconds($team->finished_at))
                : null,
            'place' => $team->getAttribute('place'),
            'rank' => $index + 1,
        ])->values()->all();

        $recentMoves = Move::query()
            ->with('team:id,name,color,piece')
            ->latest('id')
            ->limit(6)
            ->get()
            ->filter(fn (Move $move) => $move->team !== null)
            ->map(fn (Move $move) => [
                'id' => $move->id,
                'team_id' => $move->team_id,
                'team' => $move->team?->name,
                'color' => $move->team?->color,
                'piece' => $move->team?->piece,
                'from' => $move->from_position,
                'to' => $move->to_position,
                'source' => $move->source,
                'at' => $move->created_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        $announcement = $this->settings->get('announcement');

        $payload = [
            'squares' => $this->squares(),
            'finish' => $this->finish(),
            'game' => [
                'title' => $this->settings->title(),
                'locked' => $this->settings->isLocked(),
                'announcement' => $announcement === '' ? null : [
                    'text' => $announcement,
                    'at' => $this->settings->get('announcement_at'),
                ],
                'started_at' => $startedAt?->toIso8601String(),
                'all_finished' => $standings->isNotEmpty()
                    && $standings->every(fn (Team $team) => $team->isFinished()),
                'poll_ms' => max(500, (int) config('game.poll_ms', 2000)),
            ],
            'teams' => $teams,
            'last_move' => $recentMoves[0] ?? null,
            'recent_moves' => $recentMoves,
        ];

        return ['version' => substr(md5((string) json_encode($payload)), 0, 16), ...$payload];
    }

    /**
     * Clasamentul: întâi cei care au terminat (în ordinea sosirii), apoi
     * restul după poziție. Fiecare echipă terminată primește atributul "place".
     *
     * @return Collection<int, Team>
     */
    public function standings(): Collection
    {
        $teams = Team::query()->get();

        $finished = $teams->filter(fn (Team $team) => $team->isFinished())
            ->sortBy([
                fn (Team $a, Team $b) => $a->finished_at <=> $b->finished_at,
                fn (Team $a, Team $b) => $a->id <=> $b->id,
            ])
            ->values()
            ->each(fn (Team $team, int $index) => $team->setAttribute('place', $index + 1));

        $racing = $teams->reject(fn (Team $team) => $team->isFinished())
            ->sortBy([
                fn (Team $a, Team $b) => $b->position <=> $a->position,
                fn (Team $a, Team $b) => $a->name <=> $b->name,
            ])
            ->values()
            ->each(fn (Team $team) => $team->setAttribute('place', null));

        return $finished->concat($racing)->values();
    }

    /**
     * Locul la finish al unei echipe (1, 2, 3...) sau null dacă nu a terminat.
     */
    public function placeOf(Team $team): ?int
    {
        if (! $team->isFinished()) {
            return null;
        }

        return Team::query()
            ->whereNotNull('finished_at')
            ->where(fn ($query) => $query
                ->where('finished_at', '<', $team->finished_at)
                ->orWhere(fn ($q) => $q->where('finished_at', $team->finished_at)->where('id', '<', $team->id)))
            ->count() + 1;
    }

    /**
     * @param  callable(Team): int  $target
     */
    private function transition(Team $team, callable $target, string $source): Team
    {
        $result = DB::transaction(function () use ($team, $target, $source): Team {
            /** @var Team $locked */
            $locked = Team::query()->lockForUpdate()->findOrFail($team->id);

            $this->apply($locked, $this->clamp($target($locked)), $source);

            return $locked;
        });

        $this->forgetState();

        return $result;
    }

    /**
     * Aplică noua poziție pe un model deja blocat și scrie istoricul.
     */
    private function apply(Team $locked, int $to, string $source): void
    {
        $from = $locked->position;

        if ($from === $to) {
            return;
        }

        $locked->position = $to;

        if ($to === $this->finish()) {
            $locked->finished_at ??= now();
        } else {
            $locked->finished_at = null;
        }

        $locked->save();

        $locked->moves()->create([
            'from_position' => $from,
            'to_position' => $to,
            'source' => $source,
        ]);

        $this->settings->markStarted();
    }
}
