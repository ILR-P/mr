<?php

namespace App\Support;

use App\Models\Move;
use App\Models\Team;
use App\Services\GameBoard;

final class TeamPresenter
{
    /**
     * Datele unei echipe pentru pagina ei de pe telefon.
     *
     * @return array{id: int, name: string, color: string, piece: string, position: int, finished: bool, finished_at: string|null, place: int|null, can_undo: bool}
     */
    public static function forTeam(Team $team, GameBoard $board): array
    {
        return [
            'id' => $team->id,
            'name' => $team->name,
            'color' => $team->color,
            'piece' => $team->piece,
            'position' => $team->position,
            'finished' => $team->isFinished(),
            'finished_at' => $team->finished_at?->toIso8601String(),
            'place' => $board->placeOf($team),
            'can_undo' => $team->moves()
                ->where('undone', false)
                ->where('source', '!=', Move::SOURCE_UNDO)
                ->exists(),
        ];
    }
}
