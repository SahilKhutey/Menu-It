$ErrorActionPreference = "Stop"

Write-Host "Menu-It production pre-deployment checks"

$requiredCommands = @(
    "git",
    "docker"
)

foreach ($command in $requiredCommands) {
    if (-not (Get-Command $command -ErrorAction SilentlyContinue)) {
        throw "Required command not found: $command"
    }
}

$branch = git branch --show-current
if ($LASTEXITCODE -ne 0) {
    throw "Could not determine current branch"
}

$sha = git rev-parse HEAD
if ($LASTEXITCODE -ne 0) {
    throw "Could not determine source SHA"
}

$dirty = git status --porcelain
if ($LASTEXITCODE -ne 0) {
    throw "Could not inspect Git working tree"
}

if ($dirty) {
    throw "Working tree is not clean. Commit or discard changes before release."
}

Write-Host "Branch: $branch"
Write-Host "Commit: $sha"

if ($branch -ne "main") {
    throw "Release must be prepared from the approved main branch"
}

Write-Host "Pre-deployment local checks passed."
Write-Host "This does NOT prove that production deployment is safe."
