// Generates dist/api/config.php from the GEMINI_API_KEY environment variable.
// Run after `npm run build`, before uploading dist/. The generated file is never committed.
import { writeFileSync } from 'node:fs'

const key = process.env.GEMINI_API_KEY
if (!key) {
    console.error('GEMINI_API_KEY manquante : ajoutez-la dans les secrets GitHub.')
    process.exit(1)
}

const php = (value) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
writeFileSync('dist/api/config.php', `<?php\nreturn ['GEMINI_API_KEY' => ${php(key)}];\n`)
console.log('dist/api/config.php écrit.')
