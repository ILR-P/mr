<?php

namespace App\Providers;

use App\Models\Team;
use Carbon\CarbonImmutable;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();
        $this->configureRateLimiting();
    }

    /**
     * Limite pentru rutele de joc. Telefoanele dintr-o rețea Wi-Fi au de obicei
     * același IP public, de aceea mutările sunt limitate per echipă (token).
     */
    protected function configureRateLimiting(): void
    {
        RateLimiter::for('team-moves', function (Request $request) {
            // Limitatorul rulează înainte de route model binding, deci aici avem încă tokenul.
            $team = $request->route('team');

            return Limit::perMinute(240)->by('team:'.($team instanceof Team ? $team->token : (string) $team));
        });
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }
}
