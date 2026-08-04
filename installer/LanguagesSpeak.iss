; Languages Speak — Windows installer (Inno Setup 6)
; Derleme: ISCC installer\LanguagesSpeak.iss
; Önce: npm run installer:stage

#define AppName "Languages Speak"
#define AppVersion "1.0.0"
#define AppPublisher "Languages Speak"
#define AppURL "http://localhost:3001"

[Setup]
AppId={{A1B2C3D4-E5F6-7890-ABCD-EF1234567890}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#AppPublisher}
DefaultDirName={autopf}\Languages Speak
DefaultGroupName={#AppName}
OutputDir=..\release
OutputBaseFilename=LanguagesSpeak-Setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
ArchitecturesInstallIn64BitMode=x64

[Languages]
Name: "turkish"; MessagesFile: "compiler:Languages\Turkish.isl"

[Tasks]
Name: "desktopicon"; Description: "Masaüstü kısayolu"; GroupDescription: "Ek:"; Flags: checkedonce
Name: "installvbcable"; Description: "VB-Audio Virtual Cable kur (yoksa)"; GroupDescription: "Ses:"; Flags: checkedonce

[Files]
Source: "..\dist-installer\app\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#AppName}"; Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\installer\scripts\Launch-LanguagesSpeak.ps1"""; WorkingDir: "{app}"
Name: "{autodesktop}\{#AppName}"; Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\installer\scripts\Launch-LanguagesSpeak.ps1"""; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\installer\scripts\Install-VBCable.ps1"""; StatusMsg: "VB-Cable kuruluyor…"; Flags: runhidden waituntilterminated; Tasks: installvbcable; Check: not IsVBCableInstalled
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\installer\scripts\Launch-LanguagesSpeak.ps1"""; Description: "Languages Speak'i başlat"; Flags: postinstall nowait skipifsilent

[Code]
function IsVBCableInstalled: Boolean;
var
  ResultCode: Integer;
begin
  if Exec(ExpandConstant('{app}\installer\scripts\Test-VBCable.ps1'), '', '', SW_HIDE, ewWaitUntilTerminated, ResultCode) then
    Result := (ResultCode = 0)
  else
    Result := False;
end;

[Messages]
WelcomeLabel2=Languages Speak, WhatsApp/Zoom/Meet için canlı ses çevirisi sağlar.%n%nKurulum VB-Cable ve yerel Whisper modellerini içerir. İlk açılışta tarayıcıda kurulum sihirbazını tamamlayın.
