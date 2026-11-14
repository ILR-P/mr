<?php

use App\Http\Controllers\Api\GameStateController;
use App\Http\Controllers\Api\TeamMoveController;
use Illuminate\Support\Facades\Route;

/*
| Rute fără sesiune și fără CSRF (grupul "api"), cu prefixul /api.
| Starea este interogată prin polling la ~2 secunde de toate ecranele.
| Endpoint-ul de stare e doar citire, deci nu are rate limiter: limitatorul
| ar scrie în tabelul cache la fiecare poll (zeci de scrieri pe secundă).
*/

Route::get('stare', GameStateController::class)->name('api.state');

Route::prefix('echipa/{team:token}')
    ->middleware('throttle:team-moves')
    ->controller(TeamMoveController::class)
    ->group(function () {
        Route::post('muta', 'move')->name('api.team.move');
        Route::post('anuleaza', 'undo')->name('api.team.undo');
    });
