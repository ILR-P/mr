<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\GameBoard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GameStateController extends Controller
{
    /**
     * Endpoint-ul de polling. Dacă clientul trimite ?v=<versiune> și nimic
     * nu s-a schimbat, răspunsul este minuscul: {version, unchanged: true}.
     */
    public function __invoke(Request $request, GameBoard $board): JsonResponse
    {
        $state = $board->state();

        $payload = $request->query('v') === $state['version']
            ? ['version' => $state['version'], 'unchanged' => true]
            : $state;

        return response()
            ->json($payload)
            ->header('Cache-Control', 'no-store, max-age=0');
    }
}
