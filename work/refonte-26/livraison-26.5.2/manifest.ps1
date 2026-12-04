$f = 'C:\Users\User\Desktop\Avant-l-usine\depot\work\experience-integration\promo-manifest.json'
$utf8 = New-Object Text.UTF8Encoding $false
$s = [IO.File]::ReadAllText($f, $utf8)
if ($s.Contains('"26v52"')) { 'deja'; exit }
$entry = @"
    {
      "id": "26v52",
      "patch": "26.5.2",
      "image": "promo-26v52-public.png",
      "original": "promo-26v52-public.png",
      "video": "promo-26v52-public.mp4",
      "animation": "promo-26v52-public.mp4",
      "title": "Ton année en vidéo.",
      "platforms": [
        "web-pc",
        "web-mobile",
        "desktop-pc",
        "android"
      ],
      "filename": "26.5.2 image.png",
      "videoFilename": "26.5.2 video.mp4"
    },
"@
$i = $s.IndexOf('"images": [')
$j = $s.IndexOf("`n", $i) + 1
$s = $s.Insert($j, ($entry -replace "`r`n", "`n") + "`n")
[IO.File]::WriteAllText($f, $s, $utf8)
'ok'
