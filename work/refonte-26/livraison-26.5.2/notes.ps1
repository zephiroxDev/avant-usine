# Ajoute les notes publiques 26.5.2 aux historiques (site, Windows, Android). Textes lus dans points.txt (UTF-8).
$root = 'C:\Users\User\Desktop\Avant-l-usine\depot'
$utf8 = New-Object Text.UTF8Encoding $false
$dir = Join-Path $root 'work\refonte-26\livraison-26.5.2'
$title = 'Ton année en vidéo.'
$date = [IO.File]::ReadAllText((Join-Path $dir 'date.txt'), $utf8).Trim()
$dot = [string][char]0x00B7
$pts = @([IO.File]::ReadAllLines((Join-Path $dir 'points.txt'), $utf8) | Where-Object { $_.Trim() })
if ($pts.Count -lt 3) { throw 'points.txt vide' }
$json = ($pts | ForEach-Object { '"' + $_.Replace('"', '\"') + '"' }) -join ', '
function Entry($label) { return '["' + $label + '", "' + $date + '", "' + $title + '", [' + $json + ']], ' }
$labels = @{ 'web-pc' = '26.5.2'; 'web-mobile' = '26.5.2'; 'desktop-pc' = "26.5.2 $dot Windows 0.16.2"; 'android' = "26.5.2 $dot Android 0.9.2" }
foreach ($f in @("$root\histories-17v01.js", "$root\work\experience-integration\histories-17v01.js")) {
  $s = [IO.File]::ReadAllText($f, $utf8)
  if ($s.Contains('"26.5.2"')) { "deja: $f"; continue }
  foreach ($k in $labels.Keys) {
    $needle = '"' + $k + '": ['
    $i = $s.IndexOf($needle); if ($i -lt 0) { throw "absent $k" }
    $s = $s.Insert($i + $needle.Length, (Entry $labels[$k]))
  }
  [IO.File]::WriteAllText($f, $s, $utf8); "ok: $f"
}
$body = ($pts | ForEach-Object { "- $_" }) -join "`n"
$dash = [string][char]0x2014
[IO.File]::WriteAllText("$root\work\desktop-app\NOTES-26.5.2.md", "# 26.5.2 $dot Windows 0.16.2 $dash $title`n`n$body`n", $utf8)
[IO.File]::WriteAllText("$root\work\android-app\NOTES-0.9.2.md", "# 26.5.2 $dot Android 0.9.2 $dash $title`n`n$body`n", $utf8)
foreach ($p in @(@("$root\work\desktop-app\patch-notes.json", "26.5.2 $dot Windows 0.16.2"), @("$root\work\android-app\patch-notes.json", "26.5.2 $dot Android 0.9.2"))) {
  $s = [IO.File]::ReadAllText($p[0], $utf8)
  if ($s.Contains('"26.5.2 ')) { continue }
  $items = ($pts | ForEach-Object { '      "' + $_.Replace('"', '\"') + '"' }) -join ",`n"
  $block = "[`n  [`n    `"$($p[1])`",`n    `"$date`",`n    `"$title`",`n    [`n$items`n    ]`n  ],"
  $s = $block + $s.Substring(1)
  [IO.File]::WriteAllText($p[0], $s, $utf8)
}
'notes ok'
