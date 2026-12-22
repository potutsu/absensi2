// Web Bluetooth printing: chunked writes to a 58mm ESC/POS printer.
// Handles Safari-style "user cancelled" errors with a friendlier message.

const USER_CANCEL_RE = /user cancelled|user canceled|cancel|abort/i

export async function connectPrinter(settings) {
  if (!navigator.bluetooth) {
    throw new Error('WebBluetooth tidak didukung. Gunakan Chrome di Android.')
  }
  const svcUUID = settings.btServiceUUID.toLowerCase()
  const chrUUID = settings.btCharUUID.toLowerCase()

  let device
  try {
    device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [svcUUID],
    })
  } catch (err) {
    if (USER_CANCEL_RE.test(String(err && err.message))) {
      throw new Error('Pemilihan printer dibatalkan.')
    }
    throw err
  }

  const server  = await device.gatt.connect()
  const service = await server.getPrimaryService(svcUUID)
  const char    = await service.getCharacteristic(chrUUID)

  const write = async (data) => {
    const CHUNK = 512
    for (let i = 0; i < data.length; i += CHUNK) {
      try {
        await char.writeValueWithoutResponse(data.slice(i, i + CHUNK))
      } catch {
        await char.writeValue(data.slice(i, i + CHUNK))
      }
      await new Promise(r => setTimeout(r, 60))
    }
  }

  return { write, disconnect: () => device.gatt.disconnect() }
}

/** Connect, send one payload, disconnect. */
export async function printBluetooth(data, settings) {
  const printer = await connectPrinter(settings)
  try {
    await printer.write(data)
  } finally {
    printer.disconnect()
  }
}

/**
 * Connect ONCE, send many payloads (batch print), then disconnect.
 * onJob(jobIndex, total) is awaited between receipts so the caller can
 * update progress. The connection is dropped on success AND on failure.
 */
export async function printBluetoothBatch(payloads, settings, onJob) {
  const printer = await connectPrinter(settings)
  try {
    for (let i = 0; i < payloads.length; i++) {
      if (onJob) await onJob(i, payloads.length)
      await printer.write(payloads[i])
      // let the printer finish cutting/feeding before the next receipt
      await new Promise(r => setTimeout(r, 400))
    }
  } finally {
    printer.disconnect()
  }
}
