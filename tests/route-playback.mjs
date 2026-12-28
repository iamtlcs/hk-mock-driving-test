import { driveRoute, stressRoutes } from './drive-route.mjs'

if (process.argv.includes('--stress')) {
  const results = stressRoutes()
  console.table(results)
  if (results.some((run) => !run.ok)) process.exitCode = 1
} else {
  for (const van of [false, true]) console.log(driveRoute(van))
}
