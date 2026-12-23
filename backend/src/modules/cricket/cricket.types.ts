export type TeamSide = "home" | "away";

export type BatRuns = 0 | 1 | 2 | 3 | 4 | 6;

type Outcome =
  | {
      extraType: "none";
      isLegal: true;
      batRuns: BatRuns;
      extras: 0;
      wicket: false;
    }
  | {
      extraType: "none";
      isLegal: true;
      batRuns: 0;
      extras: 0;
      wicket: true;
    }
  | {
      extraType: "wide";
      isLegal: false;
      batRuns: 0;
      extras: 1 | 2 | 3 | 4 | 5;
      wicket: false;
    }
  | {
      extraType: "noBall";
      isLegal: false;
      batRuns: BatRuns;
      extras: 1;
      wicket: false;
    }
  | {
      extraType: "bye" | "legBye";
      isLegal: true;
      batRuns: 0;
      extras: 1 | 2 | 3 | 4;
      wicket: false;
    };

export type Delivery = Readonly<
  Outcome & {
    bowlerId: string;
  }
>;

type Innings =
  | {
      innings: 1;
      target: null;
    }
  | {
      innings: 2;
      target: number;
    };

export type ScoreSnapshot = Readonly<
  Innings & {
    matchId: string;
    cycleId: number;
    lastSeq: number;
    status: "scheduled" | "live" | "completed";
    oversPerInnings: number;
    battingSide: TeamSide;
    runs: number;
    wickets: number;
    legalBalls: number;
    strikerId: string | null;
    nonStrikerId: string | null;
  }
>;

export type CricketState = ScoreSnapshot & {
  readonly lineups: Readonly<Record<TeamSide, readonly string[]>>;
};