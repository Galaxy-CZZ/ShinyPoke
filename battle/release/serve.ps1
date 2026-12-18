#Requires -Version 5.1
<#
    shinypoke 的纯 PowerShell 静态服务器。

    给没装 Python / Node 的机器用 —— Windows 10/11 自带 PowerShell，
    这个脚本不依赖任何外部运行时。

    用法: powershell -ExecutionPolicy Bypass -File serve.ps1 -Port 8080
#>

param(
    [int]$Port = 8080
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$mime = @{
    ".html"          = "text/html; charset=utf-8"
    ".js"            = "text/javascript; charset=utf-8"
    ".mjs"           = "text/javascript; charset=utf-8"
    ".css"           = "text/css; charset=utf-8"
    ".json"          = "application/json; charset=utf-8"
    ".webmanifest"   = "application/manifest+json; charset=utf-8"
    ".png"           = "image/png"
    ".jpg"           = "image/jpeg"
    ".jpeg"          = "image/jpeg"
    ".gif"           = "image/gif"
    ".webp"          = "image/webp"
    ".svg"           = "image/svg+xml"
    ".ico"           = "image/x-icon"
    ".mp3"           = "audio/mpeg"
    ".ogg"           = "audio/ogg"
    ".m4a"           = "audio/mp4"
    ".wav"           = "audio/wav"
    ".mp4"           = "video/mp4"
    ".ttf"           = "font/ttf"
    ".otf"           = "font/otf"
    ".woff"          = "font/woff"
    ".woff2"         = "font/woff2"
    ".wasm"          = "application/wasm"
    ".txt"           = "text/plain; charset=utf-8"
}

function Write-Log([string]$msg) {
    Write-Host $msg
}

# 绑定 localhost —— Windows 对 localhost 前缀不要求管理员
$listener = New-Object System.Net.HttpListener
$prefix = "http://localhost:$Port/"
$listener.Prefixes.Add($prefix)

try {
    $listener.Start()
} catch {
    Write-Host "[x] 无法在 $prefix 启动服务"
    Write-Host "    $($_.Exception.Message)"
    exit 1
}

Write-Log "shinypoke serving $root"
Write-Log "http://localhost:$Port/"
Write-Log ""
Write-Log "（关闭此窗口即停止游戏）"

$rootFull = (Resolve-Path $root).Path.TrimEnd('\')

while ($listener.IsListening) {
    try {
        $ctx = $listener.GetContext()
    } catch {
        break
    }

    $req = $ctx.Request
    $res = $ctx.Response

    try {
        $path = [System.Uri]::UnescapeDataString($req.Url.AbsolutePath)
        if ($path -eq "/" -or $path.EndsWith("/")) {
            $path += "index.html"
        }

        # 拼绝对路径并确认没跑出站点根目录
        $rel  = $path.TrimStart("/").Replace("/", "\")
        $full = Join-Path $rootFull $rel

        $resolved = $null
        try { $resolved = (Resolve-Path -LiteralPath $full -ErrorAction Stop).Path } catch { }

        if (-not $resolved -or -not $resolved.StartsWith($rootFull, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $resolved -PathType Leaf)) {
            $res.StatusCode = 404
            $bytes = [System.Text.Encoding]::UTF8.GetBytes("404 not found")
            $res.ContentType = "text/plain; charset=utf-8"
            $res.ContentLength64 = $bytes.Length
            $res.OutputStream.Write($bytes, 0, $bytes.Length)
            $res.OutputStream.Close()
            continue
        }

        $ext = [System.IO.Path]::GetExtension($resolved).ToLower()
        $ct  = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { "application/octet-stream" }

        $bytes = [System.IO.File]::ReadAllBytes($resolved)
        $res.StatusCode = 200
        $res.ContentType = $ct
        $res.Headers["Cache-Control"] = "no-cache"
        $res.ContentLength64 = $bytes.Length
        $res.OutputStream.Write($bytes, 0, $bytes.Length)
        $res.OutputStream.Close()
    } catch {
        Write-Host "[!] $($req.Url.AbsolutePath): $($_.Exception.Message)"
        try {
            $res.StatusCode = 500
            $msg = [System.Text.Encoding]::UTF8.GetBytes("500 " + $_.Exception.Message)
            $res.ContentLength64 = $msg.Length
            $res.OutputStream.Write($msg, 0, $msg.Length)
            $res.OutputStream.Close()
        } catch { }
    }
}

try { $listener.Stop(); $listener.Close() } catch { }
