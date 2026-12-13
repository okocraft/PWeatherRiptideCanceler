import { scenario } from "@okocraft/paper-e2e";
import {
    ESSENTIALS_UNSUPPORTED_VERSION_ERROR,
    clientHands,
    equip,
    hands,
    itemEntities,
    ALICE_SPOT,
    RIPTIDE_TRIDENT,
    stormyPlayer,
    useItem,
} from "./support.ts";

/** The event another plugin cancels. */
const DROP_EVENT = "org.bukkit.event.player.PlayerDropItemEvent";

export default scenario({
    id: "BT-007",
    title: "No item is lost when another plugin cancels the drop",
    expectedErrors: ESSENTIALS_UNSUPPORTED_VERSION_ERROR,
    bots: ["Alice"],
    async run(env, t) {
        const alice = env.bot("Alice");
        await stormyPlayer(env, "Alice");
        const cancelling = await env.helper(`e2ecancel ${DROP_EVENT}`);
        const cancelledSince = (mark: number) =>
            env.server.since(mark).filter((line) => line.includes("E2E CANCELLED")).length;

        /** Uses the hand and reads what Alice and the ground hold, plus how many drops were cancelled. */
        const useAndObserve = async (hand: "main" | "off") => {
            const mark = env.server.mark();
            await useItem(env, alice, hand);
            return {
                carried: await hands(env, "Alice"),
                client: clientHands(alice),
                items: await itemEntities(env, ALICE_SPOT),
                cancelled: cancelledSince(mark),
            };
        };

        await t.step("a stick in the main hand, a trident in the off hand", async () => {
            await equip(env, "Alice", { main: "stick", off: RIPTIDE_TRIDENT });
            const seen = await useAndObserve("off");
            t.check({
                key: "off-hand",
                title: "The cancelled drop leaves the stick in the main hand and the trident in the off hand",
                observed: { cancelling, ...seen },
                expect: {
                    "the other plugin was asked to cancel": cancelling.length > 0,
                    "the drop was cancelled": seen.cancelled > 0,
                    "the main hand holds the stick": seen.carried.mainHand === "stick",
                    "the off hand holds the Riptide III trident":
                        seen.carried.offHand === "riptide-trident",
                    "Alice's client shows the same hands":
                        seen.client.mainHand === "stick" && seen.client.offHand === "trident",
                    "no item lies on the ground": seen.items === 0,
                },
            });
        });

        await t.step("tridents in both hands", async () => {
            await equip(env, "Alice", { main: RIPTIDE_TRIDENT, off: RIPTIDE_TRIDENT });
            const seen = await useAndObserve("off");
            t.check({
                key: "both-hands",
                title: "Both tridents stay in their hands",
                observed: {
                    carried: seen.carried,
                    client: seen.client,
                    items: seen.items,
                    cancelled: seen.cancelled,
                },
                expect: {
                    "the drop was cancelled": seen.cancelled > 0,
                    "the main hand holds a Riptide III trident":
                        seen.carried.mainHand === "riptide-trident",
                    "the off hand holds a Riptide III trident":
                        seen.carried.offHand === "riptide-trident",
                    "no item lies on the ground": seen.items === 0,
                },
            });
        });

        await t.step("an empty main hand, a trident in the off hand", async () => {
            await equip(env, "Alice", { off: RIPTIDE_TRIDENT });
            const seen = await useAndObserve("off");
            t.check({
                key: "empty-main",
                title: "The trident stays in the off hand and the main hand stays empty",
                observed: {
                    carried: seen.carried,
                    client: seen.client,
                    items: seen.items,
                    cancelled: seen.cancelled,
                },
                expect: {
                    "the drop was cancelled": seen.cancelled > 0,
                    "the main hand is empty": seen.carried.mainHand === "empty",
                    "the off hand holds the Riptide III trident":
                        seen.carried.offHand === "riptide-trident",
                    "no item lies on the ground": seen.items === 0,
                },
            });
        });

        await t.step("a trident in the main hand", async () => {
            await equip(env, "Alice", { main: RIPTIDE_TRIDENT });
            const seen = await useAndObserve("main");
            t.check({
                key: "main-hand",
                title: "The trident stays in the main hand",
                observed: {
                    carried: seen.carried,
                    client: seen.client,
                    items: seen.items,
                    cancelled: seen.cancelled,
                },
                expect: {
                    "the drop was cancelled": seen.cancelled > 0,
                    "the main hand holds the Riptide III trident":
                        seen.carried.mainHand === "riptide-trident",
                    "no item lies on the ground": seen.items === 0,
                },
            });
        });
    },
});
