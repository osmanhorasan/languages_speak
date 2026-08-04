import { describe, expect, it } from "vitest";
import {
  autoSelectAudioDevices,
  filterHeadphoneOptions,
  filterLoopbackOptions,
  filterVirtualMicOptions,
  isCableInputLabel,
  isCableOutputLabel,
  shouldAutoPickHeadphone,
  shouldAutoPickLoopback,
  shouldAutoPickVirtualMic,
} from "@/lib/deviceAutoSelect";

function device(
  deviceId: string,
  label: string,
  kind: MediaDeviceKind = "audioinput"
): MediaDeviceInfo {
  return { deviceId, label, kind, groupId: "g", toJSON: () => ({}) };
}

describe("isCableInputLabel / isCableOutputLabel", () => {
  it("VB-Cable cihazlarını tanır", () => {
    expect(isCableInputLabel("CABLE Input (VB-Audio Virtual Cable)")).toBe(true);
    expect(isCableOutputLabel("CABLE Output (VB-Audio Virtual Cable)")).toBe(true);
    expect(isCableInputLabel("CABLE Input 16ch")).toBe(false);
  });
});

describe("autoSelectAudioDevices", () => {
  it("fiziksel kulaklık ve CABLE cihazlarını ayırır", () => {
    const outputs = [
      device("hp", "Realtek(R) Audio - Kulaklık", "audiooutput"),
      device("cable-in", "CABLE Input (VB-Audio Virtual Cable)", "audiooutput"),
    ];
    const inputs = [
      device("mic", "Realtek(R) Audio - Mikrofon"),
      device("cable-out", "CABLE Output (VB-Audio Virtual Cable)"),
    ];

    const picked = autoSelectAudioDevices(outputs, inputs);
    expect(picked.headphoneDeviceId).toBe("hp");
    expect(picked.microphoneDeviceId).toBe("mic");
    expect(picked.virtualMicDeviceId).toBe("cable-in");
    expect(picked.loopbackDeviceId).toBe("cable-out");
  });
});

describe("shouldAutoPick*", () => {
  const outputs = [device("cable-in", "CABLE Input (VB-Audio Virtual Cable)", "audiooutput")];
  const inputs = [device("cable-out", "CABLE Output (VB-Audio Virtual Cable)")];

  it("sanal cihaz seçiliyse yeniden seçim önerir", () => {
    expect(shouldAutoPickHeadphone("cable-in", outputs)).toBe(true);
    expect(shouldAutoPickVirtualMic("", outputs)).toBe(true);
    expect(shouldAutoPickLoopback("", inputs)).toBe(true);
  });

  it("doğru CABLE seçiliyse dokunmaz", () => {
    expect(shouldAutoPickVirtualMic("cable-in", outputs)).toBe(false);
    expect(shouldAutoPickLoopback("cable-out", inputs)).toBe(false);
  });
});

describe("filter*Options", () => {
  it("liste filtreleri sanal cihazları ayırır", () => {
    const outputs = [
      device("hp", "Kulaklık", "audiooutput"),
      device("cable-in", "CABLE Input (VB-Audio Virtual Cable)", "audiooutput"),
    ];
    const inputs = [device("cable-out", "CABLE Output (VB-Audio Virtual Cable)")];

    expect(filterHeadphoneOptions(outputs)).toHaveLength(1);
    expect(filterVirtualMicOptions(outputs)).toHaveLength(1);
    expect(filterLoopbackOptions(inputs)).toHaveLength(1);
  });
});
