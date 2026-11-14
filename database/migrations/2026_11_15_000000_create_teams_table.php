<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('teams', function (Blueprint $table) {
            $table->id();
            $table->string('name', 40);
            $table->string('color', 7);
            $table->string('token', 64)->unique();
            $table->unsignedTinyInteger('position')->default(0);
            $table->timestamp('finished_at')->nullable();
            $table->timestamps();
        });

        Schema::create('moves', function (Blueprint $table) {
            $table->id();
            $table->foreignId('team_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('from_position');
            $table->unsignedTinyInteger('to_position');
            $table->string('source', 10)->default('team');
            $table->boolean('undone')->default(false);
            $table->timestamp('created_at')->nullable();

            $table->index(['team_id', 'undone']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('moves');
        Schema::dropIfExists('teams');
    }
};
