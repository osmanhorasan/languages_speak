# Languages Speak — Windows Kurulum

## Hızlı kurulum (PowerShell)

Proje kökünden **Yönetici olarak** (VB-Cable için önerilir):

```powershell
npm run installer:run
```

Script sırasıyla:

1. **Taşınabilir Node.js LTS** indirir (`runtime/node`) — kullanıcının PC'sinde Node/npm olması gerekmez
2. VB-Audio Virtual Cable kurulumu (isteğe bağlı)
3. `npm install` + `npm run build`
4. Masaüstü kısayolu
5. Uygulamayı `http://localhost:3001` adresinde açar

Masaüstü kısayolu `runtime/node/node.exe` kullanır; sistem PATH'inde Node aranmaz.

## VB-Cable ayrı kurulum

```powershell
powershell -ExecutionPolicy Bypass -File installer\scripts\Install-VBCable.ps1
```

Kurulumdan sonra **bilgisayarı yeniden başlatın**.

## .exe installer (Inno Setup)

1. [Inno Setup 6](https://jrsoftware.org/isinfo.php) kurun
2. Staging oluşturun:

```powershell
npm run installer:stage
```

3. Derleyin:

```powershell
ISCC installer\LanguagesSpeak.iss
```

Çıktı: `release\LanguagesSpeak-Setup.exe`

## Başlatma

Masaüstü kısayolu veya:

```powershell
powershell -File installer\scripts\Launch-LanguagesSpeak.ps1
```

Production modu — arayüz + API tek portta (`3001`).
