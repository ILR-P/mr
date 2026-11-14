<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Tabla de joc
    |--------------------------------------------------------------------------
    |
    | Numărul de pătrățele normale de pe tablă. Poziția 0 este START, iar
    | poziția (squares + 1) este FINISH. Cu valoarea implicită 20, FINISH
    | este pătrățelul 21.
    |
    */

    'squares' => (int) env('GAME_SQUARES', 20),

    /*
    |--------------------------------------------------------------------------
    | Contul de administrator
    |--------------------------------------------------------------------------
    |
    | Seeder-ul creează (sau actualizează) acest cont. Înregistrarea publică
    | este dezactivată, deci acesta este singurul mod de a intra în /admin.
    |
    */

    'admin' => [
        'name' => env('ADMIN_NAME', 'Administrator'),
        'email' => env('ADMIN_EMAIL', 'admin@example.com'),
        'password' => env('ADMIN_PASSWORD'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Setup fără SSH
    |--------------------------------------------------------------------------
    |
    | Dacă este completat, ruta /setup/{token} rulează migrațiile, seeder-ul
    | și cache-urile direct din browser. Lasă-l gol după instalare ca ruta
    | să fie dezactivată (răspunde cu 404).
    |
    */

    'setup_token' => env('SETUP_TOKEN'),

];
