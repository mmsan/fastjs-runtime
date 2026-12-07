[CmdletBinding()]
param(
  [Parameter(Mandatory, Position = 0)]
  [ValidatePattern('\A(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\z')]
  [string]$Version,
  [switch]$Preview
)

$ErrorActionPreference = 'Stop'
$repository = 'mmsan/fastjs-runtime'
$github = (Get-Command gh -CommandType Application -ErrorAction SilentlyContinue).Source
if (!$github) {
  $github = Join-Path ([Environment]::GetFolderPath('ProgramFiles')) 'GitHub CLI/gh.exe'
  if (!(Test-Path -LiteralPath $github -PathType Leaf)) { throw 'Install GitHub CLI and run gh auth login --hostname github.com.' }
}

Push-Location -LiteralPath $PSScriptRoot
try {
  $branch = git branch --show-current
  if ($LASTEXITCODE -ne 0 -or $branch -cne 'main') { throw 'Run this command from the runtime main branch.' }
  $remote = @(git remote get-url --push --all origin)
  if ($LASTEXITCODE -ne 0 -or $remote.Count -ne 1 -or $remote[0] -cnotin @(
      "https://github.com/$repository.git", "https://github.com/$repository", "git@github.com:$repository.git")) {
    throw "The origin push URL must target github.com/$repository."
  }
  $changes = git status --porcelain=v1 --untracked-files=all
  if ($LASTEXITCODE -ne 0) { throw 'Could not read the runtime working tree.' }
  if ($changes) { throw 'Review and commit the runtime changes before running this command.' }
  $commit = git rev-parse HEAD
  if ($LASTEXITCODE -ne 0 -or $commit -cnotmatch '\A[0-9a-f]{40}\z') { throw 'Could not identify the release commit.' }

  $permission = & $github repo view $repository --json viewerPermission --jq '.viewerPermission'
  if ($LASTEXITCODE -ne 0 -or $permission -notin @('ADMIN', 'MAINTAIN', 'WRITE')) {
    throw "Sign in with a GitHub account that can run workflows in $repository."
  }
  git push --no-follow-tags origin ("{0}:refs/heads/main" -f $commit)
  if ($LASTEXITCODE -ne 0) { throw 'Push failed. The npm workflow was not triggered.' }

  $publish = (-not $Preview).ToString().ToLowerInvariant()
  $dispatch = @('workflow', 'run', 'publish-npm.yml', '--repo', $repository, '--ref', 'main',
    '-f', "version=$Version", '-f', "publish=$publish", '-f', "expected_commit=$commit")
  & $github @dispatch
  if ($LASTEXITCODE -ne 0) { throw 'Workflow dispatch failed. Check Actions before retrying.' }
} finally {
  Pop-Location
}
