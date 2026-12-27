import type { Exercise, Target } from './generator';
import { targetsOf } from './generator';
import { ornamentsOf, type ExtraNote, type Judge, type NoteStatus } from './judge';

/**
 * What each explanation of a key costs. The way through the page with the lowest sum is taken for what the
 * student did: a wrong key next to a note left out weighs less than going back, and going back weighs less than
 * two wrong keys in a row.
 */
const EXTRA = 1,
  MISSED = 0.75,
  /** The hands are never exactly together: a note of the instant before that comes a little late. */
  BEHIND = 0.15,
  ORNAMENT = 0.05,
  BACK = 1.5,
  /** Going on from much further ahead, as after a memory slip. */
  LEAP = 8,
  /** Following a repeat sign: as good as going straight on, which wins only when the keys do not tell. */
  SIGN = 0.05;
/** Keys pressed this long (in seconds) before the first note of the piece were not part of it. */
const WARMING = 2;
/** So many moments left out before the first note are a start in the middle of the piece. */
const MIDDLE = 4;

/** The notes that sound at one instant of the page. */
interface Moment {
  tick: number;
  targets: Target[];
  /** Its keys: where both hands meet on one, it is a single key. */
  midis: number[];
  /** One bit for each key. */
  all: number;
  /** Keys of the ornaments heard from here to the next moment. */
  ornaments: ReadonlySet<number>;
}
/** Where the signs of the page lead: back to the start of a repeat, or over the ending of the first time. */
interface Route {
  /** Moments before the sign, and before the place where it leads. */
  leave: number;
  enter: number;
  /** For a repeat, moments before its last bar. */
  last?: number;
}
function routesOf({ printed }: Exercise, moments: Moment[]): Route[] {
  const before = (tick: number) => moments.filter(m => m.tick < tick).length;
  const routes: Route[] = [];
  const measures = printed?.measures ?? [];
  let start = 0,
    /** Start of the first ending. */
    first: number | undefined;
  measures.forEach(({ tick, ticks, repeatFrom, repeatTo, ending }, i) => {
    if (repeatFrom) start = tick;
    if (ending === 1) first = tick;
    if (!repeatTo) return;
    const end = tick + ticks;
    routes.push({ leave: before(end), enter: before(start), last: before(tick) });
    if (first !== undefined && measures[i + 1]?.ending === 2)
      routes.push({ leave: before(first), enter: before(end) });
    // Another repeat without a sign of its own goes back to here.
    start = end;
    first = undefined;
  });
  return routes.filter(r => r.leave && r.enter < moments.length && r.leave !== r.enter);
}
/** The piece from a start, or from a repeat sign, to where the student got before the next one. */
interface Pass {
  from: number;
  furthest: number;
  /** Endings that belong to another time. */
  over: Route[];
  /** Notes played in it. */
  seen: Set<string>;
}
const bits = (mask: number) => {
  let count = 0;
  for (let rest = mask; rest; rest &= rest - 1) count++;
  return count;
};

/**
 * "Livre": nothing waits and nothing clicks. The student plays as at the piano, with stops, wrong keys, notes left
 * out and bars played again, and the judge follows on the page, with its repeats or without them. What each key was
 * is only settled at the end, when everything is known.
 */
export class FollowJudge implements Judge {
  targets: Target[];
  readonly statuses = new Map<string, NoteStatus>();
  readonly extras: ExtraNote[] = [];
  readonly played = new Map<string, number>();
  /** Where the student was when they went back to play something again. */
  readonly returns: number[] = [];
  readonly breaks = new Set<number>();
  private readonly moments: Moment[] = [];
  private readonly keys: { midi: number; at: number }[] = [];
  /** For each key, the moment before it on the best way to each moment. 0 is before the first note. */
  private readonly ways: Int32Array[] = [];
  private readonly routes: Route[];
  /** For each key, the route taken to each moment, counted from 1; 0 when none was. */
  private readonly taken: Uint8Array[] = [];
  private cost: Float64Array;
  /** Keys of its moment already played, on the best way to it. */
  private mask: Uint32Array;
  /** Keys of the moment before that were still to be played when it moved on. */
  private left: Uint32Array;
  /** Cost of leaving out everything before each moment. */
  private readonly skipped: Float64Array;

  constructor(exercise: Exercise) {
    this.targets = targetsOf(exercise);
    for (const target of this.targets) {
      const last = this.moments.at(-1);
      if (last?.tick === target.tick) last.targets.push(target);
      else
        this.moments.push({ tick: target.tick, targets: [target], midis: [], all: 0, ornaments: new Set() });
    }
    const ornaments = ornamentsOf(exercise);
    this.moments.forEach((moment, i) => {
      const next = this.moments[i + 1]?.tick ?? Infinity;
      moment.midis = [...new Set(moment.targets.map(t => t.midi))];
      moment.all = 2 ** moment.midis.length - 1;
      moment.ornaments = new Set(
        ornaments.filter(o => o.to >= moment.tick && o.from <= next).map(o => o.midi),
      );
    });
    this.routes = routesOf(exercise, this.moments);
    const size = this.moments.length + 1;
    this.cost = new Float64Array(size).fill(Infinity);
    this.cost[0] = 0;
    this.mask = new Uint32Array(size);
    this.left = new Uint32Array(size);
    this.skipped = new Float64Array(size + 1);
    for (let j = 1; j < size; j++)
      this.skipped[j + 1] = this.skipped[j] + MISSED * this.moments[j - 1].midis.length;
  }

  /** `at` in seconds, from any start. */
  press(midi: number, at: number) {
    const { cost, mask, left, moments, skipped } = this,
      size = cost.length;
    this.keys.push({ midi, at });
    const nextCost = new Float64Array(size).fill(Infinity),
      nextMask = new Uint32Array(size),
      nextLeft = new Uint32Array(size),
      way = new Int32Array(size).fill(-1),
      taken = new Uint8Array(size);
    this.ways.push(way);
    this.taken.push(taken);

    // The cheapest place to go back from: here or anywhere further on.
    const behind = new Int32Array(size);
    for (let j = size - 1, best = size - 1; j >= 0; j--) {
      if (cost[j] <= cost[best]) best = j;
      behind[j] = best;
    }
    let near = 0,
      far = 0;
    const unplayed = (i: number) => (i ? moments[i - 1].all & ~mask[i] : 0);
    /** What it costs to go on from `i`, before counting what is left out on the way. */
    const leaving = (i: number) => cost[i] + MISSED * bits(unplayed(i)) - skipped[i + 1];
    // The cheapest place to follow each sign from: the moment before it, or one with little to play until there.
    const signs = this.routes.map(({ leave, enter, last = leave }) => {
      let from = leave,
        /** The last bar went wrong, and the student is at the start of the repeat all the same. */
        lost = leave;
      for (let i = 0; i < leave; i++) if (leaving(i) < leaving(from)) from = i;
      for (let i = last + 1; i < leave; i++) if (cost[i] < cost[lost]) lost = i;
      return { from, enter, price: leaving(from) + skipped[leave + 1] - skipped[enter + 1] + SIGN, lost };
    });
    for (let j = 0; j < size; j++) {
      const stay = this.stay(j, midi, mask[j], left[j]);
      nextCost[j] = cost[j] + stay.cost;
      nextMask[j] = stay.mask;
      nextLeft[j] = stay.left;
      way[j] = j;
      if (!j) continue;
      if (leaving(j - 1) < leaving(near)) near = j - 1;
      if (cost[j - 1] < cost[far]) far = j - 1;
      const key = moments[j - 1].midis.indexOf(midi);
      if (key < 0) continue;
      const go = (from: number, price: number, route = 0) => {
        if (price >= nextCost[j]) return;
        nextCost[j] = price;
        nextMask[j] = 1 << key;
        nextLeft[j] = from === j - 1 && !route ? unplayed(from) : 0;
        way[j] = from;
        taken[j] = route;
      };
      go(near, leaving(near) + skipped[j]);
      go(far, cost[far] + LEAP);
      go(behind[j], cost[behind[j]] + BACK);
      signs.forEach(({ from, enter, price, lost }, r) => {
        if (j <= enter) return;
        go(from, price + skipped[j], r + 1);
        if (j === enter + 1 && lost >= j) go(lost, cost[lost] + BACK - SIGN, r + 1);
      });
    }
    this.cost = nextCost;
    this.mask = nextMask;
    this.left = nextLeft;
  }
  /** What a key is for someone who does not move: a note of this moment, a late one, an ornament or a wrong one. */
  private stay(state: number, midi: number, mask: number, left: number) {
    const moment = this.moments[state - 1],
      before = this.moments[state - 2];
    const here = moment ? moment.midis.indexOf(midi) : -1;
    if (here >= 0 && !(mask & (1 << here)))
      return { is: 'here', cost: 0, mask: mask | (1 << here), left } as const;
    const late = before ? before.midis.indexOf(midi) : -1;
    if (late >= 0 && left & (1 << late))
      return { is: 'late', cost: BEHIND - MISSED, mask, left: left & ~(1 << late) } as const;
    if (moment?.ornaments.has(midi)) return { is: 'ornament', cost: ORNAMENT, mask, left } as const;
    return { is: here >= 0 ? 'again' : 'wrong', cost: EXTRA, mask, left } as const;
  }

  /** Keys pressed so far. */
  get heard() {
    return this.keys.length;
  }
  /** The likeliest place on the page: 0 before the first note, then one more than the index of its moment. */
  private get state() {
    let best = 0;
    // Between two that explain the keys as well, the one further on.
    this.cost.forEach((cost, j) => {
      if (cost <= this.cost[best]) best = j;
    });
    return best;
  }
  /** Where the eyes should be: the instant that comes next. */
  get tick() {
    const { state } = this;
    const here = this.moments[state - 1];
    const complete = !here || this.mask[state] === here.all;
    return (complete ? (this.moments[state] ?? here) : here)?.tick ?? 0;
  }
  /** The last notes have been reached, all of them or not. */
  get atEnd() {
    return this.state === this.moments.length;
  }
  get done() {
    return this.atEnd && this.mask[this.moments.length] === this.moments[this.moments.length - 1].all;
  }

  /**
   * Settles what each key was, and returns false when what was played does not look like this piece. Only what
   * lies between the first and the last note reached is judged: the rest was not played, rather than missed. A
   * passage played twice, as its signs ask, has to come out both times.
   */
  finish(): boolean {
    const { moments, keys } = this;
    const path: { to: number; route?: Route }[] = [];
    let state = this.state;
    for (let k = keys.length - 1; k >= 0; k--) {
      path[k] = { to: state, route: this.routes[this.taken[k][state] - 1] };
      state = this.ways[k][state];
    }
    /** Moments where a wrong key came first. */
    const looked = new Set<number>();
    let mask = 0,
      left = 0,
      first = Infinity,
      found = 0,
      /** The last moment recognised (-1 before any) and when it was. */
      here = -1,
      since = -Infinity,
      /** The one that comes after it. */
      next = 0,
      pass: Pass = { from: 0, furthest: -1, over: [], seen: new Set() },
      /** The pass of the last note played for the first time. */
      timed = pass,
      wrong: { midi: number; at: number }[] = [];
    const passes = [pass];
    const after = (moment: number) => Math.min(moment + 1, moments.length - 1);
    const hit = (moment: number, midi: number, at: number, late = false) => {
      for (const key of wrong) {
        if (here < 0 && at - key.at > WARMING) continue;
        // A key brushed together with a chord belongs to it, and not to the search for the next one.
        const brushed = key.at - since < at - key.at,
          place = here < 0 ? moment : brushed ? here : next;
        if (!brushed) looked.add(place);
        this.extras.push({ midi: key.midi, tick: moments[place].tick });
      }
      wrong = [];
      found++;
      const { tick, targets } = moments[moment];
      const again = moment < pass.furthest && !late,
        known = passes.some(p => p !== pass && p.furthest >= moment);
      for (const { id, midi: key } of targets) {
        if (key !== midi) continue;
        pass.seen.add(id);
        if (this.statuses.has(id)) continue;
        this.statuses.set(id, again || looked.has(moment) ? 'fixed' : 'right');
        // The time of a note that only came out later says nothing about the pulse.
        if (again || known) continue;
        this.played.set(id, at);
        if (timed !== pass) this.breaks.add(tick);
        timed = pass;
      }
      first = Math.min(first, moment);
      pass.furthest = Math.max(pass.furthest, moment);
      if (!late) {
        here = moment;
        next = after(moment);
      }
      since = at;
    };
    state = 0;
    keys.forEach(({ midi, at }, k) => {
      const { to, route } = path[k];
      if (to === state) {
        const stay = this.stay(state, midi, mask, left);
        ({ mask, left } = stay);
        if (stay.is === 'here') hit(state - 1, midi, at);
        else if (stay.is === 'late') hit(state - 2, midi, at, true);
        // The same key twice does no harm, and an ornament is welcome.
        else if (stay.is === 'wrong') wrong.push({ midi, at });
        return;
      }
      if (route) {
        // A wrong key before the jump may stand for a note left out on this side of the sign.
        if (here >= route.leave - 1) next = route.enter;
        if (route.enter < route.leave) {
          // What was left out just before the sign was missed.
          pass.furthest = Math.max(pass.furthest, route.leave - 1);
          pass = { from: route.enter, furthest: -1, over: [], seen: new Set() };
          passes.push(pass);
        } else {
          pass.over.push(route);
          this.breaks.add(moments[to - 1].tick);
        }
      } else if (to < state) this.returns.push(moments[after(pass.furthest)].tick);
      left = to === state + 1 && state && !route ? moments[state - 1].all & ~mask : 0;
      mask = 1 << moments[to - 1].midis.indexOf(midi);
      state = to;
      hit(to - 1, midi, at);
    });
    if (here >= 0) for (const { midi } of wrong) this.extras.push({ midi, tick: moments[here].tick });
    if (found < Math.min(4, this.targets.length) || found < 0.4 * keys.length) return false;
    // Leaving out less than this at the start is a mistake; more is starting further on.
    if (first >= MIDDLE) passes[0].from = first;
    const asked = new Set<string>(),
      heard = new Set(this.statuses.keys());
    for (const { from, furthest, over, seen } of passes)
      for (let m = from; m <= furthest; m++) {
        if (over.some(({ leave, enter }) => m >= leave && m < enter)) continue;
        for (const { id } of moments[m].targets) {
          asked.add(id);
          if (seen.has(id)) continue;
          this.statuses.set(id, heard.has(id) ? 'fixed' : 'missed');
        }
      }
    this.targets = this.targets.filter(({ id }) => asked.has(id) || heard.has(id));
    return true;
  }
}
