param([Parameter(Mandatory)][string]$Kit)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.IO.Compression.FileSystem

$project = Split-Path -Parent $PSScriptRoot
$zip = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Kit).Path)
try {
  $reader = [IO.StreamReader]::new($zip.GetEntry('manifest.json').Open())
  try { $manifest = $reader.ReadToEnd() | ConvertFrom-Json -AsHashtable }
  finally { $reader.Dispose() }

  if ($manifest.version -ne 1 -or $manifest.width -ne 64 -or $manifest.height -ne 64) {
    throw 'Expected the v1 64 by 64 avatar kit.'
  }

  $columns = 16
  $total = ($manifest.categories.Values | ForEach-Object { $_.Count } | Measure-Object -Sum).Sum
  $rows = [int][Math]::Ceiling($total / $columns)
  $atlas = [Drawing.Bitmap]::new($columns * 64, $rows * 64, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
  try {
    $graphics = [Drawing.Graphics]::FromImage($atlas)
    try {
      $graphics.CompositingMode = [Drawing.Drawing2D.CompositingMode]::SourceCopy
      $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
      $categories = [ordered]@{}
      $index = 0
      foreach ($layer in $manifest.categories.Keys) {
        $items = [ordered]@{}
        foreach ($item in $manifest.categories[$layer]) {
          if ($item.id -cnotmatch '^[a-z0-9-]+$' -or $item.src -cne "sprites/$layer/$($item.id).png" -or $items.Contains($item.id)) {
            throw "Invalid sprite in '$layer'."
          }
          $stream = $zip.GetEntry($item.src).Open()
          try {
            $sprite = [Drawing.Image]::FromStream($stream)
            try {
              if ($sprite.Width -ne 64 -or $sprite.Height -ne 64) { throw "Invalid size for '$($item.src)'." }
              $x = ($index % $columns) * 64
              $y = [int][Math]::Floor($index / $columns) * 64
              $graphics.DrawImageUnscaled($sprite, $x, $y)
              $items[$item.id] = $index
              $index++
            } finally { $sprite.Dispose() }
          } finally { $stream.Dispose() }
        }
        $categories[$layer] = $items
      }
    } finally { $graphics.Dispose() }
    foreach ($pair in $manifest.pairedLayers.GetEnumerator()) {
      if (Compare-Object @($categories[$pair.Key].Keys) @($categories[$pair.Value].Keys) -CaseSensitive) {
        throw "Mismatched sprite pairing for '$($pair.Key)'."
      }
    }
    $atlas.Save((Join-Path $project 'public/design/avatars-v1.png'), [Drawing.Imaging.ImageFormat]::Png)
    [ordered]@{
      version = $manifest.version
      size = 64
      columns = $columns
      layerOrder = $manifest.layerOrder
      categories = $categories
    } | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $project 'shared/avatar-sprites.json') -Encoding utf8NoBOM
  } finally { $atlas.Dispose() }
} finally { $zip.Dispose() }
