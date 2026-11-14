<?php

use App\Http\Controllers\Admin\GameAdminController;
use App\Http\Controllers\BoardController;
use App\Http\Controllers\SetupController;
use Illuminate\Support\Facades\Route;

// Tabla mare (proiector / TV)
Route::get('/', [BoardController::class, 'index'])->name('home');

// Pagina echipei pe telefon (link unic cu token, fără cont)
Route::get('echipa/{team:token}', [BoardController::class, 'team'])->name('team.show');

// Panou admin
Route::middleware(['auth', 'verified'])->group(function () {
    Route::redirect('dashboard', '/admin')->name('dashboard');

    Route::prefix('admin')->name('admin.')->controller(GameAdminController::class)->group(function () {
        Route::get('/', 'index')->name('index');
        Route::get('qr', 'qr')->name('qr');
        Route::post('echipe', 'store')->name('teams.store');
        Route::put('echipe/{team}', 'update')->name('teams.update');
        Route::delete('echipe/{team}', 'destroy')->name('teams.destroy');
        Route::post('echipe/{team}/pozitie', 'position')->name('teams.position');
        Route::post('echipe/{team}/token', 'regenerateToken')->name('teams.token');
        Route::post('reset', 'reset')->name('reset');
        Route::post('setari', 'settings')->name('settings');
        Route::get('istoric.csv', 'exportHistory')->name('history.csv');
    });
});

// Instalare fără SSH (activă doar cât SETUP_TOKEN este setat în .env)
Route::get('setup/{token}', SetupController::class)->middleware('throttle:5,1')->name('setup');

require __DIR__.'/settings.php';
