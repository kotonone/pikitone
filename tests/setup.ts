import { installMockAudioContext } from "./mocks";

// NOTE: pikitone は window.AudioContext を初回取得時に生成するため、テストより先にモックを導入する
installMockAudioContext();
