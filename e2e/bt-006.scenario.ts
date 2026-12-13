import { scenario } from "@okocraft/paper-e2e";
import {
    ALICE_SPOT,
    ESSENTIALS_UNSUPPORTED_VERSION_ERROR,
    NO_DROP_WINDOW_MS,
    equip,
    hands,
    itemEntities,
    observeDrop,
    RIPTIDE_TRIDENT,
    stormyPlayer,
    swingArm,
    useItem,
} from "./support.ts";

export default scenario({
    id: "BT-006",
    title: "A left click with a riptide trident does not drop it",
    expectedErrors: ESSENTIALS_UNSUPPORTED_VERSION_ERROR,
    bots: ["Alice"],
    async run(env, t) {
        const alice = env.bot("Alice");
        await stormyPlayer(env, "Alice");

        await t.step("Alice swings her arm with a Riptide III trident (left click)", async () => {
            await equip(env, "Alice", { main: RIPTIDE_TRIDENT });
            await swingArm(env, alice);
            await t.checkAbsent({
                key: "swing",
                title: "A left click in the air leaves the Riptide III trident in the hand",
                control: "control",
                window: {
                    ms: NO_DROP_WINDOW_MS,
                    reason: "the swing is handled before the round trip returns, and a dropped item is picked up again after 2 s",
                },
                observe: async () => ({
                    carried: await hands(env, "Alice"),
                    items: await itemEntities(env, ALICE_SPOT),
                }),
                expect: ({ carried, items }) => ({
                    "the Riptide III trident stays in the main hand":
                        carried.mainHand === "riptide-trident",
                    "no item lies on the ground": items === 0,
                }),
            });
        });

        await t.step("Alice uses the Riptide III trident (right click, control)", async () => {
            await equip(env, "Alice", { main: RIPTIDE_TRIDENT });
            await useItem(env, alice, "main");
            const seen = await observeDrop(env, "Alice");
            t.check({
                key: "control",
                title: "A right click with the same trident in the same place drops it",
                observed: { carried: seen.carried, dropped: seen.dropped, items: seen.items },
                expect: {
                    "Alice's main hand is empty": seen.carried.mainHand === "empty",
                    "one Riptide III trident lies on the ground": seen.dropped === 1,
                },
            });
        });
    },
});
