import { existsSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { photoLimit, videoLimit } from './domain.ts'

function mediaBinary(name: 'ffmpeg' | 'ffprobe') {
  const configured = name === 'ffmpeg' ? process.env.FFMPEG_PATH : process.env.FFPROBE_PATH
  const bundled = join(process.cwd(), 'node_modules', '@seankit', name + '-linux-x64', name)
  return configured || (process.platform === 'linux' && process.arch === 'x64' && existsSync(bundled) ? bundled : name)
}
const exec = promisify(execFile)
const bounds = { timeout: 8000, maxBuffer: 2 * 1024 * 1024, windowsHide: true }
const decodeOptions = ['-protocol_whitelist', 'file', '-max_alloc', '67108864', '-threads', '1']
type Stream = { codec_type: string; codec_name: string; width?: number; height?: number; duration?: string; start_time?: string }
type Frame = { media_type: string; best_effort_timestamp_time?: string; duration_time?: string; pkt_duration_time?: string }
type Probe = { format: { format_name: string; duration: string }; streams: Stream[] }
type Frames = { frames: Frame[] }

function inspectDuration(probe: Probe, frames: Frame[]) {
  const duration = Number(probe.format.duration)
  if (!Number.isFinite(duration) || duration <= 0 || frames.length === 0) throw new Error('file_format')
  if (duration > 5) throw new Error('video_duration')
  let earliest = Infinity
  let latest = -Infinity
  for (const stream of probe.streams) {
    const streamDuration = Number(stream.duration)
    const start = Number(stream.start_time)
    if (!Number.isFinite(streamDuration) || streamDuration <= 0 || !Number.isFinite(start)) throw new Error('file_format')
    if (streamDuration > 5 || start + streamDuration > 5) throw new Error('video_duration')
  }
  for (const frame of frames) {
    const time = Number(frame.best_effort_timestamp_time)
    const length = Number(frame.duration_time ?? frame.pkt_duration_time)
    if (!Number.isFinite(time) || !Number.isFinite(length) || length <= 0) throw new Error('file_format')
    earliest = Math.min(earliest, Math.round(time * 1e6))
    latest = Math.max(latest, Math.round(time * 1e6) + Math.round(length * 1e6))
  }
  if (latest - Math.min(0, earliest) > 5_000_000) throw new Error('video_duration')
  if (!frames.some((frame) => frame.media_type === 'video')) throw new Error('file_format')
}

function completeMp4(bytes: Buffer) {
  const required = new Set(['ftyp', 'moov', 'mdat'])
  let offset = 0
  for (let boxes = 0; offset < bytes.length && boxes < 2048; boxes++) {
    if (bytes.length - offset < 8) return false
    let size = bytes.readUInt32BE(offset)
    let header = 8
    if (size === 1) {
      header = 16
      if (bytes.length - offset < header) return false
      size = Number(bytes.readBigUInt64BE(offset + 8))
    }
    if (size < header || size > bytes.length - offset) return false
    required.delete(bytes.toString('ascii', offset + 4, offset + 8))
    offset += size
  }
  return offset === bytes.length && required.size === 0
}

export async function inspectMedia(bytes: Buffer, isVideo: boolean) {
  if (!bytes.length || bytes.length > (isVideo ? videoLimit : photoLimit)) throw new Error('file_size')
  if (!isVideo) {
    try {
      const image = sharp(bytes, { failOn: 'warning', limitInputPixels: 20_000_000 })
      const meta = await image.metadata()
      if (meta.format !== 'jpeg' && meta.format !== 'png') throw new Error('file_format')
      await image.resize(32, 32, { fit: 'inside' }).toBuffer()
      return meta.format === 'jpeg' ? 'image/jpeg' : 'image/png'
    } catch { throw new Error('file_format') }
  }
  if (!completeMp4(bytes) || bytes.length < 24 || bytes.toString('ascii', 4, 8) !== 'ftyp' ||
      !/^(isom|iso[2-9]|mp4[12]|avc1|M4V )$/.test(bytes.toString('ascii', 8, 12))) throw new Error('file_format')
  const folder = await mkdtemp(join(tmpdir(), 'incident-video-'))
  try {
    const file = join(folder, 'video.mp4')
    await writeFile(file, bytes)
    const probePath = mediaBinary('ffprobe')
    const probeArgs = ['-v', 'error', ...decodeOptions]
    const { stdout } = await exec(probePath, [...probeArgs, '-show_format', '-show_streams', '-of', 'json', file], bounds)
    const probe = JSON.parse(stdout) as Probe
    const video = probe.streams.filter((item) => item.codec_type === 'video' && item.codec_name === 'h264')
    const audio = probe.streams.filter((item) => item.codec_type === 'audio' && item.codec_name === 'aac')
    if (!probe.format.format_name.split(',').includes('mp4') || video.length !== 1 || audio.length > 1 ||
        video.length + audio.length !== probe.streams.length || !video[0].width || !video[0].height ||
        Math.max(video[0].width, video[0].height) > 1920 || Math.min(video[0].width, video[0].height) > 1080) throw new Error('file_format')
    if (Number(probe.format.duration) > 5) throw new Error('video_duration')
    const { stdout: decoded } = await exec(probePath, [...probeArgs, '-show_frames', '-show_entries',
      'frame=media_type,best_effort_timestamp_time,duration_time,pkt_duration_time', '-of', 'json', file], bounds)
    inspectDuration(probe, (JSON.parse(decoded) as Frames).frames)
    await exec(mediaBinary('ffmpeg'), [
      '-hide_banner', '-loglevel', 'error', '-nostdin', '-xerror', '-err_detect', 'explode', ...decodeOptions,
      '-i', file, '-map', '0:v:0', '-map', '0:a:0?', '-f', 'null', '-',
    ], bounds)
    return 'video/mp4'
  } catch (error) {
    if (error instanceof Error && error.message === 'video_duration') throw error
    throw new Error('file_format')
  } finally { await rm(folder, { recursive: true, force: true }) }
}
