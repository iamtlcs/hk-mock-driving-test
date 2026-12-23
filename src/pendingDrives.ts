import { saveDrive, type Upload } from './cloud'
import { packFrames, unpackFrames } from './replayCodec'
import type { Report } from './sim'

type State = 'paused' | 'saving' | 'offline' | 'retrying' | 'failed' | 'auth' | 'rejected' | 'saved'
export type SaveStatus = { when: number; state: State; backedUp: boolean }
type Job = SaveStatus & { unsent?: Report; upload?: Upload; attempts: number; retryAt: number }
const lifetime = 7 * 86400000

// Separate from guest replays so a guest never sees a signed-in user's queue.
let database: Promise<IDBDatabase> | undefined
function openQueue() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('hodgson-pending', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('uploads')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  }))
}

async function transaction<T>(action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openQueue()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('uploads', 'readwrite')
    const request = action(tx.objectStore('uploads'))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}

const delays = [2000, 5000, 15000]

export class PendingDrives {
  private jobs = new Map<number, Job>()
  private timer?: number
  private active = false
  private controller = new AbortController()
  private restored = false
  private retryCheck = new Set<number>()

  constructor(
    private owner: string,
    private update: (statuses: SaveStatus[]) => void,
  ) {}

  private publish() {
    if (this.controller.signal.aborted) return
    this.update([...this.jobs.values()].map(({ when, state, backedUp }) => ({ when, state, backedUp })))
    if ([...this.jobs.values()].some((j) => j.state !== 'saved' && !j.backedUp))
      window.addEventListener('beforeunload', this.warn)
    else window.removeEventListener('beforeunload', this.warn)
  }

  private warn = (e: BeforeUnloadEvent) => {
    e.preventDefault()
    e.returnValue = true
  }
  private reconnect = () => {
    for (const job of this.jobs.values())
      if (job.state === 'offline' || job.state === 'retrying') job.retryAt = 0
    void this.pump()
  }

  async start() {
    window.addEventListener('online', this.reconnect)
    try {
      const keys = await transaction((store) => store.getAllKeys())
      for (const key of keys) {
        if (!Array.isArray(key)) continue
        const [id, when] = key
        if (typeof when !== 'number') continue
        if (when < Date.now() - lifetime) {
          await transaction((store) => store.delete(key))
        } else if (id === this.owner && !this.jobs.has(when)) {
          const upload: Upload | undefined = await transaction((store) => store.get(key))
          if (upload && !this.jobs.has(when)) {
            this.retryCheck.add(when)
            this.jobs.set(when, {
              when,
              upload,
              state: 'saving',
              backedUp: true,
              attempts: 0,
              retryAt: 0,
            })
          }
        }
      }
    } catch {
      // A blocked IndexedDB must not prevent an online save.
    } finally {
      this.restored = true
      this.publish()
      void this.pump()
    }
  }

  stop() {
    this.controller.abort()
    window.clearTimeout(this.timer)
    window.removeEventListener('online', this.reconnect)
    window.removeEventListener('beforeunload', this.warn)
  }

  async enqueue({ frames, ...summary }: Report) {
    const when = summary.when
    if (this.jobs.has(when)) return
    const job: Job = { when, state: 'saving', backedUp: false, attempts: 0, retryAt: 0 }
    this.jobs.set(when, job)
    this.publish()
    try {
      const upload = { owner: this.owner, summary, recording: await packFrames(frames) }
      try {
        await transaction((store) => store.put(upload, [this.owner, when]))
        job.backedUp = true
      } catch {
        // Keep the in-memory copy available for retries while this tab stays open.
      }
      job.upload = upload
    } catch {
      job.unsent = { ...summary, frames }
      job.state = 'rejected'
    }
    this.publish()
    void this.pump()
  }

  async openReport(when: number): Promise<Report | undefined> {
    const job = this.jobs.get(when)
    if (job?.unsent) return job.unsent
    if (!job?.upload) return
    const { summary, recording } = job.upload
    return { ...summary, frames: await unpackFrames(recording) }
  }

  defer(when: number) {
    const job = this.jobs.get(when)
    if (!job?.backedUp || !['offline', 'retrying', 'failed'].includes(job.state)) return
    job.retryAt = Infinity
    job.state = 'paused'
    this.publish()
    void this.pump()
  }

  async retry(when: number) {
    const job = this.jobs.get(when)
    if (!job?.upload || job.state === 'saving') return
    job.attempts = 0
    job.retryAt = 0
    job.state = 'saving'
    if (!job.backedUp) {
      job.retryAt = Infinity
      this.publish()
      try {
        await transaction((store) => store.put(job.upload, [this.owner, when]))
        job.backedUp = true
      } catch {
        // Still attempt the cloud save if local storage is full.
      }
      job.retryAt = 0
    }
    this.publish()
    void this.pump()
  }

  async discard(when: number) {
    const job = this.jobs.get(when)
    if (!job || job.state === 'saving') return
    job.retryAt = Infinity
    if (job.backedUp) await transaction((store) => store.delete([this.owner, when]))
    this.jobs.delete(when)
    this.publish()
    void this.pump()
  }

  private async pump() {
    if (!this.restored || this.active || this.controller.signal.aborted) return
    window.clearTimeout(this.timer)
    const pending = [...this.jobs.values()]
      .filter((j) => j.upload && j.retryAt !== Infinity)
      .sort((a, b) => a.when - b.when)
    if (!pending.length) return
    if (!navigator.onLine) {
      for (const j of pending) j.state = 'offline'
      this.publish()
      return
    }
    const job = pending[0]
    const wait = job.retryAt - Date.now()
    if (wait > 0) {
      this.timer = window.setTimeout(() => void this.pump(), wait)
      return
    }
    this.active = true
    job.state = 'saving'
    this.publish()
    try {
      await saveDrive(job.upload!, this.controller.signal, this.retryCheck.has(job.when))
      this.retryCheck.delete(job.when)
      job.state = 'saved'
      job.upload = undefined
      if (job.backedUp) {
        try {
          await transaction((store) => store.delete([this.owner, job.when]))
          job.backedUp = false
        } catch {
          // Keep the confirmed result; a later reload can reconcile the stale backup.
        }
      }
    } catch (error) {
      this.retryCheck.add(job.when)
      const status = (error as { context?: Response })?.context?.status
      if (!navigator.onLine) job.state = 'offline'
      else if (status === 401 || status === 403) job.state = 'auth'
      else if (status === 400 || status === 413 || status === 422) job.state = 'rejected'
      else if (job.attempts < delays.length) job.state = 'retrying'
      else job.state = 'failed'
      job.retryAt =
        job.state === 'retrying'
          ? Date.now() + delays[job.attempts++]
          : job.state === 'offline'
            ? 0
            : Infinity
    } finally {
      this.active = false
      this.publish()
      void this.pump()
    }
  }
}
