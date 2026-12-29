import type { DeviceSettings } from "@jc/domain";
import { setSpeechSpeed } from "./speech-speed-setting";
import { useVoiceGreetingSetting } from "./voice-greeting-setting";
import { useVoiceReplySetting } from "./voice-reply-setting";

/**
 * Applique sur l'appareil les réglages de voix qu'une proposition de l'assistant vient de faire
 * accepter. Le serveur ne les connaît pas : ils ne vivent que sur l'appareil (localStorage, AsyncStorage).
 */
export function applyDeviceSettings(device: DeviceSettings | undefined): void {
  if (!device) return;
  if (device.speechSpeed !== undefined) setSpeechSpeed(device.speechSpeed);
  if (device.voiceReply !== undefined) useVoiceReplySetting.set(device.voiceReply);
  if (device.voiceGreeting !== undefined) useVoiceGreetingSetting.set(device.voiceGreeting);
}
