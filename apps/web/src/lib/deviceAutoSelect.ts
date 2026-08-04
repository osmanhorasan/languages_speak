function norm(label: string): string {
  return label.toLowerCase();
}

export function isCableInputLabel(label: string): boolean {
  const l = norm(label);
  return l.includes("cable input") && !l.includes("16ch");
}

export function isCableOutputLabel(label: string): boolean {
  const l = norm(label);
  return l.includes("cable output") && !l.includes("16ch");
}

function isVirtualCableLabel(label: string): boolean {
  const l = norm(label);
  return (
    l.includes("vb-audio") ||
    l.includes("cable input") ||
    l.includes("cable output") ||
    l.includes("cable in 16")
  );
}

function findById(devices: MediaDeviceInfo[], id: string): MediaDeviceInfo | undefined {
  return devices.find((d) => d.deviceId === id);
}

export interface AutoSelectedDevices {
  headphoneDeviceId: string;
  microphoneDeviceId: string;
  virtualMicDeviceId: string;
  loopbackDeviceId: string;
}

export function autoSelectAudioDevices(
  outputs: MediaDeviceInfo[],
  inputs: MediaDeviceInfo[]
): AutoSelectedDevices {
  const physicalOutputs = outputs.filter((d) => d.label && !isVirtualCableLabel(d.label));
  const physicalInputs = inputs.filter(
    (d) => d.label && !isVirtualCableLabel(d.label) && !/droidcam/i.test(d.label)
  );

  const headphone =
    physicalOutputs.find((d) => /kulaklık|headphone|bluetooth|bm3da/i.test(d.label)) ??
    physicalOutputs.find(
      (d) => /hoparlör|speaker|realtek/i.test(d.label) && !/nvidia|display|monitor/i.test(d.label)
    ) ??
    physicalOutputs[0];

  const microphone =
    physicalInputs.find((d) => /kulaklık|headphone|bm3da/i.test(d.label)) ??
    physicalInputs.find((d) => /mikrofon|microphone|realtek/i.test(d.label)) ??
    physicalInputs[0];

  const virtualMic = outputs.find((d) => isCableInputLabel(d.label));
  const loopback = inputs.find((d) => isCableOutputLabel(d.label));

  return {
    headphoneDeviceId: headphone?.deviceId ?? "",
    microphoneDeviceId: microphone?.deviceId ?? "",
    virtualMicDeviceId: virtualMic?.deviceId ?? "",
    loopbackDeviceId: loopback?.deviceId ?? "",
  };
}

export function shouldAutoPickHeadphone(id: string, outputs: MediaDeviceInfo[]): boolean {
  if (!id) return true;
  const device = findById(outputs, id);
  if (!device?.label) return true;
  return isVirtualCableLabel(device.label);
}

export function shouldAutoPickMicrophone(id: string, inputs: MediaDeviceInfo[]): boolean {
  if (!id) return true;
  const device = findById(inputs, id);
  if (!device?.label) return true;
  return isVirtualCableLabel(device.label) || /droidcam/i.test(device.label);
}

export function shouldAutoPickVirtualMic(id: string, outputs: MediaDeviceInfo[]): boolean {
  if (!id) return true;
  const device = findById(outputs, id);
  if (!device?.label) return true;
  return !isCableInputLabel(device.label);
}

export function shouldAutoPickLoopback(id: string, inputs: MediaDeviceInfo[]): boolean {
  if (!id) return true;
  const device = findById(inputs, id);
  if (!device?.label) return true;
  return !isCableOutputLabel(device.label);
}

export function filterHeadphoneOptions(devices: MediaDeviceInfo[]): MediaDeviceInfo[] {
  return devices.filter((d) => !d.label || !isVirtualCableLabel(d.label));
}

export function filterMicrophoneOptions(devices: MediaDeviceInfo[]): MediaDeviceInfo[] {
  return devices.filter((d) => !d.label || (!isVirtualCableLabel(d.label) && !/droidcam/i.test(d.label)));
}

export function filterVirtualMicOptions(devices: MediaDeviceInfo[]): MediaDeviceInfo[] {
  return devices.filter((d) => d.label && isCableInputLabel(d.label));
}

export function filterLoopbackOptions(devices: MediaDeviceInfo[]): MediaDeviceInfo[] {
  return devices.filter((d) => d.label && isCableOutputLabel(d.label));
}

/** Fiziksel kulaklık/hoparlör — CABLE cihazları hariç. */
export async function resolvePhysicalOutputDevice(preferredId?: string): Promise<string | undefined> {
  await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => undefined);
  const devices = await navigator.mediaDevices.enumerateDevices();
  const outputs = devices.filter((d) => d.kind === "audiooutput");

  if (preferredId) {
    const preferred = outputs.find((d) => d.deviceId === preferredId);
    if (preferred?.label && !isVirtualCableLabel(preferred.label)) {
      return preferredId;
    }
  }

  const physical = outputs.filter((d) => d.label && !isVirtualCableLabel(d.label));
  const headphone =
    physical.find((d) => /kulaklık|headphone|bluetooth|bm3da/i.test(d.label)) ??
    physical.find(
      (d) => /hoparlör|speaker|realtek/i.test(d.label) && !/nvidia|display|monitor/i.test(d.label)
    ) ??
    physical[0];

  return headphone?.deviceId;
}

export async function findCableOutputDeviceId(): Promise<string | undefined> {
  await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => undefined);
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.find(
    (d) =>
      d.kind === "audioinput" &&
      isCableOutputLabel(d.label)
  )?.deviceId;
}
