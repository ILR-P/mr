<?php

use App\Models\Team;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('teams', function (Blueprint $table) {
            $table->string('piece', 20)->default(Team::PIECES[0])->after('color');
        });

        // Echipele existente primesc piese diferite, în ordine.
        $ids = DB::table('teams')->orderBy('id')->pluck('id');

        foreach ($ids as $index => $id) {
            DB::table('teams')->where('id', $id)->update([
                'piece' => Team::PIECES[$index % count(Team::PIECES)],
            ]);
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('teams', function (Blueprint $table) {
            $table->dropColumn('piece');
        });
    }
};
