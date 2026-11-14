<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\TeamRequest;
use App\Models\Move;
use App\Models\Team;
use App\Services\GameBoard;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class GameAdminController extends Controller
{
    public function index(GameBoard $board): Response
    {
        return Inertia::render('admin/Index', [
            ...$this->teamsPayload($board),
            'moves' => Move::query()
                ->with('team:id,name,color')
                ->latest('id')
                ->limit(150)
                ->get()
                ->map(fn (Move $move) => [
                    'id' => $move->id,
                    'team' => $move->team?->name,
                    'color' => $move->team?->color,
                    'from' => $move->from_position,
                    'to' => $move->to_position,
                    'source' => $move->source,
                    'undone' => $move->undone,
                    'at' => $move->created_at?->toIso8601String(),
                ]),
        ]);
    }

    public function qr(GameBoard $board): Response
    {
        return Inertia::render('admin/QrCodes', $this->teamsPayload($board));
    }

    public function store(TeamRequest $request): RedirectResponse
    {
        Team::create($request->validated());

        return $this->toast('Echipa a fost adăugată.');
    }

    public function update(TeamRequest $request, Team $team): RedirectResponse
    {
        $team->update($request->validated());

        return $this->toast('Echipa a fost actualizată.');
    }

    public function destroy(Team $team): RedirectResponse
    {
        $team->delete();

        return $this->toast('Echipa a fost ștearsă.');
    }

    public function position(Request $request, Team $team, GameBoard $board): RedirectResponse
    {
        $validated = $request->validate([
            'position' => ['nullable', 'integer', 'between:0,'.$board->finish()],
            'delta' => ['nullable', 'integer', 'between:-100,100'],
        ], [
            'position.between' => 'Poziția trebuie să fie între 0 și '.$board->finish().'.',
        ]);

        if (isset($validated['position'])) {
            $board->setPosition($team, (int) $validated['position']);
        } elseif (isset($validated['delta'])) {
            $board->move($team, (int) $validated['delta'], Move::SOURCE_ADMIN);
        }

        return back();
    }

    public function regenerateToken(Team $team): RedirectResponse
    {
        $team->forceFill(['token' => Team::generateToken()])->save();

        return $this->toast("Link nou generat pentru {$team->name}. Linkul vechi nu mai funcționează.");
    }

    public function reset(GameBoard $board): RedirectResponse
    {
        $board->reset();

        return $this->toast('Jocul a fost resetat. Toate echipele sunt la START.');
    }

    private function toast(string $message): RedirectResponse
    {
        Inertia::flash('toast', ['type' => 'success', 'message' => $message]);

        return back();
    }

    /**
     * @return array{state: array<string, mixed>, teams: array<int, array<string, mixed>>, pieces: list<string>}
     */
    private function teamsPayload(GameBoard $board): array
    {
        $state = $board->state();

        $teams = Team::query()->orderBy('id')->get()->map(fn (Team $team) => [
            'id' => $team->id,
            'name' => $team->name,
            'color' => $team->color,
            'piece' => $team->piece,
            'position' => $team->position,
            'finished' => $team->isFinished(),
            'url' => route('team.show', $team->token),
        ])->values()->all();

        return ['state' => $state, 'teams' => $teams, 'pieces' => Team::PIECES];
    }
}
