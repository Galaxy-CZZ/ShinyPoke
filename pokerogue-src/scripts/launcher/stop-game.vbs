' shinypoke - stop the local server
' Kills whatever is listening on port 8000.

Option Explicit

Dim sh, port, ps, rc

Set sh = CreateObject("WScript.Shell")
port = 8000

' Let PowerShell do the work; its one-liner is far more reliable than
' parsing netstat output by hand inside VBScript.
ps = "powershell -NoProfile -ExecutionPolicy Bypass -Command " & _
     """$p = Get-NetTCPConnection -LocalPort " & port & " -State Listen -ErrorAction SilentlyContinue; " & _
     "if ($p) { $p | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }; exit 0 } else { exit 1 }"""

rc = sh.Run(ps, 0, True)

If rc = 0 Then
  MsgBox "Stopped the server on port " & port & ".", 64, "shinypoke"
Else
  MsgBox "Nothing is listening on port " & port & ".", 64, "shinypoke"
End If
