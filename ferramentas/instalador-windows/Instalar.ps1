# Instala as Actividades Formativas e Científicas (Medicina Interna, Área C) neste computador:
#  - copia a aplicação para %LOCALAPPDATA%\Actividades Área C
#  - cria atalhos com o ícone no Ambiente de trabalho e no menu Iniciar
#  - cria o desinstalador na pasta de instalação
# Não precisa de direitos de administrador. Não altera mais nada no sistema.
$ErrorActionPreference = 'Stop'
$origem   = $PSScriptRoot
$nome     = 'Actividades Área C'
$destino  = Join-Path $env:LOCALAPPDATA $nome
$antigo   = 'C:\Apps\' + $nome
$html     = 'Actividades-Formativas-e-Cientificas.html'
$icone    = 'icone.ico'

function Dizer($t) { Write-Host $t }

try {
    Dizer ''
    Dizer 'Actividades Formativas e Científicas - Medicina Interna, Área C'
    Dizer '-----------------------------------------------------------------'
    foreach ($f in @($html, $icone)) {
        if (-not (Test-Path -LiteralPath (Join-Path $origem $f))) { throw "Falta o ficheiro '$f' ao lado deste instalador. Extraia primeiro todo o ZIP." }
    }

    $jaExiste = Test-Path -LiteralPath $destino
    if ($jaExiste) { Dizer 'Já existe uma instalação: vai ser actualizada.' }
    if (Test-Path -LiteralPath $antigo) {
        Dizer ('Nota: foi encontrada uma instalação anterior em ' + $antigo + '. Pode removê-la executando o Desinstalar.bat dessa pasta.')
    }
    Dizer ("A copiar para: " + $destino)
    New-Item -ItemType Directory -Force -Path $destino | Out-Null
    Copy-Item -LiteralPath (Join-Path $origem $html)   -Destination (Join-Path $destino $html)   -Force
    Copy-Item -LiteralPath (Join-Path $origem $icone)  -Destination (Join-Path $destino $icone)  -Force

    $caminhoHtml  = Join-Path $destino $html
    $caminhoIcone = Join-Path $destino $icone
    $enderecoHtml = ([System.Uri]$caminhoHtml).AbsoluteUri

    # Janela de aplicação (sem separadores) no Edge ou no Chrome; se não houver, abre no navegador predefinido
    $navegador = $null
    $candidatos = @(
        @($env:ProgramFiles, 'Microsoft\Edge\Application\msedge.exe'),
        @(${env:ProgramFiles(x86)}, 'Microsoft\Edge\Application\msedge.exe'),
        @($env:ProgramFiles, 'Google\Chrome\Application\chrome.exe'),
        @(${env:ProgramFiles(x86)}, 'Google\Chrome\Application\chrome.exe'),
        @($env:LOCALAPPDATA, 'Google\Chrome\Application\chrome.exe')
    )
    foreach ($c in $candidatos) {
        if ($c[0]) {
            $p = Join-Path $c[0] $c[1]
            if (Test-Path -LiteralPath $p) { $navegador = $p; break }
        }
    }

    $shell = New-Object -ComObject WScript.Shell
    function Criar-Atalho($pasta) {
        $ficheiro = Join-Path $pasta ($nome + '.lnk')
        $a = $shell.CreateShortcut($ficheiro)
        if ($navegador) {
            $a.TargetPath = $navegador
            $a.Arguments  = '--app="' + $enderecoHtml + '"'
        } else {
            $a.TargetPath = $caminhoHtml
        }
        $a.WorkingDirectory = $destino
        $a.IconLocation     = $caminhoIcone + ',0'
        $a.Description      = 'Actividades Formativas e Científicas - Medicina Interna, Área C'
        $a.Save()
        return $ficheiro
    }
    $ambiente = [Environment]::GetFolderPath('Desktop')
    $iniciar  = [Environment]::GetFolderPath('Programs')
    $l1 = Criar-Atalho $ambiente
    $l2 = Criar-Atalho $iniciar
    Dizer ('Atalho criado: ' + $l1)
    Dizer ('Atalho criado: ' + $l2)

    # Desinstalador (texto simples; também pode ser aberto no Bloco de Notas)
    $des = @'
@echo off
echo Vai remover as Actividades Area C deste computador.
set /p R=Continuar? (S/N): 
if /i not "%R%"=="S" exit /b 0
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$n='Actividades '+[char]0xC1+'rea C'; foreach($p in @([Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs'))){ Remove-Item -LiteralPath (Join-Path $p ($n+'.lnk')) -Force -ErrorAction SilentlyContinue }"
cd /d "%TEMP%"
start "" /b cmd /c "ping -n 3 127.0.0.1 >nul & rmdir /s /q "%~dp0""
echo Removido.
'@
    [System.IO.File]::WriteAllText((Join-Path $destino 'Desinstalar.bat'), ($des -replace "`r?`n", "`r`n"), (New-Object System.Text.UTF8Encoding($false)))

    Dizer ''
    Dizer 'Instalação concluída.'
    Dizer ('Para desinstalar, execute Desinstalar.bat em ' + $destino)
    Dizer ''
    $r = Read-Host 'Abrir agora a aplicação? (S/N)'
    if ($r -match '^[sS]') {
        if ($navegador) { Start-Process -FilePath $navegador -ArgumentList ('--app="' + $enderecoHtml + '"') }
        else { Start-Process -FilePath $caminhoHtml }
    }
} catch {
    Write-Host ''
    Write-Host ('Não foi possível concluir a instalação: ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
}
