$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.DataWriter,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrResult,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
[Windows.Globalization.Language,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
$taskMethod=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {$_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation' + [char]96 + '1'} | Select-Object -First 1
function Wait-AsyncResult($op, $type){
  $task=$taskMethod.MakeGenericMethod($type).Invoke($null,@($op))
  return $task.GetAwaiter().GetResult()
}
$engines=@()
foreach ($language in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages){
 if($language.LanguageTag -match '^(zh|en)') {$engines+=[Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($language)}
}
while (($inputLine=[Console]::ReadLine()) -ne $null){
 try{
  if(!$engines.Count){throw 'Install Windows Chinese or English OCR'}
  $stream=[Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
  $writer=[Windows.Storage.Streams.DataWriter]::new($stream)
  $writer.WriteBytes([Convert]::FromBase64String($inputLine))
  Wait-AsyncResult ($writer.StoreAsync()) ([uint32]) | Out-Null
  $writer.DetachStream() | Out-Null
  $writer.Dispose()
  $stream.Seek(0)
  $decoder=Wait-AsyncResult ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bmp=Wait-AsyncResult ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $lines=@()
  foreach ($engine in $engines) {
    $ocrResult=Wait-AsyncResult ($engine.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
    $lines+=@($ocrResult.Lines | ForEach-Object {$_.Text})
  }
  $bmp.Dispose()
  $stream.Dispose()
  [Console]::WriteLine([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(($lines -join [Environment]::NewLine))))
 } catch { [Console]::WriteLine('ERROR') }
 finally {
  $inputLine=$null
  $ocrResult=$null
  $lines=$null
  $stream=$null
  $bmp=$null
  $decoder=$null
  $writer=$null
  [Console]::Out.Flush()
 }
}
