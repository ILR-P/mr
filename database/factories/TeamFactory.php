<?php

namespace Database\Factories;

use App\Models\Team;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Team>
 */
class TeamFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => 'Echipa '.fake()->unique()->firstName(),
            'color' => fake()->hexColor(),
        ];
    }

    public function at(int $position): static
    {
        return $this->state(fn () => ['position' => $position]);
    }
}
