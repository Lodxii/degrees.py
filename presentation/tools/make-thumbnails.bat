@echo off
rem Windows: double-click to refresh thumbnails (needs Node 22)
chcp 65001 >nul
cd /d "%~dp0.."
node tools\make-thumbnails.js
pause
