-- Crank Before Rain: pure game model. Exact mirror of
-- tools/gen_levels.py (same generator, LCG, solver optimum,
-- greedy bot, endless waves) so Python proof scores match the
-- shipped game.
--
-- A storm is coming to an Anatolian town. The public pool
-- house storm cover only closes with its crank, and the crank
-- has been lent out. You carry ONE borrowed tool at a time.
-- Neighbours trade only for the exact tool they need. Every
-- move or trade costs one minute and the storm gets worse:
-- low streets flood after their marked minute, dark
-- underpasses need the lamp. Reach the Pool House (node n)
-- holding the crank (item 7) inside the minute budget.
-- Waiting only makes it worse.
local M = {}

M.ITEMS = { "wrench", "lamp", "rope", "hammer", "saw",
            "bucket", "crank", "pliers", "key" }
M.CRANK, M.LAMP = 7, 2
M.MISSIONS = { "swift", "fewhands", "visit", "dry", "lamp",
               "underpass" }
M.PLACE_NAMES = { "Tea House", "Market", "Bakery",
  "School Gate", "Bus Stop", "Barber", "Fountain",
  "Orchard Gate", "Library Steps", "Post Office", "Cobbler",
  "Grocer" }
M.LAYOUTS = {
  [7] = { {100,160}, {270,320}, {130,480}, {410,190},
          {440,450}, {610,310}, {695,500} },
  [8] = { {95,150}, {240,310}, {115,485}, {380,175},
          {400,450}, {545,305}, {625,475}, {705,180} },
  [9] = { {90,145}, {225,300}, {105,485}, {350,165},
          {365,445}, {500,300}, {585,150}, {610,470},
          {705,330} },
}

function M.mission_text(def)
  local kind = def.mission
  if kind == "swift" then
    return "Mission: finish in at most " .. def.param
      .. " minutes"
  elseif kind == "fewhands" then
    return "Mission: trade at most " .. def.param .. " times"
  elseif kind == "visit" then
    local node = def.nodes[def.param]
    return "Mission: stop at the "
      .. (node and node.name or "?") .. " on your way"
  elseif kind == "dry" then
    return "Mission: keep dry shoes, no low streets"
  elseif kind == "lamp" then
    return "Mission: carry the lamp at some point"
  elseif kind == "underpass" then
    return "Mission: cross a dark underpass with the lamp"
  end
  return ""
end

function M.trader_at(def, node)
  for _, tr in ipairs(def.traders) do
    if tr.node == node then return tr end
  end
  return nil
end

function M.edge_between(def, a, b)
  for _, e in ipairs(def.edges) do
    if (e[1] == a and e[2] == b) or (e[1] == b and e[2] == a)
    then return e end
  end
  return nil
end

function M.mission_ok(def, st)
  local kind = def.mission
  if kind == "swift" then return st.steps <= def.param
  elseif kind == "fewhands" then
    return st.trades <= def.param
  elseif kind == "visit" then return st.visited
  elseif kind == "dry" then return not st.used_low
  elseif kind == "lamp" then return st.held_lamp
  elseif kind == "underpass" then return st.used_dark end
  return true
end

-- Live "mission still possible / done" check for the HUD.
function M.mission_live(def, st)
  local kind = def.mission
  if kind == "swift" then return st.steps <= def.param
  elseif kind == "fewhands" then
    return st.trades <= def.param
  elseif kind == "dry" then return not st.used_low end
  return true
end

function M.score(budget, minutes, mission_done)
  return (budget - minutes + 20) * 10
    + (mission_done and 150 or 0)
end

function M.stars(def, minutes)
  if minutes <= def.star3 then return 3
  elseif minutes <= def.star2 then return 2
  elseif minutes <= def.budget then return 1 end
  return 0
end

function M.won(def, st)
  return st.pos == def.n and st.held == M.CRANK
    and st.steps <= def.budget
end

function M.new_state(def)
  return {
    pos = 1, held = def.start_held, mask = 0, steps = 0,
    trades = 0, waits = 0,
    visited = def.param == 1, used_low = false,
    held_lamp = def.start_held == M.LAMP, used_dark = false,
    history = {},
  }
end

local function snapshot(st)
  return { pos = st.pos, held = st.held, mask = st.mask,
    steps = st.steps, trades = st.trades, waits = st.waits,
    visited = st.visited, used_low = st.used_low,
    held_lamp = st.held_lamp, used_dark = st.used_dark }
end

-- Move to an adjacent node. Returns true, or false + reason
-- ("far" no street, "flooded", "dark"). Mutates on success.
function M.move(def, st, node)
  local e = M.edge_between(def, st.pos, node)
  if not e then return false, "far" end
  if e[3] == 1 and st.steps + 1 > e[4] then
    return false, "flooded"
  end
  if e[3] == 2 and st.held ~= M.LAMP then
    return false, "dark"
  end
  st.history[#st.history + 1] = snapshot(st)
  st.pos = node
  st.steps = st.steps + 1
  if def.param == node then st.visited = true end
  if e[3] == 1 then st.used_low = true end
  if e[3] == 2 then st.used_dark = true end
  return true
end

-- Trade with the neighbour at the current node. Returns true
-- + given item, or false + reason ("notrader", "done",
-- "wrongtool"). Mutates on success only.
function M.trade(def, st)
  local tr = M.trader_at(def, st.pos)
  if not tr then return false, "notrader" end
  local bit = 2 ^ (tr.idx - 1)
  if math.floor(st.mask / bit) % 2 == 1 then
    return false, "done"
  end
  if st.held ~= tr.want then return false, "wrongtool" end
  st.history[#st.history + 1] = snapshot(st)
  st.held = tr.give
  st.mask = st.mask + bit
  st.trades = st.trades + 1
  st.steps = st.steps + 1
  if st.held == M.LAMP then st.held_lamp = true end
  return true, tr.give
end

-- Wait one minute. The storm only gets worse.
function M.wait(def, st)
  st.history[#st.history + 1] = snapshot(st)
  st.steps = st.steps + 1
  st.waits = st.waits + 1
  return true
end

function M.undo(st)
  local snap = table.remove(st.history)
  if not snap then return false end
  for k, v in pairs(snap) do st[k] = v end
  return true
end

----------------------------------------------------------------
-- Generator (mirror of gen_levels.py generate()).
----------------------------------------------------------------
local function make_lcg(seed)
  local state = seed % 2147483648
  local rng = {}
  function rng.rnd(m)
    state = (state * 1664525 + 1013904223) % 2147483648
    return math.floor(state / 65536) % m
  end
  function rng.shuffle(lst)
    local out = {}
    for i, v in ipairs(lst) do out[i] = v end
    for i = #out, 2, -1 do
      local j = rng.rnd(i) + 1
      out[i], out[j] = out[j], out[i]
    end
    return out
  end
  return rng
end

local function dist2(n, a, b)
  local pa, pb = M.LAYOUTS[n][a], M.LAYOUTS[n][b]
  local dx, dy = pa[1] - pb[1], pa[2] - pb[2]
  return dx * dx + dy * dy
end

local function adjacency(def)
  local adj = {}
  for i = 1, def.n do adj[i] = {} end
  for _, e in ipairs(def.edges) do
    adj[e[1]][#adj[e[1]] + 1] = { e[2], e[3], e[4] }
    adj[e[2]][#adj[e[2]] + 1] = { e[1], e[3], e[4] }
  end
  for i = 1, def.n do
    table.sort(adj[i], function(x, y) return x[1] < y[1] end)
  end
  return adj
end

local function bfs_path(n, edges, src, dst)
  local adj = {}
  for i = 1, n do adj[i] = {} end
  for _, e in ipairs(edges) do
    adj[e[1]][#adj[e[1]] + 1] = e[2]
    adj[e[2]][#adj[e[2]] + 1] = e[1]
  end
  for i = 1, n do table.sort(adj[i]) end
  local prev = { [src] = 0 }
  local q, head = { src }, 1
  while head <= #q do
    local cur = q[head]
    head = head + 1
    if cur == dst then break end
    for _, nb in ipairs(adj[cur]) do
      if prev[nb] == nil then
        prev[nb] = cur
        q[#q + 1] = nb
      end
    end
  end
  if prev[dst] == nil then return nil end
  local path, cur = {}, dst
  while cur ~= 0 do
    table.insert(path, 1, cur)
    cur = prev[cur]
  end
  return path
end

function M.generate(seed, n, k, mission, want_dark, low_count)
  local rng = make_lcg(seed)
  local names = rng.shuffle(M.PLACE_NAMES)
  local nodes = {}
  for i = 1, n do
    local name
    if i == 1 then name = "Your Workshop"
    elseif i == n then name = "Pool House"
    else name = names[i - 1] end
    nodes[i] = { name = name, x = M.LAYOUTS[n][i][1],
                 y = M.LAYOUTS[n][i][2] }
  end
  local edges = {}
  local function has_edge(a, b)
    for _, e in ipairs(edges) do
      if (e[1] == a and e[2] == b)
          or (e[1] == b and e[2] == a) then return true end
    end
    return false
  end
  for i = 2, n do
    local p1 = 1 + rng.rnd(i - 1)
    local p2 = 1 + rng.rnd(i - 1)
    local parent = dist2(n, i, p1) <= dist2(n, i, p2)
      and p1 or p2
    if not has_edge(i, parent) then
      edges[#edges + 1] = { i, parent, 0, 0 }
    end
  end
  for _ = 1, n do
    local a, b = 1 + rng.rnd(n), 1 + rng.rnd(n)
    if a ~= b and not has_edge(a, b)
        and dist2(n, a, b) < 340 * 340 then
      edges[#edges + 1] = { a, b, 0, 0 }
    end
  end
  local intermediates = {}
  for i = 2, n - 1 do intermediates[#intermediates + 1] = i end
  local shuffled = rng.shuffle(intermediates)
  local chain, decoy_nodes = {}, {}
  for i = 1, k do chain[i] = shuffled[i] end
  for i = k + 1, #shuffled do
    decoy_nodes[#decoy_nodes + 1] = shuffled[i]
  end
  table.sort(decoy_nodes)
  local pool = rng.shuffle({ 1, 2, 3, 4, 5, 6, 8, 9 })
  local wants = {}
  for i = 1, k do wants[i] = pool[i] end
  local function wants_has(item)
    for i = 1, k do if wants[i] == item then return i end end
    return nil
  end
  if want_dark and not wants_has(M.LAMP) then
    wants[rng.rnd(k) + 1] = M.LAMP
  end
  local traders, tidx = {}, 0
  for i, node in ipairs(chain) do
    tidx = tidx + 1
    traders[#traders + 1] = { node = node, want = wants[i],
      give = i < k and wants[i + 1] or M.CRANK, idx = tidx }
  end
  local junk = {}
  for item = 1, 9 do
    if item ~= M.CRANK and not wants_has(item) then
      junk[#junk + 1] = item
    end
  end
  for _, node in ipairs(decoy_nodes) do
    if rng.rnd(10) < 7 then
      local want = wants[rng.rnd(k) + 1]
      local give = junk[rng.rnd(#junk) + 1]
      tidx = tidx + 1
      traders[#traders + 1] = { node = node, want = want,
        give = give, idx = tidx }
    end
  end
  if want_dark and wants_has(M.LAMP) then
    local p = wants_has(M.LAMP)
    local src = p == 1 and 1 or chain[p - 1]
    local dst = chain[p]
    local path = bfs_path(n, edges, src, dst)
    if path and #path >= 2 then
      local pick = rng.rnd(#path - 1) + 1
      local a, b = path[pick], path[pick + 1]
      for _, e in ipairs(edges) do
        if (e[1] == a and e[2] == b)
            or (e[1] == b and e[2] == a) then e[3] = 2 end
      end
    end
  end
  local marked = 0
  for _ = 1, low_count * 3 do
    if marked >= low_count then break end
    local e = edges[rng.rnd(#edges) + 1]
    if e[3] == 0 then
      e[3] = 1
      e[4] = 4 + rng.rnd(6 + 2 * k)
      marked = marked + 1
    end
  end
  local param = 0
  if mission == "visit" then
    local cand = #decoy_nodes > 0 and decoy_nodes or chain
    param = cand[rng.rnd(#cand) + 1]
  end
  return { n = n, nodes = nodes, edges = edges,
           traders = traders, start_held = wants[1],
           mission = mission, param = param, chain = chain }
end

----------------------------------------------------------------
-- Optimal mission-satisfying solver (autoplay bot, stuck
-- detection, endless budget). BFS over (pos, held, traded
-- mask, trades capped 9, flags). Mirror of solve() in
-- gen_levels.py: same optimum, so scores match.
----------------------------------------------------------------
local function mission_done(mission, param, steps, trades,
                            flags)
  if mission == "swift" then return steps <= param
  elseif mission == "fewhands" then return trades <= param
  elseif mission == "visit" then return flags % 2 == 1
  elseif mission == "dry" then
    return math.floor(flags / 2) % 2 == 0
  elseif mission == "lamp" then
    return math.floor(flags / 4) % 2 == 1
  elseif mission == "underpass" then
    return math.floor(flags / 8) % 2 == 1
  end
  return true
end

local function flags_of(st)
  local f = 0
  if st.visited then f = f + 1 end
  if st.used_low then f = f + 2 end
  if st.held_lamp then f = f + 4 end
  if st.used_dark then f = f + 8 end
  return f
end

-- init: optional live state (pos/held/mask/trades/steps/flags
-- fields as in new_state). Returns minutes_from_init, path of
-- actions (100 = trade, else move to node), trades; or nil.
function M.solve_from(def, st, mission, param)
  mission = mission or def.mission
  if param == nil then param = def.param end
  -- If the player already broke the mission, the bot just
  -- solves for the win instead of chasing a dead mission.
  if st then
    if (mission == "dry" and st.used_low)
        or (mission == "swift" and st.steps > param)
        or (mission == "fewhands" and st.trades > param)
    then
      mission, param = "none", 0
    end
  end
  local adj = adjacency(def)
  local init = st or M.new_state(def)
  local offset = init.steps
  local start = { init.pos, init.held, init.mask,
                  math.min(init.trades, 9), flags_of(init) }
  local function key(s)
    return (((s[1] * 16 + s[2]) * 512 + s[3]) * 16 + s[4])
      * 16 + s[5]
  end
  local dist = { [key(start)] = 0 }
  local prev = {}
  local q, head = { start }, 1
  while head <= #q do
    local s = q[head]
    head = head + 1
    local d = dist[key(s)]
    local pos, held, mask, trades, flags =
      s[1], s[2], s[3], s[4], s[5]
    if pos == def.n and held == M.CRANK
        and mission_done(mission, param, offset + d,
                         trades, flags) then
      local path, cur = {}, key(s)
      while prev[cur] do
        table.insert(path, 1, prev[cur][2])
        cur = prev[cur][1]
      end
      return d, path, trades
    end
    local tr = M.trader_at(def, pos)
    if tr and held == tr.want then
      local bit = 2 ^ (tr.idx - 1)
      if math.floor(mask / bit) % 2 == 0 then
        local nflags = flags
        if tr.give == M.LAMP
            and math.floor(flags / 4) % 2 == 0 then
          nflags = flags + 4
        end
        local nst = { pos, tr.give, mask + bit,
                      math.min(trades + 1, 9), nflags }
        local nk = key(nst)
        if dist[nk] == nil then
          dist[nk] = d + 1
          prev[nk] = { key(s), 100 }
          q[#q + 1] = nst
        end
      end
    end
    for _, nb in ipairs(adj[pos]) do
      local node, kind, flood = nb[1], nb[2], nb[3]
      local blocked = false
      if kind == 1 and offset + d + 1 > flood then
        blocked = true
      end
      if kind == 2 and held ~= M.LAMP then blocked = true end
      if not blocked then
        local nflags = flags
        if param ~= 0 and node == param
            and flags % 2 == 0 then nflags = nflags + 1 end
        if kind == 1 and math.floor(flags / 2) % 2 == 0 then
          nflags = nflags + 2
        end
        if kind == 2 and math.floor(flags / 8) % 2 == 0 then
          nflags = nflags + 8
        end
        local nst = { node, held, mask, trades, nflags }
        local nk = key(nst)
        if dist[nk] == nil then
          dist[nk] = d + 1
          prev[nk] = { key(s), node }
          q[#q + 1] = nst
        end
      end
    end
  end
  return nil
end

function M.solve(def)
  return M.solve_from(def, nil)
end

-- True when no route to a win remains inside the budget.
function M.stuck(def, st)
  local minutes = M.solve_from(def, st, "none", 0)
  return minutes == nil or st.steps + minutes > def.budget
end

-- Param logic mirror of mission_solve() in gen_levels.py.
local function mission_solve(def, max_delta)
  max_delta = max_delta or 3
  local base_steps, base_path, base_trades =
    M.solve_from(def, nil, "none", 0)
  if not base_steps then return nil end
  local mission = def.mission
  if mission == "swift" then
    return base_steps + 1, base_steps, base_path, base_trades
  elseif mission == "fewhands" then
    for _, param in ipairs({ base_trades, base_trades + 1 }) do
      local steps, path, trades =
        M.solve_from(def, nil, mission, param)
      if steps and steps <= base_steps + max_delta then
        return param, steps, path, trades
      end
    end
    return nil
  end
  local param = mission == "visit" and def.param or 0
  local steps, path, trades =
    M.solve_from(def, nil, mission, param)
  if steps and steps <= base_steps + max_delta then
    return param, steps, path, trades
  end
  return nil
end

-- Greedy bot mirror of greedy() in gen_levels.py.
function M.greedy(def, budget)
  local adj = adjacency(def)
  local gdist = { [def.n] = 0 }
  local q, head = { def.n }, 1
  while head <= #q do
    local cur = q[head]
    head = head + 1
    for _, nb in ipairs(adj[cur]) do
      if gdist[nb[1]] == nil then
        gdist[nb[1]] = gdist[cur] + 1
        q[#q + 1] = nb[1]
      end
    end
  end
  local pos, held, mask = 1, def.start_held, 0
  local prev_pos, steps, trades = 0, 0, 0
  while steps <= budget + 30 do
    if pos == def.n and held == M.CRANK then
      return steps <= budget, steps, trades
    end
    if steps > budget then return false, steps, trades end
    local tr = M.trader_at(def, pos)
    local traded = false
    if tr and held == tr.want then
      local bit = 2 ^ (tr.idx - 1)
      if math.floor(mask / bit) % 2 == 0 then
        held = tr.give
        mask = mask + bit
        trades = trades + 1
        steps = steps + 1
        traded = true
      end
    end
    if not traded then
      local opts = {}
      for _, nb in ipairs(adj[pos]) do
        local blocked = false
        if nb[2] == 1 and steps + 1 > nb[3] then
          blocked = true
        end
        if nb[2] == 2 and held ~= M.LAMP then
          blocked = true
        end
        if not blocked then opts[#opts + 1] = nb[1] end
      end
      if #opts == 0 then return false, steps, trades end
      local fresh = {}
      for _, o in ipairs(opts) do
        if o ~= prev_pos then fresh[#fresh + 1] = o end
      end
      local pick_from = #fresh > 0 and fresh or opts
      local best = pick_from[1]
      for _, o in ipairs(pick_from) do
        if (gdist[o] or 99) < (gdist[best] or 99)
            or ((gdist[o] or 99) == (gdist[best] or 99)
                and o < best) then
          best = o
        end
      end
      prev_pos, pos = pos, best
      steps = steps + 1
    end
  end
  return false, steps, trades
end

local function finish(def, margin, max_delta)
  local param, minutes, path, trades =
    mission_solve(def, max_delta)
  if not param then return nil end
  def.param = param
  def.budget = minutes + margin
  def.star3 = minutes + 1
  def.star2 = margin >= 3
    and minutes + math.max(2, math.floor(margin / 2) + 1)
    or minutes + 2
  if def.star2 > def.budget then def.star2 = def.budget end
  def.bot_minutes = minutes
  def.bot_trades = trades
  def.bot_path = path
  def.bot_score = M.score(def.budget, minutes, true)
  return def
end

-- Endless wave def. Mirror of endless_def() in gen_levels.py.
function M.endless_def(wave)
  local n = wave > 3 and 9 or 8
  local k = 3 + math.min(2, math.floor(wave / 3))
  local mission = M.MISSIONS[(wave - 1) % #M.MISSIONS + 1]
  local want_dark = mission == "lamp"
    or mission == "underpass" or wave % 2 == 0
  local margin = math.max(2, 5 - math.floor(wave / 2))
  for attempt = 0, 199 do
    local seed = 9000 + wave * 131 + attempt * 7919
    local cand = M.generate(seed, n, k, mission, want_dark, 2)
    local done = finish(cand, margin, 6)
    if done and done.bot_minutes >= 7
        and done.bot_minutes <= 24 then
      local won = M.greedy(done, done.budget)
      if not won then
        done.name = "Endless Wave " .. wave
        return done
      end
    end
  end
  return nil
end

return M
