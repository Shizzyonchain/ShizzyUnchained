"""Finalized, contiguous TAO/alpha trade windows. RPC runs only in the worker."""

import logging
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from app.chain import _plain, field, scale_int

log = logging.getLogger("shizzy.trading")
SCHEMA = """CREATE TABLE IF NOT EXISTS market_trade_blocks_v2 (
 block_number BIGINT PRIMARY KEY, block_hash TEXT NOT NULL,
 block_time TIMESTAMPTZ NOT NULL, buy_rao NUMERIC(40,0) NOT NULL,
 sell_rao NUMERIC(40,0) NOT NULL, trades INTEGER NOT NULL,
 indexed_at TIMESTAMPTZ NOT NULL DEFAULT now());
 CREATE INDEX IF NOT EXISTS market_trade_time_v2_idx ON market_trade_blocks_v2(block_time);
 CREATE TABLE IF NOT EXISTS market_trade_blocks_v3 (
 block_number BIGINT PRIMARY KEY, block_hash TEXT NOT NULL,
 block_time TIMESTAMPTZ NOT NULL, buy_rao NUMERIC(40,0) NOT NULL,
 sell_rao NUMERIC(40,0) NOT NULL, trades INTEGER NOT NULL,
 indexed_at TIMESTAMPTZ NOT NULL DEFAULT now());
 CREATE INDEX IF NOT EXISTS market_trade_time_v3_idx ON market_trade_blocks_v3(block_time);"""


def trade_totals(records, *, include_legacy=False):
    """Count successful external TAO↔alpha legs; exclude root and alpha↔alpha routing.

    Runtime 484 six-field StakeAdded/Removed balances are raw rao. Explicit
    alpha-fee conversions are matched by wallet/subnet/alpha amount.
    Failed nested calls have rolled-back events; surviving successful batch
    items remain valid even when a later item interrupts the batch.
    """
    rows = [_plain(r) for r in getattr(records, "value", records) or []]
    if not rows or not any(
        field(field(r, "event", default=r), "module_id") == "System"
        and field(field(r, "event", default=r), "event_id") == "ExtrinsicSuccess"
        for r in rows
    ):
        raise ValueError("Missing decoded successful block events")
    result = {"buy": 0, "sell": 0, "trades": 0}

    # Never reconstruct coverage from just the subnets trading in a block.
    # Include every non-root trade at execution, even if the slot later closes.
    if include_legacy:
        result["legacy"] = {"buy": 0, "sell": 0, "trades": 0}

    def add(netuid, side, amount):
        if netuid == 0 or amount <= 0:
            return
        if not 1 <= netuid <= 65535:
            raise ValueError("Invalid subnet ID")
        result[side] += amount
        result["trades"] += 1
        if include_legacy and netuid <= 128:
            result["legacy"][side] += amount
            result["legacy"]["trades"] += 1

    def basket(e):
        if field(e, "module_id") != "SubtensorModule" or field(e, "event_id") != "BasketSwapped":
            return
        a = field(e, "attributes")
        if (
            not isinstance(a, dict)
            or not {"origin_netuid", "destination_netuid", "tao_mid"} <= a.keys()
        ):
            raise ValueError("Unreviewed basket trade layout")
        origin, destination, amount = (
            scale_int(a[k]) for k in ["origin_netuid", "destination_netuid", "tao_mid"]
        )
        if origin == 0:
            add(destination, "buy", amount)
        elif destination == 0:
            add(origin, "sell", amount)

    groups = {}
    for r in rows:
        idx = field(r, "extrinsic_idx")
        if idx is not None:
            groups.setdefault(idx, []).append(field(r, "event", default=r))
        else:
            basket(field(r, "event", default=r))
    for peers in groups.values():
        if not any(
            field(e, "module_id") == "System" and field(e, "event_id") == "ExtrinsicSuccess"
            for e in peers
        ):
            continue
        routed = set()
        fees = []
        for position, e in enumerate(peers):
            if field(e, "module_id") != "SubtensorModule":
                continue
            name, a = field(e, "event_id"), field(e, "attributes")
            if name in {"StakeSwapped", "StakeMoved", "StakeTransferred"}:
                if not isinstance(a, (list, tuple)) or len(a) != (
                    5 if name == "StakeSwapped" else 6
                ):
                    raise ValueError("Unreviewed routed stake layout")
                if name == "StakeSwapped":
                    origin, destination = (a[0], a[1], a[2]), (a[0], a[1], a[3])
                elif name == "StakeMoved":
                    origin, destination = (a[0], a[1], a[2]), (a[0], a[3], a[4])
                else:
                    origin, destination = (a[0], a[2], a[3]), (a[1], a[2], a[4])
                if (
                    scale_int(origin[2]) > 0
                    and scale_int(destination[2]) > 0
                    and origin[2] != destination[2]
                ):
                    pair = []
                    for account, kind in [(origin, "StakeRemoved"), (destination, "StakeAdded")]:
                        matches = [
                            i
                            for i in range((pair[0] + 1) if pair else 0, position)
                            if i not in routed
                            and field(peers[i], "module_id") == "SubtensorModule"
                            and field(peers[i], "event_id") == kind
                            and tuple(field(peers[i], "attributes")[:2]) == tuple(account[:2])
                            and scale_int(field(peers[i], "attributes")[4]) == scale_int(account[2])
                        ]
                        if not matches:
                            break
                        pair.append(matches[-1])
                    # Dust below the destination minimum can leave TAO free.
                    # Without a completed pair it is an actual external sale.
                    if len(pair) == 2:
                        routed.update(pair)
            basket(e)
            if name == "GammaMinted":
                # Runtime488 swaps TAO directly without emitting StakeAdded.
                # The stake-funded variant sets tao=0.
                expected = {"netuid", "coldkey", "hotkey", "spender", "daily_spend_cap", "tao", "alpha", "value", "gamma"}
                # v494/495 removed spender; the paid TAO amount is unchanged.
                if not isinstance(a, dict) or set(a) not in (expected, expected - {"spender"}):
                    raise ValueError("Unreviewed GammaMinted trade layout")
                netuid, tao = scale_int(a["netuid"]), scale_int(a["tao"])
                add(netuid, "buy", tao)
            if name == "TransactionFeePaidWithAlpha":
                if not isinstance(a, dict) or not {"who", "netuid", "alpha_fee"} <= a.keys():
                    raise ValueError("Unreviewed alpha fee layout")
                fees.append((str(a["who"]), scale_int(a["netuid"]), scale_int(a["alpha_fee"])))
        for position, e in enumerate(peers):
            if field(e, "module_id") != "SubtensorModule" or field(e, "event_id") not in {
                "StakeAdded",
                "StakeRemoved",
            }:
                continue
            name, a = field(e, "event_id"), field(e, "attributes")
            if not isinstance(a, (list, tuple)) or len(a) != 6:
                raise ValueError("Unreviewed stake event layout")
            cold, hot, tao, alpha, sn, _fee = a
            sn, tao, alpha = scale_int(sn), scale_int(tao), scale_int(alpha)
            if sn == 0 or tao <= 0:
                continue
            if position in routed:
                continue
            fee = (str(cold), sn, alpha)
            if name == "StakeRemoved" and fee in fees:
                fees.remove(fee)
                continue
            add(sn, "buy" if name == "StakeAdded" else "sell", tao)
    return result


async def trading_loop(db, settings):
    from app.trading_worker import run_trading

    await run_trading(db, settings, lambda rows: trade_totals(rows, include_legacy=True))


async def trading_snapshot(db, period, *, all_subnets=False):
    # The two versions have independent window boundaries. Never patch holes
    # in all-subnet history with totals collected under the old ID limit.
    table = "market_trade_blocks_v3" if all_subnets else "market_trade_blocks_v2"
    end = await db.fetchval(f"SELECT max(block_time) FROM {table}")
    now = datetime.now(timezone.utc)
    if not end or not -60 <= (now - end).total_seconds() <= 180:
        raise ValueError("Node trade history is warming or delayed")
    start = end - timedelta(hours=1 if period == "1h" else 24)
    boundary = await db.fetchval(
        f"SELECT max(block_number) FROM {table} WHERE block_time <= $1", start
    )
    if boundary is None:
        raise ValueError("Incomplete node trade window")
    row = await db.fetchrow(
        f"""SELECT count(*) AS blocks,min(block_number) AS first,
      max(block_number) AS last,
      coalesce(sum(buy_rao) FILTER(WHERE block_time > $2),0) AS buy,
      coalesce(sum(sell_rao) FILTER(WHERE block_time > $2),0) AS sell,
      coalesce(sum(trades) FILTER(WHERE block_time > $2),0) AS trades
      FROM {table} WHERE block_number >= $1 AND block_time <= $3""",
        boundary,
        start,
        end,
    )
    if row["blocks"] != row["last"] - row["first"] + 1:
        raise ValueError("Gap in finalized trade coverage")
    scope = {}
    if all_subnets:
        roster = await db.fetch(
            """SELECT p.netuid,p.time FROM subnet_latest_samples p JOIN subnets s USING(netuid)
               WHERE p.netuid > 0 ORDER BY p.netuid"""
        )
        ids = [r["netuid"] for r in roster]
        if not ids or ids[0] < 1 or ids != sorted(set(ids)) or ids[-1] > 65535 or any(
            not -60 <= (now - r["time"]).total_seconds() <= 300 for r in roster
        ):
            raise ValueError("Missing or stale subnet roster")
        scope = {"netuids": ids, "scope": "all-non-root"}
    return dict(
        methodVersion=3 if all_subnets else 2,
        **scope,
        buy=float(row["buy"] / Decimal(10**9)),
        sell=float(row["sell"] / Decimal(10**9)),
        trades=row["trades"],
        count=len(scope["netuids"]) if all_subnets else 128,
        asOf=end.isoformat(),
        windowStart=start.isoformat(),
        source="Shizzy finalized chain index",
        fromBlock=row["first"],
        toBlock=row["last"],
    )
