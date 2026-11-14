export type BoardTeam = {
    id: number;
    name: string;
    color: string;
    piece: string;
    position: number;
    finished: boolean;
    finished_at: string | null;
    /** Secunde de la prima mutare a jocului până la finish. */
    finish_seconds: number | null;
    place: number | null;
    rank: number;
};

export type GameMove = {
    id: number;
    team_id: number;
    team: string;
    color: string;
    piece: string;
    from: number;
    to: number;
    source: 'team' | 'admin' | 'undo';
    at: string | null;
};

/** @deprecated folosește GameMove */
export type LastMove = GameMove;

export type GameInfo = {
    title: string;
    /** Pauză: echipele nu pot muta. */
    locked: boolean;
    announcement: { text: string; at: string } | null;
    started_at: string | null;
    all_finished: boolean;
    poll_ms: number;
};

export type GameState = {
    version: string;
    squares: number;
    finish: number;
    game: GameInfo;
    teams: BoardTeam[];
    last_move: GameMove | null;
    recent_moves: GameMove[];
};

export type GameStateResponse =
    | GameState
    | { version: string; unchanged: true };
