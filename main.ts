import { runBars } from './vendor/makefun-bars.ts';
/* Vol-Scaled True-Anchor Washout Sniper V180-24h: latch arming on deep washout vs vol-scaled dip, trough+8 trigger, staged 3x$177 one chunk per bar, client_id fill match, insurance micro-buy bar 1436. */
const SYM0 = 'CBBTC'; const MIC = 1000000n; const BPS = 10000n; const K_VOL = 38n; const OFF = 79n; const TP = 248n; const SL = 145n; /* SL stored POSITIVE: exit when gain <= -SL */ const CHUNK = 177000000n; const STAGES = 3; const TROUGH_WAIT = 8; const REBOUND = 20n; const TRAIL_ARM = 130n; const TRAIL_GIVE = 80n; const COOLDOWN = 120; const W0 = 60; const W1 = 1350; const BUY_SLIP = 30; const SELL_SLIP = 100; const MICRO = 1500000n;
let SYM = SYM0; const closes: bigint[] = []; let open0 = 0n; let maxC480 = 0n; let armed = false; let trough = 0n; let troughBar = -1; let entered = false; let triggerBar = -1; let stagesFilled = 0; let pendStage = 0; let pendBar = -1; let lastStageBar = -1; let peak = 0n; let prevHolding = false; let shots = 0; let lastShotBar = -10000; let trades = 0; let microSent = false;
function sma(n: number): bigint { const k = Math.min(n, closes.length); if (k === 0) return 0n; let s = 0n; for (let j = closes.length - k; j < closes.length; j++) s += closes[j]!; return s / BigInt(k); }
function vol60(): bigint { const n = Math.min(120, closes.length - 1); if (n < 20) return 0n; let ss = 0; for (let j = closes.length - n; j < closes.length; j++) { const r = Number((closes[j]! - closes[j - 1]!) * BPS) / Number(closes[j - 1]!); ss += r * r; } const rms = Math.sqrt(ss / n); return BigInt(Math.round(rms * Math.sqrt(60))); }
async function onBatch(state: any, batch: any): Promise<any[]> {
  const c = state.close(SYM); if (c === null) return [];
  const i = state.seq - state.warmupBars;
  closes.push(c); if (open0 === 0n) open0 = c; if (c > maxC480) maxC480 = c;
  /* fills: count trades + match stage fills by client_id + reset latch on sell fill */
  for (const f of batch.fills) { if (f.status === 'rejected') { if (pendStage > 0 && f.client_id === 'c' + pendBar + 's' + pendStage) pendStage = 0; continue; } if (f.status !== 'filled') continue; trades++; if (f.side === 'sell') { armed = false; trough = 0n; peak = 0n; entered = false; } else if (pendStage > 0 && f.client_id === 'c' + pendBar + 's' + pendStage) { stagesFilled = pendStage; lastStageBar = pendBar; pendStage = 0; } }
  const held = state.positions.get(SYM); const val = held ? state.value(SYM, held.qty) : 0n; const holding = !!held && val >= MIC;
  if (!prevHolding && holding) peak = 0n; prevHolding = holding;
  /* insurance: bar 1436, no trades yet, cash >= $2 -> micro-buy $1.50, MUST execute */
  if (i === 1436 && trades === 0 && !holding && !microSent && state.cash >= 2000000n) { microSent = true; return [{ side: 'buy', symbol: SYM, notional_quote_units: MICRO, max_slippage_bps: BUY_SLIP, client_id: 'micro1436' }]; }
  if (state.warmingUp || closes.length < 50) return [];
  const orders: any[] = [];
  /* exit check first when holding, then fall through to staging (never return [] before staging) */
  let exitSent = false;
  if (holding && held && held.cost > 0n) { const gain = (val - held.cost) * BPS / held.cost; if (gain > peak) peak = gain; if (gain <= -SL || gain >= TP || (peak >= TRAIL_ARM && gain <= peak - TRAIL_GIVE)) { orders.push({ side: 'sell', symbol: SYM, qty: held.qty, max_slippage_bps: SELL_SLIP, client_id: 'x' + i }); exitSent = true; armed = false; trough = 0n; peak = 0n; entered = false; } }
  if (!exitSent) {
    /* latch arming: once armed stays alive, trough tracks new lows until trigger; reset only on sell fill / staging abandon */
    const v60 = vol60(); const dynDip = K_VOL * v60 / 10n > 130n ? K_VOL * v60 / 10n : 130n; const dropHi = (maxC480 - c) * BPS / maxC480; const anchor = open0 < sma(360) ? open0 : sma(360);
    if (!armed && !entered && shots < 2 && i >= W0 && i <= W1 && i - lastShotBar >= COOLDOWN && dropHi >= dynDip && c <= anchor * (BPS - OFF) / BPS) { armed = true; trough = c; troughBar = i; }
    if (armed && !entered && c < trough) { trough = c; troughBar = i; }
    /* trigger: trough+8, rebound >= +20 bps, r5 > 0, r30 >= -40 bps */
    if (armed && !entered && !holding && i - troughBar >= TROUGH_WAIT && closes.length >= 31) { const reb = (c - trough) * BPS / trough; const r5 = (c - closes[closes.length - 6]!) * BPS / closes[closes.length - 6]!; const r30 = (c - closes[closes.length - 31]!) * BPS / closes[closes.length - 31]!; if (reb >= REBOUND && r5 > 0n && r30 >= -40n) { entered = true; triggerBar = i; stagesFilled = 0; pendStage = 0; shots++; lastShotBar = i; } }
    /* staging abandon: stage 1 not filled 10 bars after trigger -> abandon + reset latch */
    if (entered && stagesFilled === 0 && pendStage === 0 && i - triggerBar > 10) { entered = false; armed = false; trough = 0n; }
    /* staged entry: ONE chunk per bar, NO !holding condition, counted from fill, retry within 10-bar window */
    if (entered && stagesFilled < STAGES && pendStage === 0 && i - triggerBar <= 10 && i > lastStageBar && state.cash >= CHUNK) { const st = stagesFilled + 1; orders.push({ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: BUY_SLIP, client_id: 'c' + i + 's' + st }); pendStage = st; pendBar = i; }
  }
  return orders;
}
await runBars({ onHello(state: any) { const s = state.hello.symbols[0]; if (s) SYM = s.symbol; }, onBatch });
