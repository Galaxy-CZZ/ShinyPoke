' shinypoke - (re)create the ShinyPoke shortcut in this folder
' Run this after moving/unzipping the game somewhere else, so the shortcut
' points at the new location.

Option Explicit

Dim sh, fso, base, vbs, ico, lnk, link

Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

base = fso.GetParentFolderName(WScript.ScriptFullName)
vbs = fso.BuildPath(base, "start-game.vbs")
ico = fso.BuildPath(base, "shinypoke.ico")
lnk = fso.BuildPath(base, "ShinyPoke.lnk")

If Not fso.FileExists(vbs) Then
  MsgBox "start-game.vbs not found in:" & vbCrLf & base, 16, "shinypoke"
  WScript.Quit 1
End If

Set link = sh.CreateShortcut(lnk)
link.TargetPath = "wscript.exe"
link.Arguments = """" & vbs & """"
link.WorkingDirectory = base
link.Description = "ShinyPoke"
link.WindowStyle = 1

If fso.FileExists(ico) Then
  link.IconLocation = ico & ",0"
End If

link.Save

MsgBox "Shortcut created:" & vbCrLf & lnk, 64, "shinypoke"
