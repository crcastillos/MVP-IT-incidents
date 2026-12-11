import type { NextConfig } from 'next'
const config: NextConfig = {
  agentRules: false,
  devIndicators: false,
  experimental: { agentUpgrade: false },
  outputFileTracingIncludes: {
    '/api/attachments': ['./node_modules/@seankit/ffmpeg-linux-x64/ffmpeg', './node_modules/@seankit/ffprobe-linux-x64/ffprobe'],
  },
}
export default config
