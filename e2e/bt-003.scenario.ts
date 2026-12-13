import { scenario } from "@okocraft/paper-e2e";
import {
    ESSENTIALS_UNSUPPORTED_VERSION_ERROR,
    ALICE_SPOT,
    equip,
    hands,
    hasTrident,
    itemEntities,
    NO_DROP_WINDOW_MS,
    observeDrop,
    RIPTIDE_TRIDENT,
    stormyPlayer,
    useItem,
} from "./support.ts";

export default scenario({
    id: "BT-003",
    title: "Items that are not a held riptide trident are left alone",
    expectedErrors: ESSENTIALS_UNSUPPORTED_VERSION_ERROR,
    bots: ["Alice"],
    async run(env, t) {
        const alice = env.bot("Alice");
        await stormyPlayer(env, "Alice");

        await t.step("Alice uses a stick that has Riptide III", async () => {
            await equip(env, "Alice", { main: "stick[enchantments={riptide:3}]" });
            await useItem(env, alice, "main");
            await t.checkAbsent({
                key: "stick",
                title: "A stick with Riptide III stays in the hand",
                control: "control",
                window: {
                    ms: NO_DROP_WINDOW_MS,
                    reason: "the use is handled before the round trip returns, and a dropped item is picked up again after 2 s",
                },
                observe: async () => ({
                    carried: await hands(env, "Alice"),
                    items: await itemEntities(env, ALICE_SPOT),
                }),
                expect: ({ carried, items }) => ({
                    "the stick stays in the main hand": carried.mainHand === "stick",
                    "no item lies on the ground": items === 0,
                }),
            });
        });

        await t.step("Alice uses a trident that has Loyalty but no Riptide", async () => {
            await equip(env, "Alice", { main: "trident[enchantments={loyalty:3}]" });
            await useItem(env, alice, "main");
            await t.checkAbsent({
                key: "loyalty",
                title: "A trident without Riptide stays in the hand",
                control: "control",
                window: {
                    ms: NO_DROP_WINDOW_MS,
                    reason: "the use is handled before the round trip returns, and a dropped item is picked up again after 2 s",
                },
                observe: async () => ({
                    carried: await hands(env, "Alice"),
                    items: await itemEntities(env, ALICE_SPOT),
                }),
                expect: ({ carried, items }) => ({
                    "the trident stays in the main hand": carried.mainHand === "trident",
                    "no item lies on the ground": items === 0,
                }),
            });
        });

        await t.step(
            "Alice uses a stick while a Riptide III trident is in another hotbar slot",
            async () => {
                await equip(env, "Alice", {
                    main: "stick",
                    slots: { "hotbar.5": RIPTIDE_TRIDENT },
                });
                await useItem(env, alice, "main");
                await t.checkAbsent({
                    key: "elsewhere",
                    title: "A Riptide III trident that is not in a hand stays in the inventory",
                    control: "control",
                    window: {
                        ms: NO_DROP_WINDOW_MS,
                        reason: "the use is handled before the round trip returns, and a dropped item is picked up again after 2 s",
                    },
                    observe: async () => ({
                        carried: await hands(env, "Alice"),
                        trident: await hasTrident(env, "Alice"),
                        items: await itemEntities(env, ALICE_SPOT),
                    }),
                    expect: ({ carried, trident, items }) => ({
                        "the stick stays in the main hand": carried.mainHand === "stick",
                        "the trident is still in the inventory": trident,
                        "no item lies on the ground": items === 0,
                    }),
                });
            },
        );

        await t.step("Alice uses a Riptide III trident (control)", async () => {
            await equip(env, "Alice", { main: RIPTIDE_TRIDENT });
            await useItem(env, alice, "main");
            const seen = await observeDrop(env, "Alice");
            t.check({
                key: "control",
                title: "A Riptide III trident in the main hand is dropped",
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
