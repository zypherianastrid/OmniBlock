@echo off
setlocal EnableExtensions EnableDelayedExpansion

cd /d "%~dp0"
set "ROOT_DIR=%CD%"
set "RELEASE_DIR=%ROOT_DIR%\release"
set "LOG_FILE=%RELEASE_DIR%\build.log"
set "SKIP_CHECKS=0"
set "CLEAN_BUILD=0"

if /i "%~1"=="clean" set "CLEAN_BUILD=1"
if /i "%~1"=="--skip-checks" set "SKIP_CHECKS=1"
if /i "%~2"=="--skip-checks" set "SKIP_CHECKS=1"

if not exist "%RELEASE_DIR%" mkdir "%RELEASE_DIR%"

echo ======================================================== > "%LOG_FILE%"
echo OmniBlock Windows x64 Installer Build - %DATE% %TIME% >> "%LOG_FILE%"
echo ======================================================== >> "%LOG_FILE%"

if "%CLEAN_BUILD%"=="1" (
    echo [INFO] Membersihkan artifak build sebelumnya...
    echo [INFO] Cleaning previous build artifacts... >> "%LOG_FILE%"
    if exist "%ROOT_DIR%\dist" rmdir /s /q "%ROOT_DIR%\dist"
    if exist "%ROOT_DIR%\src-tauri\target" rmdir /s /q "%ROOT_DIR%\src-tauri\target"
    echo [OK] Pembersihan selesai.
    goto :done_ok
)

call :ensure_tool "node" "OpenJS.NodeJS.LTS" "Node.js LTS"
if errorlevel 1 goto :fail

call :ensure_pnpm
if errorlevel 1 goto :fail

call :ensure_rust
if errorlevel 1 goto :fail

call :ensure_msvc
if errorlevel 1 goto :fail

call :ensure_nsis
if errorlevel 1 goto :fail

echo [1/4] Memasang dependensi frontend...
call pnpm install --frozen-lockfile >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
    echo [WARN] Lockfile belum sinkron, menjalankan pnpm install...
    call pnpm install >> "%LOG_FILE%" 2>&1
    if errorlevel 1 (
        echo [ERROR] pnpm install gagal. Lihat %LOG_FILE%.
        goto :fail
    )
)

if "%SKIP_CHECKS%"=="0" (
    echo [2/4] Menjalankan typecheck, lint, dan unit test...
    call pnpm typecheck >> "%LOG_FILE%" 2>&1
    if errorlevel 1 (
        echo [ERROR] pnpm typecheck gagal. Lihat %LOG_FILE%.
        goto :fail
    )
    call pnpm lint >> "%LOG_FILE%" 2>&1
    if errorlevel 1 (
        echo [ERROR] pnpm lint gagal. Lihat %LOG_FILE%.
        goto :fail
    )
    call pnpm test >> "%LOG_FILE%" 2>&1
    if errorlevel 1 (
        echo [ERROR] pnpm test gagal. Lihat %LOG_FILE%.
        goto :fail
    )
    pushd "%ROOT_DIR%\src-tauri"
    call cargo fmt --check >> "%LOG_FILE%" 2>&1
    if errorlevel 1 (
        popd
        echo [ERROR] cargo fmt --check gagal. Lihat %LOG_FILE%.
        goto :fail
    )
    call cargo clippy -j 2 -- -D warnings >> "%LOG_FILE%" 2>&1
    if errorlevel 1 (
        popd
        echo [ERROR] cargo clippy gagal. Lihat %LOG_FILE%.
        goto :fail
    )
    call cargo test -j 2 >> "%LOG_FILE%" 2>&1
    set "CARGO_TEST_ERR=!ERRORLEVEL!"
    popd
    if not "!CARGO_TEST_ERR!"=="0" (
        echo [ERROR] cargo test gagal. Lihat %LOG_FILE%.
        goto :fail
    )
) else (
    echo [2/4] Melewati pemeriksaan kualitas --skip-checks...
)

if exist "%ROOT_DIR%\extension" (
    echo [INFO] Mengemas ekstensi browser ke src-tauri\resources\extension\...
    if not exist "%ROOT_DIR%\src-tauri\resources\extension" mkdir "%ROOT_DIR%\src-tauri\resources\extension"
    xcopy /e /i /y /q "%ROOT_DIR%\extension\*" "%ROOT_DIR%\src-tauri\resources\extension\" >> "%LOG_FILE%" 2>&1
)

echo [3/4] Membangun installer NSIS Windows x64...
if defined OMNIBLOCK_SIGN_CERT (
    echo [INFO] Code signing diaktifkan menggunakan OMNIBLOCK_SIGN_CERT. >> "%LOG_FILE%"
)
if defined TAURI_SIGNING_PRIVATE_KEY (
    echo [INFO] Updater signing diaktifkan menggunakan TAURI_SIGNING_PRIVATE_KEY. >> "%LOG_FILE%"
)

if exist "%ROOT_DIR%\src-tauri\target\x86_64-pc-windows-msvc\release\bundle\nsis\*_x64-setup.exe" (
    del /q "%ROOT_DIR%\src-tauri\target\x86_64-pc-windows-msvc\release\bundle\nsis\*_x64-setup.exe" >> "%LOG_FILE%" 2>&1
)

call pnpm tauri build --target x86_64-pc-windows-msvc --bundles nsis >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
    echo [ERROR] Tauri build gagal. Lihat %LOG_FILE%.
    goto :fail
)

echo [4/4] Menyalin installer ke folder release\...
set "FOUND_EXE="
for /f "delims=" %%F in ('dir /b /a-d /o-d "%ROOT_DIR%\src-tauri\target\x86_64-pc-windows-msvc\release\bundle\nsis\OmniBlock_*_x64-setup.exe" 2^>nul') do (
    if not defined FOUND_EXE (
        set "FOUND_EXE=%ROOT_DIR%\src-tauri\target\x86_64-pc-windows-msvc\release\bundle\nsis\%%F"
        set "EXE_NAME=%%F"
    )
)

if not defined FOUND_EXE (
    echo [ERROR] File installer *_x64-setup.exe tidak ditemukan.
    goto :fail
)

copy /y "%FOUND_EXE%" "%RELEASE_DIR%\%EXE_NAME%" >> "%LOG_FILE%" 2>&1
if errorlevel 1 (
    echo [ERROR] Gagal menyalin installer ke release\.
    goto :fail
)

if defined OMNIBLOCK_SIGN_CERT (
    where signtool >nul 2>&1
    if not errorlevel 1 (
        echo [INFO] Menandatangani installer dengan signtool...
        if defined OMNIBLOCK_SIGN_PASSWORD (
            signtool sign /f "%OMNIBLOCK_SIGN_CERT%" /p "%OMNIBLOCK_SIGN_PASSWORD%" /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 "%RELEASE_DIR%\%EXE_NAME%" >> "%LOG_FILE%" 2>&1
        ) else (
            signtool sign /f "%OMNIBLOCK_SIGN_CERT%" /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 "%RELEASE_DIR%\%EXE_NAME%" >> "%LOG_FILE%" 2>&1
        )
    ) else (
        echo [WARN] signtool tidak ditemukan di PATH; melewati penandatanganan. >> "%LOG_FILE%"
    )
)

echo.
echo [SUKSES] Installer siap di: %RELEASE_DIR%\%EXE_NAME%
for %%A in ("%RELEASE_DIR%\%EXE_NAME%") do echo Ukuran   : %%~zA byte
for /f "skip=1 tokens=1" %%H in ('certutil -hashfile "%RELEASE_DIR%\%EXE_NAME%" SHA256 ^| findstr /v "CertUtil"') do (
    echo SHA-256  : %%H
    echo SHA-256  : %%H >> "%LOG_FILE%"
    echo %%H *%EXE_NAME% > "%RELEASE_DIR%\%EXE_NAME%.sha256"
    goto :done_ok
)

:done_ok
echo.
pause
exit /b 0

:fail
echo.
echo [GAGAL] Build berhenti dengan kesalahan. Periksa %LOG_FILE%.
pause
exit /b 1

:ensure_tool
where %~1 >nul 2>&1
if not errorlevel 1 exit /b 0
echo [SETUP] %~3 tidak ditemukan. Memasang via winget...
winget install --id %~2 -e --accept-source-agreements --accept-package-agreements >> "%LOG_FILE%" 2>&1
where %~1 >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Gagal memasang %~3. Pasang manual lalu jalankan ulang build.bat.
    exit /b 1
)
exit /b 0

:ensure_pnpm
where pnpm >nul 2>&1
if not errorlevel 1 exit /b 0
echo [SETUP] Mengaktifkan pnpm melalui corepack...
call corepack enable >> "%LOG_FILE%" 2>&1
call corepack prepare pnpm@latest --activate >> "%LOG_FILE%" 2>&1
where pnpm >nul 2>&1
if errorlevel 1 (
    echo [ERROR] pnpm tidak tersedia.
    exit /b 1
)
exit /b 0

:ensure_rust
where rustc >nul 2>&1
if errorlevel 1 (
    echo [SETUP] Memasang Rust via winget...
    winget install --id Rustlang.Rustup -e --accept-source-agreements --accept-package-agreements >> "%LOG_FILE%" 2>&1
    set "PATH=%USERPROFILE%\.cargo\bin;%PATH%"
)
where rustup >nul 2>&1
if errorlevel 1 (
    echo [ERROR] rustup tidak ditemukan.
    exit /b 1
)
rustup target list --installed | findstr /i "x86_64-pc-windows-msvc" >nul 2>&1
if errorlevel 1 (
    echo [SETUP] Menambahkan target x86_64-pc-windows-msvc...
    rustup target add x86_64-pc-windows-msvc >> "%LOG_FILE%" 2>&1
)
exit /b 0

:ensure_msvc
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if exist "%VSWHERE%" (
    for /f "usebackq tokens=*" %%I in (`"%VSWHERE%" -latest -property installationPath`) do set "VS_PATH=%%I"
)
if defined VS_PATH exit /b 0
echo [SETUP] Visual Studio Build Tools tidak ditemukan. Memasang via winget...
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --accept-source-agreements --accept-package-agreements >> "%LOG_FILE%" 2>&1
exit /b 0

:ensure_nsis
if exist "%ProgramFiles(x86)%\NSIS\makensis.exe" exit /b 0
where makensis >nul 2>&1
if not errorlevel 1 exit /b 0
echo [SETUP] NSIS tidak ditemukan. Memasang via winget...
winget install --id NSIS.NSIS -e --accept-source-agreements --accept-package-agreements >> "%LOG_FILE%" 2>&1
exit /b 0
