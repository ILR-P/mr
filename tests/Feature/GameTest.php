<?php

use App\Models\Move;
use App\Models\Team;
use App\Models\User;
use App\Services\GameBoard;
use Illuminate\Support\Carbon;
use Illuminate\Testing\TestResponse;

function moveTeam(Team $team, int $delta): TestResponse
{
    return test()->postJson(route('api.team.move', $team->token), ['delta' => $delta]);
}

test('o echipă poate muta înainte și înapoi', function () {
    $team = Team::factory()->create();

    moveTeam($team, 3)->assertOk()->assertJsonPath('team.position', 3);
    moveTeam($team, -1)->assertOk()->assertJsonPath('team.position', 2);
    moveTeam($team, 5)->assertOk()->assertJsonPath('team.position', 7);

    expect($team->fresh()->position)->toBe(7)
        ->and(Move::count())->toBe(3);
});

test('poziția nu coboară sub START (0)', function () {
    $team = Team::factory()->at(2)->create();

    moveTeam($team, -5)->assertOk()->assertJsonPath('team.position', 0);

    expect($team->fresh()->position)->toBe(0);
});

test('poziția nu trece de FINISH (21)', function () {
    $team = Team::factory()->at(18)->create();

    moveTeam($team, 5)
        ->assertOk()
        ->assertJsonPath('team.position', 21)
        ->assertJsonPath('team.finished', true)
        ->assertJsonPath('team.place', 1);

    expect($team->fresh()->position)->toBe(21);
});

test('o mutare care nu schimbă poziția nu intră în istoric', function () {
    $team = Team::factory()->create();

    moveTeam($team, -1)->assertOk();

    expect(Move::count())->toBe(0);
});

test('delta 0 sau lipsă este respinsă', function () {
    $team = Team::factory()->create();

    moveTeam($team, 0)->assertUnprocessable()->assertJsonValidationErrors('delta');
    $this->postJson(route('api.team.move', $team->token), [])->assertUnprocessable();
});

test('finish-ul este detectat și clasamentul ține ordinea sosirii', function () {
    $first = Team::factory()->at(20)->create(['name' => 'Alfa']);
    $second = Team::factory()->at(19)->create(['name' => 'Beta']);
    $third = Team::factory()->at(10)->create(['name' => 'Gama']);

    Carbon::setTestNow('2026-11-15 10:00:00');
    moveTeam($first, 1)->assertJsonPath('team.place', 1);

    Carbon::setTestNow('2026-11-15 10:00:05');
    moveTeam($second, 2)->assertJsonPath('team.place', 2);

    $state = $this->getJson(route('api.state'))->assertOk()->json();

    expect(collect($state['teams'])->pluck('name')->all())->toBe(['Alfa', 'Beta', 'Gama'])
        ->and($state['teams'][0]['place'])->toBe(1)
        ->and($state['teams'][1]['place'])->toBe(2)
        ->and($state['teams'][2]['place'])->toBeNull()
        ->and($state['teams'][2]['finished'])->toBeFalse()
        ->and($state['finish'])->toBe(21);

    Carbon::setTestNow();
});

test('o echipă care dă înapoi de pe FINISH își pierde locul', function () {
    $first = Team::factory()->at(20)->create(['name' => 'Alfa']);
    $second = Team::factory()->at(20)->create(['name' => 'Beta']);

    Carbon::setTestNow('2026-11-15 10:00:00');
    moveTeam($first, 1);
    Carbon::setTestNow('2026-11-15 10:00:10');
    moveTeam($second, 1)->assertJsonPath('team.place', 2);

    // Alfa a greșit și dă înapoi -> Beta urcă pe locul 1
    moveTeam($first, -1)
        ->assertJsonPath('team.finished', false)
        ->assertJsonPath('team.place', null);

    expect($first->fresh()->finished_at)->toBeNull()
        ->and(app(GameBoard::class)->placeOf($second->fresh()))->toBe(1);

    // Când Alfa revine la finish, ajunge după Beta
    Carbon::setTestNow('2026-11-15 10:00:20');
    moveTeam($first, 1)->assertJsonPath('team.place', 2);

    Carbon::setTestNow();
});

test('anularea ultimei mutări readuce pionul pe poziția anterioară', function () {
    $team = Team::factory()->create();

    moveTeam($team, 4);
    moveTeam($team, 3);

    $this->postJson(route('api.team.undo', $team->token))
        ->assertOk()
        ->assertJsonPath('team.position', 4);

    $this->postJson(route('api.team.undo', $team->token))
        ->assertOk()
        ->assertJsonPath('team.position', 0);

    $this->postJson(route('api.team.undo', $team->token))
        ->assertUnprocessable()
        ->assertJsonPath('message', 'Nu există nicio mutare de anulat.');
});

test('tokenul invalid de echipă dă 404', function () {
    Team::factory()->create();

    $this->get('/echipa/token-inexistent')->assertNotFound();
    $this->postJson('/api/echipa/token-inexistent/muta', ['delta' => 1])->assertNotFound();
    $this->postJson('/api/echipa/token-inexistent/anuleaza')->assertNotFound();
});

test('pagina echipei se deschide cu tokenul corect', function () {
    $team = Team::factory()->at(5)->create();

    $this->get(route('team.show', $team->token))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('Team')
            ->where('team.id', $team->id)
            ->where('team.position', 5)
            ->has('initialState.teams', 1));
});

test('tabla principală este publică', function () {
    Team::factory()->count(3)->create();

    $this->get(route('home'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('Board')->has('initialState.teams', 3));
});

test('endpoint-ul de polling răspunde scurt când nimic nu s-a schimbat', function () {
    $team = Team::factory()->create();

    $version = $this->getJson(route('api.state'))->assertOk()->json('version');

    $this->getJson(route('api.state', ['v' => $version]))
        ->assertOk()
        ->assertExactJson(['version' => $version, 'unchanged' => true]);

    moveTeam($team, 1);

    $this->getJson(route('api.state', ['v' => $version]))
        ->assertOk()
        ->assertJsonMissingPath('unchanged')
        ->assertJsonPath('teams.0.position', 1);
});

test('tokenul echipei nu apare în starea publică', function () {
    $team = Team::factory()->create();

    expect($this->getJson(route('api.state'))->getContent())->not->toContain($team->token);
});

test('vizitatorii nu au acces la panoul de admin', function () {
    $team = Team::factory()->create();

    $this->get(route('admin.index'))->assertRedirect(route('login'));
    $this->post(route('admin.reset'))->assertRedirect(route('login'));
    $this->post(route('admin.teams.position', $team), ['position' => 21])->assertRedirect(route('login'));

    expect($team->fresh()->position)->toBe(0);
});

test('adminul poate gestiona echipele și jocul', function () {
    $this->actingAs(User::factory()->create());

    $this->get(route('admin.index'))->assertOk()->assertInertia(fn ($page) => $page->component('admin/Index'));

    $this->post(route('admin.teams.store'), ['name' => 'Echipa Mov', 'color' => '#8e24aa'])
        ->assertRedirect();
    $team = Team::where('name', 'Echipa Mov')->firstOrFail();
    expect($team->token)->toHaveLength(40);

    $this->post(route('admin.teams.store'), ['name' => 'Echipa Mov', 'color' => 'mov'])
        ->assertSessionHasErrors(['name', 'color']);

    $this->put(route('admin.teams.update', $team), ['name' => 'Echipa Violet', 'color' => '#000000'])
        ->assertRedirect();
    expect($team->fresh()->name)->toBe('Echipa Violet');

    $this->post(route('admin.teams.position', $team), ['position' => 21])->assertRedirect();
    expect($team->fresh()->position)->toBe(21)->and($team->fresh()->isFinished())->toBeTrue();

    $this->post(route('admin.teams.position', $team), ['delta' => -3])->assertRedirect();
    expect($team->fresh()->position)->toBe(18);

    $oldToken = $team->token;
    $this->post(route('admin.teams.token', $team))->assertRedirect();
    expect($team->fresh()->token)->not->toBe($oldToken);
    $this->get(route('team.show', $oldToken))->assertNotFound();

    $this->post(route('admin.reset'))->assertRedirect();
    expect($team->fresh()->position)->toBe(0)
        ->and($team->fresh()->finished_at)->toBeNull()
        ->and(Move::count())->toBe(0);

    $this->delete(route('admin.teams.destroy', $team))->assertRedirect();
    expect(Team::count())->toBe(0);
});

test('înregistrarea publică este dezactivată', function () {
    $this->get('/register')->assertNotFound();
});

test('ruta de setup este dezactivată fără SETUP_TOKEN', function () {
    config(['game.setup_token' => null]);

    $this->get('/setup/orice')->assertNotFound();

    config(['game.setup_token' => 'secret-de-test']);

    $this->get('/setup/gresit')->assertNotFound();
});

test('seeder-ul creează adminul și 3 echipe de test', function () {
    config(['game.admin.email' => 'admin@test.ro', 'game.admin.password' => 'parola-test']);

    $this->seed();

    expect(User::where('email', 'admin@test.ro')->exists())->toBeTrue()
        ->and(Team::count())->toBe(3)
        ->and(Team::pluck('token')->filter()->count())->toBe(3);
});

test('echipele noi primesc automat piese diferite', function () {
    $teams = Team::factory()->count(count(Team::PIECES))->create();

    expect($teams->pluck('piece')->unique()->count())->toBe(count(Team::PIECES))
        ->and(Team::PIECES)->toContain(...$teams->pluck('piece')->all());

    // După ce toate piesele sunt folosite, se refolosește una existentă.
    expect(Team::PIECES)->toContain(Team::factory()->create()->piece);
});

test('piesa apare în starea jocului și poate fi schimbată din admin', function () {
    $team = Team::factory()->create(['piece' => 'rocket']);

    $this->getJson(route('api.state'))->assertJsonPath('teams.0.piece', 'rocket');

    $this->actingAs(User::factory()->create());

    $this->put(route('admin.teams.update', $team), [
        'name' => $team->name, 'color' => '#112233', 'piece' => 'penguin',
    ])->assertRedirect()->assertSessionHasNoErrors();
    expect($team->fresh()->piece)->toBe('penguin');

    $this->put(route('admin.teams.update', $team), [
        'name' => $team->name, 'color' => '#112233', 'piece' => 'tanc',
    ])->assertSessionHasErrors('piece');
    expect($team->fresh()->piece)->toBe('penguin');
});

test('cronometrul pornește la prima mutare și se resetează odată cu jocul', function () {
    $team = Team::factory()->at(19)->create();

    expect($this->getJson(route('api.state'))->json('game.started_at'))->toBeNull();

    Carbon::setTestNow('2026-11-15 10:00:00');
    moveTeam($team, 1);
    Carbon::setTestNow('2026-11-15 10:02:05');
    moveTeam($team, 1)->assertJsonPath('team.finished', true);

    $state = $this->getJson(route('api.state'))->json();

    expect($state['game']['started_at'])->not->toBeNull()
        ->and($state['teams'][0]['finish_seconds'])->toBe(125)
        ->and($state['game']['all_finished'])->toBeTrue();

    app(GameBoard::class)->reset();

    $state = $this->getJson(route('api.state'))->json();

    expect($state['game']['started_at'])->toBeNull()
        ->and($state['game']['all_finished'])->toBeFalse()
        ->and($state['teams'][0]['finish_seconds'])->toBeNull();

    Carbon::setTestNow();
});

test('starea conține ultimele mutări și setările jocului', function () {
    $team = Team::factory()->create(['name' => 'Alfa']);

    foreach (range(1, 8) as $i) {
        moveTeam($team, 1);
    }

    $state = $this->getJson(route('api.state'))->json();

    expect($state['recent_moves'])->toHaveCount(6)
        ->and($state['recent_moves'][0]['to'])->toBe(8)
        ->and($state['recent_moves'][0]['team'])->toBe('Alfa')
        ->and($state['last_move']['id'])->toBe($state['recent_moves'][0]['id'])
        ->and($state['game']['title'])->toBe('Tabla de joc')
        ->and($state['game']['locked'])->toBeFalse()
        ->and($state['game']['announcement'])->toBeNull()
        ->and($state['game']['poll_ms'])->toBe(2000);
});

test('starea din cache se actualizează imediat după orice schimbare', function () {
    $team = Team::factory()->create(['name' => 'Alfa']);

    // Prima cerere pune starea în cache.
    $this->getJson(route('api.state'))->assertJsonPath('teams.0.position', 0);

    moveTeam($team, 4);
    $this->getJson(route('api.state'))->assertJsonPath('teams.0.position', 4);

    $team->update(['name' => 'Beta']);
    $this->getJson(route('api.state'))->assertJsonPath('teams.0.name', 'Beta');

    $team->delete();
    $this->getJson(route('api.state'))->assertJsonCount(0, 'teams');
});

test('în pauză echipele nu pot muta, dar adminul poate', function () {
    $team = Team::factory()->at(5)->create();
    $this->actingAs(User::factory()->create());

    $this->post(route('admin.settings'), ['locked' => true])->assertRedirect();

    $this->getJson(route('api.state'))->assertJsonPath('game.locked', true);

    moveTeam($team, 2)
        ->assertStatus(423)
        ->assertJsonPath('locked', true)
        ->assertJsonPath('message', 'Jocul este în pauză. Așteaptă semnalul organizatorului.');
    $this->postJson(route('api.team.undo', $team->token))->assertStatus(423);
    expect($team->fresh()->position)->toBe(5);

    $this->post(route('admin.teams.position', $team), ['delta' => 2])->assertRedirect();
    expect($team->fresh()->position)->toBe(7);

    $this->post(route('admin.settings'), ['locked' => false])->assertRedirect();
    moveTeam($team, 1)->assertOk()->assertJsonPath('team.position', 8);
});

test('adminul poate schimba titlul și trimite un anunț', function () {
    $this->actingAs(User::factory()->create());

    $this->post(route('admin.settings'), ['title' => 'Cupa Verii'])->assertRedirect();
    $this->post(route('admin.settings'), ['announcement' => 'Pauză 10 minute!'])->assertRedirect();

    $state = $this->getJson(route('api.state'))->json();

    expect($state['game']['title'])->toBe('Cupa Verii')
        ->and($state['game']['announcement']['text'])->toBe('Pauză 10 minute!')
        ->and($state['game']['announcement']['at'])->not->toBeEmpty();

    $this->post(route('admin.settings'), ['announcement' => ''])->assertRedirect();
    expect($this->getJson(route('api.state'))->json('game.announcement'))->toBeNull();

    $this->post(route('admin.settings'), ['title' => ''])->assertSessionHasErrors('title');
    $this->post(route('admin.settings'), ['announcement' => str_repeat('a', 141)])
        ->assertSessionHasErrors('announcement');
});

test('vizitatorii nu pot schimba setările sau exporta istoricul', function () {
    $this->post(route('admin.settings'), ['locked' => true])->assertRedirect(route('login'));
    $this->get(route('admin.history.csv'))->assertRedirect(route('login'));

    expect($this->getJson(route('api.state'))->json('game.locked'))->toBeFalse();
});

test('adminul poate exporta istoricul mutărilor în CSV', function () {
    $team = Team::factory()->create(['name' => 'Echipa Roșie']);
    moveTeam($team, 3);
    moveTeam($team, -1);
    $this->postJson(route('api.team.undo', $team->token));

    $this->actingAs(User::factory()->create());

    $response = $this->get(route('admin.history.csv'))->assertOk();
    $csv = $response->streamedContent();

    expect($response->headers->get('content-disposition'))->toContain('istoric-mutari-')
        ->and($csv)->toContain('Echipa Roșie')
        ->and($csv)->toContain('anulare')
        ->and(substr_count(trim($csv), "\n"))->toBe(3);
});

test('pagina echipei știe dacă există o mutare de anulat', function () {
    $team = Team::factory()->create();

    $this->get(route('team.show', $team->token))
        ->assertInertia(fn ($page) => $page->where('team.can_undo', false));

    moveTeam($team, 2)->assertJsonPath('team.can_undo', true);

    $this->postJson(route('api.team.undo', $team->token))->assertJsonPath('team.can_undo', false);
});
