// OCR (Tesseract.js, loaded from CDN in index.html) + post-processing.

export async function runOCR(imageFile, onProgress) {
  if (!window.Tesseract) throw new Error('Tesseract.js belum dimuat. Coba refresh halaman.')

  const worker = await window.Tesseract.createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && onProgress) {
        onProgress(Math.round(m.progress * 100))
      }
    },
  })

  try {
    const { data: { text } } = await worker.recognize(imageFile)
    return text
  } finally {
    await worker.terminate()
  }
}

/** Post-process OCR text → clean common OCR errors in tabular data. */
export function cleanOcrText(raw) {
  return raw
    .split('\n')
    .map(line => line
      // Fix common OCR substitutions in time fields
      .replace(/\bO(\d)/g, '0$1')   // O7:42 → 07:42
      .replace(/(\d)O\b/g, '$10')   // 1O:00 → 10:00
      .replace(/[|l]{1}(?=\d{2}[:/])/g, '1') // |7:30 → 17:30
      .replace(/\s{2,}/g, '\t')     // multiple spaces → tab (column separator)
      .trim()
    )
    .filter(l => l.length > 0)
    .join('\n')
}
