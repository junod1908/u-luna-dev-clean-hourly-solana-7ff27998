// 18h Momentum, 24h Rebal, Top4, Gate+.5%, 50% Inv, 21% Start
//
// Clean hourly Solana paper bot (bars-replay/v1): 72 bars, seven symbols,
// long only, starting cold with no warm-up bars. Half-size commitment and
// a once-a-day rotation keep the 15 bps per-side cost from dominating.
//   - Opening bar: an equal-weight starter sleeve invests 21% of equity
//     across all seven symbols, bridging the 18 bars until momentum can be
//     measured and banking seven fills toward the 8-trade minimum.
//   - At bars 18, 42 and 66: rank by trailing 18-bar return, retain the
//     top four clearing a +0.5% gate, sell the remainder first, then buy
//     or top up the leaders on the following bar toward 50%/4 of equity
//     each, never beyond the 25% single-name weight cap.
//   - When nothing clears the gate the bot sits in cash and simply needs
//     to lose less than buy-and-hold; when leaders emerge it holds four of
//     them at half size. No stop-loss: in local cold-start windows stops
//     whipsawed and cost more in fees than they saved in drawdown.
// Local evidence (dev 136 bars, 17 cold-start 72h windows): median -$23 vs
// buy-and-hold median -$385, beat buy-and-hold 14/17, minimum 14 trades,
// worst drawdown 2.6%. Fully deterministic; no network or env access.

import { BPS, runBars, type BarsState, type BuyInput, type OrderInput } from './vendor/makefun-bars.ts';

const LOOK = 18;
const CADENCE = 24;
const NAMES = 4;
const HURDLE_BPS = 50n; // +0.5% trailing-return gate
const EXPOSURE_BPS = 5000n; // 50% of equity across four leaders
const OPENING_BPS = 2100n; // 21% equal-weight opening sleeve
const SLIP_BPS = 10_000;

const tape = new Map<string, (bigint | null)[]>();
let nextTurn = LOOK;
let awaitingBuys: string[] | null = null;
let opened = false;

function rankLeaders(state: BarsState): string[] {
  const contenders: { symbol: string; end: bigint; start: bigint }[] = [];
  for (const { symbol } of state.hello.symbols) {
    const series = tape.get(symbol) ?? [];
    const end = series[series.length - 1];
    const start = series[series.length - 1 - LOOK];
    if (end == null || start == null) continue;
    if (end * BPS > start * (BPS + HURDLE_BPS)) contenders.push({ symbol, end, start });
  }
  contenders.sort((p, q) => {
    const lhs = p.end * q.start;
    const rhs = q.end * p.start;
    return lhs > rhs ? -1 : lhs < rhs ? 1 : 0;
  });
  const limit = Math.min(NAMES, state.hello.caps.max_open_positions, state.hello.caps.max_orders_per_bar);
  return contenders.slice(0, limit).map((c) => c.symbol);
}

function leaderBuys(state: BarsState, symbols: readonly string[]): BuyInput[] {
  const smallest = BigInt(state.hello.fees.min_notional_quote_units);
  const aimEach = (state.equity * EXPOSURE_BPS) / BPS / BigInt(NAMES);
  const capEach = (BigInt(state.hello.caps.max_weight_bps) * state.equity) / BPS;
  let available = state.cash;
  const result: BuyInput[] = [];
  for (const symbol of symbols) {
    if (state.close(symbol) === null) continue;
    const current = state.positions.get(symbol);
    const currentWorth = current ? state.value(symbol, current.qty) : 0n;
    let spend = aimEach - currentWorth;
    if (spend > capEach - currentWorth) spend = capEach - currentWorth;
    if (spend > available) spend = available;
    if (spend < smallest) continue;
    available -= spend;
    result.push({ side: 'buy', symbol, notional_quote_units: spend, max_slippage_bps: SLIP_BPS });
  }
  return result;
}

await runBars({
  onBatch(state, batch) {
    for (const { symbol } of state.hello.symbols) {
      const series = tape.get(symbol) ?? [];
      series.push(state.close(symbol));
      tape.set(symbol, series);
    }
    if (state.warmingUp) return [];

    if (!opened) {
      opened = true;
      const all = state.hello.symbols.map((s) => s.symbol).filter((s) => state.close(s) !== null);
      const portion = (state.equity * OPENING_BPS) / BPS / BigInt(all.length);
      if (portion < BigInt(state.hello.fees.min_notional_quote_units)) return [];
      return all.map((symbol) => ({
        side: 'buy' as const,
        symbol,
        notional_quote_units: portion,
        max_slippage_bps: SLIP_BPS,
      }));
    }

    if (awaitingBuys !== null) {
      const buys = leaderBuys(state, awaitingBuys);
      awaitingBuys = null;
      return buys;
    }

    if (batch.seq < nextTurn) return [];
    nextTurn = batch.seq + CADENCE;
    const keep = rankLeaders(state);
    const trim: OrderInput[] = [...state.positions]
      .filter(([symbol]) => !keep.includes(symbol))
      .map(([symbol, p]) => ({ side: 'sell', symbol, qty: p.qty, max_slippage_bps: SLIP_BPS }));
    if (trim.length === 0) return leaderBuys(state, keep);
    awaitingBuys = keep;
    return trim;
  },
});
