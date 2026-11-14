<?php

namespace App\Models;

use App\Services\GameBoard;
use Carbon\CarbonInterface;
use Database\Factories\TeamFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * @property int $id
 * @property string $name
 * @property string $color
 * @property string $piece
 * @property string $token
 * @property int $position
 * @property CarbonInterface|null $finished_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['name', 'color', 'piece'])]
#[Hidden(['token'])]
class Team extends Model
{
    /** @use HasFactory<TeamFactory> */
    use HasFactory;

    /**
     * Piesele 3D disponibile (cheile sunt folosite de frontend).
     *
     * @var list<string>
     */
    public const PIECES = [
        'rocket', 'duck', 'robot', 'ufo', 'sailboat', 'crown', 'cat', 'dino',
        'ghost', 'snowman', 'cactus', 'donut', 'mushroom', 'balloon', 'car', 'penguin',
    ];

    protected $attributes = [
        'position' => 0,
    ];

    protected static function booted(): void
    {
        static::creating(function (Team $team): void {
            $team->token ??= static::generateToken();
            $team->piece ??= static::nextFreePiece();
        });

        // Orice schimbare a unei echipe trebuie să ajungă imediat pe ecrane.
        $forget = fn () => Cache::forget(GameBoard::STATE_CACHE_KEY);
        static::saved($forget);
        static::deleted($forget);
    }

    /**
     * Prima piesă nefolosită de altă echipă (sau cea mai rar folosită).
     */
    public static function nextFreePiece(): string
    {
        $used = static::query()->pluck('piece')->countBy();

        return collect(self::PIECES)
            ->sortBy(fn (string $piece) => $used->get($piece, 0))
            ->first() ?? self::PIECES[0];
    }

    public static function generateToken(): string
    {
        return Str::random(40);
    }

    /**
     * @return HasMany<Move, $this>
     */
    public function moves(): HasMany
    {
        return $this->hasMany(Move::class);
    }

    public function isFinished(): bool
    {
        return $this->finished_at !== null;
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'finished_at' => 'datetime',
        ];
    }
}
