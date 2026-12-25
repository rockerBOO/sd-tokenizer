import { expect, test } from "vitest";
import { shouldSaveData } from "../assets/js/connection.js";

test.each([
	[undefined, false], // Safari and Firefox don't say
	[{ saveData: false, effectiveType: "4g" }, false],
	[{ saveData: true, effectiveType: "4g" }, true],
	[{ saveData: false, effectiveType: "3g" }, true],
	[{ saveData: false, effectiveType: "slow-2g" }, true],
])("%o -> %s", (connection, expected) => expect(shouldSaveData(connection)).toBe(expected));
