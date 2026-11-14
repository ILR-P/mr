<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Setările jocului, păstrate în tabelul game_settings (cheie → valoare):
 * titlul afișat pe ecran, pauza, anunțul organizatorului și ora de start.
 */
class GameSettings
{
    public const CACHE_KEY = 'game.settings';

    private const DEFAULTS = [
        'title' => 'Tabla de joc',
        'locked' => '0',
        'announcement' => '',
        'announcement_at' => '',
        'started_at' => '',
    ];

    /**
     * @return array<string, string>
     */
    public function all(): array
    {
        /** @var array<string, string> $stored */
        $stored = Cache::rememberForever(self::CACHE_KEY, fn () => DB::table('game_settings')
            ->pluck('value', 'key')
            ->map(fn ($value) => (string) $value)
            ->all());

        return [...self::DEFAULTS, ...$stored];
    }

    public function get(string $key): string
    {
        return $this->all()[$key] ?? '';
    }

    public function set(string $key, ?string $value): void
    {
        DB::table('game_settings')->updateOrInsert(
            ['key' => $key],
            ['value' => $value ?? '', 'updated_at' => now(), 'created_at' => now()],
        );

        $this->forget();
    }

    public function forget(): void
    {
        Cache::forget(self::CACHE_KEY);
        Cache::forget(GameBoard::STATE_CACHE_KEY);
    }

    public function title(): string
    {
        return $this->get('title') !== '' ? $this->get('title') : self::DEFAULTS['title'];
    }

    /** Jocul e în pauză: echipele nu pot muta (adminul poate). */
    public function isLocked(): bool
    {
        return $this->get('locked') === '1';
    }

    public function startedAt(): ?CarbonImmutable
    {
        $value = $this->get('started_at');

        return $value === '' ? null : CarbonImmutable::parse($value);
    }

    /** Pornește cronometrul la prima mutare a jocului. */
    public function markStarted(): void
    {
        if ($this->get('started_at') === '') {
            $this->set('started_at', now()->toIso8601String());
        }
    }

    public function clearStart(): void
    {
        $this->set('started_at', '');
    }

    public function announce(string $text): void
    {
        $this->set('announcement', trim($text));
        $this->set('announcement_at', trim($text) === '' ? '' : now()->toIso8601String());
    }
}
