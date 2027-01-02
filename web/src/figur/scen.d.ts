// Typerna för scen.js. Själva figuren är handritad kod i JavaScript; bara den här ytan används av webben.
export type Del =
  | 'diadem' | 'axelskydd' | 'mantel' | 'väst' | 'byxor' | 'bälte' | 'handskar' | 'armskyddL' | 'armskyddR'
  | 'fotlindor' | 'klubba' | 'sköld' | 'ryggsäck'
export type Rorelse = 'stå' | 'gå' | 'dansa' | 'slå' | 'trolla'
export type Vy = 'fram' | 'rygg' | 'ansikte'

export interface Scen {
  wear(pa: Partial<Record<Del, boolean>>): void
  play(r: Rorelse): void
  view(v: Vy): void
  spin(on: boolean): void
  dispose(): void
}

export function skapaScen(stage: HTMLElement, o?: { panel?: HTMLElement | null; onLost?: () => void }): Scen
