import { listBetaConfigErrors } from '../lib/beta-guard'

const errors = listBetaConfigErrors(process.env)
if (errors.length) {
  for (const error of errors) {
    console.error(`Beta deployment guard failed: ${error}`)
  }
  process.exitCode = 1
} else {
  console.log('Beta deployment configuration guard passed')
}
