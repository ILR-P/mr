<?php

namespace Database\Seeders;

use App\Models\Team;
use App\Models\User;
use App\Services\GameBoard;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     *
     * Poate fi rulat de mai multe ori: actualizează contul de admin și
     * adaugă echipele de test doar dacă nu există încă nicio echipă.
     */
    public function run(): void
    {
        $this->seedAdmin();
        $this->seedTeams();

        // Evenimentele modelelor sunt oprite aici, deci golim cache-ul de mână.
        app(GameBoard::class)->forgetState();
    }

    private function seedAdmin(): void
    {
        $password = config('game.admin.password');

        if (blank($password)) {
            $this->command?->warn('ADMIN_PASSWORD nu este setat în .env — contul de admin nu a fost creat.');

            return;
        }

        $user = User::firstOrNew(['email' => config('game.admin.email')]);
        $user->name = (string) config('game.admin.name');
        $user->password = Hash::make((string) $password);
        $user->save();

        if (! $user->hasVerifiedEmail()) {
            $user->markEmailAsVerified();
        }

        $this->command?->info("Cont admin: {$user->email}");
    }

    private function seedTeams(): void
    {
        if (Team::query()->exists()) {
            return;
        }

        $teams = [
            ['name' => 'Echipa Roșie', 'color' => '#e53935', 'piece' => 'rocket'],
            ['name' => 'Echipa Albastră', 'color' => '#1e88e5', 'piece' => 'duck'],
            ['name' => 'Echipa Verde', 'color' => '#43a047', 'piece' => 'robot'],
        ];

        foreach ($teams as $team) {
            // creating() din model nu rulează sub WithoutModelEvents, deci setăm tokenul explicit.
            $model = new Team($team);
            $model->token = Team::generateToken();
            $model->save();
        }
    }
}
