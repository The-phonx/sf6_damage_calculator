$ErrorActionPreference = "Stop"

$baseTitle = "Street Fighter 6/M.Bison"
$root = Join-Path (Split-Path -Parent $PSScriptRoot) "docs/wiki/supercombo/m-bison"
$pagesDir = Join-Path $root "pages"
$metaDir = Join-Path $root "meta"

New-Item -ItemType Directory -Force -Path $pagesDir, $metaDir | Out-Null

function Get-Slug([string]$title) {
  if ($title -eq $baseTitle) {
    return "index"
  }

  $relative = $title.Substring($baseTitle.Length + 1)
  $slug = $relative.ToLowerInvariant() -replace "[^a-z0-9]+", "-"
  return $slug.Trim("-")
}

function Invoke-WikiJson([string]$uri) {
  for ($attempt = 1; $attempt -le 3; $attempt += 1) {
    try {
      return Invoke-RestMethod -Uri $uri -Headers @{
        "User-Agent" = "sf6-damage-calculator-local-cache/1.0"
      }
    } catch {
      if ($attempt -eq 3) {
        throw
      }

      Start-Sleep -Seconds $attempt
    }
  }
}

$allPagesUri = "https://wiki.supercombo.gg/api.php?action=query&list=allpages&apprefix=$([uri]::EscapeDataString($baseTitle))&aplimit=max&format=json"
$allPages = (Invoke-WikiJson $allPagesUri).query.allpages
$fetchedAt = (Get-Date).ToUniversalTime().ToString("o")
$manifestPages = @()

foreach ($page in $allPages) {
  $title = [string]$page.title
  $slug = Get-Slug $title
  $encodedTitle = [uri]::EscapeDataString($title)
  $parseUri = "https://wiki.supercombo.gg/api.php?action=parse&page=$encodedTitle&prop=wikitext&format=json"
  $revisionUri = "https://wiki.supercombo.gg/api.php?action=query&prop=revisions&titles=$encodedTitle&rvprop=ids%7Ctimestamp%7Cuser%7Ccomment&format=json"

  $parse = Invoke-WikiJson $parseUri
  $revisionQuery = Invoke-WikiJson $revisionUri
  $pageNode = $revisionQuery.query.pages.PSObject.Properties.Value | Select-Object -First 1
  $revision = $pageNode.revisions | Select-Object -First 1
  $wikitext = [string]$parse.parse.wikitext."*"

  $wikitextPath = Join-Path $pagesDir "$slug.wikitext"
  $metaPath = Join-Path $metaDir "$slug.json"

  [System.IO.File]::WriteAllText($wikitextPath, $wikitext, [System.Text.UTF8Encoding]::new($false))

  $meta = [ordered]@{
    title = $title
    pageid = [int]$page.pageid
    slug = $slug
    source = "https://wiki.supercombo.gg/w/" + ($title -replace " ", "_")
    api = $parseUri
    wikitextFile = "pages/$slug.wikitext"
    fetchedAt = $fetchedAt
    revision = if ($revision) {
      [ordered]@{
        revid = $revision.revid
        parentid = $revision.parentid
        timestamp = $revision.timestamp
        user = $revision.user
        comment = $revision.comment
      }
    } else {
      $null
    }
    bytes = [System.Text.Encoding]::UTF8.GetByteCount($wikitext)
    lines = ($wikitext -split "`n").Count
  }

  [System.IO.File]::WriteAllText(
    $metaPath,
    ($meta | ConvertTo-Json -Depth 8),
    [System.Text.UTF8Encoding]::new($false)
  )

  $manifestPages += $meta
}

$manifest = [ordered]@{
  character = "M. Bison"
  game = "Street Fighter 6"
  sourceHost = "wiki.supercombo.gg"
  prefix = $baseTitle
  fetchedAt = $fetchedAt
  pageCount = $manifestPages.Count
  pages = $manifestPages
}

[System.IO.File]::WriteAllText(
  (Join-Path $root "manifest.json"),
  ($manifest | ConvertTo-Json -Depth 10),
  [System.Text.UTF8Encoding]::new($false)
)

$readmeLines = @(
  "# SuperCombo Wiki Cache: SF6 M. Bison",
  "",
  "Fetched at: $fetchedAt",
  "",
  "This directory stores local wikitext snapshots from SuperCombo Wiki for M. Bison. Use `manifest.json` for page metadata and `pages/*.wikitext` for local reading/parsing.",
  "",
  "Refresh with:",
  "",
  '```powershell',
  '.\scripts\fetch-supercombo-bison.ps1',
  '```',
  "",
  "## Pages",
  ""
)

foreach ($item in $manifestPages) {
  $readmeLines += "- [$($item.title)]($($item.wikitextFile)) - $($item.lines) lines"
}

[System.IO.File]::WriteAllText(
  (Join-Path $root "README.md"),
  ($readmeLines -join "`n") + "`n",
  [System.Text.UTF8Encoding]::new($false)
)

$manifestPages | ForEach-Object {
  [PSCustomObject]@{
    title = $_.title
    slug = $_.slug
    lines = $_.lines
    bytes = $_.bytes
  }
}
