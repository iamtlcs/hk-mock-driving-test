import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, readFile, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { files, verify } from './check-player.mjs'

const project = resolve('unity-project')
const dir = resolve(project, 'Build/Web/Build')
const version = (await readFile(project + '/ProjectSettings/ProjectVersion.txt', 'utf8')).match(
  /^m_EditorVersion: (\S+)/m,
)[1]
const editor =
  process.env.UNITY_EDITOR ||
  (process.platform === 'win32'
    ? 'C:/Program Files/Unity/Hub/Editor/' + version + '/Editor/Unity.exe'
    : '/mnt/c/Program Files/Unity/Hub/Editor/' + version + '/Editor/Unity.exe')
const unityPath = (path) =>
  process.platform === 'linux' && editor.endsWith('.exe')
    ? execFileSync('wslpath', ['-w', path], { encoding: 'utf8' }).trim()
    : path

if (!process.argv.includes('--stage-only')) {
  await import('./unity-textures.mjs')
  const log = resolve('UnityWebBuild.log')
  await rm(log, { force: true })
  console.log('Building Unity ' + version + '. See ' + log)
  execFileSync(
    editor,
    [
      '-batchmode',
      '-quit',
      '-projectPath',
      unityPath(project),
      '-buildTarget',
      'WebGL',
      '-executeMethod',
      'Demo.Web',
      '-logFile',
      unityPath(log),
    ],
    { stdio: 'inherit' },
  )
  if (!(await readFile(log, 'utf8')).includes('HODGSON WEB BUILT'))
    throw Error('Unity did not confirm a successful build. Check ' + log)
}
await verify(dir)
await mkdir('public/unity', { recursive: true })
for (const file of files) await copyFile(dir + '/' + file, 'public/unity/' + file)
