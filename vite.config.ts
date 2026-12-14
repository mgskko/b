import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

declare const process: { env: Record<string, string | undefined> }

// GitHub Pages 배포 시 VITE_BASE=/저장소이름/ 로 지정(워크플로가 자동 설정). 기본값은 상대경로.
export default defineConfig({
  base: process.env.VITE_BASE || './',
  plugins: [react()],
})
