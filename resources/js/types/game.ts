export type BoardTeam = {
    id: number;
    name: string;
    color: string;
    piece: string;
    position: number;
    finished: boolean;
    finished_at: string | null;
    place: number | null;
    rank: number;
};

export type LastMove = {
    id: number;
    team_id: number;
    team: string;
    color: string;
    from: number;
    to: number;
    source: 'team' | 'admin' | 'undo';
    at: string | null;
};

export type GameState = {
    version: string;
    squares: number;
    finish: number;
    teams: BoardTeam[];
    last_move: LastMove | null;
};

export type GameStateResponse =
    | GameState
    | { version: string; unchanged: true };
