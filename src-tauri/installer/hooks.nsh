!macro NSIS_HOOK_PREINSTALL
  ; Hentikan proses OmniBlock dan layanan yang sedang berjalan sebelum pembaruan
  nsExec::ExecToLog 'taskkill /F /IM omniblock.exe /T'
  nsExec::ExecToLog 'sc stop OmniBlockService'
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Siapkan direktori data lokal dan log rotasi
  CreateDirectory "$LOCALAPPDATA\OmniBlock"
  CreateDirectory "$LOCALAPPDATA\OmniBlock\logs"
  CreateDirectory "$LOCALAPPDATA\OmniBlock\diagnostics"
  CreateDirectory "$LOCALAPPDATA\OmniBlock\exports"

  ; Buat CA unik per-perangkat (DPAPI) dan pasang ke Windows User Root Store via CryptoAPI
  nsExec::ExecToLog '"$INSTDIR\omniblock.exe" --install-ca'
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ; 1. Hentikan proses utama dan layanan Windows OmniBlockService
  nsExec::ExecToLog 'taskkill /F /IM omniblock.exe /T'
  nsExec::ExecToLog 'sc stop OmniBlockService'
  nsExec::ExecToLog 'sc delete OmniBlockService'

  ; 2. Pulihkan proxy sistem & AutoConfigURL WinINet bila masih mengarah ke loopback OmniBlock
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Internet Settings" "ProxyOverride"
  StrCmp $0 "localhost;127.0.0.1;<local>" 0 +4
    WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Internet Settings" "ProxyEnable" 0
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Internet Settings" "ProxyServer"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Internet Settings" "ProxyOverride"
  ReadRegStr $1 HKCU "Software\Microsoft\Windows\CurrentVersion\Internet Settings" "AutoConfigURL"
  StrCpy $2 $1 17
  StrCmp $2 "http://127.0.0.1:" 0 +2
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Internet Settings" "AutoConfigURL"

  ; 3. Cabut sertifikat Root CA lokal OmniBlock dari store pengguna via Win32 CryptoAPI
  nsExec::ExecToLog '"$INSTDIR\omniblock.exe" --uninstall-ca'

  ; 4. Bersihkan penanda aktif & snapshot safety agar tidak tersisa
  Delete "$LOCALAPPDATA\OmniBlock\active.lock"
  Delete "$LOCALAPPDATA\OmniBlock\safety-snapshot.json"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Bersihkan direktori cache/log sementara bila kosong
  RMDir "$LOCALAPPDATA\OmniBlock\logs"
  RMDir "$LOCALAPPDATA\OmniBlock\diagnostics"
  RMDir "$LOCALAPPDATA\OmniBlock\exports"
  RMDir "$LOCALAPPDATA\OmniBlock\filter-cache"
  RMDir "$LOCALAPPDATA\OmniBlock"
!macroend
