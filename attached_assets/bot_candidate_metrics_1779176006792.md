# Trading Bot Candidate Metrics

Goal: convert Yuri's live process into a measurable scanner before considering automation.

## Core Inputs

- Symbol.
- Timeframe.
- OHLCV candles.
- VWAP state.
- Opening range high/low.
- Relative volume.
- ATR/range percent.
- Liquidity tier.
- Spread/exit quality when available.
- Sector and industry.
- Heatmap sector flow.
- DXY.
- US10Y.
- Gold.
- Silver.
- Oil.
- XJO/ASX200.
- XMM/ASX metals.
- News theme tags.

## Setup Labels

- ORB continuation.
- Sweep reversal.
- Flash flush bottom.
- VWAP reclaim.
- Sector rotation.
- No trade / blocked setup.

## Trade Permission Features

Long permission:

- Price above or reclaiming VWAP.
- Healthy ORB.
- Volume confirmation.
- Sector confirmation.
- ASX200 not collapsing.
- Macro not contradicting the idea.
- Clean HH/HL or reclaim structure.
- Retest holds.

Short/avoid permission:

- VWAP rejection.
- Failed reclaim.
- Upside sweep with rejection.
- Weak sector.
- Weak index.
- DXY/yields against metals.
- Flush continues without absorption.

## Output Scores

Every setup should get:

- Setup quality score, 0 to 100.
- Liquidity score.
- Macro alignment score.
- Sector confirmation score.
- Volume confirmation score.
- Psychology risk score.
- Final action: enter, wait, avoid, reduce, or exit.

## Bot Stages

Stage 1: journal and manual metrics.

Stage 2: scanner that flags setup candidates.

Stage 3: alert engine with strict block rules.

Stage 4: backtest and replay.

Stage 5: paper trading only.

Stage 6: supervised execution, if the evidence is strong enough.

No live auto-execution until the setup metrics prove reliability across many sessions.
