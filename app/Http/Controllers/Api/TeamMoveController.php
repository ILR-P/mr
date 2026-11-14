<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Team;
use App\Services\GameBoard;
use App\Support\TeamPresenter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Mutările făcute de pe telefonul echipei. Tokenul din URL este singura
 * autentificare, deci rutele sunt fără sesiune/CSRF (nu expiră niciodată
 * cu 419 dacă telefonul stă deschis ore întregi).
 */
class TeamMoveController extends Controller
{
    public function move(Request $request, Team $team, GameBoard $board): JsonResponse
    {
        $validated = $request->validate([
            'delta' => ['required', 'integer', 'not_in:0', 'between:-100,100'],
        ], [
            'delta.required' => 'Alege câte pătrățele vrei să muți.',
            'delta.integer' => 'Numărul de pătrățele trebuie să fie un număr întreg.',
            'delta.not_in' => 'Numărul de pătrățele nu poate fi 0.',
            'delta.between' => 'Numărul de pătrățele este prea mare.',
        ]);

        $team = $board->move($team, (int) $validated['delta']);

        return $this->respond($team, $board);
    }

    public function undo(Team $team, GameBoard $board): JsonResponse
    {
        $updated = $board->undoLast($team);

        if ($updated === null) {
            return response()->json([
                'message' => 'Nu există nicio mutare de anulat.',
            ], 422);
        }

        return $this->respond($updated, $board);
    }

    private function respond(Team $team, GameBoard $board): JsonResponse
    {
        return response()->json([
            'team' => TeamPresenter::forTeam($team, $board),
            'state' => $board->state(),
        ])->header('Cache-Control', 'no-store, max-age=0');
    }
}
