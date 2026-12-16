# Only the disposable Supabase CLI stack in tools/functional-test.
$ErrorActionPreference = 'Stop'
$config = npm.cmd exec --yes --package=supabase@3.1.0 -- supabase status --workdir $PSScriptRoot -o json | ConvertFrom-Json
if ($LASTEXITCODE -or $config.API_URL -ne 'http://127.0.0.1:54321' -or !$config.SERVICE_ROLE_KEY) {
  throw 'Expected the isolated local Supabase stack'
}
$network = docker inspect --format '{{range $name, $value := .NetworkSettings.Networks}}{{$name}}{{end}}' supabase_kong_functional-test
if ($LASTEXITCODE -or !$network) { throw 'Local gateway not found' }
$src = (Resolve-Path "$PSScriptRoot/../../supabase/functions/password-guard").Path
# Preserve the calling shell's configuration and avoid key values on the command line.
$oldService = $env:SUPABASE_SERVICE_ROLE_KEY
$oldAnon = $env:SUPABASE_ANON_KEY
$oldPublic = $env:SUPABASE_PUBLISHABLE_KEYS
try {
  $env:SUPABASE_SERVICE_ROLE_KEY = $config.SERVICE_ROLE_KEY
  $env:SUPABASE_ANON_KEY = $config.ANON_KEY
  $env:SUPABASE_PUBLISHABLE_KEYS = @{default=$config.PUBLISHABLE_KEY} | ConvertTo-Json -Compress
  docker run --rm -d --name esco-password-qa --network $network `
    --network-alias supabase_edge_runtime_functional-test --network-alias edge-runtime `
    --mount "type=bind,source=$src,target=/guard,readonly" `
    -e SUPABASE_SERVICE_ROLE_KEY -e SUPABASE_ANON_KEY -e SUPABASE_PUBLISHABLE_KEYS `
    -e SUPABASE_URL=http://supabase_kong_functional-test:8000 `
    denoland/deno:alpine-2.5.6 run --allow-net --allow-env /guard/index.ts
  if ($LASTEXITCODE) { throw 'Password guard failed to start' }
} finally {
  $env:SUPABASE_SERVICE_ROLE_KEY = $oldService
  $env:SUPABASE_ANON_KEY = $oldAnon
  $env:SUPABASE_PUBLISHABLE_KEYS = $oldPublic
}
