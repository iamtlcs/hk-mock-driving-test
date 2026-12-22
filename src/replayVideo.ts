// Capture only the rendered road view. No screen permission or upload.
export function recordVideo(canvas: HTMLCanvasElement, failed: () => void) {
  const stream = canvas.captureStream(30)
  const release = () => stream.getTracks().forEach((track) => track.stop())
  try {
    const recorder = new MediaRecorder(stream, { videoBitsPerSecond: 3000000 })
    const chunks: Blob[] = []
    let discard = false
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data)
    }
    recorder.onerror = () => {
      discard = true
      release()
      failed()
    }
    recorder.onstop = () => {
      release()
      if (discard) return
      if (!chunks.length) return failed()
      const type = recorder.mimeType || chunks[0].type
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob(chunks, { type }))
      a.download = 'DriveHK-' + Date.now() + (type.includes('mp4') ? '.mp4' : '.webm')
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    }
    recorder.start(1000)
    return () => {
      if (recorder.state !== 'inactive') recorder.stop()
    }
  } catch (error) {
    release()
    throw error
  }
}
