Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000,[System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,[System.Speech.AudioFormat.AudioChannel]::Mono)
$i=0
Get-Content -Encoding utf8 "$PSScriptRoot/cases.json" -Raw | ConvertFrom-Json | ForEach-Object {
 $i++
 $s.SelectVoice(@('Microsoft Huihui Desktop','Microsoft Kangkang','Microsoft Yaoyao')[($i-1)%3])
 $s.Rate=0
 $s.SetOutputToWaveFile("$PSScriptRoot/$i.wav",$fmt)
 $s.Speak($_[0])
 $s.SetOutputToNull()
}
$s.Dispose()