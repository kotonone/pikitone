import { beforeEach, describe, expect, it } from "vitest";
import { Audio } from "../src/Audio";
import { AudioListener, type AudioListenerOptions } from "../src/AudioListener";
import { getContext } from "../src/utils";
import type { MockAudioContext } from "./mocks";

/** モックされた共有 AudioContext を返します。 */
function context(): MockAudioContext {
    return getContext() as unknown as MockAudioContext;
}

/** 指定した長さのモック AudioBuffer を生成します。 */
function createBuffer(duration: number = 1): AudioBuffer {
    return { duration } as AudioBuffer;
}

/** テスト用の音源一式を生成します。 */
function createAudios(): { bgm: Audio; se: Audio; loop: Audio } {
    return {
        bgm: new Audio(createBuffer(10)),
        se: new Audio(createBuffer(1)),
        loop: new Audio(createBuffer(1), { loop: true }),
    };
}

/**
 * 音源を生成したうえで生成履歴を消し、リスナーだけの履歴を残します。
 * @param options リスナーのオプション
 */
function createListener(options?: Partial<AudioListenerOptions>): {
    listener: AudioListener<{ bgm: Audio; se: Audio; loop: Audio }>;
    audios: { bgm: Audio; se: Audio; loop: Audio };
} {
    const audios = createAudios();
    context().reset();
    return { listener: new AudioListener(audios, options), audios };
}

/** 保留中のタイマーとマイクロタスクを消化します。 */
function flush(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("AudioListener", () => {
    beforeEach(() => {
        context().reset();
    });

    it("既定のカテゴリを生成してルートへ接続する", () => {
        createListener();

        // NOTE: 最初の GainNode がルート、以降がカテゴリ
        expect(context().gainNodes).toHaveLength(6);
        expect(context().gainNodes[0]?.connections).toContain(context().destination);
        for (const category of context().gainNodes.slice(1)) {
            expect(category.connections).toContain(context().gainNodes[0]);
        }
    });

    it("カテゴリを指定できる", () => {
        createListener({ categories: ["sfx"] });

        expect(context().gainNodes).toHaveLength(2);
    });

    it("登録された音源を再生し、終了で解決する", async () => {
        const { listener } = createListener();

        await expect(listener.play("se")).resolves.toBeUndefined();
    });

    it("存在しない音源は例外になる", async () => {
        const { listener } = createListener();

        await expect(listener.play("missing" as never)).rejects.toThrow("Audio not found");
    });

    it("存在しないカテゴリは例外になる", async () => {
        const { listener } = createListener();

        await expect(listener.play("se", "missing")).rejects.toThrow("Category not found");
    });

    it("同時再生数の上限を超えると最古のスレッドを止める", async () => {
        const audios = createAudios();
        // NOTE: se は2番目に生成される
        const seSource = context().bufferSources[1]!;
        context().reset();
        const listener = new AudioListener(audios, { maxPolyphony: 1 });

        const first = listener.play("se");
        const second = listener.play("se");
        await second;
        await flush();

        // NOTE: 追い出された再生の Promise は解決しないため、first は待たない
        void first;
        expect(seSource.stopCount).toBe(1);
        // NOTE: 2回目は再生中の音源のクローンを使う
        expect(context().bufferSources).toHaveLength(1);
    });

    it("BGM はループ再生され getBgm で取得できる", async () => {
        const { listener, audios } = createListener();

        await listener.setBgm("bgm", 0);

        expect(listener.getBgm()).toBe(audios.bgm);
        expect(audios.bgm.loop).toBe(true);
    });

    it("BGM を切り替えると前の BGM が止まる", async () => {
        const { listener, audios } = createListener();
        await listener.setBgm("bgm", 0);

        await listener.setBgm("loop", 0);

        expect(listener.getBgm()).toBe(audios.loop);
        expect(audios.bgm.isPlaying).toBe(false);
    });

    it("マスターボリュームを取得・設定できる", () => {
        const { listener } = createListener();

        listener.volume = 0.25;

        expect(listener.volume).toBe(0.25);
    });

    it("destroy で音源とカテゴリを破棄する", () => {
        const { listener } = createListener();

        listener.destroy();

        for (const node of context().gainNodes) {
            expect(node.connections).toHaveLength(0);
        }
    });
});
