$f = 'C:\Users\User\Desktop\Avant-l-usine\depot\work\experience-integration\promo-manifest.json'
$utf8 = New-Object Text.UTF8Encoding $false
$s = [IO.File]::ReadAllText($f, $utf8)
if ($s.Contains('"26v30"')) { 'deja'; exit }
$entry = @"
    {
      "id": "26v30",
      "patch": "26.3",
      "image": "promo-26v30-public.png",
      "original": "promo-26v30-public.png",
      "video": "promo-26v30-public.mp4",
      "animation": "promo-26v30-public.mp4",
      "title": "Chacun sa couleur.",
      "platforms": [
        "web-pc",
        "web-mobile",
        "desktop-pc",
        "android"
      ],
      "filename": "26.3 image.png",
      "videoFilename": "26.3 video.mp4"
    },
"@
$i = $s.IndexOf('"images": [')
$j = $s.IndexOf("`n", $i) + 1
$s = $s.Insert($j, ($entry -replace "`r`n", "`n") + "`n")
[IO.File]::WriteAllText($f, $s, $utf8)
'ok'
