<?php

namespace App\Services;

use App\Models\Move;
use App\Models\Team;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Toată logica tablei de joc: mutări atomice, limitare 0..FINISH,
 * detectarea finish-ului, anulare și clasament.
 */
class GameBoard
{
    public const START = 0;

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
        return DB::transaction(function () use ($team): ?Team {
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
    }

    /**
     * Starea completă a jocului, așa cum o primesc ecranele prin polling.
     *
     * @return array{version: string, squares: int, finish: int, teams: array<int, array<string, mixed>>, last_move: array<string, mixed>|null}
     */
    public function state(): array
    {
        $teams = $this->standings()->map(fn (Team $team, int $index) => [
            'id' => $team->id,
            'name' => $team->name,
            'color' => $team->color,
            'piece' => $team->piece,
            'position' => $team->position,
            'finished' => $team->isFinished(),
            'finished_at' => $team->finished_at?->toIso8601String(),
            'place' => $team->getAttribute('place'),
            'rank' => $index + 1,
        ])->values()->all();

        /** @var Move|null $lastMove */
        $lastMove = Move::query()->with('team:id,name,color')->latest('id')->first();

        $lastMovePayload = $lastMove === null || $lastMove->team === null ? null : [
            'id' => $lastMove->id,
            'team_id' => $lastMove->team_id,
            'team' => $lastMove->team->name,
            'color' => $lastMove->team->color,
            'from' => $lastMove->from_position,
            'to' => $lastMove->to_position,
            'source' => $lastMove->source,
            'at' => $lastMove->created_at?->toIso8601String(),
        ];

        $payload = [
            'squares' => $this->squares(),
            'finish' => $this->finish(),
            'teams' => $teams,
            'last_move' => $lastMovePayload,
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
        return DB::transaction(function () use ($team, $target, $source): Team {
            /** @var Team $locked */
            $locked = Team::query()->lockForUpdate()->findOrFail($team->id);

            $this->apply($locked, $this->clamp($target($locked)), $source);

            return $locked;
        });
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
    }
}
