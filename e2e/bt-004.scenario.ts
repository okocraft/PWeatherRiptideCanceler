import { scenario } from "@okocraft/paper-e2e";
import {
    ESSENTIALS_UNSUPPORTED_VERSION_ERROR,
    ALICE_SPOT,
    equip,
    expectTridentStays,
    hands,
    itemEntities,
    NO_DROP_WINDOW_MS,
    observeDrop,
    RIPTIDE_TRIDENT,
    type Spot,
    stormyPlayer,
    useItem,
    arrive,
} from "./support.ts";

/** The columns whose biome the scenario changes: Alice's column plus a margin. */
const BIOME_BOX = "-4 -61 -4 4 -50 4";

/** The End has open sky and no weather; its biome is changed to plains so that only the dimension stops the drop. */
const END_PLATFORM_Y = 64;

/** Far from the main island: near the origin the dragon fight builds an exit portal through the platform. */
const END_PLATFORM_X = 500;

const END_SPOT: Spot = {
    x: END_PLATFORM_X,
    y: END_PLATFORM_Y,
    z: 0,
    dimension: "minecraft:the_end",
};
const WATER_SPOT: Spot = { x: 10, y: -60, z: 10 };

export default scenario({
    id: "BT-004",
    title: "Places where the client would not see rain",
    expectedErrors: ESSENTIALS_UNSUPPORTED_VERSION_ERROR,
    bots: ["Alice"],
    async run(env, t) {
        const alice = env.bot("Alice");
        const run = (command: string) => env.server.run(command, 150);
        await stormyPlayer(env, "Alice");

        const stays = (spot: Spot) => async () => ({
            carried: await hands(env, "Alice"),
            items: await itemEntities(env, spot),
        });

        await t.step("Alice uses the trident under a stone roof", async () => {
            await env.setBlock(0, -57, 0, "stone");
            await equip(env, "Alice", { main: RIPTIDE_TRIDENT });
            await useItem(env, alice, "main");
            await t.checkAbsent({
                key: "roof",
                title: "A trident used under a roof stays in the hand",
                control: "open-air",
                window: {
                    ms: NO_DROP_WINDOW_MS,
                    reason: "the use is handled before the round trip returns, and a dropped item is picked up again after 2 s",
                },
                observe: stays(ALICE_SPOT),
                expect: expectTridentStays,
            });
            await env.setBlock(0, -57, 0, "air");
        });

        await t.step("Alice uses the trident under a glass roof", async () => {
            await env.setBlock(0, -57, 0, "glass");
            await equip(env, "Alice", { main: RIPTIDE_TRIDENT });
            await useItem(env, alice, "main");
            await t.checkAbsent({
                key: "glass-roof",
                title: "A trident used under a glass roof stays in the hand",
                control: "open-air",
                window: {
                    ms: NO_DROP_WINDOW_MS,
                    reason: "the use is handled before the round trip returns, and a dropped item is picked up again after 2 s",
                },
                observe: stays(ALICE_SPOT),
                expect: expectTridentStays,
            });
            await env.setBlock(0, -57, 0, "air");
        });

        await t.step("Alice uses the trident in a desert", async () => {
            await run(`fillbiome ${BIOME_BOX} minecraft:desert`);
            await equip(env, "Alice", { main: RIPTIDE_TRIDENT });
            await useItem(env, alice, "main");
            await t.checkAbsent({
                key: "desert",
                title: "A trident used in a biome without rain stays in the hand",
                control: "open-air",
                window: {
                    ms: NO_DROP_WINDOW_MS,
                    reason: "the use is handled before the round trip returns, and a dropped item is picked up again after 2 s",
                },
                observe: stays(ALICE_SPOT),
                expect: expectTridentStays,
            });
            await run(`fillbiome ${BIOME_BOX} minecraft:plains`);
        });

        await t.step("Alice uses the trident on a plains platform in the End", async () => {
            await run(`execute in minecraft:the_end run forceload add ${END_PLATFORM_X} 0`);
            await env.setBlock(END_PLATFORM_X, END_PLATFORM_Y - 1, 0, "stone", {
                world: "minecraft:the_end",
            });
            await run(
                `execute in minecraft:the_end run fillbiome ${END_PLATFORM_X - 2} ${END_PLATFORM_Y - 3} -2 ${END_PLATFORM_X + 2} ${END_PLATFORM_Y + 5} 2 minecraft:plains`,
            );
            await env.teleport("Alice", END_PLATFORM_X, END_PLATFORM_Y, 0, {
                world: "minecraft:the_end",
            });
            await arrive(env, "Alice", END_SPOT);
            await equip(env, "Alice", { main: RIPTIDE_TRIDENT });
            await useItem(env, alice, "main");
            await t.checkAbsent({
                key: "end",
                title: "A trident used in a dimension without weather stays in the hand",
                control: "open-air",
                window: {
                    ms: NO_DROP_WINDOW_MS,
                    reason: "the use is handled before the round trip returns, and a dropped item is picked up again after 2 s",
                },
                observe: stays(END_SPOT),
                expect: expectTridentStays,
            });
            await env.teleport("Alice", ALICE_SPOT.x, ALICE_SPOT.y, ALICE_SPOT.z, {
                world: "minecraft:overworld",
            });
            await arrive(env, "Alice", ALICE_SPOT);
        });

        await t.step("Alice uses the trident in the open air of the plains (control)", async () => {
            await equip(env, "Alice", { main: RIPTIDE_TRIDENT });
            await useItem(env, alice, "main");
            const seen = await observeDrop(env, "Alice");
            t.check({
                key: "open-air",
                title: "A trident used in the open air of the plains is dropped",
                observed: { carried: seen.carried, dropped: seen.dropped, items: seen.items },
                expect: {
                    "Alice's main hand is empty": seen.carried.mainHand === "empty",
                    "one Riptide III trident lies on the ground": seen.dropped === 1,
                    "it is the only item on the ground": seen.items === 1,
                },
            });
        });

        await t.step("Alice uses the trident standing in water", async () => {
            const { x, y, z } = WATER_SPOT;
            await env.fill([x - 1, y, z - 1], [x + 1, y, z + 1], "stone", { mode: "hollow" });
            await env.setBlock(x, y, z, "water");
            await env.teleport("Alice", x, y, z);
            await arrive(env, "Alice", WATER_SPOT);
            if (!(await env.waitForBlock(WATER_SPOT, "minecraft:water"))) {
                throw new Error("setup failed: the block at Alice's feet is not water");
            }
            await equip(env, "Alice", { main: RIPTIDE_TRIDENT });
            await useItem(env, alice, "main");
            await t.checkAbsent({
                key: "water",
                title: "A trident used while standing in water stays in the hand",
                control: "open-air",
                window: {
                    ms: NO_DROP_WINDOW_MS,
                    reason: "the use is handled before the round trip returns, and a dropped item is picked up again after 2 s",
                },
                observe: stays(WATER_SPOT),
                expect: expectTridentStays,
            });
        });
    },
});
