import { scenario } from "@okocraft/paper-e2e";
import {
    ESSENTIALS_UNSUPPORTED_VERSION_ERROR,
    CLIENT_RAIN_THRESHOLD,
    ALICE_SPOT,
    equip,
    expectTridentStays,
    hands,
    itemEntities,
    NO_DROP_WINDOW_MS,
    observeDrop,
    playerWeather,
    preparePlayer,
    RIPTIDE_TRIDENT,
    serverWeather,
    useItem,
    waitForFullRain,
} from "./support.ts";

export default scenario({
    id: "BT-005",
    title: "Client weather and server weather together",
    expectedErrors: ESSENTIALS_UNSUPPORTED_VERSION_ERROR,
    bots: ["Alice"],
    async run(env, t) {
        const alice = env.bot("Alice");
        await preparePlayer(env, "Alice");

        const stays = async () => ({
            lastRainLevelTold: alice.rainLevel,
            carried: await hands(env, "Alice"),
            items: await itemEntities(env, ALICE_SPOT),
        });
        const useTrident = async () => {
            await equip(env, "Alice", { main: RIPTIDE_TRIDENT });
            await useItem(env, alice, "main");
        };

        await t.step(
            "Alice uses the trident with no player weather and clear server weather",
            async () => {
                await useTrident();
                await t.checkAbsent({
                    key: "no-player-weather",
                    title: "With no player weather and a clear server the trident stays in the hand",
                    control: "storm",
                    window: {
                        ms: NO_DROP_WINDOW_MS,
                        reason: "the use is handled before the round trip returns, and a dropped item is picked up again after 2 s",
                    },
                    observe: stays,
                    expect: expectTridentStays,
                });
            },
        );

        await t.step("Alice sets her weather to storm and uses the trident", async () => {
            await playerWeather(env, "Alice", "storm");
            await useTrident();
            const seen = await observeDrop(env, "Alice");
            t.check({
                key: "storm",
                title: "With a client-side storm and a clear server the trident is dropped",
                observed: { carried: seen.carried, dropped: seen.dropped, items: seen.items },
                expect: {
                    "Alice's main hand is empty": seen.carried.mainHand === "empty",
                    "one Riptide III trident lies on the ground": seen.dropped === 1,
                    "it is the only item on the ground": seen.items === 1,
                },
            });
        });

        await t.step("Alice sets her weather to clear and uses the trident", async () => {
            await playerWeather(env, "Alice", "clear");
            await useTrident();
            await t.checkAbsent({
                key: "client-clear",
                title: "With client-side clear weather the trident stays in the hand",
                control: "storm",
                window: {
                    ms: NO_DROP_WINDOW_MS,
                    reason: "the use is handled before the round trip returns, and a dropped item is picked up again after 2 s",
                },
                observe: stays,
                expect: ({ lastRainLevelTold, ...rest }) => ({
                    "Alice's client rain level is at most 0.2":
                        lastRainLevelTold <= CLIENT_RAIN_THRESHOLD,
                    ...expectTridentStays(rest),
                }),
            });
        });

        await t.step(
            "Alice sets storm, then resets her weather, and uses the trident",
            async () => {
                await playerWeather(env, "Alice", "storm");
                await env.say("Alice", "/pweather reset", 300);
                await useTrident();
                await t.checkAbsent({
                    key: "after-reset",
                    title: "After /pweather reset with a clear server the trident stays in the hand",
                    control: "storm",
                    window: {
                        ms: NO_DROP_WINDOW_MS,
                        reason: "the use is handled before the round trip returns, and a dropped item is picked up again after 2 s",
                    },
                    observe: stays,
                    expect: expectTridentStays,
                });
            },
        );

        await t.step(
            "The server rains: Alice uses the trident with no player weather, then with a storm",
            async () => {
                await serverWeather(env, "rain");
                // With no player weather the client follows the server level, which keeps rising for a few seconds.
                await waitForFullRain(env, alice);
                await useTrident();
                await t.checkAbsent({
                    key: "server-rain",
                    title: "With no player weather and a raining server the trident stays in the hand",
                    control: "server-clear",
                    window: {
                        ms: NO_DROP_WINDOW_MS,
                        reason: "the use is handled before the round trip returns, and a dropped item is picked up again after 2 s",
                    },
                    observe: stays,
                    expect: expectTridentStays,
                });
                // Down to clear and up to storm again, so the level 1 below comes from /pweather and not from the server rain.
                await playerWeather(env, "Alice", "clear");
                await playerWeather(env, "Alice", "storm");
                await useTrident();
                await t.checkAbsent({
                    key: "server-rain-storm",
                    title: "With a client-side storm and a raining server the trident stays in the hand",
                    control: "server-clear",
                    window: {
                        ms: NO_DROP_WINDOW_MS,
                        reason: "the use is handled before the round trip returns, and a dropped item is picked up again after 2 s",
                    },
                    observe: stays,
                    expect: ({ lastRainLevelTold, ...rest }) => ({
                        "Alice's client rain level is 1": lastRainLevelTold >= 1,
                        ...expectTridentStays(rest),
                    }),
                });
            },
        );

        await t.step("The server clears again and Alice uses the trident (control)", async () => {
            await serverWeather(env, "clear");
            await useTrident();
            const seen = await observeDrop(env, "Alice");
            t.check({
                key: "server-clear",
                title: "With a client-side storm and a clear server again the trident is dropped",
                observed: { carried: seen.carried, dropped: seen.dropped, items: seen.items },
                expect: {
                    "Alice's main hand is empty": seen.carried.mainHand === "empty",
                    "one Riptide III trident lies on the ground": seen.dropped === 1,
                    "it is the only item on the ground": seen.items === 1,
                },
            });
        });
    },
});
