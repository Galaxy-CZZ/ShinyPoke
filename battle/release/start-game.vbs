' shinypoke launcher - runs with no console window
' Double-click to start the game. Use "stop-game.vbs" to shut the server down.
'
' If port 8000 is already taken by a leftover game server, this closes it
' automatically and starts a fresh one. Anything else on that port is left alone.

Option Explicit

Dim sh, fso, base, cmd, port, i, url, probe, killPs, killed

Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
base = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = base

port = 8000

' Probe: exits 0 when something is already listening on the port.
probe = "cmd /c netstat -ano -p TCP | findstr LISTENING | findstr :" & port & " >nul 2>&1"

' ---- if the port is taken, try to close only our own leftover server ----
If sh.Run(probe, 0, True) = 0 Then
  ' Kill whichever process listens on the port, but only if it is a python /
  ' node / powershell process - that keeps unrelated software safe.
  killPs = "powershell -NoProfile -ExecutionPolicy Bypass -Command " & _
           """$p = Get-NetTCPConnection -LocalPort " & port & " -State Listen -ErrorAction SilentlyContinue; " & _
           "if ($p) { " & _
           "  $proc = Get-Process -Id $p[0].OwningProcess -ErrorAction SilentlyContinue; " & _
           "  if ($proc -and ($proc.ProcessName -match 'python|node|powershell|pwsh')) { " & _
           "    $p | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }; " & _
           "    exit 0 " & _
           "  } " & _
           "}; exit 1"""

  killed = (sh.Run(killPs, 0, True) = 0)

  If killed Then
    ' Give the OS a moment to release the socket.
    WScript.Sleep 1200
  End If

  ' Still occupied? Then it is something we should not touch.
  If sh.Run(probe, 0, True) = 0 Then
    MsgBox "Port " & port & " is in use by something other than the game." & vbCrLf & vbCrLf & _
           "This launcher always uses port " & port & " on purpose:" & vbCrLf & _
           "your save lives in the browser, keyed by address." & vbCrLf & _
           "A different port would look like a brand new game." & vbCrLf & vbCrLf & _
           "Close that program and try again." & vbCrLf & vbCrLf & _
           "To see what holds it:" & vbCrLf & _
           "  netstat -ano ^| findstr :" & port, _
           48, "shinypoke"
    WScript.Quit 1
  End If
End If

' ---- pick a runtime ----
cmd = ""

If sh.Run("cmd /c py -3 --version >nul 2>&1", 0, True) = 0 Then
  cmd = "py -3 -m http.server " & port & " --bind 127.0.0.1"
ElseIf sh.Run("cmd /c python --version >nul 2>&1", 0, True) = 0 Then
  cmd = "python -m http.server " & port & " --bind 127.0.0.1"
ElseIf sh.Run("cmd /c node --version >nul 2>&1", 0, True) = 0 Then
  cmd = "node server.js " & port
Else
  cmd = "powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1 -Port " & port
End If

' ---- start the server hidden (window style 0 = no window) ----
sh.Run "cmd /c " & cmd, 0, False

' ---- wait for the port to answer, up to 30s ----
url = "http://localhost:" & port & "/"
For i = 1 To 30
  WScript.Sleep 1000
  If sh.Run(probe, 0, True) = 0 Then
    sh.Run url, 1, False
    WScript.Quit 0
  End If
Next

MsgBox "The server did not start within 30 seconds." & vbCrLf & vbCrLf & _
       "Try opening " & url & " manually.", 48, "shinypoke"
WScript.Quit 1
