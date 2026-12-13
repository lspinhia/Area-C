@echo off
rem Instalador das Actividades Formativas e Cientificas (Medicina Interna, Area C).
rem Corre o script Instalar.ps1 (texto simples, pode ser aberto no Bloco de Notas).
if not exist "%~dp0Instalar.ps1" (
  echo Falta o ficheiro Instalar.ps1. Extraia primeiro TODO o ficheiro ZIP e volte a executar.
  pause
  exit /b 1
)
chcp 65001 >nul
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Instalar.ps1"
pause
