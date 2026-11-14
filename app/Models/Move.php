<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $team_id
 * @property int $from_position
 * @property int $to_position
 * @property string $source
 * @property bool $undone
 * @property Carbon|null $created_at
 */
#[Fillable(['team_id', 'from_position', 'to_position', 'source', 'undone'])]
class Move extends Model
{
    public const SOURCE_TEAM = 'team';

    public const SOURCE_ADMIN = 'admin';

    public const SOURCE_UNDO = 'undo';

    public const UPDATED_AT = null;

    /**
     * @return BelongsTo<Team, $this>
     */
    public function team(): BelongsTo
    {
        return $this->belongsTo(Team::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'from_position' => 'integer',
            'to_position' => 'integer',
            'undone' => 'boolean',
        ];
    }
}
