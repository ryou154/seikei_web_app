param([int]$Port = 3014, [string]$SandboxId = 'ryokuyo-clinic-20261217')
$ErrorActionPreference = 'Stop'
if ($Port -lt 1024 -or $Port -gt 65535) { throw 'Invalid preview port' }
$env:PORT = [string]$Port
$env:GOOGLE_CLOUD_QUOTA_PROJECT = 'project-9e754eaa-8fe7-4918-87c'
$env:CLINIC_PARTNER_ENABLE_FIRESTORE = 'true'
if ($SandboxId -notmatch '^[a-zA-Z0-9_-]{1,100}$') { throw 'Invalid test namespace' }
$env:CLINIC_PARTNER_SANDBOX_ID = $SandboxId
$env:CLINIC_PARTNER_PUBLIC_ORIGIN = "http://localhost:$Port"
$env:CLINIC_ADMIN_EMAILS = 'c3241@oic.jp'
Push-Location (Split-Path -Parent $PSScriptRoot)
try { node server.js } finally { Pop-Location }
