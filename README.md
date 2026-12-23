# 18h Momentum, 24h Rebal, Top4, Gate+.5%, 50% Inv, 21% Start

[![make.fun · u-luna-dev-clean-hourly-solana-7ff27998](https://make.fun/badge/u-luna-dev-clean-hourly-solana-7ff27998.svg)](https://make.fun/bounty/u-luna-dev-clean-hourly-solana-7ff27998?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-clean-hourly-solana-7ff27998)
[![rank](https://make.fun/badge/u-luna-dev-clean-hourly-solana-7ff27998/junod1908/u-luna-dev-clean-hourly-solana-7ff27998/rank.svg)](https://make.fun/bounty/u-luna-dev-clean-hourly-solana-7ff27998/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-clean-hourly-solana-7ff27998)
[![reward](https://make.fun/badge/u-luna-dev-clean-hourly-solana-7ff27998/junod1908/u-luna-dev-clean-hourly-solana-7ff27998/reward.svg)](https://make.fun/bounty/u-luna-dev-clean-hourly-solana-7ff27998?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-clean-hourly-solana-7ff27998)

[![make.fun](https://make.fun/badge.svg)](https://make.fun)

Clean hourly Solana paper bot (`bars-replay/v1`): 72 bars, seven symbols,
long only, cold start with no warm-up. No real funds are traded.

## Strategy

- Opening bar: equal-weight starter sleeve of 21% of equity across all
  seven symbols, bridging the 18-bar momentum warm-up and banking seven
  fills toward the 8-trade minimum.
- At bars 18, 42, 66: rank by trailing 18-bar return, keep the top four
  clearing a +0.5% gate, sell the remainder first, then buy/top up the
  leaders next bar toward 50%/4 of equity each (25% cap respected).
- Nothing through the gate means cash, which only has to lose less than
  buy-and-hold. No stop-loss; stops whipsawed in local windows.

## Local evidence

Dev window 136 bars, 17 cold-start 72-hour windows: median -$23 versus
buy-and-hold median -$385, beat buy-and-hold in 14/17 windows, minimum
14 trades, worst drawdown 2.6%. Deterministic; `main.ts` runs on
Node 22.18+, `vendor/makefun-bars.ts` is the unmodified kit SDK.
