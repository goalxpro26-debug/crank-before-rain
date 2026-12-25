#!/usr/bin/env python3
"""Crank Before Rain (Game 38) - level generator + proofs.

Adventure / DIY. A storm is coming to an Anatolian town. The
public pool house storm cover only closes with its crank, and
the crank has been lent out. You carry ONE borrowed tool at a
time. Neighbours trade only for the exact tool they need.
Every move or trade costs one minute and the storm gets worse:
low streets flood after their marked minute, dark underpasses
need the lamp. Reach the Pool House holding the crank inside
the minute budget. Waiting only makes it worse.

Rules mirrored exactly by main/model.lua (same generator, LCG,
solver optimum, greedy bot, endless waves), so Python proof
scores match the shipped game.

Proofs: mission-constrained optimal BFS bot wins all 12 levels
within budget at exact bot_score; greedy play (trade whenever
possible, otherwise head for the pool) executed for real fails
all 12; endless waves 1-10 are bot-winnable with mission.
Writes main/levels.lua + tools/levels_proof.json.
"""
import json
import os
from collections import deque

PROJ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Items 1..9. Crank (7) is the goal item, lamp (2) lights dark
# underpasses.
ITEMS = {1: "wrench", 2: "lamp", 3: "rope", 4: "hammer",
         5: "saw", 6: "bucket", 7: "crank", 8: "pliers",
         9: "key"}
CRANK, LAMP = 7, 2
MISSIONS = ["swift", "fewhands", "visit", "dry", "lamp",
            "underpass"]
PLACE_NAMES = ["Tea House", "Market", "Bakery", "School Gate",
               "Bus Stop", "Barber", "Fountain", "Orchard Gate",
               "Library Steps", "Post Office", "Cobbler",
               "Grocer"]
# Node layouts (map coords, x 30..750, y 110..560). Node 1 is
# Your Workshop (start), node n is the Pool House (goal).
LAYOUTS = {
    7: [(100, 160), (270, 320), (130, 480), (410, 190),
        (440, 450), (610, 310), (695, 500)],
    8: [(95, 150), (240, 310), (115, 485), (380, 175),
        (400, 450), (545, 305), (625, 475), (705, 180)],
    9: [(90, 145), (225, 300), (105, 485), (350, 165),
        (365, 445), (500, 300), (585, 150), (610, 470),
        (705, 330)],
}
NAMES = [
    "Clouds Over the Market", "The Borrowed Wrench",
    "Bakery Detour", "Dry Shoes", "Lamp at the Fountain",
    "Under the Arch", "Bus Stop Sprint", "Few Hands",
    "Orchard Gate Visit", "Low Street Rising",
    "Lamp Before Dark", "Pool House Storm",
]
# (nodes, chain trades, mission, want_dark, low streets, margin)
SHAPE = [
    (7, 2, "swift", False, 1, 4),
    (7, 2, "fewhands", False, 1, 4),
    (7, 3, "visit", False, 1, 4),
    (8, 3, "dry", False, 2, 4),
    (8, 3, "lamp", True, 1, 3),
    (8, 3, "underpass", True, 2, 3),
    (8, 4, "swift", True, 2, 3),
    (8, 4, "fewhands", False, 2, 3),
    (9, 4, "visit", True, 2, 3),
    (9, 4, "dry", False, 3, 3),
    (9, 5, "lamp", True, 2, 3),
    (9, 5, "underpass", True, 3, 3),
]


class Lcg:
    """Mirror of the Lua LCG (1664525 keeps products < 2^53)."""

    def __init__(self, seed):
        self.state = seed % 2147483648

    def rnd(self, m):
        self.state = (self.state * 1664525 + 1013904223) \
            % 2147483648
        return (self.state // 65536) % m

    def shuffle(self, lst):
        lst = list(lst)
        for i in range(len(lst), 1, -1):
            j = self.rnd(i)
            lst[i - 1], lst[j] = lst[j], lst[i - 1]
        return lst


def dist2(n, a, b):
    pa, pb = LAYOUTS[n][a - 1], LAYOUTS[n][b - 1]
    return (pa[0] - pb[0]) ** 2 + (pa[1] - pb[1]) ** 2


def generate(seed, n, k, mission, want_dark, low_count):
    """One candidate level. Mirror of model.lua generate()."""
    rng = Lcg(seed)
    names = rng.shuffle(PLACE_NAMES)
    nodes = []
    for i in range(1, n + 1):
        if i == 1:
            name = "Your Workshop"
        elif i == n:
            name = "Pool House"
        else:
            name = names[i - 2]
        x, y = LAYOUTS[n][i - 1]
        nodes.append({"name": name, "x": x, "y": y})
    edges = []  # [a, b, kind, flood] kind 0 normal 1 low 2 dark

    def has_edge(a, b):
        return any((e[0] == a and e[1] == b)
                   or (e[0] == b and e[1] == a) for e in edges)

    for i in range(2, n + 1):
        p1 = 1 + rng.rnd(i - 1)
        p2 = 1 + rng.rnd(i - 1)
        parent = p1 if dist2(n, i, p1) <= dist2(n, i, p2) else p2
        if not has_edge(i, parent):
            edges.append([i, parent, 0, 0])
    for _ in range(n):
        a, b = 1 + rng.rnd(n), 1 + rng.rnd(n)
        if a != b and not has_edge(a, b) \
                and dist2(n, a, b) < 340 * 340:
            edges.append([a, b, 0, 0])
    intermediates = list(range(2, n))
    shuffled = rng.shuffle(intermediates)
    chain = shuffled[:k]
    decoy_nodes = sorted(shuffled[k:])
    pool = rng.shuffle([1, 2, 3, 4, 5, 6, 8, 9])
    wants = pool[:k]  # chain trader i wants wants[i]
    if want_dark and LAMP not in wants:
        p = rng.rnd(k)
        wants[p] = LAMP
    traders = {}  # node -> (want, give, trader_index)
    tidx = 0
    for i, node in enumerate(chain):
        give = wants[i + 1] if i + 1 < k else CRANK
        tidx += 1
        traders[node] = (wants[i], give, tidx)
    junk = [it for it in range(1, 10)
            if it not in wants and it != CRANK]
    for node in decoy_nodes:
        if rng.rnd(10) < 7:
            want = wants[rng.rnd(k)]
            give = junk[rng.rnd(len(junk))]
            tidx += 1
            traders[node] = (want, give, tidx)
    # Dark underpass on the lamp-carrying segment of the route.
    if want_dark and LAMP in wants:
        p = wants.index(LAMP)  # 0-based chain position
        src = 1 if p == 0 else chain[p - 1]
        dst = chain[p]
        path = bfs_path(n, edges, src, dst)
        if path and len(path) >= 2:
            pick = rng.rnd(len(path) - 1)
            a, b = path[pick], path[pick + 1]
            for e in edges:
                if (e[0] == a and e[1] == b) or \
                        (e[0] == b and e[1] == a):
                    e[2] = 2
    marked = 0
    for _ in range(low_count * 3):
        if marked >= low_count:
            break
        e = edges[rng.rnd(len(edges))]
        if e[2] == 0:
            e[2] = 1
            e[3] = 4 + rng.rnd(6 + 2 * k)
            marked += 1
    param = 0
    if mission == "visit":
        cand = decoy_nodes if decoy_nodes else chain
        param = cand[rng.rnd(len(cand))]
    return {
        "n": n, "nodes": nodes, "edges": edges,
        "traders": traders, "start_held": wants[0],
        "mission": mission, "param": param, "chain": chain,
    }


def adjacency(defn):
    adj = {i: [] for i in range(1, defn["n"] + 1)}
    for a, b, kind, flood in defn["edges"]:
        adj[a].append((b, kind, flood))
        adj[b].append((a, kind, flood))
    for i in adj:
        adj[i].sort()
    return adj


def bfs_path(n, edges, src, dst):
    adj = {i: [] for i in range(1, n + 1)}
    for a, b, _kind, _flood in edges:
        adj[a].append(b)
        adj[b].append(a)
    for i in adj:
        adj[i].sort()
    prev = {src: None}
    q = deque([src])
    while q:
        cur = q.popleft()
        if cur == dst:
            break
        for nb in adj[cur]:
            if nb not in prev:
                prev[nb] = cur
                q.append(nb)
    if dst not in prev:
        return None
    path, cur = [], dst
    while cur is not None:
        path.append(cur)
        cur = prev[cur]
    return path[::-1]


def mission_done(mission, param, steps, trades, flags):
    if mission == "swift":
        return steps <= param
    if mission == "fewhands":
        return trades <= param
    if mission == "visit":
        return bool(flags & 1)
    if mission == "dry":
        return not (flags & 2)
    if mission == "lamp":
        return bool(flags & 4)
    if mission == "underpass":
        return bool(flags & 8)
    return True


def solve(defn, mission=None, param=None, init=None):
    """Optimal (min minutes) mission-satisfying BFS.

    State: (pos, held, traded mask, trades capped 9, flags).
    Flags: 1 visited param node, 2 used low street, 4 held
    lamp, 8 crossed dark underpass. Earlier arrival at the
    same state always dominates (floods only close streets).
    Actions: 100 = trade, else move to that node. Wait is never
    useful (storm only worsens) and is excluded.
    Returns (minutes_from_init, path, trades) or (None,)*3.
    Mirror of model.lua solve_from().
    """
    if mission is None:
        mission, param = defn["mission"], defn["param"]
    adj = adjacency(defn)
    if init is None:
        init = {"pos": 1, "held": defn["start_held"], "mask": 0,
                "trades": 0, "flags": 0, "steps": 0}
        if init["held"] == LAMP:
            init["flags"] |= 4
        if param and init["pos"] == param:
            init["flags"] |= 1
    start = (init["pos"], init["held"], init["mask"],
             min(init["trades"], 9), init["flags"])
    offset = init["steps"]
    dist = {start: 0}
    prev = {}
    q = deque([start])
    while q:
        st = q.popleft()
        d = dist[st]
        pos, held, mask, trades, flags = st
        if pos == defn["n"] and held == CRANK and \
                mission_done(mission, param, offset + d,
                             trades, flags):
            path, cur = [], st
            while cur in prev:
                p, act = prev[cur]
                path.append(act)
                cur = p
            return d, path[::-1], trades
        # trade first (deterministic action order)
        tr = defn["traders"].get(pos)
        if tr and held == tr[0] \
                and not (mask >> (tr[2] - 1)) & 1:
            nflags = flags | (4 if tr[1] == LAMP else 0)
            nst = (pos, tr[1], mask | (1 << (tr[2] - 1)),
                   min(trades + 1, 9), nflags)
            if nst not in dist:
                dist[nst] = d + 1
                prev[nst] = (st, 100)
                q.append(nst)
        for nb, kind, flood in adj[pos]:
            if kind == 1 and offset + d + 1 > flood:
                continue
            if kind == 2 and held != LAMP:
                continue
            nflags = flags
            if param and nb == param:
                nflags |= 1
            if kind == 1:
                nflags |= 2
            if kind == 2:
                nflags |= 8
            nst = (nb, held, mask, trades, nflags)
            if nst not in dist:
                dist[nst] = d + 1
                prev[nst] = (st, nb)
                q.append(nst)
    return None, None, None


def mission_solve(defn, max_delta=3):
    """Param logic mirror of model.lua mission_solve().
    Returns (param, minutes, path, trades) or None."""
    base_steps, base_path, base_trades = solve(defn, "none", 0)
    if base_steps is None:
        return None
    mission = defn["mission"]
    if mission == "swift":
        return base_steps + 1, base_steps, base_path, base_trades
    if mission == "fewhands":
        for param in (base_trades, base_trades + 1):
            steps, path, trades = solve(defn, mission, param)
            if steps is not None and steps <= base_steps + max_delta:
                return param, steps, path, trades
        return None
    param = defn["param"] if mission == "visit" else 0
    steps, path, trades = solve(defn, mission, param)
    if steps is not None and steps <= base_steps + max_delta:
        return param, steps, path, trades
    return None


def greedy(defn, budget):
    """Greedy bot executed for real: trade whenever possible,
    otherwise move to the legal neighbour closest (graph
    distance) to the Pool House, avoiding immediate backtrack.
    Returns (won, minutes, trades). Mirror of model.lua."""
    adj = adjacency(defn)
    # graph distance to goal ignoring street kinds
    gdist = {defn["n"]: 0}
    q = deque([defn["n"]])
    while q:
        cur = q.popleft()
        for nb, _k, _f in adj[cur]:
            if nb not in gdist:
                gdist[nb] = gdist[cur] + 1
                q.append(nb)
    pos, held, mask = 1, defn["start_held"], 0
    prev_pos, steps, trades = 0, 0, 0
    while steps <= budget + 30:
        if pos == defn["n"] and held == CRANK:
            return steps <= budget, steps, trades
        if steps > budget:
            return False, steps, trades
        tr = defn["traders"].get(pos)
        if tr and held == tr[0] \
                and not (mask >> (tr[2] - 1)) & 1:
            held = tr[1]
            mask |= 1 << (tr[2] - 1)
            trades += 1
            steps += 1
            continue
        opts = []
        for nb, kind, flood in adj[pos]:
            if kind == 1 and steps + 1 > flood:
                continue
            if kind == 2 and held != LAMP:
                continue
            opts.append(nb)
        if not opts:
            return False, steps, trades
        fresh = [o for o in opts if o != prev_pos]
        pick_from = fresh if fresh else opts
        nb = min(pick_from, key=lambda o: (gdist.get(o, 99), o))
        prev_pos, pos = pos, nb
        steps += 1
    return False, steps, trades


def score(budget, minutes, mission_ok):
    return (budget - minutes + 20) * 10 + (150 if mission_ok else 0)


def finish(defn, margin, max_delta=3):
    """Attach budget/stars/bot proof. Returns def or None."""
    got = mission_solve(defn, max_delta)
    if not got:
        return None
    param, minutes, path, trades = got
    defn["param"] = param
    defn["budget"] = minutes + margin
    defn["star3"] = minutes + 1
    defn["star2"] = minutes + max(2, margin // 2 + 1) \
        if margin >= 3 else minutes + 2
    if defn["star2"] > defn["budget"]:
        defn["star2"] = defn["budget"]
    defn["bot_minutes"] = minutes
    defn["bot_trades"] = trades
    defn["bot_path"] = path
    defn["bot_score"] = score(defn["budget"], minutes, True)
    return defn


def endless_def(wave):
    """Mirror of model.lua endless_def()."""
    n = 9 if wave > 3 else 8
    k = 3 + min(2, wave // 3)
    mission = MISSIONS[(wave - 1) % len(MISSIONS)]
    want_dark = mission in ("lamp", "underpass") or wave % 2 == 0
    margin = max(2, 5 - wave // 2)
    for attempt in range(200):
        seed = 9000 + wave * 131 + attempt * 7919
        cand = generate(seed, n, k, mission, want_dark, 2)
        done = finish(cand, margin, max_delta=6)
        if not done:
            continue
        if not (7 <= done["bot_minutes"] <= 24):
            continue
        won, _m, _t = greedy(done, done["budget"])
        if won:
            continue
        done["name"] = "Endless Wave %d" % wave
        return done
    return None


def build_levels():
    levels = []
    for idx, (n, k, mission, want_dark, low, margin) \
            in enumerate(SHAPE):
        found = None
        for attempt in range(4000):
            seed = 38000 + idx * 100003 + attempt * 7919
            cand = generate(seed, n, k, mission, want_dark, low)
            if len(cand["traders"]) <= k:
                continue  # want at least one decoy trader
            if idx >= 3 and not any(e[2] != 0
                                    for e in cand["edges"]):
                continue
            done = finish(cand, margin, max_delta=3)
            if not done:
                continue
            if not (5 + k <= done["bot_minutes"] <= 22):
                continue
            if done["bot_trades"] < k:
                continue
            won, g_min, _gt = greedy(done, done["budget"])
            if won:
                continue
            done["seed"] = seed
            done["greedy_minutes"] = g_min
            found = done
            break
        if not found:
            raise SystemExit("no level found for index %d" % idx)
        found["number"] = idx + 1
        found["name"] = NAMES[idx]
        levels.append(found)
        print("L%d %s mission=%s param=%d bot=%dmin/%dtrades "
              "budget=%d score=%d greedy=fail@%d seed=%d"
              % (idx + 1, found["name"], mission, found["param"],
                 found["bot_minutes"], found["bot_trades"],
                 found["budget"], found["bot_score"],
                 found["greedy_minutes"], found["seed"]))
    return levels


def lua_levels(levels):
    out = ["-- Crank Before Rain campaign levels.",
           "-- GENERATED by tools/gen_levels.py - do not hand-edit.",
           "-- bot_* values are the mission-constrained optimal",
           "-- bot proof (greedy fails every level; see generator).",
           "local M = {}", "M.LEVELS = {"]
    for d in levels:
        nodes = ", ".join(
            '{name="%s",x=%d,y=%d}' % (nd["name"], nd["x"],
                                       nd["y"])
            for nd in d["nodes"])
        edges = ", ".join("{%d,%d,%d,%d}" % tuple(e)
                          for e in d["edges"])
        traders = ", ".join(
            '{node=%d,want=%d,give=%d,idx=%d}' % (node, w, g, i)
            for node, (w, g, i) in sorted(d["traders"].items()))
        out.append(
            '  { number = %d, name = "%s", n = %d,'
            % (d["number"], d["name"], d["n"]))
        out.append("    nodes = { %s }," % nodes)
        out.append("    edges = { %s }," % edges)
        out.append("    traders = { %s }," % traders)
        out.append(
            '    start_held = %d, mission = "%s", param = %d,'
            % (d["start_held"], d["mission"], d["param"]))
        out.append(
            "    budget = %d, star2 = %d, star3 = %d,"
            % (d["budget"], d["star2"], d["star3"]))
        out.append(
            "    bot_minutes = %d, bot_trades = %d,"
            " bot_score = %d,"
            % (d["bot_minutes"], d["bot_trades"], d["bot_score"]))
        out.append("    bot_path = { %s } },"
                   % ",".join(str(a) for a in d["bot_path"]))
    out.append("}")
    out.append("return M")
    return "\n".join(out) + "\n"


def proof_entry(d):
    return {
        "number": d.get("number"), "name": d["name"],
        "mission": d["mission"], "param": d["param"],
        "budget": d["budget"], "bot_minutes": d["bot_minutes"],
        "bot_trades": d["bot_trades"],
        "bot_score": d["bot_score"], "bot_path": d["bot_path"],
        "start_held": d["start_held"], "n": d["n"],
        "nodes": [nd["name"] for nd in d["nodes"]],
        "edges": d["edges"],
        "traders": {str(node): list(v)
                    for node, v in d["traders"].items()},
    }


def main():
    levels = build_levels()
    with open(os.path.join(PROJ, "main", "levels.lua"), "w") as f:
        f.write(lua_levels(levels))
    endless = []
    for wave in range(1, 11):
        d = endless_def(wave)
        assert d, "endless wave %d unsolvable" % wave
        endless.append(proof_entry(d))
        print("endless wave %d mission=%s bot=%dmin budget=%d "
              "score=%d" % (wave, d["mission"], d["bot_minutes"],
                            d["budget"], d["bot_score"]))
    proof = {"levels": [proof_entry(d) for d in levels],
             "endless": endless}
    with open(os.path.join(PROJ, "tools",
                           "levels_proof.json"), "w") as f:
        json.dump(proof, f, indent=1)
    print("PROOF OK: bot wins 12/12 with mission, greedy fails "
          "12/12, endless waves 1-10 winnable with mission")


if __name__ == "__main__":
    main()
