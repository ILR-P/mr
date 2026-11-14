<?php

namespace App\Http\Controllers;

use App\Models\Team;
use App\Services\GameBoard;
use App\Support\TeamPresenter;
use Inertia\Inertia;
use Inertia\Response;

class BoardController extends Controller
{
    /**
     * Tabla mare (proiector / TV).
     */
    public function index(GameBoard $board): Response
    {
        return Inertia::render('Board', [
            'initialState' => $board->state(),
        ]);
    }

    /**
     * Pagina unei echipe, deschisă pe telefon prin link-ul cu token.
     */
    public function team(Team $team, GameBoard $board): Response
    {
        return Inertia::render('Team', [
            'team' => TeamPresenter::forTeam($team, $board),
            'token' => $team->token,
            'initialState' => $board->state(),
        ]);
    }
}
