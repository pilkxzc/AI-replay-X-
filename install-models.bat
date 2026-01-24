@echo off
chcp 65001 >nul
title Ollama Manager for X AI Commenter Pro

:menu
cls
echo ============================================
echo   X AI Commenter Pro - Ollama Manager
echo   Version 3.5.0
echo ============================================
echo.
echo   [1] Start Ollama Server
echo   [2] Install ALL Models (Text + Vision)
echo   [3] Install Text Models Only
echo   [4] Install Vision Models Only
echo   [5] Show Installed Models
echo   [6] Check Ollama Status
echo   [0] Exit
echo.
echo ============================================
echo.

set /p choice="Select option [0-6]: "

if "%choice%"=="1" goto start_server
if "%choice%"=="2" goto install_all
if "%choice%"=="3" goto install_text
if "%choice%"=="4" goto install_vision
if "%choice%"=="5" goto show_models
if "%choice%"=="6" goto check_status
if "%choice%"=="0" goto end

echo [ERROR] Invalid option!
timeout /t 2 >nul
goto menu

:: ============================================
:: START SERVER
:: ============================================
:start_server
cls
echo ============================================
echo   Starting Ollama Server
echo ============================================
echo.

where ollama >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Ollama is not installed!
    echo Download from: https://ollama.ai/download
    echo.
    pause
    goto menu
)

curl -s http://127.0.0.1:11434/api/tags >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Ollama server is already running!
    echo.
    echo Server URL: http://127.0.0.1:11434
    echo.
) else (
    echo [INFO] Starting Ollama server...
    start "" ollama serve
    timeout /t 3 /nobreak >nul
    echo [OK] Ollama server started!
    echo.
    echo Server URL: http://127.0.0.1:11434
    echo.
)

pause
goto menu

:: ============================================
:: INSTALL ALL MODELS
:: ============================================
:install_all
cls
echo ============================================
echo   Installing ALL Models
echo ============================================
echo.

call :check_ollama
if %errorlevel% neq 0 goto menu

echo [1/5] Installing llama3.2 (text)...
ollama pull llama3.2
echo.

echo [2/5] Installing qwen2.5:0.5b (text, lightweight)...
ollama pull qwen2.5:0.5b
echo.

echo [3/5] Installing llava:7b (vision)...
ollama pull llava:7b
echo.

echo [4/5] Installing bakllava (vision)...
ollama pull bakllava
echo.

echo [5/5] Installing llava:13b (vision, high quality)...
ollama pull llava:13b
echo.

echo ============================================
echo [OK] All models installed!
echo ============================================
echo.
pause
goto menu

:: ============================================
:: INSTALL TEXT MODELS
:: ============================================
:install_text
cls
echo ============================================
echo   Installing Text Models
echo ============================================
echo.

call :check_ollama
if %errorlevel% neq 0 goto menu

echo [1/2] Installing llama3.2 (recommended)...
ollama pull llama3.2
echo.

echo [2/2] Installing qwen2.5:0.5b (lightweight)...
ollama pull qwen2.5:0.5b
echo.

echo ============================================
echo [OK] Text models installed!
echo ============================================
echo.
echo Available text models:
echo   - llama3.2      (balanced, recommended)
echo   - qwen2.5:0.5b  (fast, low memory)
echo.
pause
goto menu

:: ============================================
:: INSTALL VISION MODELS
:: ============================================
:install_vision
cls
echo ============================================
echo   Installing Vision Models
echo ============================================
echo.

call :check_ollama
if %errorlevel% neq 0 goto menu

echo [1/3] Installing llava:7b (recommended)...
ollama pull llava:7b
echo.

echo [2/3] Installing bakllava (alternative)...
ollama pull bakllava
echo.

echo [3/3] Installing llava:13b (high quality)...
ollama pull llava:13b
echo.

echo ============================================
echo [OK] Vision models installed!
echo ============================================
echo.
echo Available vision models:
echo   - llava:7b   (balanced, recommended)
echo   - bakllava   (good alternative)
echo   - llava:13b  (best quality, more RAM)
echo.
pause
goto menu

:: ============================================
:: SHOW MODELS
:: ============================================
:show_models
cls
echo ============================================
echo   Installed Ollama Models
echo ============================================
echo.

where ollama >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Ollama is not installed!
    pause
    goto menu
)

ollama list
echo.
echo ============================================
echo.
echo Plugin defaults:
echo   Text Model:   llama3.2
echo   Vision Model: llava:7b
echo.
pause
goto menu

:: ============================================
:: CHECK STATUS
:: ============================================
:check_status
cls
echo ============================================
echo   Ollama Status Check
echo ============================================
echo.

where ollama >nul 2>&1
if %errorlevel% neq 0 (
    echo [X] Ollama:  NOT INSTALLED
    echo.
    echo Download from: https://ollama.ai/download
    echo.
    pause
    goto menu
)

echo [OK] Ollama: INSTALLED
echo.

curl -s http://127.0.0.1:11434/api/tags >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Server: RUNNING
    echo     URL: http://127.0.0.1:11434
) else (
    echo [X] Server: NOT RUNNING
    echo     Use option [1] to start
)
echo.

echo ============================================
echo   Installed Models:
echo ============================================
ollama list 2>nul || echo   No models installed
echo.

pause
goto menu

:: ============================================
:: CHECK OLLAMA FUNCTION
:: ============================================
:check_ollama
where ollama >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Ollama is not installed!
    echo Download from: https://ollama.ai/download
    echo.
    pause
    exit /b 1
)

curl -s http://127.0.0.1:11434/api/tags >nul 2>&1
if %errorlevel% neq 0 (
    echo [INFO] Starting Ollama server...
    start "" ollama serve
    timeout /t 5 /nobreak >nul
)

exit /b 0

:: ============================================
:: END
:: ============================================
:end
echo.
echo Goodbye!
timeout /t 1 >nul
exit
