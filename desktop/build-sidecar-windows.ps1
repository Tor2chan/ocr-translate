# Build the MangaOCR sidecar for Windows (run this ON a Windows machine).
#
# Requires:
#   - Python 3.12 (64-bit) available as `python`
#   - The manga-ocr repo at ../src/app/services/manga-ocr and the model
#     files in ./sidecar-model (copied from the HuggingFace cache)
#
# Output: ./sidecar/win/manga-ocr-service/manga-ocr-service.exe
# After it succeeds, run:  npx electron-builder --win nsis

$ErrorActionPreference = "Stop"

$DesktopDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoDir = Resolve-Path (Join-Path $DesktopDir "..\src\app\services\manga-ocr")
$ModelDir = Resolve-Path (Join-Path $DesktopDir "sidecar-model")
$VenvDir = Join-Path $DesktopDir ".venv-sidecar"
$OutDir = Join-Path $DesktopDir "sidecar\win"
$Pip = Join-Path $VenvDir "Scripts\pip.exe"
$PyInstaller = Join-Path $VenvDir "Scripts\pyinstaller.exe"

if (-not (Test-Path $VenvDir)) {
  python -m venv $VenvDir
}

& $Pip install --upgrade pip
& $Pip install torch --index-url https://download.pytorch.org/whl/cpu
& $Pip install -e $RepoDir fastapi "uvicorn[standard]" python-multipart pyinstaller

Push-Location $RepoDir
try {
  & $PyInstaller --noconfirm --clean `
    --name manga-ocr-service --onedir `
    --collect-all manga_ocr --collect-all transformers --collect-all unidic_lite --collect-all fugashi --collect-all kernels `
    --hidden-import uvicorn.logging --hidden-import uvicorn.loops.auto `
    --hidden-import uvicorn.protocols.http.auto --hidden-import uvicorn.protocols.websockets.auto `
    --hidden-import uvicorn.lifespan.on `
    --add-data "$ModelDir;model" `
    --distpath $OutDir `
    --workpath "$env:TEMP\manga-ocr-pyi" `
    --specpath "$env:TEMP\manga-ocr-spec" `
    manga_ocr_service.py
} finally {
  Pop-Location
}

Write-Host ""
Write-Host "Sidecar built at: $OutDir\manga-ocr-service"
Write-Host "Next: npx electron-builder --win nsis"
