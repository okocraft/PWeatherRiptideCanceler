import type { E2eEnv, TestBot } from "@okocraft/paper-e2e";

/** A trident that riptide would launch the player with. */
export const RIPTIDE_TRIDENT = "trident[enchantments={riptide:3}]";

/**
 * The window of every "nothing was dropped" check. `useItem` returns after a server round trip
 * that the bot sent after the use, so the plugin has already handled it; the window only lets the
 * follow-up (inventory sync, item spawn) arrive. The observation must stay below the 40-tick
 * (2 s) pickup delay of a dropped item, after which the standing bot takes it back.
 */
export const NO_DROP_WINDOW_MS = 500;

/** Upper bound for a rain level to ramp: it moves 0.01 per tick, so 100 ticks (5 s) from 0 to 1. */
const RAIN_RAMP_TIMEOUT_MS = 10_000;

/** Upper bound for a console-built condition (a dimension change, water settling at the feet). */
const SETUP_TIMEOUT_MS = 5_000;

/** The client rain level above which the plugin considers that the client sees rain. */
export const CLIENT_RAIN_THRESHOLD = 0.2;

/** The packets that tell a client the rain level; declare them in `bots` (`recordPackets`). */
export const RAIN_PACKETS = /game_state_change/;

/** Items are removed before every use, so only that use's drop is counted; a thrown trident lands within a few blocks. */
const NEAR_BLOCKS = 16;

/** Where a player stands, and in which dimension (the Overworld unless given). */
export interface Spot {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly dimension?: string;
}

/** Where Alice stands for most scenarios. */
export const ALICE_SPOT: Spot = { x: 0, y: -60, z: 0 };

/** The `execute` modifier that moves a command into the spot's dimension. */
function inDimension(spot: Spot): string {
    return spot.dimension === undefined ? "" : `in ${spot.dimension} `;
}

/**
 * An `execute if entity` over the items near a spot. The spot is given as coordinates because
 * `execute at <player> if entity` prints nothing when it fails, so a missing answer would be
 * ambiguous.
 */
function nearItems(spot: Spot, extra = ""): string {
    const dimension = inDimension(spot);
    return `execute ${dimension}if entity @e[type=item,x=${spot.x},y=${spot.y},z=${spot.z},distance=..${NEAR_BLOCKS}${extra}]`;
}

const RIPTIDE_NBT =
    ',nbt={Item:{id:"minecraft:trident",components:{"minecraft:enchantments":{"minecraft:riptide":3}}}}';

/** Runs an `execute if/unless` command and returns the count it reports (0 when the test fails). */
async function matches(env: E2eEnv, command: string): Promise<number> {
    const lines = await env.server.runUntil(command, /Test (passed|failed)/, 3_000, 0);
    const passed = lines.find((line) => line.includes("Test passed"));
    if (passed === undefined) {
        if (lines.some((line) => line.includes("Test failed"))) return 0;
        throw new Error(`no answer to "${command}": ${lines.join(" | ")}`);
    }
    const count = /count: (\d+)/i.exec(passed)?.[1];
    return count === undefined ? 1 : Number(count);
}

/** Waits until an `execute if` command passes; throws when it does not within the timeout. */
async function waitForMatch(env: E2eEnv, command: string, what: string): Promise<void> {
    const reached = await env.waitUntil(
        async () => (await matches(env, command)) > 0,
        SETUP_TIMEOUT_MS,
    );
    if (!reached) throw new Error(`setup failed: ${what}`);
}

/** How many item entities lie near the spot. */
export function itemEntities(env: E2eEnv, spot: Spot): Promise<number> {
    return matches(env, nearItems(spot));
}

/** How many dropped Riptide III tridents lie near the spot. */
function droppedTridents(env: E2eEnv, spot: Spot): Promise<number> {
    return matches(env, nearItems(spot, RIPTIDE_NBT));
}

/** Waits until the player stands at the spot (so also in the spot's dimension). */
export function waitForPlayerAt(env: E2eEnv, player: string, spot: Spot): Promise<void> {
    const dimension = inDimension(spot);
    return waitForMatch(
        env,
        `execute ${dimension}if entity @a[name=${player},x=${spot.x},y=${spot.y},z=${spot.z},distance=..4]`,
        `${player} is not at ${spot.x} ${spot.y} ${spot.z}`,
    );
}

/** Waits until the block at the spot (the player's feet) is the given block (`minecraft:water`). */
export function waitForBlock(env: E2eEnv, spot: Spot, block: string): Promise<void> {
    return waitForMatch(
        env,
        `execute if block ${spot.x} ${spot.y} ${spot.z} ${block}`,
        `the block at ${spot.x} ${spot.y} ${spot.z} is not ${block}`,
    );
}

/** Whether the item of the player's slot (`weapon.mainhand`, `weapon.offhand`, `hotbar.3`) matches. */
async function holds(env: E2eEnv, player: string, slot: string, item: string): Promise<boolean> {
    return (await matches(env, `execute if items entity ${player} ${slot} ${item}`)) > 0;
}

/** Whether the player has a trident in the inventory or in the off hand. */
export async function hasTrident(env: E2eEnv, player: string): Promise<boolean> {
    return (
        (await holds(env, player, "container.*", "minecraft:trident")) ||
        (await holds(env, player, "weapon.offhand", "minecraft:trident"))
    );
}

/**
 * What a player carries in each hand, for evidence: `empty`, `riptide-trident` (Riptide III),
 * `trident`, `stick` or `other`.
 */
export async function hands(env: E2eEnv, player: string) {
    const describe = async (slot: string) => {
        if ((await matches(env, `execute unless items entity ${player} ${slot} *`)) > 0)
            return "empty";
        if (await holds(env, player, slot, RIPTIDE_TRIDENT)) return "riptide-trident";
        if (await holds(env, player, slot, "minecraft:trident")) return "trident";
        if (await holds(env, player, slot, "minecraft:stick")) return "stick";
        return "other";
    };
    return {
        mainHand: await describe("weapon.mainhand"),
        offHand: await describe("weapon.offhand"),
    };
}

/** What the player's own client holds in the hands (the item names, or null when empty). */
export function clientHands(bot: TestBot) {
    return {
        mainHand: bot.raw.inventory.slots[bot.raw.quickBarSlot + 36]?.name ?? null,
        offHand: bot.raw.inventory.slots[45]?.name ?? null,
    };
}

/** Runs a console command and throws unless the server answers it as expected. */
async function consoleAnswer(env: E2eEnv, command: string, answer: RegExp): Promise<void> {
    const lines = await env.server.runUntil(command, answer, 3_000, 0);
    if (!lines.some((line) => answer.test(line))) {
        throw new Error(`setup failed: "${command}" was answered with ${lines.join(" | ")}`);
    }
}

/**
 * Removes dropped items and everything the player carries, then equips the given items. Every
 * command is awaited by its answer, so the use that follows cannot overtake the equipment.
 */
export async function equip(
    env: E2eEnv,
    player: string,
    items: { main?: string; off?: string; slots?: Readonly<Record<string, string>> },
): Promise<void> {
    await consoleAnswer(env, "minecraft:kill @e[type=item]", /Killed|No entity was found/);
    await consoleAnswer(env, `minecraft:clear ${player}`, /Removed \d+ item|No items were found/);
    const slots: Record<string, string> = { ...items.slots };
    if (items.main !== undefined) slots["weapon.mainhand"] = items.main;
    if (items.off !== undefined) slots["weapon.offhand"] = items.off;
    for (const [slot, item] of Object.entries(slots)) {
        await consoleAnswer(
            env,
            `minecraft:item replace entity ${player} ${slot} with ${item}`,
            /Replaced \d+ slot/,
        );
    }
}

const lastLevels = new WeakMap<TestBot, number>();

/**
 * The rain level the client was last told (0 until it was told something). It reads the recorded
 * packets and remembers the last value, because mineflayer's own `rainState` is reset by the
 * start/stop packets of `/pweather reset` although the level the plugin reads stays frozen. Call
 * it before anything that clears the bot's buffers.
 */
export function clientRainLevel(bot: TestBot): number {
    for (const packet of bot.packets) {
        const data = packet.data as { reason?: string; gameMode?: number };
        if (packet.name === "game_state_change" && data.reason === "rain_level_change") {
            lastLevels.set(bot, data.gameMode ?? 0);
        }
    }
    return lastLevels.get(bot) ?? 0;
}

/** Waits until the client has been told the full rain level (1). */
export async function waitForFullRain(env: E2eEnv, bot: TestBot): Promise<void> {
    const reached = await env.waitUntil(() => clientRainLevel(bot) >= 1, RAIN_RAMP_TIMEOUT_MS);
    if (!reached) throw new Error(`the client rain level of ${bot.username} did not reach 1`);
}

/**
 * Runs `/pweather storm` or `/pweather clear` as the player and waits until the client rain level
 * is 1 (storm) or at most 0.2 (clear). Returns what the command answered.
 */
export async function playerWeather(
    env: E2eEnv,
    player: string,
    type: "storm" | "clear",
): Promise<string[]> {
    const bot = env.bot(player);
    clientRainLevel(bot);
    const said = await env.say(player, `/pweather ${type}`, 300);
    const reached = await env.waitUntil(
        () =>
            type === "storm"
                ? clientRainLevel(bot) >= 1
                : clientRainLevel(bot) <= CLIENT_RAIN_THRESHOLD,
        RAIN_RAMP_TIMEOUT_MS,
    );
    if (!reached)
        throw new Error(`the client rain level of ${player} did not follow /pweather ${type}`);
    return said;
}

/** Sets the server weather and waits until the server agrees about rain. */
export async function serverWeather(env: E2eEnv, type: "rain" | "clear"): Promise<void> {
    await env.server.run(`minecraft:weather ${type} 1000000`, 100);
    const raining = async () =>
        (await matches(env, 'execute if predicate {type:"minecraft:weather_check",raining:true}')) >
        0;
    const reached = await env.waitUntil(
        async () => (await raining()) === (type === "rain"),
        RAIN_RAMP_TIMEOUT_MS,
    );
    if (!reached) throw new Error(`the server weather did not become ${type}`);
}

/**
 * Right-clicks in the air with the hand (no release, no swing), then waits for the answer to a
 * command the bot sends after it: one connection's packets are handled in order, so the plugin
 * has handled the use by then. Waits first until the client holds something in that hand.
 */
export async function useItem(env: E2eEnv, bot: TestBot, hand: "main" | "off"): Promise<void> {
    const key = hand === "main" ? "mainHand" : "offHand";
    const holding = await env.waitUntil(() => clientHands(bot)[key] !== null, SETUP_TIMEOUT_MS);
    if (!holding)
        throw new Error(`setup failed: ${bot.username}'s client holds nothing in the ${key}`);
    clientRainLevel(bot);
    bot.raw.activateItem(hand === "off");
    await env.sayUntil(bot.username, "/minecraft:me use-handled", /\* \w+ use-handled/);
}

/** Puts a player where the plugin can be tested: Essentials permission, clear server, at the spot. */
export async function preparePlayer(env: E2eEnv, player: string): Promise<void> {
    const bot = env.bot(player);
    await env.permission(player, "essentials.pweather", "true");
    // Essentials replaces `tp`, so the vanilla command is named.
    await env.server.run(
        `minecraft:tp ${player} ${ALICE_SPOT.x} ${ALICE_SPOT.y} ${ALICE_SPOT.z}`,
        100,
    );
    await waitForPlayerAt(env, player, ALICE_SPOT);
    bot.raw.setQuickBarSlot(0);
    await serverWeather(env, "clear");
}

/** A prepared player whose client-side weather is storm (level 1) while the server is clear. */
export async function stormyPlayer(env: E2eEnv, player: string): Promise<string[]> {
    await preparePlayer(env, player);
    return playerWeather(env, player, "storm");
}

/** What a Riptide III trident that was left alone looks like, for the negative checks. */
export function expectTridentStays({
    carried,
    items,
}: {
    carried: { mainHand: string };
    items: number;
}) {
    return {
        "the Riptide III trident stays in the main hand": carried.mainHand === "riptide-trident",
        "no item lies on the ground": items === 0,
    };
}

/** What the plugin leaves behind when it takes the trident: for the positive controls. */
export async function observeDrop(env: E2eEnv, player: string) {
    return {
        carried: await hands(env, player),
        dropped: await droppedTridents(env, ALICE_SPOT),
        items: await itemEntities(env, ALICE_SPOT),
    };
}
