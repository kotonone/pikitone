/** Web Audio の AudioParam のモック */
export class MockAudioParam {
    /** 現在の値 */
    public value: number = 0;
    /** スケジュールされた操作の履歴 */
    public readonly calls: { method: string; value?: number; time: number }[] = [];

    /**
     * 指定時刻の値を設定します。
     * @param value 設定する値
     * @param time 時刻
     * @returns 自身
     */
    public setValueAtTime(value: number, time: number): this {
        this.value = value;
        this.calls.push({ method: "setValueAtTime", value, time });
        return this;
    }

    /**
     * 指定時刻までの線形補間をスケジュールします。
     * @param value 補間の終値
     * @param time 時刻
     * @returns 自身
     */
    public linearRampToValueAtTime(value: number, time: number): this {
        this.value = value;
        this.calls.push({ method: "linearRampToValueAtTime", value, time });
        return this;
    }

    /**
     * 指定時刻までの指数補間をスケジュールします。
     * @param value 補間の終値
     * @param time 時刻
     * @returns 自身
     */
    public exponentialRampToValueAtTime(value: number, time: number): this {
        this.value = value;
        this.calls.push({ method: "exponentialRampToValueAtTime", value, time });
        return this;
    }

    /**
     * スケジュール済みの変化を取り消します。
     * @param time 時刻
     * @returns 自身
     */
    public cancelScheduledValues(time: number): this {
        this.calls.push({ method: "cancelScheduledValues", time });
        return this;
    }

    /**
     * 指定時刻の値を保持します。
     * @param time 時刻
     * @returns 自身
     */
    public cancelAndHoldAtTime(time: number): this {
        this.calls.push({ method: "cancelAndHoldAtTime", time });
        return this;
    }
}

/** GainNode のモック */
export class MockGainNode {
    /** 音量パラメータ */
    public readonly gain = new MockAudioParam();
    /** 接続先の履歴 */
    public readonly connections: unknown[] = [];

    /**
     * 接続先を登録します。
     * @param target 接続先
     */
    public connect(target: unknown): void {
        this.connections.push(target);
    }

    /** 接続を解除します。 */
    public disconnect(): void {
        this.connections.length = 0;
    }
}

/** AudioBufferSourceNode のモック */
export class MockBufferSource extends EventTarget {
    /** バッファ */
    public buffer: unknown = null;
    /** ループ再生かどうか */
    public loop: boolean = false;
    /** ループ開始位置 */
    public loopStart: number = 0;
    /** ループ終了位置 */
    public loopEnd: number = 0;
    /** デチューン */
    public readonly detune = new MockAudioParam();
    /** 接続先の履歴 */
    public readonly connections: unknown[] = [];
    /** 再生終了時に呼ばれるハンドラ */
    public onended: (() => void) | null = null;
    /** start の呼び出し回数 */
    public startCount: number = 0;
    /** stop の呼び出し回数 */
    public stopCount: number = 0;
    /** 最後の start に渡された引数 */
    public startArgs: { time?: number; offset?: number } | null = null;
    /** 再生中かどうか */
    #playing: boolean = false;

    /**
     * 接続先を登録します。
     * @param target 接続先
     */
    public connect(target: unknown): void {
        this.connections.push(target);
    }

    /** 接続を解除します。 */
    public disconnect(): void {
        this.connections.length = 0;
    }

    /**
     * 終了を通知します。
     * onended と ended リスナーの両方を呼びます。
     */
    #notifyEnded(): void {
        this.onended?.();
        this.dispatchEvent(new Event("ended"));
    }

    /**
     * 再生を開始します。ループしない再生は次のタスクで終了を通知します。
     * @param time 開始時刻
     * @param offset 開始位置
     */
    public start(time?: number, offset?: number): void {
        this.startCount++;
        this.startArgs = { time, offset };
        this.#playing = true;
        if (this.loop) return;
        queueMicrotask(() => {
            if (this.#playing) this.#notifyEnded();
        });
    }

    /** 再生を停止します。終了通知は次のタスクで行われます。 */
    public stop(): void {
        this.stopCount++;
        this.#playing = false;
        queueMicrotask(() => this.#notifyEnded());
    }
}

/** AudioContext のモック */
export class MockAudioContext {
    /** 経過時間 */
    public currentTime: number = 0;
    /** 出力先 */
    public readonly destination = new MockGainNode();
    /** リスナー */
    public readonly listener = {
        positionX: new MockAudioParam(),
        positionY: new MockAudioParam(),
        positionZ: new MockAudioParam(),
        forwardX: new MockAudioParam(),
        forwardY: new MockAudioParam(),
        forwardZ: new MockAudioParam(),
        upX: new MockAudioParam(),
        upY: new MockAudioParam(),
        upZ: new MockAudioParam(),
    };
    /** 生成した GainNode の履歴 */
    public readonly gainNodes: MockGainNode[] = [];
    /** 生成した AudioBufferSourceNode の履歴 */
    public readonly bufferSources: MockBufferSource[] = [];
    /** decodeAudioData に渡されたデータの履歴 */
    public readonly decoded: ArrayBuffer[] = [];

    /**
     * GainNode を生成します。
     * @returns 生成した GainNode
     */
    public createGain(): MockGainNode {
        const node = new MockGainNode();
        this.gainNodes.push(node);
        return node;
    }

    /**
     * AudioBufferSourceNode を生成します。
     * @returns 生成した AudioBufferSourceNode
     */
    public createBufferSource(): MockBufferSource {
        const node = new MockBufferSource();
        this.bufferSources.push(node);
        return node;
    }

    /**
     * 音声データをデコードします。
     * @param data 音声データ
     * @returns 長さ 1 秒のモックバッファ
     */
    public async decodeAudioData(data: ArrayBuffer): Promise<AudioBuffer> {
        this.decoded.push(data);
        return { duration: 1 } as AudioBuffer;
    }

    /** 生成履歴を消去します。 */
    public reset(): void {
        this.gainNodes.length = 0;
        this.bufferSources.length = 0;
        this.decoded.length = 0;
    }
}

/**
 * pikitone が取得する Web Audio のモックを導入します。
 * pikitone は `window.AudioContext` を初回取得時に生成するため、テストの前に導入しておく必要があります。
 */
export function installMockAudioContext(): void {
    const scope = globalThis as { window?: { AudioContext?: unknown } };
    scope.window ??= {};
    scope.window.AudioContext = MockAudioContext;
}
