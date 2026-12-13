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
    id: "BT-001",
    title: "A riptide trident in the main hand is dropped when only the client sees rain",
    expectedErrors: ESSENTIALS_UNSUPPORTED_VERSION_ERROR,
    bots: ["Alice"],
    async run(env, t) {
        const alice = env.bot("Alice");
        const said = await stormyPlayer(env, "Alice");
        await equip(env, "Alice", { main: RIPTIDE_TRIDENT });

        await t.step("Alice uses the trident in her main hand", async () => {
            await useItem(env, alice, "main");
            const seen = await observeDrop(env, "Alice");
            const client = clientHands(alice);
            const stillCarried = await hasTrident(env, "Alice");
            t.check({
                key: "dropped",
                title: "The trident leaves Alice's hand and lies on the ground as an item",
                observed: {
                    said,
                    carried: seen.carried,
                    dropped: seen.dropped,
                    items: seen.items,
                    client,
                    stillCarried,
                },
                expect: {
                    "Alice was told her weather is storm": said.some((line) =>
                        line.includes("storm"),
                    ),
                    "Alice's main hand is empty": seen.carried.mainHand === "empty",
                    "one Riptide III trident lies on the ground": seen.dropped === 1,
                    "it is the only item on the ground": seen.items === 1,
                    "Alice's client shows an empty hand": client.mainHand === null,
                    "Alice carries no trident": !stillCarried,
                },
            });
        });
    },
});
