param([string]$Mode="mic",[int]$Sample=0)
$ErrorActionPreference="Stop"
Add-Type -AssemblyName System.Speech
$commands=[string[]]@("查看排班","我的班次","学习培训","开始上岗","暂停工作","继续工作","结束上岗","查看结算","打开大字","关闭大字","朗读页面","自动排班")
$engine=New-Object System.Speech.Recognition.SpeechRecognitionEngine -ArgumentList ([Globalization.CultureInfo]::GetCultureInfo("zh-CN"))
$choices=New-Object System.Speech.Recognition.Choices
$choices.Add($commands)
$grammar=New-Object System.Speech.Recognition.GrammarBuilder
$grammar.Culture=$engine.RecognizerInfo.Culture
$grammar.Append($choices)
$engine.LoadGrammar((New-Object System.Speech.Recognition.Grammar -ArgumentList $grammar))
if ($Mode -eq "test"){
    $stream=New-Object System.IO.MemoryStream
    $synth=New-Object System.Speech.Synthesis.SpeechSynthesizer
    $synth.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::Female,[System.Speech.Synthesis.VoiceAge]::Adult,0,[Globalization.CultureInfo]::GetCultureInfo("zh-CN"))
    $synth.SetOutputToWaveStream($stream)
    $synth.Speak($commands[$Sample])
    $synth.SetOutputToNull()
    $stream.Position=0
    $engine.SetInputToWaveStream($stream)
} else {
    $engine.SetInputToDefaultAudioDevice()
}
[Console]::WriteLine("READY")
[Console]::Out.Flush()
$result=$engine.Recognize([TimeSpan]::FromSeconds(6))
if ($result -and $result.Confidence -ge 0.55){Write-Output ([array]::IndexOf($commands,$result.Text))}else{Write-Output -1}
$engine.Dispose()
