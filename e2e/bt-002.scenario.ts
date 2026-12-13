import { scenario } from "@okocraft/paper-e2e";
import {
    ESSENTIALS_UNSUPPORTED_VERSION_ERROR,
    clientHands,
    equip,
    hasTrident,
    observeDrop,
    RIPTIDE_TRIDENT,
    stormyPlayer,
    useItem,
} from "./support.ts";

export default scenario({
    id: "BT-002",
    title: "A riptide trident in the off hand is dropped and the main hand is kept",
    expectedErrors: ESSENTIALS_UNSUPPORTED_VERSION_ERROR,
    bots: ["Alice"],
    async run(env, t) {
        const alice = env.bot("Alice");
        await stormyPlayer(env, "Alice");

        await t.step("Alice uses the off hand with a stick in the main hand", async () => {
            await equip(env, "Alice", { main: "stick", off: RIPTIDE_TRIDENT });
            await useItem(env, alice, "off");
            const seen = await observeDrop(env, "Alice");
            const client = clientHands(alice);
            const stillCarried = await hasTrident(env, "Alice");
            t.check({
                key: "off-hand",
                title: "The off-hand trident is dropped and the stick stays in the main hand",
                observed: { carried: seen.carried, dropped: seen.dropped, client, stillCarried },
                expect: {
                    "the off hand is empty": seen.carried.offHand === "empty",
                    "Alice's client shows an empty off hand": client.offHand === null,
                    "the main hand still holds the stick": seen.carried.mainHand === "stick",
                    "Alice carries no trident": !stillCarried,
                    "one Riptide III trident lies on the ground": seen.dropped === 1,
                },
            });
        });

        await t.step("Alice uses the off hand with tridents in both hands", async () => {
            await equip(env, "Alice", { main: RIPTIDE_TRIDENT, off: RIPTIDE_TRIDENT });
            await useItem(env, alice, "off");
            const seen = await observeDrop(env, "Alice");
            t.check({
                key: "both-hands",
                title: "Only the off-hand trident is dropped, the main-hand trident stays",
                observed: { carried: seen.carried, dropped: seen.dropped, items: seen.items },
                expect: {
                    "the off hand is empty": seen.carried.offHand === "empty",
                    "the main hand still holds a Riptide III trident":
                        seen.carried.mainHand === "riptide-trident",
                    "one Riptide III trident lies on the ground": seen.dropped === 1,
                },
            });
        });

        await t.step("Alice uses the off hand with an empty main hand", async () => {
            await equip(env, "Alice", { off: RIPTIDE_TRIDENT });
            await useItem(env, alice, "off");
            const seen = await observeDrop(env, "Alice");
            const stillCarried = await hasTrident(env, "Alice");
            t.check({
                key: "empty-main",
                title: "The off-hand trident is dropped and nothing is left in either hand",
                observed: { carried: seen.carried, dropped: seen.dropped, stillCarried },
                expect: {
                    "both hands are empty":
                        seen.carried.mainHand === "empty" && seen.carried.offHand === "empty",
                    "Alice carries no trident": !stillCarried,
                    "one Riptide III trident lies on the ground": seen.dropped === 1,
                },
            });
        });
    },
});
