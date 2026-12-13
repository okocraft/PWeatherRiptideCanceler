# Game Test Guidelines

## Scope

These tests provide the in-game coverage needed before releasing PWeatherRiptideCanceler. A PASS means that the plugin's user-visible behavior works on the current Paper runtime:

- A player whose client-side weather is storm (Essentials `/pweather storm`) while the server is clear loses a riptide trident held in the main hand or the off hand (it is dropped).
- Nothing is dropped when the client would not see rain, when the server rains too, when the item is not a held riptide trident, or when the player only left-clicks (swings the arm).
- No item is ever lost: when another plugin cancels the drop, both hands keep their items.
- The plugin enables, finds the Paper-internal rain field it reads, and logs no error.

The tests are automated in [`e2e/`](e2e), one scenario file per plan item (`OP-000`, `BT-001` to `BT-007`). They run on a real Paper server with bot players, LuckPerms (permissions, no `op`) and EssentialsX (`/pweather`): build the plugin with `./gradlew build`, then run `paper-e2e run` in `e2e/` (the version of `paper-e2e` is pinned in `e2e/e2e.config.json`), or start the `E2E` workflow. What the bots cannot show (that a real client would otherwise launch with the riptide trident) stays a manual check.

## Core Behaviors

### CB-001: Drop on client-only rain

Description:
A player who right-clicks (`RIGHT_CLICK_AIR`, or `RIGHT_CLICK_BLOCK` on a block that consumes the click, which is accepted, see below) with a riptide-enchanted trident in the main hand, is not in water, has a client-side rain level above 0.2 (set by `Player#setPlayerWeather`, for example Essentials `/pweather storm`), would see rain at their position (sky visible, no motion-blocking block above, biome precipitation RAIN) and is not rained on by the server, has the trident dropped as an item (`Player#dropItem(true)`); the client inventory is refreshed. A left click (`LEFT_CLICK_AIR`, `LEFT_CLICK_BLOCK`) is not a use and drops nothing.

Importance:
This is the plugin's only feature: without it the client launches the player with riptide while the server refuses, which desyncs the player.

Related code:
- `src/main/java/net/okocraft/pweatherriptidecanceler/PWeatherRiptideCanceler.java`

### CB-002: Off-hand trident

Description:
The same applies to a trident in the off hand: the off-hand trident is dropped (the main-hand item is swapped away, the off-hand item dropped, the main-hand item restored) and the main-hand item is unchanged. When another plugin cancels `PlayerDropItemEvent`, nothing is dropped, and both hands are restored to what they held before (the plugin cannot prevent the riptide then).

Importance:
Riptide can be used from either hand.

Related code:
- `src/main/java/net/okocraft/pweatherriptidecanceler/PWeatherRiptideCanceler.java`

### CB-003: Server rain wins

Description:
When the server is raining at the player's position the trident is not dropped, because riptide is valid on the server: both when the client-side weather is storm and when no player weather is set (the server rain level is then used as the client's).

Importance:
Dropping the trident when riptide is valid would remove a vanilla feature during real rain.

Related code:
- `src/main/java/net/okocraft/pweatherriptidecanceler/PWeatherRiptideCanceler.java`

### CB-004: Conditions that are not client-only rain

Description:
Nothing is dropped when: the click is a left click; no player weather is set and the server is clear; the player weather is clear (rain level 0.2 or below); the item has no Riptide or is not a trident; the player is in water; a motion-blocking block is above the player; the trident is not in a hand.

Importance:
Dropping items in unrelated situations would lose players' items.

Related code:
- `src/main/java/net/okocraft/pweatherriptidecanceler/PWeatherRiptideCanceler.java`

### CB-005: Biome precipitation

Description:
Only a biome whose precipitation at the position is RAIN counts as rain on the client; in a biome without rain (desert) nothing is dropped.

Importance:
The client does not show rain there, so riptide does not start and nothing needs cancelling.

Related code:
- `src/main/java/net/okocraft/pweatherriptidecanceler/PWeatherRiptideCanceler.java`

### CB-006: Dimensions without weather

Description:
In a dimension that cannot have weather (tested in the End: open sky and no weather; the Nether's bedrock roof would stop the drop by itself) nothing is dropped.

Importance:
`/pweather` has no effect on the client there.

Related code:
- `src/main/java/net/okocraft/pweatherriptidecanceler/PWeatherRiptideCanceler.java`

### CB-007: Only held items

Description:
Only the item in the hand the event names is considered: a riptide trident elsewhere in the inventory is left alone.

Importance:
Items must not disappear from the inventory.

Related code:
- `src/main/java/net/okocraft/pweatherriptidecanceler/PWeatherRiptideCanceler.java`

### CB-008: Loading

Description:
The plugin loads and enables once, registers its listener and logs no error. Loading reads the private field `ServerPlayer.pluginRainPosition` through a `VarHandle`; if it is missing, the plugin fails to load.

Importance:
A Paper update that renames the field disables the plugin.

Related code:
- `src/main/java/net/okocraft/pweatherriptidecanceler/PWeatherRiptideCanceler.java`

## Platform Dependency Points

### DP-001: Interaction event

Platform:
Paper | Bukkit API

Usage:
The plugin handles `PlayerInteractEvent` for right-click actions and the event's hand (`HAND`, `OFF_HAND`). Right-click in the air is delivered with the event already cancelled by Paper, so the handler must not use `ignoreCancelled`.

Affected behaviors:
- CB-001
- CB-002

Regression risks:
- The use of an item no longer produces the event for the plugin; the hand semantics change.

Relevant APIs / concepts:
- `PlayerInteractEvent`, `EquipmentSlot`

Related code:
- `src/main/java/net/okocraft/pweatherriptidecanceler/PWeatherRiptideCanceler.java`

### DP-002: Player weather and the rain field

Platform:
Paper (not a public contract)

Usage:
`Player#getPlayerWeather` and the private float `ServerPlayer.pluginRainPosition`, which moves 0.01 per tick towards the weather set by `setPlayerWeather` (above 0.2 about 1 s after `storm`, 1 after 5 s) and stays frozen by `resetPlayerWeather`.

Affected behaviors:
- CB-001
- CB-003
- CB-004
- CB-008

Regression risks:
- The field is renamed or retyped (the plugin fails to load); the ramp or reset semantics change.

Relevant APIs / concepts:
- `Player#setPlayerWeather`, `VarHandle`, NMS `ServerPlayer`

Related code:
- `src/main/java/net/okocraft/pweatherriptidecanceler/PWeatherRiptideCanceler.java`

### DP-003: NMS weather logic

Platform:
Paper (NMS / CraftBukkit)

Usage:
`Level#canHaveWeather`, `canSeeSky`, `getHeightmapPos(MOTION_BLOCKING)`, `Biome#getPrecipitationAt`, `isRainingAt`, `getRainLevel`, which the plugin reproduces from vanilla `Level#isRainingAt`/`precipitationAt`.

Affected behaviors:
- CB-001
- CB-003
- CB-004
- CB-005
- CB-006

Regression risks:
- Minecraft changes the weather rules or the NMS signatures.

Relevant APIs / concepts:
- `Level`, `Heightmap`, `Biome`, `CraftWorld`, `CraftPlayer`

Related code:
- `src/main/java/net/okocraft/pweatherriptidecanceler/PWeatherRiptideCanceler.java`

### DP-004: Inventory and dropping

Platform:
Paper | Bukkit API

Usage:
`PlayerInventory#getItem(EquipmentSlot)`, `ItemStack#getEnchantmentLevel(RIPTIDE)`, `Player#dropItem(true)` (which fires `PlayerDropItemEvent` and returns false when it is cancelled), `Player#isInWater`, `Player#updateInventory`.

Affected behaviors:
- CB-001
- CB-002
- CB-004
- CB-007

Regression risks:
- Dropping or inventory refresh semantics change.

Relevant APIs / concepts:
- `PlayerInventory`, `Enchantment.RIPTIDE`

Related code:
- `src/main/java/net/okocraft/pweatherriptidecanceler/PWeatherRiptideCanceler.java`

### DP-005: Essentials `/pweather`

Platform:
EssentialsX (test dependency)

Usage:
The plugin does not depend on Essentials; any plugin that calls `setPlayerWeather` has the same effect. The tests set the client weather through the real `/pweather` command with `essentials.pweather` granted by LuckPerms.

Affected behaviors:
- CB-001

Regression risks:
- Essentials changes how `/pweather` sets the player weather.

Relevant APIs / concepts:
- `/pweather storm|clear|reset`

Related code:
- none (external plugin)

### DP-006: Plugin metadata and loading

Platform:
Paper | Bukkit API

Usage:
`plugin.yml` declares the main class and `api-version`; the plugin is a normal `JavaPlugin`.

Affected behaviors:
- CB-008

Regression risks:
- The plugin fails to load or enable.

Relevant APIs / concepts:
- `plugin.yml`, `JavaPlugin`

Related code:
- `src/main/resources/plugin.yml`

## Baseline Smoke Tests

### OP-000: PWeatherRiptideCanceler enables and a player can join

Purpose:
Verify that the plugin loads (the NMS field `pluginRainPosition` is found) and enables on the current Paper runtime, and that a player can join.

Pass criteria:
- Bot A spawns and the server log shows PWeatherRiptideCanceler enabled once.
- No error appears in the server log; the plugin is not disabled again.

Covers:
- CB-008
- DP-006

### BT-001: A riptide trident in the main hand is dropped when only the client sees rain

Purpose:
Verify the plugin's one feature: a player whose client-side weather is storm while the server is clear loses the riptide trident from the main hand.

Setup:
1. Log in test player A (not an operator). Grant A `essentials.pweather` with LuckPerms (`lp user A permission set essentials.pweather true`).
2. The server weather is clear.
3. Have A run `/pweather storm` and wait until A's client rain level has reached 1.
4. Put a trident with Riptide III in A's main hand.

Operation:
1. Have A use the main-hand item (right-click in the air).

Pass criteria:
- A's main hand is empty and A holds no trident anywhere.
- Exactly one item entity (the trident, Riptide III) exists next to A.
- A's client shows an empty main hand.

Covers:
- CB-001
- DP-001
- DP-002
- DP-003
- DP-004

Notes:
The bot does not move, so what is shown is the cause (the trident is taken away), not the absence of a launch on a real client.

### BT-002: A riptide trident in the off hand is dropped and the main hand is kept

Purpose:
Verify the off-hand path (swap, drop, restore).

Setup:
1. As BT-001 (A with client-side storm, level 1, server clear).

Operation (before each step: remove item entities and A's items, then equip as stated):
1. Stick in the main hand, Riptide III trident in the off hand; have A use the off-hand item.
2. Riptide III tridents in both hands; have A use the off-hand item.
3. Empty main hand, Riptide III trident in the off hand; have A use the off-hand item.

Pass criteria:
- Step 1: the off hand is empty, the main hand still holds the stick, A holds no trident and one trident item entity exists; A's client shows an empty off hand.
- Step 2: the off hand is empty, the main hand still holds a Riptide III trident and one trident item entity exists.
- Step 3: both hands are empty, A holds no trident, and one trident item entity exists.

Covers:
- CB-002
- DP-001
- DP-004

### BT-003: Items that are not a held riptide trident are left alone

Purpose:
Verify that only a riptide trident in a hand is taken.

Setup:
1. As BT-001 (client-side storm at level 1, server clear).

Operation (the use is a right click in the air only: no release, no arm swing; before each step the previous items are removed):
1. Hold a stick with Riptide III and use it.
2. Hold a trident with Loyalty III (no Riptide) and use it.
3. Hold a stick and use it, with a Riptide III trident in another hotbar slot.
4. As a control, hold a Riptide III trident and use it.

Pass criteria (every step is read after the server has handled the use: A sends a command right after it and its answer is awaited, and the reading takes well under the 2 s pickup delay of a dropped item):
- Steps 1 to 3: the held item stays in the hand, the trident of step 3 is still in the inventory, and no item entity exists.
- Step 4: the trident is dropped, so the observation works.

Covers:
- CB-004
- CB-007
- DP-004

### BT-004: Places where the client would not see rain

Purpose:
Verify the position and dimension conditions.

Setup:
1. As BT-001 (client-side storm at level 1, server clear), A in the plains test world at ground level.

Operation (same use rules as BT-003):
1. Put a stone block above A's head and use a Riptide III trident.
2. Replace it with glass (it blocks motion but lets the sky light through) and use the trident.
3. Remove the roof, change the biome of A's column to desert and use the trident.
4. Go to a platform in the End far from the main island (open sky, biome changed to plains, so only the dimension has no weather) and use the trident.
5. Back in the plains, control: use the trident in the open air.
6. Stand in a stone-ringed one-block pool of source water and use the trident.

Pass criteria:
- Steps 1 to 4 and 6: the trident stays in A's hand and no item entity exists.
- Step 5: the trident is dropped.

Covers:
- CB-004
- CB-005
- CB-006
- DP-003

Notes:
CB-005 is covered for a biome whose precipitation is not RAIN (desert) only.

### BT-005: Client weather and server weather together

Purpose:
Verify that the plugin acts only for client-only rain, including the cleanup commands operators use.

Setup:
1. Log in A as in BT-001. The server weather is pinned clear (and confirmed with the weather predicate). No player weather has been set yet.

Operation (same use rules as BT-003; level means A's received client rain level):
1. Use a Riptide III trident (no player weather, server clear).
2. `/pweather storm`, wait for level 1, use the trident (control).
3. `/pweather clear`, wait for level 0.2 or below, use the trident.
4. `/pweather storm`, wait for level 1, `/pweather reset`, use the trident (the server is clear).
5. Set the server weather to rain, wait until it rains and A's client level is 1, use the trident (player weather reset); then `/pweather storm`, wait for level 1, use the trident.
6. Set the server weather to clear, wait until it does not rain, use the trident (player weather is still storm; control).

Pass criteria:
- Steps 1, 3, 4 and 5: the trident stays in A's hand and no item entity exists.
- Steps 2 and 6: the trident is dropped.

Covers:
- CB-001
- CB-003
- CB-004
- DP-002

### BT-006: A left click with a riptide trident does not drop it

Purpose:
Verify that only a use (right click) is cancelled: punching or swinging with the trident costs nothing.

Setup:
1. As BT-001 (client-side storm at level 1, server clear).

Operation (same use rules as BT-003):
1. Hold a Riptide III trident and swing the arm (left click in the air).
2. Control: hold a Riptide III trident and right-click in the air.

Pass criteria:
- Step 1: the trident stays in the main hand and no item entity exists.
- Step 2: the trident is dropped.

Covers:
- CB-004
- DP-001

### BT-007: No item is lost when another plugin cancels the drop

Purpose:
Verify that a `PlayerDropItemEvent` cancelled by another plugin never deletes an item: both hands are restored.

Setup:
1. As BT-001 (client-side storm at level 1, server clear). The helper plugin cancels every `PlayerDropItemEvent` (`e2ecancel`; its `E2E CANCELLED` lines show the plugin tried to drop).

Operation (before each step: remove item entities and A's items, then equip as stated):
1. Stick in the main hand, Riptide III trident in the off hand; have A use the off-hand item.
2. Riptide III tridents in both hands; have A use the off-hand item.
3. Empty main hand, Riptide III trident in the off hand; have A use the off-hand item.
4. Riptide III trident in the main hand; have A use the main-hand item.

Pass criteria:
- Every step: the drop was cancelled (at least one `E2E CANCELLED` line) and no item entity exists.
- Step 1: the main hand holds the stick and the off hand the trident, on the server and on A's client.
- Step 2: both hands hold a Riptide III trident.
- Step 3: the main hand is empty and the off hand holds the trident.
- Step 4: the main hand holds the trident.

Covers:
- CB-002
- DP-004

Notes:
The control is the same operation without the cancelling plugin (BT-002 steps 1 to 3 and BT-001). The riptide itself is not prevented when the drop is cancelled: the trident stays in hand, which a bot cannot show to launch.

## Conditional Test Areas

### CT-001: Weather logic

Trigger:
A Minecraft or Paper update changes weather, precipitation, heightmaps, or player weather (`pluginRainPosition`).

Related dependency points:
- DP-002
- DP-003

Possible regressions:
- The plugin fails to load, drops items in the wrong situations, or no longer drops them.

Recommended verification:
Run OP-000 and BT-001, BT-004, BT-005.

### CT-002: Interaction and inventory

Trigger:
A Paper update changes `PlayerInteractEvent` delivery or item dropping.

Related dependency points:
- DP-001
- DP-004

Possible regressions:
- The off-hand path swaps or loses items.

Recommended verification:
Run BT-001, BT-002, BT-003, BT-006, BT-007.

## Test design notes

- Read the item entity and A's inventory right after the use: a dropped item can be picked up again after 40 ticks. Between steps remove items (`minecraft:kill @e[type=item]`, `minecraft:clear A`).
- Rain levels move 0.01 per tick (5 s from 0 to 1) for both the player and the server; wait for the observed level instead of sleeping. `/pweather reset` freezes the player level instead of resetting it.
- Essentials replaces `/give`, `/kill`, `/weather`, `/tp`: use the `minecraft:` forms from the console.

## Not automated

- That a real client would launch with riptide without the plugin: bots do not simulate the client.
- Folia region threads: the helper plugin is Paper-only.
- The failure at plugin load if `pluginRainPosition` disappears: shown only by a Paper update (OP-000).
- The rain transition timing (level 0.2 .. 1) in itself, and rendering.
- The sky-visibility test (`canSeeSky`) on its own: a stone roof triggers it together with the heightmap test, glass (BT-004 step 2) isolates the heightmap test only.
- Head-height position check (`pos2`): same column as the feet position, so no scenario can isolate it.

## Accepted behavior

- A right click on a block that consumes the click (a chest) also drops the trident. This is intended: any right-click action with a riptide trident in client-only rain is treated alike, so the restriction is uniform. It is not tested.
- When another plugin cancels the drop, the trident stays in the hand and the riptide is not prevented. The plugin cannot distinguish a client that will launch from one that will not, and keeping the item is the safe choice.

## Held cases (suspected bugs)

None.

## Maintenance Rules

Update this file when:

- A Core Behavior is added, removed, or changed.
- The plugin's dependency on Minecraft or Paper changes (especially the `pluginRainPosition` field).
- A held case is fixed in the plugin: turn it into a scenario (HC-1 and HC-3 became BT-006 and BT-007).
- A baseline test proves unstable or redundant.
