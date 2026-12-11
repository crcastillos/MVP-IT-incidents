import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import sharp from 'sharp'
import { inspectMedia } from '../lib/media.ts'

const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg'
async function clip(duration, audio = false) {
  const dir = mkdtempSync(join(tmpdir(), 'incidents-media-test-'))
  const file = join(dir, 'clip.mp4')
  try {
    execFileSync(ffmpeg, ['-v','error','-f','lavfi','-i','color=c=blue:s=160x120:r=25',
      ...(audio ? ['-f','lavfi','-i','sine=frequency=500:sample_rate=48000','-c:a','aac'] : []),
      '-t',duration,'-c:v','libx264','-pix_fmt','yuv420p',file], { windowsHide:true })
    return readFileSync(file)
  } finally { rmSync(dir, { recursive:true, force:true }) }
}

test('inspecciona JPEG y PNG reales y rechaza bytes inválidos', async () => {
  const image = sharp({create:{width:30,height:30,channels:3,background:'#eee'}})
  assert.equal(await inspectMedia(await image.clone().jpeg().toBuffer(),false),'image/jpeg')
  assert.equal(await inspectMedia(await image.png().toBuffer(),false),'image/png')
  await assert.rejects(inspectMedia(Buffer.from('archivo falso'),false), /file_format/)
  await assert.rejects(inspectMedia(Buffer.alloc(5 * 1024 * 1024 + 1),false), /file_size/)
})
test('decodifica video de cinco segundos y rechaza un cuadro adicional o un MP4 truncado', async () => {
  const valid = await clip('5.00')
  assert.equal(await inspectMedia(valid,true),'video/mp4')
  assert.equal(await inspectMedia(await clip('5.00', true),true),'video/mp4')
  await assert.rejects(inspectMedia(await clip('5.04'),true), /video_duration/)
  await assert.rejects(inspectMedia(valid.subarray(0,valid.length - 20),true), /file_format/)
  await assert.rejects(inspectMedia(Buffer.from('video.mp4'),true), /file_format/)
})

