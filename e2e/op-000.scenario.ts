import { scenario } from "@okocraft/paper-e2e";
import { ESSENTIALS_UNSUPPORTED_VERSION_ERROR } from "./support.ts";

/** Enabling finished before Alice joined; a late failure would be logged within this time. */
const LATE_FAILURE_WINDOW_MS = 1_000;

export default scenario({
    id: "OP-000",
    title: "PWeatherRiptideCanceler enables and a player can join",
    expectedErrors: ESSENTIALS_UNSUPPORTED_VERSION_ERROR,
    bots: ["Alice"],
    async run(env, t) {
        const logged = () =>
            env.server.lines.filter((line) => line.includes("PWeatherRiptideCanceler"));
        t.check({
            key: "enabled",
            title: "PWeatherRiptideCanceler is enabled and Alice has joined",
            observed: { lines: logged() },
            expect: {
                "the plugin was enabled once":
                    logged().filter((l) => l.includes("Enabling PWeatherRiptideCanceler"))
                        .length === 1,
                "Alice joined": env.server.lines.some((line) =>
                    line.includes("Alice joined the game"),
                ),
            },
        });
        await t.checkAbsent({
            key: "no-failure",
            title: "PWeatherRiptideCanceler logs no error and is not disabled again",
            control: "enabled",
            window: {
                ms: LATE_FAILURE_WINDOW_MS,
                reason: "a failure after the enable line would be logged within this time",
            },
            observe: () => ({ lines: logged() }),
            expect: ({ lines }) => ({
                "no line about the plugin is an error": lines.every(
                    (line) => !/\b(ERROR|SEVERE)\b|Could not load|Error occurred/.test(line),
                ),
                "the plugin is not disabled": lines.every(
                    (line) => !line.includes("Disabling PWeatherRiptideCanceler"),
                ),
            }),
        });
    },
});
