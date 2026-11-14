<?php

namespace App\Http\Controllers;

use Illuminate\Http\Response;
use Illuminate\Support\Facades\Artisan;
use Throwable;

/**
 * Instalare fără SSH: /setup/{SETUP_TOKEN}
 *
 * Rulează migrațiile, seeder-ul și cache-urile din browser. Ruta există
 * doar cât timp SETUP_TOKEN este completat în .env; după instalare, șterge
 * valoarea din .env și ruta răspunde imediat cu 404.
 */
class SetupController extends Controller
{
    public function __invoke(string $token): Response
    {
        $expected = (string) config('game.setup_token');

        abort_if($expected === '' || ! hash_equals($expected, $token), 404);

        $steps = [
            ['migrate', ['--force' => true]],
            ['db:seed', ['--force' => true]],
            ['storage:link', []],
            ['optimize:clear', []],
            ['route:cache', []],
            ['view:cache', []],
        ];

        $output = '';

        foreach ($steps as [$command, $arguments]) {
            $output .= "$ php artisan {$command}\n";

            try {
                Artisan::call($command, $arguments);
                $output .= trim(Artisan::output())."\n\n";
            } catch (Throwable $e) {
                $output .= 'EROARE: '.$e->getMessage()."\n\n";
            }
        }

        $output .= "Gata. IMPORTANT: acum șterge valoarea SETUP_TOKEN din .env, ca această pagină să fie dezactivată.\n";
        $output .= "(config:cache nu se rulează aici intenționat, ca ștergerea tokenului să aibă efect imediat.)\n";

        return response($output, 200, ['Content-Type' => 'text/plain; charset=utf-8']);
    }
}
