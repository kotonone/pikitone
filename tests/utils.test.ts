import { describe, expect, it } from "vitest";
import { decodeAudioData, getContext } from "../src/utils";
import type { MockAudioContext } from "./mocks";

/** モックされた共有 AudioContext を返します。 */
function context(): MockAudioContext {
    return getContext() as unknown as MockAudioContext;
}

describe("getContext", () => {
    it("同じコンテキストを返す", () => {
        expect(getContext()).toBe(getContext());
    });
});

describe("decodeAudioData", () => {
    it("共有コンテキストの decodeAudioData に委譲する", async () => {
        const data = new ArrayBuffer(8);

        const buffer = await decodeAudioData(data);

        expect(buffer.duration).toBe(1);
        expect(context().decoded).toContain(data);
    });
});
