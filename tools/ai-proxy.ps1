# Optional local AI proxy for My Assistant.
# Keeps the provider key out of browser requests by forwarding from this machine.
# Usage:
#   $env:MY_ASSISTANT_AI_ENDPOINT = "https://api.example.com/v1/chat/completions"
#   $env:MY_ASSISTANT_AI_KEY = "your-key"
#   powershell -File .\tools\ai-proxy.ps1
# Then set Settings proxy URL to http://127.0.0.1:8787/v1/chat

$ErrorActionPreference = "Stop"
$endpoint = $env:MY_ASSISTANT_AI_ENDPOINT
$key = $env:MY_ASSISTANT_AI_KEY
if (-not $endpoint) { throw "Set MY_ASSISTANT_AI_ENDPOINT before starting the proxy." }

$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://127.0.0.1:8787/")
$listener.Start()
Write-Host "My Assistant AI proxy listening on http://127.0.0.1:8787/v1/chat"

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $req = $ctx.Request
  $res = $ctx.Response
  $origin = [string]$req.Headers["Origin"]
  if ($origin -eq "http://127.0.0.1:8765" -or $origin -eq "http://localhost:8765") {
    $res.Headers.Add("Access-Control-Allow-Origin", $origin)
  }
  $res.Headers.Add("Access-Control-Allow-Headers", "Content-Type")
  $res.Headers.Add("Access-Control-Allow-Methods", "POST, OPTIONS")
  try {
    if ($req.HttpMethod -eq "OPTIONS") {
      $res.StatusCode = 204
      $res.Close()
      continue
    }
    if ($req.HttpMethod -ne "POST" -or $req.Url.AbsolutePath -ne "/v1/chat") {
      $res.StatusCode = 404
      $bytes = [Text.Encoding]::UTF8.GetBytes('{"error":"Not found"}')
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
      $res.Close()
      continue
    }
    $reader = New-Object IO.StreamReader($req.InputStream, $req.ContentEncoding)
    $body = $reader.ReadToEnd()
    $headers = @{ "Content-Type" = "application/json" }
    if ($key) { $headers.Authorization = "Bearer $key" }
    $upstream = Invoke-WebRequest -Uri $endpoint -Method POST -Headers $headers -Body $body -UseBasicParsing
    $out = [Text.Encoding]::UTF8.GetBytes($upstream.Content)
    $res.StatusCode = [int]$upstream.StatusCode
    $res.ContentType = "application/json"
    $res.OutputStream.Write($out, 0, $out.Length)
  } catch {
    $res.StatusCode = 502
    $msg = $_.Exception.Message.Replace('"', "'")
    $bytes = [Text.Encoding]::UTF8.GetBytes("{`"error`":`"$msg`"}")
    $res.ContentType = "application/json"
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
  } finally {
    $res.Close()
  }
}
