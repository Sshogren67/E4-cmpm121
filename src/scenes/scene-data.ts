export interface RunTotals {
  score: number;
  lives: number;
  kills: number;
  hits: number;
  continues: number;
}

export interface CutsceneData {
  run: RunTotals;
  afterDemo: boolean;
}
