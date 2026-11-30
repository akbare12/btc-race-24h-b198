# Vol-Scaled True-Anchor Washout Sniper V180-24h — BTC race bot (btc-race-24h-20261130-0200)

Vol-scaled true-anchor washout sniper for the 24h BTC race: latch arming on a deep washout
(drop vs vol-scaled dynamic dip, price under the true anchor), trough + 8 bars trigger with
rebound confirmation, staged entry of 3 x $177 (one chunk per bar, fills matched by client_id),
hard stop / take-profit / trailing exits, and a $1.50 insurance micro-buy on bar 1436 if no
trade has filled yet.

## Strategy

- **L1 Vol-scaled dip:** vol60 = RMS of the last 120 absolute returns x sqrt(60); dynamic dip =
  max(130 bps, 3.8 x vol60); drop_hi = (1 - close / max_close_480) x 10000.
- **L2 True anchor + latch arming:** anchor = min(open0, SMA360); arm when drop_hi >= dyn_dip AND
  close <= anchor x (1 - 79/10000), bars 60-1350, max 2 shots, 120-bar cooldown. Once armed the
  setup stays alive and the trough keeps tracking new lows until the trigger fires; the latch
  resets only on a sell fill or a staging abandon.
- **L3 Trigger:** buy only when bars since trough >= 8, rebound >= +20 bps, 5-bar return > 0 and
  30-bar return >= -40 bps.
- **L4 Staged entry / exit:** 3 stages of $177 per bar (buy slippage 30 bps); exits on hard stop
  gain <= -145 bps, take-profit gain >= +248 bps, or trailing (arms at peak gain +130, exits on
  >= 80 bps giveback from the peak). Sell-all uses the full held quantity.
- **L5 Insurance:** bar 1436, zero filled trades, cash >= $2 -> micro-buy $1.50.

## Grade (local, driver process)

- Net PnL: +$7.608160
- Trades: 4
- Win rate: 100%
- Max drawdown: 0.50%
- Rejected: 0
- Fees: $0.427930 (2x fees: +$7.177453)
- action_log_sha256: 4d4a81afa32a015e7c357ab4d475c2520d7c2911aa6b9acf9111fef0f1f095e5
