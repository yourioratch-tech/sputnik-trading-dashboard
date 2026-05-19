# СПУТНИК Replit Handoff

## Purpose

Build and run a dark cosmic trading command dashboard called **СПУТНИК**.

This app is Codex's extension for Yuri's EVN/gold-miner trading process. It should reduce screen clutter, keep market context visible, and refresh market/news data without Yuri needing to keep asking Codex every few minutes.

## Current Trade Context

- Main instrument: EVN.AX / EVN
- Position size: 5,950 shares
- Entry reference: A$12.15
- Latest dashboard reference: around A$11.95
- Estimated P/L at A$11.95: about -A$1,190
- Rule: do not give direct buy/sell instructions. Focus on confirmation, invalidation, risk, and capital preservation.

## Replit Run Instructions

The repo already includes:

- `.replit`
- `requirements.txt`
- `main.py`
- `scripts/collect_watchlist_market_data.py`
- `scripts/collect_market_news.py`
- `scripts/generate_market_health_dashboard.py`
- `scripts/generate_market_news_dashboard.py`

On Replit:

1. Import this repository or upload the folder.
2. Install dependencies from `requirements.txt`.
3. Run `python main.py`.
4. Open the Replit web preview.
5. Use the **Refresh data** button to refresh market and news dashboards.

## Webhook Decision

A webhook is **not required for version 1**.

Use polling first:

- Manual refresh button.
- Optional browser auto-refresh every 5, 15, or 30 minutes.
- Future deployment can use Replit scheduled jobs, UptimeRobot, cron-job.org, or TradingView webhooks.

Add a webhook later only if TradingView alerts should push live events into the app, for example:

- EVN breaks below or above a key level.
- XAUUSD/XAUAUD crosses a threshold.
- DXY/yields move sharply.
- TradingView sends an alert to `/api/tradingview-alert`.

## Visual Direction

Design:

- Dark cosmic command dashboard.
- Brand name: **СПУТНИК**.
- Logo idea: space satellite / orbital signal mark.
- Mood: TradingView terminal meets space mission control.
- Use clean icons for:
  - Bullish: green upward icon / green signal.
  - Bearish: red downward icon / red warning.
  - Mixed: yellow/orange caution.
  - Defensive: red shield / risk lock.
  - Watch: amber radar / satellite pulse.

Do not make it a marketing landing page. The first screen is the actual dashboard.

## Dashboard Structure

### 1. EVN Trade Block

This must be separate from market health so Yuri can see the position first.

Display:

- EVN price.
- Entry price.
- Position size.
- Estimated P/L.
- Thesis health score.
- Trade state: aligned, mixed, defensive, invalidated.

Example:

| Item | Read |
|---|---:|
| Price | 11.95 |
| Entry | 12.15 |
| Size | 5,950 |
| Est. P/L | 🔴 -A$1,190 |
| Thesis health | 🔴 16/100 |
| State | 🔴 Defensive |

### 2. Market Health

Keep this exact order:

1. USD / Rates
2. Asia
3. Europe
4. Metals / EVN Drivers

Example:

#### USD / Rates

| Area | Status | Read |
|---|---:|---|
| DXY | 🔴 Bad | Dollar still pressuring gold |
| US yields | 🔴 Bad | Rates still pressuring miners |

#### Asia

| Area | Status | Read |
|---|---:|---|
| Asia / China | 🔴 Weak | Not helping metals |
| Yuan / China | 🟡 Mixed | Not giving clean support |
| Copper / risk | 🔴 Weak | Resources tone soft |

#### Europe

| Area | Status | Read |
|---|---:|---|
| Europe | 🟢 Green | Only strong region right now |
| DAX / Euro Stoxx / FTSE | 🟢 Supportive | Helpful risk handoff |

#### Metals / EVN Drivers

| Area | Status | Read |
|---|---:|---|
| Gold USD | 🟡 Mixed | Slightly up, not strong |
| XAUAUD | 🔴 Bad | Not confirming EVN |
| Gold miners | 🔴 Bad | GDX / GDXJ / NST weak |
| ASX resources | 🔴 Weak | XMM / BHP / RIO soft |
| Oil | 🔴 Weak | Not helping resources |

## Required Market Metrics

### USD / Rates

- DXY
- US02Y proxy
- US10Y
- EURUSD
- USDJPY

### Gold / EVN

- XAUUSD
- XAUAUD synthetic
- SILVER
- GDX
- GDXJ
- NST
- QAU
- EVN

### Asia / China

- USDCNH
- USDCNY
- CN10Y when live TradingView is available
- HSI1!
- NI225
- HG1! copper
- AUDJPY
- AUDUSD

### Europe

- FESX1! / Euro Stoxx proxy
- FDAX1! / DAX proxy
- UK100

### Resources / ASX

- OILUSD
- XMM
- BHP
- RIO
- FMG
- WDS
- XJO

### Global Risk

- SPX
- IXIC

## Thesis Rules

EVN is a gold miner, so the dashboard must separate:

- XAUUSD: gold sentiment.
- XAUAUD: Australian gold margin read.
- GDX/GDXJ/NST/QAU: miner confirmation.
- EVN tape: whether EVN itself is confirming or lagging.

Key reads:

- XAUUSD and XAUAUD rising while EVN falls = EVN-specific seller pressure.
- EVN rising while gold is weak = relative strength.
- XAUUSD rising but XAUAUD flat/down = gold support muted by AUD.
- XAUUSD flat/down but XAUAUD rising = AUD-gold support for EVN.
- Rising oil with improving XMM/resources = better materials/risk tone.
- Rising oil while EVN stalls = gold-miner-specific lag.
- Falling oil can weaken resources/risk appetite.

## News Dashboard

Create a separate **News Radar** tab.

It must scan headlines and present them in the same clean style.

Required sections:

1. News Tape
2. USD / Rates
3. Asia
4. Europe
5. Gold / EVN
6. Oil / Supply Chains
7. Australia
8. Bottom Line

Required headline themes:

- China / US relations.
- Yuan / China markets.
- Iran / Middle East escalation.
- Oil supply and shipping routes.
- Global supply chains.
- DXY / USD.
- US yields / Fed / inflation.
- Gold and silver prices.
- ASX miners.
- EVN and NST.
- Australia resources and macro.

Format:

| Area | Status | Headline Read | Gold / EVN Meaning |
|---|---:|---|---|
| America / USD | 🟠 Mixed | Dollar/yield headlines are mixed | Gold needs DXY/yields lower |
| Iran / Oil | 🟠 Active | Escalation risk remains live | Safe-haven support but inflation risk |
| China | 🟡 Watch | Yuan/China tone is important | Affects AUD, copper, gold, ASX resources |
| Australia | 🟢 Supportive | EVN fundamentals positive | Needs live market confirmation |

## Refresh Model

Version 1:

- Manual **Refresh data** button.
- Optional browser-side auto-refresh every 5/15/30 minutes.
- Refresh runs:
  - `scripts/collect_watchlist_market_data.py`
  - `scripts/collect_market_news.py`
  - `scripts/generate_market_health_dashboard.py`
  - `scripts/generate_market_news_dashboard.py`

Version 2:

- Add background scheduled refresh in Replit deployment.
- Add `/api/tradingview-alert` webhook for TradingView alerts.
- Add persistent alert log.
- Add push notifications only when material risk changes.

## Safety Rules

- Never click or place trades.
- Never give direct execution instructions.
- Use: confirmation, invalidation, reclaim levels, risk state, capital preservation.
- Always separate company quality from live trade confirmation.
- Optimism is allowed, but it must be evidence-based.

## Replit Prompt

Paste this into Replit Agent if needed:

> Build a dark cosmic trading dashboard called СПУТНИК using this repository. Run `python main.py`. Preserve the EVN trade block, market-health order, news radar, refresh button, and thesis rules in this handoff file. Improve the UI into a polished mission-control style app with bullish/bearish/mixed icons, satellite logo, live refresh status, and clear risk cards. Do not add trade execution. The app is a decision-support dashboard for EVN/gold-miner risk, USD/rates, Asia, Europe, gold, oil, supply chains, and breaking headlines.
