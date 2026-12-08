import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Audio } from "../src/Audio";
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

/** 保留中のタイマーとマイクロタスクを消化します。 */
function flush(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("Audio", () => {
    beforeEach(() => {
        context().reset();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("play すると再生中になり、終了で isPlaying が false になる", async () => {
        const audio = new Audio(createBuffer());
        const ended = new Promise<void>((resolve) => {
            audio.addEventListener("ended", () => resolve(), { once: true });
        });

        audio.play();

        expect(audio.isPlaying).toBe(true);
        await ended;
        expect(audio.isPlaying).toBe(false);
    });

    it("ループ音源は終了しない", async () => {
        const audio = new Audio(createBuffer(), { loop: true });

        audio.play();
        await flush();

        expect(audio.isPlaying).toBe(true);
    });

    it("pause すると再生が止まる", async () => {
        const audio = new Audio(createBuffer());
        audio.play();

        audio.pause();
        await flush();

        expect(audio.isPlaying).toBe(false);
        expect(context().bufferSources[0]?.stopCount).toBe(1);
    });

    it("一時停止からの再開では新しいソースにループと離調を引き継ぐ", async () => {
        const audio = new Audio(createBuffer(), { loop: true });
        audio.detune.value = 1200;
        audio.play();
        audio.pause();
        await flush();

        audio.play();
        await flush();

        const resumed = context().bufferSources.at(-1);
        expect(resumed).not.toBe(context().bufferSources[0]);
        expect(resumed?.loop).toBe(true);
        expect(resumed?.detune.value).toBe(1200);
    });

    it("停止後の再生は開始位置に戻る", async () => {
        const audio = new Audio(createBuffer(10), { startAt: 2 });
        audio.play();
        audio.pause();
        await flush();
        audio.seek(5);
        audio.play();
        audio.pause();
        await flush();

        audio.stop();
        await flush();
        audio.play();
        await flush();

        expect(context().bufferSources.at(-1)?.startArgs?.offset).toBe(2);
    });

    it("再生中の seek は指定位置から再開する", () => {
        const audio = new Audio(createBuffer(10));
        audio.play();

        audio.seek(5);

        expect(audio.isPlaying).toBe(true);
        expect(context().bufferSources.at(-1)?.startArgs?.offset).toBe(5);
    });

    it("自然終了したソースを切断する", async () => {
        const audio = new Audio(createBuffer());
        const ended = new Promise<void>((resolve) => {
            audio.addEventListener("ended", () => resolve(), { once: true });
        });
        audio.play();

        await ended;

        expect(context().bufferSources[0]?.connections).toHaveLength(0);
    });

    it("clone はバッファとオプションを引き継ぐ", () => {
        const audio = new Audio(createBuffer(3), { loop: true, loopStart: 1, loopEnd: 2, startAt: 1 });

        const clone = audio.clone();

        expect(clone.duration).toBe(3);
        expect(clone.loop).toBe(true);
        expect(clone.loopStart).toBe(1);
        expect(clone.loopEnd).toBe(2);
        expect(clone.startAt).toBe(1);
    });

    it("setDestination はマスターゲインを接続する", () => {
        const audio = new Audio(createBuffer());
        const target = {};

        audio.setDestination(target as AudioNode);

        // NOTE: 最初の GainNode がマスターゲイン
        expect(context().gainNodes[0]?.connections).toContain(target);
    });

    it("volume と detune を操作できる", () => {
        const audio = new Audio(createBuffer());

        audio.volume.value = 0.5;
        audio.detune.value = 300;

        expect(audio.volume.value).toBe(0.5);
        expect(audio.detune.value).toBe(300);
    });

    it("フェード付き再生は指定時間後に解決する", async () => {
        vi.useFakeTimers();
        const audio = new Audio(createBuffer());

        const playback = audio.play(0.1);
        await vi.advanceTimersByTimeAsync(100);

        await expect(playback).resolves.toBeUndefined();
    });

    it("destroy はゲインを切断する", () => {
        const audio = new Audio(createBuffer());

        audio.destroy();

        expect(context().gainNodes[0]?.connections).toHaveLength(0);
        expect(context().gainNodes[1]?.connections).toHaveLength(0);
    });
});
