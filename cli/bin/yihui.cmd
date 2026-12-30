@echo off
setlocal
node "%~dp0yihui.mjs" %*
exit /b %ERRORLEVEL%
