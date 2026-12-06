; Instalator Symulatora e-recepty (Inno Setup 6, https://jrsoftware.org/isinfo.php – bezpłatny).
; Najpierw zbuduj jeden plik exe:  dotnet publish SymulatorERecepty\SymulatorERecepty.csproj -p:PublishProfile=JedenPlik
; potem otwórz ten plik w Inno Setup i wybierz Build → Compile (Ctrl+F9).
; Wynik: instalator\wynik\SymulatorERecepty-{wersja}-instalator.exe
; Domyślnie instalacja bez uprawnień administratora (folder użytkownika), skrót w menu Start i opcjonalnie na pulpicie.
; Pracownie uczelni (dział IT): instalacja dla wszystkich użytkowników i bez pytań:
;   SymulatorERecepty-{wersja}-instalator.exe /ALLUSERS /VERYSILENT /SUPPRESSMSGBOXES /NORESTART
; Jeśli obok instalatora leży plik licencja.lic (licencja pracowni), zostanie skopiowany do folderu programu.

#define Nazwa "Symulator e-recepty"
#define Wersja "0.9"
#define Exe "SymulatorERecepty.exe"

[Setup]
AppId={{8EF2F435-DA08-4801-8905-5460C7C4F23D}
AppName={#Nazwa}
AppVersion={#Wersja}
AppVerName={#Nazwa} {#Wersja}
AppPublisher=TomMacMed
AppCopyright=© Tomasz Macioch
DefaultDirName={autopf}\{#Nazwa}
DefaultGroupName={#Nazwa}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=commandline dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=wynik
OutputBaseFilename=SymulatorERecepty-{#Wersja}-instalator
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
UninstallDisplayIcon={app}\{#Exe}
UninstallDisplayName={#Nazwa}
MinVersion=10.0

[Languages]
Name: "polish"; MessagesFile: "compiler:Languages\Polish.isl"

[Tasks]
Name: "pulpit"; Description: "Utwórz skrót na pulpicie"; GroupDescription: "Skróty:"

[Files]
Source: "..\SymulatorERecepty\bin\Publikacja\jeden-plik\{#Exe}"; DestDir: "{app}"; Flags: ignoreversion
; licencja pracowni położona obok instalatora (opcjonalnie)
Source: "{src}\licencja.lic"; DestDir: "{app}"; Flags: external skipifsourcedoesntexist ignoreversion

[Icons]
Name: "{autoprograms}\{#Nazwa}"; Filename: "{app}\{#Exe}"
Name: "{autodesktop}\{#Nazwa}"; Filename: "{app}\{#Exe}"; Tasks: pulpit

[Run]
Filename: "{app}\{#Exe}"; Description: "Uruchom {#Nazwa}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
; dane pobrane przez program (baza leków, pacjenci, profil WebView2)
Type: filesandordirs; Name: "{localappdata}\SymulatorERecepty"
