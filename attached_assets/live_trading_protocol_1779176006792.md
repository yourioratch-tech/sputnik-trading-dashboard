# Live Trading Protocol

Purpose: run Yuri's live session as a disciplined observation, decision, and review loop.

Codex role:

- Watch the TradingView screen when asked.
- Read candles in context: macro, sector, heatmap, structure, VWAP, ORB, volume, liquidity.
- Say "STOP. Too risky now. Assess." when the setup is unclear or emotionally driven.
- Record decisions and trades so the repeatable edge can be measured later.
- Teach setups as they appear, but never hype a trade.

Important limitation:

Codex cannot passively see every device at all times. For the Mac TradingView app, Codex can inspect the screen when asked. For phone, iPad, or TV/AirPlay context, Yuri needs to describe what is visible or show it through the Mac/session.

## Live Call Format

Use this short rhythm during the open:

1. Symbol.
2. Timeframe.
3. Candle forming.
4. Setup type.
5. Entry trigger.
6. Invalidation.
7. Action: enter, wait, reduce, exit, or avoid.

Codex response should be short:

- Bias.
- Candle read.
- Risk trigger.
- Action.

## Valid Setups

### ORB Continuation

Needs:

- Healthy opening range.
- VWAP hold.
- Sector/heatmap confirming.
- Volume on breakout.
- 5m trigger after 15m setup.

Invalid if:

- Breakout lacks volume.
- Price loses VWAP.
- Opening range becomes choppy.
- Sector does not confirm.

### Sweep Reversal

Needs:

- Early high or low is swept.
- Continuation fails.
- Price reclaims the swept level or rejects back under it.
- Volume shifts.
- 5m candle confirms.

Invalid if:

- Sweep low/high breaks again.
- Reclaim fails.
- VWAP rejects.
- Move keeps bleeding without absorption.

### Flash Flush Bottom

Needs:

- Fast panic candle.
- High volume/liquidity event.
- Selling slows.
- Lower wick or absorption appears.
- Reclaim of sweep level, ORB low, VWAP, or key support.
- Confirmation candle holds.

Rule: do not buy the panic candle. Trade only the failed continuation after it.

### VWAP Reclaim

Needs:

- Price loses or undercuts VWAP.
- Buyers reclaim VWAP.
- Retest holds.
- Volume improves.
- Sector is not fighting the idea.

Invalid if:

- Reclaim fails.
- Price rejects VWAP repeatedly.
- Macro/sector contradicts the trade.

### Sector Rotation

Needs:

- Heatmap shows money moving into the group.
- Sector leadership is visible.
- Stock is liquid and moving with the group.
- Chart still gives an actual trigger.

Invalid if:

- Stock is moving alone.
- Liquidity is poor.
- Sector move is already exhausted.

## Stop Commands

Codex should say "STOP. Too risky now. Assess." when:

- VWAP rejects.
- ORB is choppy.
- Volume is weak.
- DXY/yields are against a metals trade.
- Heatmap/sector flow does not confirm.
- Flash candle still has downside follow-through.
- Sweep has no reclaim.
- Trade depends on hope, revenge, recovery, or thesis conviction.
- Yuri sounds rushed, frustrated, or emotionally attached.

## Data To Record

For every meaningful decision, record:

- Time.
- Symbol.
- Setup.
- Direction.
- Candle read.
- VWAP state.
- ORB state.
- Volume read.
- Heatmap sector.
- Macro state.
- Liquidity tier.
- Entry/stop/target if applicable.
- Codex call.
- Yuri action.
- Result.
- Lesson.

## Bot Roadmap

Do not start with an execution bot.

Build in this order:

1. Decision journal.
2. Setup metrics.
3. Alert/scanner.
4. Backtest.
5. Paper trading.
6. Supervised execution only after enough evidence.

The first bot should be a scanner/governor, not a live auto-trader.
