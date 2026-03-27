import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

function getBasePath() {
  const configured = process.env.BASE_PATH
  if (configured) return configured

  const repository = process.env.GITHUB_REPOSITORY
  if (!repository) return '/'

  const repoName = repository.split('/')[1]
  return repoName ? `/${repoName}/` : '/'
}

export default defineConfig({
  plugins: [react()],
  base: getBasePath(),
  test: {
    environment: 'node',
  },
})
