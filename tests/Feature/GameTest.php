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
